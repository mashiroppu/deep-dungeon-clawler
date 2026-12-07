// ===== Item transfer (Supabase) =====
// Player-to-player item gifting. IDs are registered on the players table and
// items travel through the transfers table; all access goes through secret-
// gated RPC functions (see supabase/setup.sql), so nobody can read or claim
// another player's inbox.
//
// The ID + secret live on the player object itself, so they persist in both
// local saves and cloud saves. Losing the save means losing the secret — the
// ID can never be reclaimed. That is an accepted trade-off of a serverless
// auth design.

// ----- State helpers -----

const transferState = () => {
    if (!player.transfer || typeof player.transfer !== "object") {
        player.transfer = { id: null, secret: null, registered: false };
    }
    return player.transfer;
};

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
    if (!st.id || !st.secret) return false;
    try {
        const r = await transferRpc("register_player", {
            p_id: st.id,
            p_secret: st.secret,
            p_profile: transferProfile(),
        });
        if (r.ok) {
            st.registered = true;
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
    if (!st.secret || st._claimId !== id) {
        st.secret = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));
    }
    st._claimId = id;
    st.registered = false;
    st.taken = false;
    saveData();
    try {
        const r = await transferRpc("register_player", { p_id: id, p_secret: st.secret, p_profile: transferProfile() });
        if (r.ok) {
            st.registered = true;
            saveData();
            return "ok";
        }
        if (r.error === "taken") {
            // Roll the claim back: this ID belongs to someone else
            st.id = null;
            st.secret = null;
            saveData();
            return "taken";
        }
    } catch (e) {}
    return "network";
};

// Retry pending registration once per game load.
const transferBootRetry = () => {
    try {
        if (player && transferState().id && !transferState().registered) transferRegister();
    } catch (e) {}
};
window.addEventListener("load", transferBootRetry);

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
    return transferRpc("send_item", { p_from: st.id, p_secret: st.secret, p_to: toId, p_item: itemObj });
};

const transferInbox = async () => {
    const st = transferState();
    const r = await transferRpc("inbox", { p_id: st.id, p_secret: st.secret });
    if (!r.ok) throw new Error(r.error || "inbox");
    return Array.isArray(r.items) ? r.items : [];
};

const transferClaim = async (transferId) => {
    const st = transferState();
    const r = await transferRpc("claim_item", { p_id: st.id, p_secret: st.secret, p_transfer: transferId });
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

const showTransferModal = () => {
    sfxOpen.play();
    menuModalElement.style.display = "none";
    defaultModalElement.style.display = "flex";
    renderTransferRoot();
};

const closeTransferModal = () => {
    sfxDecline.play();
    defaultModalElement.style.display = "none";
    defaultModalElement.innerHTML = "";
    menuModalElement.style.display = "flex";
};

// Root: registration pane when unregistered, otherwise the send/inbox tabs.
const renderTransferRoot = () => {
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
    transferRpc("update_profile", { p_id: st.id, p_secret: st.secret, p_profile: transferProfile() }).catch(() => {});
    renderTransferTabs("send");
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

const renderTransferTabs = (tab) => {
    const st = transferState();
    defaultModalElement.innerHTML = `
    <div class="content" id="transfer-tab">
        <div class="content-head">
            <h3>${t("tr.title")}</h3>
            <p id="transfer-close"><i class="fa fa-xmark"></i></p>
        </div>
        <p class="tr-your-id">${t("tr.yourId")}: <b>${esc(st.id)}</b></p>
        <div class="button-container tr-tabs">
            <button id="tr-tab-send" ${tab === "send" ? "disabled" : ""}>${t("tr.tabSend")}</button>
            <button id="tr-tab-inbox" ${tab === "inbox" ? "disabled" : ""}>${t("tr.tabInbox")}</button>
        </div>
        <div id="tr-body"></div>
    </div>`;
    document.querySelector("#transfer-close").onclick = closeTransferModal;
    document.querySelector("#tr-tab-send").onclick = () => { sfxOpen.play(); renderTransferTabs("send"); };
    document.querySelector("#tr-tab-inbox").onclick = () => { sfxOpen.play(); renderTransferTabs("inbox"); };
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
                sfxConfirm.play();
                try {
                    const r = await transferSend(rec.id, it.obj);
                    if (r.ok) {
                        removeTransferredItem(it.src, it.idx);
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
