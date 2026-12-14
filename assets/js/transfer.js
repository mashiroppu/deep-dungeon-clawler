// ===== Item transfer (Supabase) =====
// Player-to-player item gifting. IDs are registered on the players table and
// items travel through the transfers table; all access goes through secret-
// gated RPC functions (see supabase/setup.sql), so nobody can read or claim
// another player's inbox.
//
// The ID lives on the player object (cloud save); the secret lives in its
// own obfuscated localStorage key (_kc2) so it never rides inside the cloud
// payload. Losing the secret means the ID can never be reclaimed — an
// accepted trade-off of a serverless auth design.

// ----- State helpers -----

const transferState = () => {
    if (!player.transfer || typeof player.transfer !== "object") {
        player.transfer = { id: null, registered: false };
    }
    return player.transfer;
};

// The secret is a credential, not game data: it lives in its own obfuscated
// localStorage key (cloud_save.js _credGet/_credSet) and never inside the
// save payload — a leaked cloud save can no longer hijack the ID. Legacy
// saves that still carry player.transfer.secret are migrated on first read.
const transferSecret = () => {
    const st = transferState();
    let s = _credGet(_obfKeySecret);
    if (!s && st.secret) {
        s = st.secret;
        _credSet(_obfKeySecret, s);
    }
    if (st.secret) {
        delete st.secret;
        // A push may already be armed on the old serialized payload — rewrite
        // the snapshot now so the migrated secret can't ride it to the cloud.
        try {
            if (typeof __gameSnapshot !== "undefined" && __gameSnapshot) {
                __gameSnapshot.playerData = JSON.stringify(player);
            }
        } catch (e) {}
    }
    return s;
};
const transferSecretSet = (s) => _credSet(_obfKeySecret, s);
const transferSecretClear = () => { try { localStorage.removeItem(_obfKeySecret); } catch (e) {} };

const transferIdValid = (id) => /^[a-z0-9_-]{3,16}$/.test(id);

// Escape user-controlled strings before injecting into innerHTML. Profile
// names and IDs come from other players via the server and must never be
// interpreted as markup.
const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// ----- RPC wrapper -----

const transferRpc = async (fn, body) => {
    const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: cloudHeaders(),
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!data || typeof data !== "object") throw new Error("bad response");
    return data;
};

// ----- Registration -----

// Attempt to (re)register the stored ID. Idempotent server-side, so retrying
// after a network failure is safe. Returns true when registered.
const transferRegister = async () => {
    const st = transferState();
    if (!st.id || !transferSecret()) return false;
    try {
        const r = await transferRpc("register_player", {
            p_id: st.id,
            p_secret: transferSecret(),
            p_profile: transferProfile(),
            p_save_id: cloudSaveId(),
        });
        if (r.ok) {
            st.registered = true;
            // This client always sends p_save_id and cloudSaveId() is never
            // empty (it lazily generates a 36-char UUID, inside the server's
            // 16-64 length window), so r.ok means the server committed the
            // save_id link in the same call — login recovery is armed.
            st.saveLinked = true;
            st.taken = false;
            saveData();
            return true;
        }
        if (r.error === "taken") {
            st.taken = true;
            saveData();
        }
    } catch (e) {}
    return false;
};

const transferProfile = () => ({
    name: String(player.name || "").slice(0, 32),
    class: String(player.cls || "").slice(0, 24),
    lvl: Number(player.lvl) || 1,
});

// Assign a new ID locally and try to register it. Returns "ok" | "taken" |
// "invalid" | "network" (network = stored as pending, will retry later).
const transferClaimId = async (rawId) => {
    const id = String(rawId || "").trim().toLowerCase();
    if (!transferIdValid(id)) return "invalid";
    const st = transferState();
    st.id = id;
    // Reuse the existing secret when re-registering the same ID: if a previous
    // attempt actually succeeded server-side but the response was lost, the
    // old secret is the only proof of ownership — regenerating it here would
    // lock the player out of their own ID forever.
    if (!transferSecret() || st._claimId !== id) {
        transferSecretSet(_newUuid());
    }
    st._claimId = id;
    st.registered = false;
    st.taken = false;
    // The link flag belongs to the previous ID — a fresh claim has no link
    // until its own register lands
    st.saveLinked = false;
    saveData();
    try {
        const r = await transferRpc("register_player", { p_id: id, p_secret: transferSecret(), p_profile: transferProfile(), p_save_id: cloudSaveId() });
        if (r.ok) {
            st.registered = true;
            // Any successful register carries p_save_id, so the cloud-save
            // link for ID-login recovery is established in the same call
            st.saveLinked = true;
            saveData();
            return "ok";
        }
        if (r.error === "taken") {
            // Roll the claim back: this ID belongs to someone else
            st.id = null;
            transferSecretClear();
            saveData();
            return "taken";
        }
    } catch (e) {}
    return "network";
};

// Retry pending registration once per boot — invoked by main.js proceed()
// AFTER hydration (a window.load listener here would fire while player is
// still null, since hydration happens inside the async boot sequence).
const transferBootRetry = () => {
    try {
        // !registered  — pending initial registration
        // !saveLinked  — registered before save_id linking existed: exactly one
        //                re-registration per boot until it lands, so existing
        //                players become recoverable without any user action
        // !taken       — secret mismatch is deterministic, retrying is hopeless
        const st = transferState();
        if (player && st.id && (!st.registered || !st.saveLinked) && !st.taken) transferRegister();
    } catch (e) {}
};

// ----- Item helpers -----

// Everything the player could give away: inventory + equipped, minus locked
// items. Mirrors the picker the old return-gift flow used.
const transferrableItems = () => {
    const items = [];
    (player.inventory.equipment || []).forEach((s, idx) => {
        try {
            const o = JSON.parse(s);
            if (o && typeof o === "object" && !o.locked) items.push({ src: "inv", idx, obj: o });
        } catch (e) {}
    });
    (player.equipped || []).forEach((o, idx) => {
        if (o && typeof o === "object" && !o.locked) items.push({ src: "eq", idx, obj: o });
    });
    return items;
};

const transferItemLabel = (o) => {
    const base = o.customName || `${o.rarity || ""} ${o.category || ""}`.trim();
    return `${base} · Lv.${o.lvl || 1}`;
};

// Remove a sent item from wherever it lives, mirroring the old share flow.
const removeTransferredItem = (src, idx) => {
    if (src === "inv") player.inventory.equipment.splice(idx, 1);
    else player.equipped.splice(idx, 1);
    playerLoadStats();
    saveData();
    showInventory();
    showEquipment();
};

// ----- Send / receive RPCs -----

const transferSearch = async (q) => {
    const r = await transferRpc("search_players", { p_q: q });
    if (!r.ok) return [];
    return Array.isArray(r.players) ? r.players : [];
};

const transferSend = async (toId, itemObj) => {
    const st = transferState();
    return transferRpc("send_item", { p_from: st.id, p_secret: transferSecret(), p_to: toId, p_item: itemObj });
};

const transferInbox = async () => {
    const st = transferState();
    const r = await transferRpc("inbox", { p_id: st.id, p_secret: transferSecret() });
    if (!r.ok) throw new Error(r.error || "inbox");
    return Array.isArray(r.items) ? r.items : [];
};

const transferClaim = async (transferId) => {
    const st = transferState();
    const r = await transferRpc("claim_item", { p_id: st.id, p_secret: transferSecret(), p_transfer: transferId });
    if (!r.ok) return null;
    // The server is a transit point, not a trusted source — validate and
    // rebuild the item exactly like the old paste-import did.
    const item = normalizeImportedItem(r.item);
    if (!item) return null;
    player.inventory.equipment = player.inventory.equipment || [];
    player.inventory.equipment.push(JSON.stringify(item));
    saveData();
    showInventory();
    return item;
};

// ----- UI -----

const showTransferModal = (tab) => {
    sfxOpen.play();
    menuModalElement.style.display = "none";
    defaultModalElement.style.display = "flex";
    renderTransferRoot(tab);
};

const closeTransferModal = () => {
    sfxDecline.play();
    defaultModalElement.style.display = "none";
    defaultModalElement.innerHTML = "";
    // Re-show the menu only when it actually has content — opened from the
    // boot inbox-notice there is no menu behind us, and force-showing the
    // empty container would blanket the title screen in a click-eating
    // fullscreen overlay.
    if (menuModalElement.innerHTML.trim()) menuModalElement.style.display = "flex";
};

// Root: registration pane when unregistered, otherwise the send/inbox tabs.
const renderTransferRoot = (tab) => {
    const st = transferState();
    if (!st.id || (st.taken && !st.registered)) {
        renderTransferRegister("");
        return;
    }
    if (!st.registered) {
        // Pending: retry in the background and show the registration pane
        // with a note, so the user knows why sending is unavailable. Only
        // re-render if the modal is still open on the transfer tab — the
        // user may have closed it while the request was in flight.
        transferRegister().then(ok => { if (ok && document.querySelector("#transfer-tab")) renderTransferRoot(); });
        renderTransferRegister(t("tr.pending"));
        return;
    }
    // Profile drift (name changes, levels) is corrected lazily whenever the
    // modal opens — cheap and keeps the directory reasonably fresh.
    transferRpc("update_profile", { p_id: st.id, p_secret: transferSecret(), p_profile: transferProfile() }).catch(() => {});
    // Save-recovery link not armed yet (registered before the link feature,
    // or every retry so far died silently): try once in the background while
    // the user is looking at the status line, and upgrade it live if it
    // lands. "taken" means the secret no longer matches — retrying is
    // hopeless, so don't fire then.
    if (!st.saveLinked && !st.taken) {
        transferRegister().then(ok => { if (ok && document.querySelector("#transfer-tab")) renderTransferRoot(tab); });
    }
    renderTransferTabs(tab || "send");
};

const renderTransferRegister = (notice) => {
    const st = transferState();
    defaultModalElement.innerHTML = `
    <div class="content" id="transfer-tab">
        <div class="content-head">
            <h3>${t("tr.title")}</h3>
            <p id="transfer-close"><i class="fa fa-xmark"></i></p>
        </div>
        <p class="legacy-hint">${t("tr.idIntro")}</p>
        <input type="text" id="tr-id-input" autocomplete="off" maxlength="16" placeholder="${t("tr.idPh")}" value="${st.id ? esc(st.id) : ""}">
        <p class="legacy-hint">${t("tr.idRules")}</p>
        <p id="tr-reg-msg">${notice ? esc(notice) : ""}</p>
        <div class="button-container">
            <button id="tr-register">${t("tr.register")}</button>
        </div>
    </div>`;
    document.querySelector("#transfer-close").onclick = closeTransferModal;
    const input = document.querySelector("#tr-id-input");
    const msg = document.querySelector("#tr-reg-msg");
    const btn = document.querySelector("#tr-register");
    btn.onclick = async () => {
        sfxConfirm.play();
        btn.disabled = true;
        msg.textContent = t("tr.registering");
        const result = await transferClaimId(input.value);
        btn.disabled = false;
        if (result === "ok") { renderTransferRoot(); return; }
        sfxDeny.play();
        if (result === "taken") msg.textContent = t("tr.errTaken");
        else if (result === "invalid") msg.textContent = t("tr.errInvalid");
        else msg.textContent = t("tr.errNetwork");
    };
    input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); btn.onclick(); } };
};

// Save-recovery link status line for the transfer modal. Four states:
//   linked   — a register carrying p_save_id succeeded: login recovery works
//   taken    — the server rejected our secret: this device can never arm the
//              link (the ID effectively belongs to a lost secret)
//   no-key   — the secret itself is gone from this device: retrying can never
//              succeed, so don't blame the network
//   unlinked — registered, but no linked confirmation yet; a background retry
//              is already armed by renderTransferRoot, the button is manual
// The line always renders exactly one state, so opening the modal never
// adds/removes a row when the status flips.
const transferLinkStatusHtml = (st) => {
    if (st.saveLinked) {
        return `<p class="tr-link-status tr-link-ok">${t("tr.linkOk")}</p>`;
    }
    if (st.taken) {
        return `<p class="tr-link-status tr-link-bad">${t("tr.linkTaken")}</p>`;
    }
    if (!transferSecret()) {
        return `<p class="tr-link-status tr-link-bad">${t("tr.linkNoKey")}</p>`;
    }
    return `<p class="tr-link-status tr-link-ng">${t("tr.linkNg")} <button type="button" id="tr-link-retry">${t("tr.linkRetry")}</button><span id="tr-link-msg"></span></p>`;
};

const renderTransferTabs = (tab) => {
    const st = transferState();
    defaultModalElement.innerHTML = `
    <div class="content" id="transfer-tab">
        <div class="content-head">
            <h3>${t("tr.title")}</h3>
            <p id="transfer-close"><i class="fa fa-xmark"></i></p>
        </div>
        <p class="tr-your-id">${t("tr.yourId")}: <b>${esc(st.id)}</b></p>
        ${transferLinkStatusHtml(st)}
        <div class="button-container tr-tabs">
            <button id="tr-tab-send" ${tab === "send" ? "disabled" : ""}><span>${t("tr.tabSend")}</span></button>
            <button id="tr-tab-inbox" ${tab === "inbox" ? "disabled" : ""}><span>${t("tr.tabInbox")}</span></button>
        </div>
        <div id="tr-body"></div>
    </div>`;
    document.querySelector("#transfer-close").onclick = closeTransferModal;
    document.querySelector("#tr-tab-send").onclick = () => { sfxOpen.play(); renderTransferTabs("send"); };
    document.querySelector("#tr-tab-inbox").onclick = () => { sfxOpen.play(); renderTransferTabs("inbox"); };
    const retryBtn = document.querySelector("#tr-link-retry");
    if (retryBtn) {
        retryBtn.onclick = async () => {
            const msgEl = document.querySelector("#tr-link-msg");
            retryBtn.disabled = true;
            if (msgEl) msgEl.textContent = t("tr.linkRetrying");
            const ok = await transferRegister();
            if (ok) {
                // Success re-renders the modal (status flips to linked) —
                // but only if the user is still looking at it
                if (document.querySelector("#transfer-tab")) renderTransferRoot(tab);
                return;
            }
            // Re-query rather than touching the captured nodes: a concurrent
            // re-render during the await may have detached them, and writing
            // to dead nodes would swallow the failure feedback entirely
            const liveBtn = document.querySelector("#tr-link-retry");
            const liveMsg = document.querySelector("#tr-link-msg");
            if (liveBtn) liveBtn.disabled = false;
            if (liveMsg) liveMsg.textContent = t("tr.linkFail");
        };
    }
    if (tab === "send") renderTransferSend();
    else renderTransferInbox();
};

// -- Send tab: search -> pick recipient -> pick item -> confirm -> send --

const renderTransferSend = (recipient) => {
    const body = document.querySelector("#tr-body");
    body.innerHTML = `
        <div class="tr-search-row">
            <input type="text" id="tr-search" autocomplete="off" maxlength="16" placeholder="${t("tr.searchPh")}">
            <button id="tr-search-btn">${t("tr.searchBtn")}</button>
        </div>
        <div id="tr-results"></div>
        <div id="tr-send-panel"></div>`;
    const results = document.querySelector("#tr-results");
    const panel = document.querySelector("#tr-send-panel");

    const renderSendPanel = (rec) => {
        // Recompute the item list every time the panel renders: a successful
        // send splices inventory/equipped, so a captured array would go stale
        // and a second send could delete the wrong item (duplication exploit)
        const items = transferrableItems();
        if (!items.length) {
            panel.innerHTML = `<p class="legacy-hint">${t("tr.noItems")}</p>`;
            return;
        }
        panel.innerHTML = `
            <h4>${t("tr.sendTo")}: ${esc(rec.id)}${rec.profile && rec.profile.name ? ` (${esc(rec.profile.name)})` : ""}</h4>
            <select id="tr-item-select">
                <option value="">${t("tr.pickItem")}</option>
                ${items.map((it, k) => `<option class="${esc(it.obj.rarity || "Common")}" value="${k}">${esc(transferItemLabel(it.obj))}</option>`).join("")}
            </select>
            <button id="tr-do-send">${t("tr.sendBtn")}</button>
            <p id="tr-send-msg"></p>`;
        document.querySelector("#tr-do-send").onclick = () => {
            const sel = document.querySelector("#tr-item-select");
            const k = sel.value === "" ? NaN : Number(sel.value);
            const it = items[k];
            const msg = document.querySelector("#tr-send-msg");
            if (!it) { sfxDeny.play(); return; }
            sfxOpen.play();
            panel.innerHTML = `
                <p>${tParams("tr.confirmSend", { item: esc(transferItemLabel(it.obj)), id: esc(rec.id) })}</p>
                <div class="button-container">
                    <button id="tr-send-yes">${t("common.confirm")}</button>
                    <button id="tr-send-no">${t("common.cancel")}</button>
                </div>
                <p id="tr-send-msg2"></p>`;
            document.querySelector("#tr-send-no").onclick = () => { sfxDecline.play(); renderTransferSend(); };
            document.querySelector("#tr-send-yes").onclick = async function () {
                this.disabled = true;
                // Sending costs 1,000,000 gold — checked before the network call,
                // deducted only on a successful transfer
                const TR_COST = 1000000;
                if ((player.gold || 0) < TR_COST) {
                    sfxDeny.play();
                    document.querySelector("#tr-send-msg2").textContent = t("tr.errGold");
                    this.disabled = false;
                    return;
                }
                sfxConfirm.play();
                try {
                    const r = await transferSend(rec.id, it.obj);
                    if (r.ok) {
                        player.gold -= TR_COST;
                        playerLoadStats();
                        saveData();
                        // The captured index can go stale during the network
                        // round-trip (inventory mutations splice positions) —
                        // re-resolve by object identity so the exact item sent
                        // is the one removed.
                        const _arr = it.src === "inv" ? player.inventory.equipment : player.equipped;
                        const _liveIdx = _arr.indexOf(it.obj);
                        if (_liveIdx >= 0) removeTransferredItem(it.src, _liveIdx);
                        panel.innerHTML = `<p>${t("tr.sent")}</p>`;
                        return;
                    }
                    sfxDeny.play();
                    const key = { auth: "tr.errAuth", self: "tr.errSelf", no_recipient: "tr.errNoRecipient", rate_limited: "tr.errRate", bad_item: "tr.errBadItem", inbox_full: "tr.errFull" }[r.error] || "tr.errNetwork";
                    document.querySelector("#tr-send-msg2").textContent = t(key);
                    this.disabled = false;
                } catch (e) {
                    sfxDeny.play();
                    document.querySelector("#tr-send-msg2").textContent = t("tr.errNetwork");
                    this.disabled = false;
                }
            };
        };
    };

    if (recipient) renderSendPanel(recipient);

    const doSearch = async () => {
        const q = document.querySelector("#tr-search").value;
        sfxConfirm.play();
        results.innerHTML = `<p class="legacy-hint">${t("tr.searching")}</p>`;
        try {
            const players = await transferSearch(q);
            if (!players.length) {
                results.innerHTML = `<p class="legacy-hint">${t("tr.noResults")}</p>`;
                return;
            }
            results.innerHTML = players.map((p, i) => {
                const prof = p.profile || {};
                const meta = [prof.name, prof.class, prof.lvl ? `Lv.${prof.lvl}` : ""].filter(Boolean).map(esc).join(" · ");
                return `<p class="tr-result" data-i="${i}"><b>${esc(p.id)}</b>${meta ? ` <span class="legacy-hint">${meta}</span>` : ""}</p>`;
            }).join("");
            results.querySelectorAll(".tr-result").forEach(el => {
                el.onclick = () => {
                    sfxOpen.play();
                    renderSendPanel(players[Number(el.dataset.i)]);
                };
            });
        } catch (e) {
            results.innerHTML = `<p class="legacy-hint">${t("tr.errNetwork")}</p>`;
        }
    };
    document.querySelector("#tr-search-btn").onclick = doSearch;
    document.querySelector("#tr-search").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); doSearch(); } };
};

// -- Inbox tab: list unclaimed transfers, claim one at a time --

const renderTransferInbox = async () => {
    const body = document.querySelector("#tr-body");
    body.innerHTML = `<p class="legacy-hint">${t("tr.loading")}</p>`;
    let rows;
    try {
        rows = await transferInbox();
    } catch (e) {
        body.innerHTML = `<p class="legacy-hint">${t("tr.errNetwork")}</p>`;
        return;
    }
    if (!rows.length) {
        body.innerHTML = `<p class="legacy-hint">${t("tr.inboxEmpty")}</p>`;
        return;
    }
    body.innerHTML = rows.map((r, i) => {
        const it = r.item || {};
        const label = it.customName || `${it.rarity || ""} ${it.category || ""}`.trim();
        // Pre-validate before allowing the claim: claiming consumes the
        // transfer server-side, so an item that would fail validation must
        // never be claimed — it would vanish without entering the inventory
        const valid = !!normalizeImportedItem(it);
        return `<div class="tr-inbox-row">
            <p class="${esc(it.rarity || "Common")}">${esc(label || "?")} · Lv.${Number(it.lvl) || 1}</p>
            <p class="legacy-hint">${t("tr.from")}: ${esc(r.from_id)}</p>
            ${valid ? `<button class="tr-claim" data-i="${i}">${t("tr.claim")}</button>` : `<p class="legacy-hint">${t("tr.errBadItem")}</p>`}
        </div>`;
    }).join("");
    body.querySelectorAll(".tr-claim").forEach(el => {
        el.onclick = async () => {
            el.disabled = true;
            sfxConfirm.play();
            const row = rows[Number(el.dataset.i)];
            try {
                const item = await transferClaim(row.id);
                if (item) {
                    el.closest(".tr-inbox-row").innerHTML = `<p>${t("tr.claimed")}</p>`;
                } else {
                    sfxDeny.play();
                    el.disabled = false;
                }
            } catch (e) {
                sfxDeny.play();
                el.disabled = false;
            }
        };
    });
};

// ----- Arrival notification -----

// Polled state for this page-load. -1 = never successfully polled.
let __lastInboxCount = -1;
let __inboxNoticeShown = false;

// Reflect the unclaimed count on the menu button badge. Safe to call any
// time — the badge only exists while the menu modal is open.
const updateTransferBadge = (n) => {
    const count = (typeof n === "number" && n >= 0) ? n : Math.max(0, __lastInboxCount);
    const b = document.querySelector("#tr-badge");
    if (!b) return;
    b.textContent = count > 9 ? "9+" : String(count);
    b.style.visibility = count > 0 ? "visible" : "hidden";
};

// Poll the cheap count endpoint. announce=true turns an increase since the
// last poll into a dungeon log line + sfx (badge always mirrors the count).
const transferPollInbox = async (announce) => {
    try {
        const st = transferState();
        if (!st.id || !st.registered || !transferSecret()) return -1;
        const r = await transferRpc("inbox_count", { p_id: st.id, p_secret: transferSecret() });
        if (!r || !r.ok) return -1;
        const n = Number.isFinite(r.count) ? r.count : 0;
        if (announce && __lastInboxCount >= 0 && n > __lastInboxCount) {
            const newCount = n - __lastInboxCount;
            addDungeonLog(t("tr.logArrived"));
            sfxItem.play();
            transferToastArrivals(newCount);
        }
        __lastInboxCount = n;
        updateTransferBadge(n);
        return n;
    } catch (e) { return -1; }
};

// ----- Arrival toast (bottom-right, non-intrusive) -----
// Sender ids arrived during combat are queued — stopCombatTimers flushes
// them via trFlushTransferToast() once the fight ends.
let __pendingTransferToast = [];

const trShowToast = (senders) => {
    const el = document.createElement("div");
    el.className = "tr-toast";
    el.innerHTML = `<i class="fa fa-box-open"></i><span>${senders.map(s => esc(tParams("tr.toastFrom", { id: s }))).join("<br>")}</span>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("show"));
    setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 400); }, 4000);
};

const transferToast = (senders) => {
    if (typeof player !== "undefined" && player.inCombat) {
        __pendingTransferToast.push(...senders);
        return;
    }
    trShowToast(senders);
};

const transferToastArrivals = async (newCount) => {
    try {
        const rows = await transferInbox();
        const senders = [...new Set(rows.slice(0, Math.max(1, newCount)).map(r => (r && r.from_id) || "?"))];
        transferToast(senders.length ? senders : ["?"]);
    } catch (e) { transferToast(["?"]); }
};

const trFlushTransferToast = () => {
    if (!__pendingTransferToast.length) return;
    const senders = [...new Set(__pendingTransferToast)];
    __pendingTransferToast = [];
    trShowToast(senders);
};

// One-time boot modal: "items arrived" → open the inbox tab or dismiss.
// Queues behind any already-open modal (the login bonus uses the same
// element and may legitimately be up first).
const showInboxNotice = (count, depth) => {
    const d = depth || 0;
    if (__inboxNoticeShown || !defaultModalElement || d > 80) return;
    // Defer while anything is in front — an open modal, the menu, or the
    // dungeon itself (this notice is a title-screen thing; mid-run arrivals
    // get the log line + badge instead).
    const dungeonUp = (() => {
        try { const el = document.querySelector("#dungeon-main"); return el && el.style.display === "flex"; }
        catch (e) { return false; }
    })();
    const menuUp = menuModalElement && menuModalElement.style.display === "flex";
    if (defaultModalElement.style.display === "flex" || menuUp || dungeonUp) {
        setTimeout(() => showInboxNotice(count, d + 1), 1500);
        return;
    }
    __inboxNoticeShown = true;
    sfxItem.play();
    const dimTarget = document.querySelector("#title-screen");
    if (dimTarget && dimTarget.style.display === "flex") dimTarget.style.filter = "brightness(50%)";
    defaultModalElement.style.display = "flex";
    defaultModalElement.innerHTML = `
    <div class="content" id="inbox-notice-tab">
        <div class="content-head">
            <h3><i class="fa fa-box-open"></i> ${t("tr.noticeTitle")}</h3>
        </div>
        <p>${tParams("tr.noticeBody", { n: count })}</p>
        <div class="button-container">
            <button id="inbox-open">${t("tr.noticeOpen")}</button>
            <button id="inbox-later">${t("tr.noticeLater")}</button>
        </div>
    </div>`;
    const undim = () => { if (dimTarget) dimTarget.style.filter = "brightness(100%)"; };
    document.querySelector("#inbox-later").onclick = () => {
        sfxDecline.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        undim();
    };
    document.querySelector("#inbox-open").onclick = () => {
        sfxConfirm.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        undim();
        // Reuse the transfer modal flow — it pauses/resumes exploration the
        // same way the menu does, and lands straight on the inbox tab.
        menuModalElement.style.display = "none";
        showTransferModal("inbox");
    };
};

// Called from the boot sequence after hydration (main.js). Registration may
// still be in flight (transferBootRetry), so retry briefly before giving up.
const bootInboxNotice = (attempts) => {
    const tries = attempts == null ? 6 : attempts;
    transferPollInbox(false).then(n => {
        if (n > 0) { showInboxNotice(n); return; }
        // -1 covers network errors AND "no ID registered yet". Retry only
        // while an ID exists (registration may still be completing via
        // transferBootRetry); a player without an ID can never have an inbox.
        if (n === -1 && tries > 0) {
            try { if (!transferState().id) return; } catch (e) { return; }
            setTimeout(() => bootInboxNotice(tries - 1), 5000);
        }
    });
};

// While playing: keep the badge fresh and announce mid-session arrivals.
setInterval(() => { transferPollInbox(true); }, 3 * 60 * 1000);
