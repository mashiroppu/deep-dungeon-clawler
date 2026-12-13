// ===== i18n: English / Japanese UI strings =====
// Usage: t("key") returns the string for the current language (fallback: en).
// setLang("en" | "ja") persists the choice to localStorage ("gameLang").

let LANG = localStorage.getItem("gameLang") || "en";
const setLang = (l) => {
    LANG = (l === "ja") ? "ja" : "en";
    localStorage.setItem("gameLang", LANG);
};

const STRINGS = {
    // ---- Title / Character creation ----
    "title.tap":            { en: "Tap to explore the dungeon", ja: "タップしてダンジョンを探索" },
    "title.click":          { en: "Click to explore the dungeon", ja: "クリックでダンジョンを探索" },
    "pcblock.title":        { en: "This game is designed for PC", ja: "このゲームはPC専用です" },
    "pcblock.msg":          { en: "Please play on a desktop PC browser (window wider than 768px).", ja: "デスクトップPCのブラウザ（ウィンドウ幅768px超）でプレイしてください。" },
    "cc.title":             { en: "What is your name?", ja: "あなたの名前は？" },
    "common.confirm":       { en: "Confirm", ja: "決定" },
    "common.close":         { en: "Close", ja: "閉じる" },
    "update.available":      { en: "A new version is available", ja: "新しいバージョンがあります" },
    "update.now":            { en: "Update", ja: "更新する" },
    "update.confirm":        { en: "In combat! Click again to update anyway", ja: "戦闘中です！もう一度クリックで更新" },
    "name.err.special":     { en: "Name cannot contain special characters!", ja: "名前に記号は使えません！" },
    "name.err.short":       { en: "Name should be at least 3 characters!", ja: "名前は3文字以上にしてください！" },
    "name.err.long":        { en: "Name is too long! (max width: {w} 'a')", ja: "名前が長すぎます！（最大幅: a{w}個分）" },

    // ---- Daily login bonus ----
    "login.title":          { en: "Daily Login Bonus", ja: "ログインボーナス" },
    "login.daily":          { en: "Daily reward: +{n} crystals", ja: "日次報酬: クリスタル+{n}" },
    "login.streakBonus":    { en: "{days}-day streak bonus: +{n} crystals", ja: "{days}日連続ボーナス: クリスタル+{n}" },
    "login.streak":         { en: "Login streak: {n} day{s}", ja: "連続ログイン: {n}日" },
    "login.total":          { en: "Total: +{n} crystals", ja: "合計: クリスタル+{n}" },
    "login.next":           { en: "Reach {days} consecutive days for a +{n} crystal bonus.", ja: "{days}日連続でクリスタル+{n}のボーナス。" },
    "login.today":          { en: "TODAY", ja: "今日" },

    // ---- Dungeon header ----
    "dgn.explore":          { en: "Explore", ja: "探索" },
    "dgn.pause":            { en: "Pause", ja: "停止" },
    "dgn.resting":          { en: "Resting...", ja: "休憩中..." },
    "dgn.exploring":        { en: "Exploring...", ja: "探索中..." },
    "dgn.floor":            { en: "Floor", ja: "フロア" },
    "dgn.room":             { en: "Room", ja: "ルーム" },
    "dgn.killReq":          { en: "foes {k}/{n}", ja: "敵 {k}/{n}" },
    "dgn.dayTime":          { en: "Day {d} {t}", ja: "{d}日 {t}" },
    "dgn.replayCurrent":    { en: "This floor ({floor})", ja: "現在のフロア（{floor}）" },
    "dgn.settingsBtn":      { en: "Settings", ja: "設定" },
    "dgn.settingsTitle":    { en: "Explore Settings", ja: "探索設定" },
    "dgn.autoTitle":        { en: "Auto-Explore", ja: "オート探索" },
    "dgn.autoCost":         { en: "Buy auto time below — the meter only runs while exploring (pauses don't consume it). Auto stops when paid time runs out.", ja: "下のパックでオート時間を購入します。メーターは探索中のみ進みます（停止中は消費しません）。残り時間が尽きるとオート停止します。" },
    "dgn.autoStatus":       { en: "Paid auto time left: {t}", ja: "オート残り時間: {t}" },
    "dgn.autoPlan":         { en: "{min} min", ja: "{min}分" },
    "dgn.autoAbility":      { en: "Auto-cast abilities when ready", ja: "アビリティを使用可能になり次第自動発動" },
    "dgn.autoStart":        { en: "Start ({t} left)", ja: "開始（残り {t}）" },
    "dgn.autoStop":         { en: "Stop", ja: "停止" },
    "dgn.autoRunning":      { en: "Auto-exploring...", ja: "オート探索中..." },
    "dgn.autoPendingLv":    { en: "+{n} Lv pick(s) pending", ja: "Lv+{n}の振り分け保留中" },
    "dgn.autoAllocate":     { en: "Allocate", ja: "振り分け" },
    "dgn.autoOn":           { en: "Auto-explore ON", ja: "オート探索を開始しました" },
    "dgn.autoOff":          { en: "Auto-explore OFF", ja: "オート探索を停止しました" },
    "dgn.autoBought":       { en: "Auto-explore: purchased {min} min (-{n} crystals)", ja: "オート探索: {min}分購入（クリスタル-{n}）" },
    "dgn.autoExpired":      { en: "Auto-explore stopped: paid time used up", ja: "有料時間が尽きたためオート探索を停止しました" },

    // ---- Stats panel ----
    "stats.title":          { en: "Stats", ja: "ステータス" },
    "bonus.title":          { en: "Bonus Stats", ja: "ボーナスステータス" },

    // ---- Inventory ----
    "inv.wardStashHint":   { en: "Shared across all runs — click an item to withdraw it into this run", ja: "全スロット共有 — クリックでこのランのインベントリに引き出す" },
    "inv.title":            { en: "Inventory", ja: "インベントリ" },
    "inv.sell":             { en: "Sell", ja: "売却" },
    "inv.menu":             { en: "Menu", ja: "メニュー" },
    "inv.equipment":        { en: "Equipment", ja: "装備" },
    "inv.sellAllQ":         { en: "Sell all of your equipment?", ja: "装備をすべて売却しますか？" },
    "inv.sellFilteredQ":    { en: "Sell the {n} item(s) shown by the current filters?", ja: "絞り込み表示の{n}個の装備を売却しますか？" },
    "inv.rarityFilterTip":  { en: "Filter the view — the Sell button sells only the filtered items", ja: "表示を絞り込みます — 売却ボタンは絞り込んだ装備だけが対象です" },
    "inv.tagWard":          { en: "Ward", ja: "ワード" },
    "inv.sellAll":          { en: "Sell All", ja: "すべて売却" },
    "inv.select":           { en: "Select", ja: "選択" },
    "inv.sellSel":          { en: "Sell Sel.", ja: "選択売却" },
    "inv.sellSelQ":         { en: "Sell the {n} selected items?", ja: "選択した{n}個のアイテムを売却しますか？" },
    "inv.equipBest":        { en: "Best", ja: "最強" },

    // ---- Menu modal ----
    "menu.title":           { en: "Menu", ja: "メニュー" },
    "menu.run":             { en: "Current Run", ja: "現在のラン" },
    "menu.volume":          { en: "Volume Settings", ja: "音量設定" },
    "menu.settings":        { en: "Settings", ja: "設定" },
    "menu.quit":            { en: "Abandon", ja: "ランを放棄" },
    "menu.lang":            { en: "Language", ja: "言語" },
    "menu.cloud":           { en: "Cloud Save", ja: "クラウドセーブ" },

    // ---- Cloud save ----
    "cloud.title":          { en: "Cloud Save", ja: "クラウドセーブ" },
    "cloud.save":           { en: "Save to Cloud", ja: "クラウドに保存" },
    "cloud.load":           { en: "Load from Cloud", ja: "クラウドから読込" },
    "cloud.saving":         { en: "Saving…", ja: "保存中…" },
    "cloud.loading":        { en: "Loading…", ja: "読込中…" },
    "cloud.saved":          { en: "Saved to cloud.", ja: "クラウドに保存しました。" },
    "cloud.none":           { en: "No cloud save found.", ja: "クラウドセーブが見つかりません。" },
    "cloud.confirm":        { en: "Overwrite local save with cloud data?", ja: "ローカルのセーブをクラウドの内容で上書きしますか？" },
    "cloud.loaded":         { en: "Loaded — reloading…", ja: "読込完了 — 再読み込みします" },
    "cloud.fail":           { en: "Cloud save failed.", ja: "クラウドセーブに失敗しました。" },
    "cloud.auto":           { en: "Progress saves to the cloud automatically.", ja: "進行状況は自動でクラウドに保存されます。" },
    "cloud.lastSync":       { en: "Last synced: {t}", ja: "最終同期: {t}" },
    "cloud.never":          { en: "never", ja: "未同期" },
    "cloud.dirty":          { en: "unsaved changes", ja: "未保存の変更あり" },
    "cloud.saveNow":        { en: "Sync now", ja: "今すぐ同期" },
    "boot.checking":        { en: "Connecting to cloud save…", ja: "クラウドセーブに接続中…" },
    "boot.fail":            { en: "Could not reach the cloud save server. Check your connection and retry.", ja: "クラウドセーブに接続できません。通信状態を確認して再試行してください。" },
"cs.saveFail": { en: "CLOUD SAVE FAILING — progress is NOT being stored! Check connection / report", ja: "クラウドセーブ失敗中 — 進行が保存されていません！通信確認/報告してください" },
    "boot.retry":           { en: "Retry", ja: "再試行" },

    // ---- Loadout / ability upgrades ----
    "loadout.upgrade":      { en: "Ability Growth", ja: "アビリティ強化" },
    "loadout.resetUp":      { en: "Reset", ja: "リセット" },
    "loadout.upgradeNote":  { en: "Table shows each rank's primary effect value (see ability description for units). % next to each ability = strength vs original (35% base, 70% at max rank).", ja: "表は各ランクの主要効果値（単位は技の説明文参照）。技名横の%は元性能比（基礎35%、最大70%）。" },

    // ---- Profile tab ----
    "profile.title":        { en: "Statistics", ja: "プロフィール" },
    "profile.kills":        { en: "Kills:", ja: "撃破数:" },
    "profile.deaths":       { en: "Deaths:", ja: "死亡数:" },
    "profile.playtime":     { en: "Playtime:", ja: "プレイ時間:" },
    "profile.rename":       { en: "Rename", ja: "名前変更" },

    // ---- Rename tab ----
    "rename.title":         { en: "Rename", ja: "名前変更" },

    // ---- Current Run tab ----
    "run.title":            { en: "Current Run", ja: "現在のラン" },
    "run.difficulty":       { en: "Difficulty:", ja: "難易度:" },
    "run.replay":           { en: "Floor Replay:", ja: "階層周回:" },
    "run.replayOff":        { en: "Off", ja: "なし" },
    "run.levelCap":         { en: "Level Cap:", ja: "レベル上限:" },
    "run.blessing":         { en: "Blessing Lvl.", ja: "祝福Lv." },
    "run.curse":            { en: "Curse Lvl.", ja: "呪いLv." },
    "run.kills":            { en: "Kills:", ja: "撃破数:" },
    "death.title":          { en: "Run Result", ja: "ラン結果" },
    "death.items":          { en: "Items:", ja: "取得アイテム:" },
    "death.gold":           { en: "Gold:", ja: "獲得ゴールド:" },
    "death.dmg":            { en: "Damage taken:", ja: "被ダメージ:" },
    "run.runtime":          { en: "Runtime:", ja: "経過時間:" },

    // ---- Quit confirm ----
    "quit.msg":             { en: "Do you want to abandon this run?", ja: "このランを放棄しますか？" },
    "quit.abandon":         { en: "Abandon", ja: "放棄" },
    "common.cancel":        { en: "Cancel", ja: "キャンセル" },
    "profile.wipe":         { en: "Erase All Data", ja: "全データ消去" },
    "profile.wipeQ":        { en: "Permanently erase ALL data, including the cloud save? This cannot be undone.", ja: "クラウドセーブを含む全てのデータを完全に消去しますか？この操作は取り消せません。" },
    "profile.wipeGo":       { en: "Erase Everything", ja: "全て消去する" },

    // ---- Volume tab ----
    "vol.title":            { en: "Volume", ja: "音量" },
    "vol.master":           { en: "Master", ja: "マスター" },
    "vol.bgm":              { en: "BGM", ja: "BGM" },
    "vol.sfx":              { en: "SFX", ja: "効果音" },
    "vol.apply":            { en: "Apply", ja: "適用" },
    "set.title":            { en: "Settings", ja: "設定" },
    "set.brightness":       { en: "Brightness", ja: "明るさ" },

    // ---- Item transfer ----
    "menu.transfer":        { en: "Item Transfer", ja: "アイテム譲渡" },
    "menu.slots":           { en: "Parallel Runs", ja: "同時探索" },
    "slots.title":          { en: "Parallel Runs", ja: "同時探索スロット" },
    "slots.slot":           { en: "Slot", ja: "スロット" },
    "slots.empty":          { en: "No shelved runs", ja: "退避中の探索はありません" },
    "slots.swap":           { en: "Swap", ja: "切替" },
    "slots.delete":         { en: "Delete", ja: "削除" },
    "slots.delConfirm":     { en: "Sure?", ja: "本当に削除?" },
    "slots.new":            { en: "Shelve current run & start new", ja: "現在の探索を退避して新規開始" },
    "slots.full":           { en: "All slots are in use (max {n})", ja: "スロットがいっぱいです（最大{n}）" },
    "slots.inCombat":       { en: "Unavailable during combat or looting", ja: "戦闘中・報酬受取中は使用できません" },
    "slots.hint":           { en: "Swapping shelves the current run into the freed slot.", ja: "切替すると現在の探索が空いたスロットに退避されます。" },
    "slots.savedAt":        { en: "saved", ja: "保存" },
    "tr.title":             { en: "Item Transfer", ja: "アイテム譲渡" },
    "tr.idIntro":           { en: "Register a player ID to send and receive items. Other players find you by this ID.", ja: "アイテムの送受信にはプレイヤーIDの登録が必要です。このIDで他のプレイヤーがあなたを検索します。" },
    "tr.idPh":              { en: "e.g. hero_123", ja: "例: hero_123" },
    "tr.idRules":           { en: "3-16 lowercase chars: a-z 0-9 - _ — cannot be changed later. Your save holds the key to this ID; do not lose it.", ja: "半角英小文字・数字・- _ で3〜16文字。後から変更できません。セーブを失うとこのIDの権利も失います。" },
    "tr.register":          { en: "Register ID", ja: "IDを登録" },
    "tr.registering":       { en: "Registering…", ja: "登録中…" },
    "tr.pending":           { en: "Registration is not complete yet — it retries automatically while online.", ja: "登録がまだ完了していません。オンライン時に自動で再試行します。" },
    "tr.errTaken":          { en: "That ID is already taken.", ja: "そのIDは既に使われています。" },
    "tr.errInvalid":        { en: "ID must be 3-16 chars of lowercase a-z, 0-9, - or _.", ja: "IDは半角英小文字・数字・- _ で3〜16文字にしてください。" },
    "tr.errNetwork":        { en: "Network error — try again later.", ja: "通信に失敗しました。時間をおいて再試行してください。" },
    "tr.errAuth":           { en: "Authentication failed.", ja: "認証に失敗しました。" },
    "tr.errSelf":           { en: "You cannot send items to yourself.", ja: "自分自身には送れません。" },
    "tr.errNoRecipient":    { en: "That player no longer exists.", ja: "そのプレイヤーは存在しません。" },
    "tr.errRate":           { en: "Send limit reached (20 per day).", ja: "送信制限に達しました（1日20件まで）。" },
    "tr.errBadItem":        { en: "That item cannot be sent.", ja: "そのアイテムは送信できません。" },
    "tr.errFull":           { en: "Their inbox is full.", ja: "相手の受取箱がいっぱいです。" },
    "tr.yourId":            { en: "Your ID", ja: "あなたのID" },
    "tr.tabSend":           { en: "Send", ja: "送る" },
    "tr.tabInbox":          { en: "Inbox", ja: "受け取る" },
    "tr.searchPh":          { en: "Search by ID (2+ chars)", ja: "IDで検索（2文字以上）" },
    "tr.searchBtn":         { en: "Search", ja: "検索" },
    "tr.searching":         { en: "Searching…", ja: "検索中…" },
    "tr.noResults":         { en: "No players found.", ja: "プレイヤーが見つかりませんでした。" },
    "tr.noItems":           { en: "You have no items to give.", ja: "送れるアイテムがありません。" },
    "tr.sendTo":            { en: "Send to", ja: "送信先" },
    "tr.pickItem":          { en: "— pick an item —", ja: "— 装備を選択 —" },
    "tr.sendBtn":           { en: "Send", ja: "送る" },
    "tr.confirmSend":       { en: "Really send {item} to {id}? The item leaves your hands for good.", ja: "本当に {item} を {id} に送りますか？手放したアイテムは戻りません。" },
    "tr.sent":              { en: "Sent!", ja: "送信しました！" },
    "tr.linkOk":            { en: "✓ Login recovery: active — this ID restores your save on any device.", ja: "✓ ログイン復旧: 有効 — どの端末でもこのIDでセーブを復元できます。" },
    "tr.linkNg":            { en: "✗ Login recovery: not linked yet — your save is not tied to this ID. It links automatically while online.", ja: "✗ ログイン復旧: 未確立 — セーブがこのIDにまだ結びついていません。オンラインで自動的に確立します。" },
    "tr.linkTaken":         { en: "✗ Login recovery: unavailable — this device cannot prove ownership of the ID (key mismatch).", ja: "✗ ログイン復旧: 利用不可 — この端末ではIDの所有を証明できません（鍵の不一致）。" },
    "tr.linkNoKey":         { en: "✗ Login recovery: unavailable — this device no longer holds the key to this ID. The ID cannot be reclaimed.", ja: "✗ ログイン復旧: 利用不可 — この端末にIDの鍵が残っていません。このIDは取り戻せません。" },
    "tr.linkRetry":         { en: "Retry now", ja: "今すぐ再試行" },
    "tr.linkRetrying":      { en: " linking…", ja: " 確立中…" },
    "tr.linkFail":          { en: " failed — check your connection", ja: " 失敗 — 通信環境を確認してください" },
    "tr.loading":           { en: "Loading…", ja: "読込中…" },
    "tr.inboxEmpty":        { en: "No items waiting for you.", ja: "受け取ったアイテムはありません。" },
    "tr.from":              { en: "From", ja: "送り主" },
    "tr.claim":             { en: "Claim", ja: "受け取る" },
    "tr.claimed":           { en: "Claimed!", ja: "受け取りました！" },
    "tr.noticeTitle":       { en: "Item Received", ja: "装備が届きました" },
    "tr.noticeBody":        { en: "{n} item(s) were sent to you. Claim them from the transfer inbox.", ja: "{n}件の装備が送られてきています。譲渡メニューの受取箱から受け取れます。" },
    "tr.noticeOpen":        { en: "Open inbox", ja: "受取箱を開く" },
    "tr.noticeLater":       { en: "Later", ja: "あとで" },
    "tr.logArrived":        { en: "An item was sent to you — check Menu > Transfer > Inbox.", ja: "装備が届きました — メニュー > 譲渡 > 受け取る で確認できます。" },
    "tr.toastFrom":         { en: "Item arrived from {id}", ja: "{id} から装備が届きました" },
    "cc.trId":              { en: "Player ID (for item transfer, optional)", ja: "プレイヤーID（アイテム譲渡用・任意）" },
    "cc.trIdHint":          { en: "3-16 lowercase chars: a-z 0-9 - _ (cannot be changed later) — also your recovery key if you lose your save", ja: "半角英小文字・数字・- _ で3〜16文字（後から変更できません）— セーブ喪失時の復旧鍵にもなります" },
    "cc.loginLabel":        { en: "Returning player? Log in with your Player ID", ja: "続きから遊ぶ場合はプレイヤーIDでログイン" },
    "cc.loginBtn":          { en: "Log in", ja: "ログイン" },
    "cc.loginHint":         { en: "Restores the cloud save linked to the ID — use this on a new device or after data loss", ja: "IDに紐付いたクラウドセーブを復元します — 新しい端末やデータ喪失時に使ってください" },
    "cc.loginChecking":     { en: "Checking…", ja: "確認中…" },
    "cc.loginOk":           { en: "Save found — restoring…", ja: "セーブが見つかりました — 復元中…" },
    "cc.loginNotFound":     { en: "No player with that ID was found.", ja: "そのIDのプレイヤーは見つかりませんでした。" },
    "cc.loginNoSave":       { en: "That ID has no save linked yet — play once on the original device first.", ja: "そのIDにはまだセーブが紐付いていません — 元の端末で一度プレイしてください。" },
    "cc.loginRate":         { en: "Too many attempts — please wait a while.", ja: "試行回数が多すぎます — しばらく待ってください。" },
    "cc.loginStorage":      { en: "Browser storage is unavailable — recovery cannot persist here.", ja: "ブラウザのストレージが使えません — この環境では復元を保持できません。" },
    "cc.loginFail":         { en: "Login failed — check your connection and try again.", ja: "ログインに失敗しました — 通信環境を確認して再試行してください。" },

    // ---- Level up ----
    "lvl.title":            { en: "Level Up!", ja: "レベルアップ！" },
    "lvl.remaining":        { en: "Remaining:", ja: "残り:" },
    "lvl.reroll":           { en: "Reroll — {c}G", ja: "リロール — {c}G" },
    "lvl.statup":           { en: "Increase bonus {s} by {p}%.", ja: "ボーナス{s}を{p}%強化。" },

    // ---- Tips modal ----
    "tips.title":           { en: "Tips & Knowledge", ja: "攻略Tips" },
    "tips.slots":           { en: "Equipment Slots", ja: "装備スロット" },
    "tipcat.Basics":        { en: "Basics", ja: "基礎" },
    "tipcat.Equipment":     { en: "Equipment", ja: "装備" },
    "tipcat.Combat":        { en: "Combat", ja: "戦闘" },
    "tipcat.Progression":   { en: "Progression", ja: "進行" },
    "tipcat.Systems":       { en: "Systems", ja: "システム" },

    // ---- Ability loadout ----
    "loadout.title":        { en: "Ability Loadout", ja: "アビリティ編成" },
    "loadout.hint":         { en: "{c} — slot up to {n} abilities", ja: "{c} — 最大{n}つまでセット可能" },
    "loadout.cancel":       { en: "Cancel", ja: "キャンセル" },
    "loadout.confirm":      { en: "Confirm", ja: "決定" },
    "loadout.presets":      { en: "Presets", ja: "プリセット" },
    "loadout.savePreset":   { en: "Save", ja: "保存" },

    // ---- Dungeon exploration ----
    "dgn.c.enter":          { en: "Enter", ja: "進む" },
    "dgn.c.ignore":         { en: "Ignore", ja: "無視" },

    "tr.errGold": { en: "Not enough gold (sending costs 1,000,000).", ja: "ゴールドが足りません(送信コスト: 1,000,000)" },
    "menu.cheat": { en: "Run Cheats", ja: "チートの実行" },
    "cheat.title": { en: "Cheats", ja: "チート" },
    "cheat.addCrystals": { en: "+100 Crystals", ja: "クリスタル+100" },
    "cheat.crystalDone": { en: "Added 100 crystals.", ja: "クリスタルを100追加しました" },
    "cheat.exportTitle": { en: "Export equipment (JSON)", ja: "装備エクスポート(JSON)" },
    "cheat.exportBtn": { en: "Generate export JSON", ja: "エクスポートJSON生成" },
    "cheat.importTitle": { en: "Import equipment (JSON)", ja: "装備インポート(JSON)" },
    "cheat.importBtn": { en: "Import", ja: "インポート" },
    "cheat.importDone": { en: "Imported {n} item(s).", ja: "{n}個のアイテムをインポートしました" },
    "cheat.importErr": { en: "No valid items found in the JSON.", ja: "JSONに有効なアイテムがありません" },
    "dgn.c.openChest":      { en: "Open the chest", ja: "宝箱を開ける" },
    "dgn.c.engage":         { en: "Engage", ja: "戦う" },
    "dgn.c.flee":           { en: "Flee", ja: "逃げる" },
    "dgn.c.offer":          { en: "Offer", ja: "捧げる" },
    "dgn.log.bossDoor":     { en: '<span class="Heirloom">You found the door to the boss room.</span>', ja: '<span class="Heirloom">ボスルームへの扉を見つけた。</span>' },
    "dgn.log.door":         { en: "You found a door.", ja: "扉を見つけた。" },
    "dgn.log.advance":      { en: "You moved to the next floor.", ja: "次のフロアへ進んだ。" },
    "dgn.log.roomChest":    { en: 'You moved to the next room and found a treasure chamber. There is a <i class="fa fa-toolbox"></i>Chest inside.', ja: '次のルームへ移動し、宝物庫を見つけた。中に<i class="fa fa-toolbox"></i>宝箱がある。' },
    "dgn.log.nextRoom":     { en: "You moved to the next room.", ja: "次のルームへ移動した。" },
    "dgn.log.roomClear":    { en: "The room is clear — a door opens.", ja: "ルームを制圧した。扉が開いた。" },
    "dgn.log.chestRoom":    { en: 'You found a treasure chamber. There is a <i class="fa fa-toolbox"></i>Chest inside.', ja: '宝物庫を見つけた。中に<i class="fa fa-toolbox"></i>宝箱がある。' },
    "dgn.log.encounter":    { en: "You encountered {name}.", ja: "{name}に遭遇した。" },
    "dgn.log.blessing":     { en: '<span class="Legendary">You found a Statue of Blessing. Do you want to offer <i class="fas fa-coins" style="color: #FFD700;"></i><span class="Common">{cost}</span> to gain blessings? (Blessing Lv.{blessing})</span>', ja: '<span class="Legendary">祝福の像を見つけた。<i class="fas fa-coins" style="color: #FFD700;"></i><span class="Common">{cost}</span>を捧げて祝福を得るか？（祝福Lv.{blessing}）</span>' },
    "dgn.log.noGold":       { en: "You don't have enough gold.", ja: "ゴールドが足りない。" },
    "dgn.log.curse":        { en: '<span class="Heirloom">You found a Cursed Totem. Do you want to offer <i class="fas fa-coins" style="color: #FFD700;"></i><span class="Common">{cost}</span>? This will strengthen the monsters but will also improve the loot quality. (Curse Lv.{curse})</span>', ja: '<span class="Heirloom">呪いのトーテムを見つけた。<i class="fas fa-coins" style="color: #FFD700;"></i><span class="Common">{cost}</span>を捧げるか？モンスターは強くなるが戦利品の質も上がる。（呪いLv.{curse}）</span>' },
    "dgn.log.mysterious":   { en: '<span class="Heirloom">You found a mysterious chamber. It seems like there is something sleeping inside.</span>', ja: '<span class="Heirloom">謎の部屋を見つけた。中で何かが眠っているようだ。</span>' },
    "dgn.log.guardian":     { en: "Floor Guardian {name} is blocking your way.", ja: "フロアガーディアン {name} が行く手を阻んでいる。" },
    "dgn.log.monarch":      { en: "Dungeon Monarch {name} has awoken.", ja: "ダンジョンモナーク {name} が目覚めた。" },
    "dgn.log.challenge":    { en: '<span class="Heirloom">A silent door stands where no door should be. Beyond it, something far stronger than a monarch stirs.</span>', ja: '<span class="Heirloom">扉のはずのない場所に、静かな扉が立っている。その先で、モナークより遥かに強い何かが蠢いている。</span>' },
    "dgn.log.challengeClear": { en: "The challenge is conquered! You skip ahead {n} battles' worth.", ja: "挑戦を制覇した！{n}戦分を突破した。" },
    "dgn.log.fleeOk":       { en: "You managed to flee.", ja: "うまく逃げ切れた。" },
    "dgn.log.fleeFail":     { en: "You failed to escape!", ja: "逃走に失敗した！" },
    "dgn.log.chestEmpty":   { en: "The chest is empty.", ja: "宝箱は空だった。" },
    "dgn.log.nothing1":     { en: "You explored and found nothing.", ja: "探索したが何もなかった。" },
    "dgn.log.nothing2":     { en: "You found an empty chest.", ja: "空の宝箱を見つけた。" },
    "dgn.log.nothing3":     { en: "You found a monster corpse.", ja: "モンスターの死体を見つけた。" },
    "dgn.log.nothing4":     { en: "You found a corpse.", ja: "死体を見つけた。" },
    "dgn.log.nothing5":     { en: "There is nothing in this area.", ja: "この辺りには何もない。" },
    "dgn.log.blessGain":    { en: "You gained {v}% bonus {s} from the blessing. (Blessing Lv.{a} > Blessing Lv.{b})", ja: "祝福によりボーナス{s}が{v}%上昇した。（祝福Lv.{a} > 祝福Lv.{b}）" },
    "dgn.log.curseGain":    { en: "The monsters in the dungeon became stronger and the loot quality improved. (Curse Lv.{a} > Curse Lv.{b})", ja: "ダンジョンのモンスターが強化され、戦利品の質が上がった。（呪いLv.{a} > 呪いLv.{b}）" },
    "dgn.log.curseReset":   { en: "You feel the curse lift... (Curse stage reset)", ja: "呪いが解けていく気がする…（呪い段階リセット）" },
    "dgn.log.warhorn":      { en: '<span class="Heirloom">A war drum echoes through the halls. Empower your enemies for greater rewards!</span><br><span class="Common">Current — HP +{hp}% / ATK +{atk}% / DEF +{def}% · Rewards +{r}%</span>', ja: '<span class="Heirloom">ホールに戦太鼓の音が響く。敵を強化して報酬を増やそう！</span><br><span class="Common">現在 — HP +{hp}% / ATK +{atk}% / DEF +{def}% · 報酬 +{r}%</span>' },
    "dgn.log.warhornGain":  { en: "{s} empowered to +{n}% — rewards now +{r}%.", ja: "{s}を+{n}%に強化——報酬は現在+{r}%。" },
    "dgn.curse.confirm":    { en: "Accept the curse? Monsters will grow stronger. (Cost: {cost})", ja: "呪いを受け入れますか？モンスターが強化されます。（費用: {cost}）" },
    "dgn.log.ignore":       { en: "You ignored it and decided to move on.", ja: "無視して先へ進んだ。" },
    "dgn.log.gold":         { en: 'You found <i class="fas fa-coins" style="color: #FFD700;"></i>{g}.', ja: '<i class="fas fa-coins" style="color: #FFD700;"></i>{g}を見つけた。' },
    "dgn.log.replayOn":     { en: "Floor Replay started: floor {floor}.", ja: "階層周回を開始した：{floor}階。" },
    "dgn.log.replayOff":    { en: "Floor Replay ended.", ja: "階層周回を終了した。" },
    "dgn.log.replayOffResume": { en: "Floor Replay ended. Returned to floor {floor}.", ja: "階層周回を終了した。{floor}階へ戻った。" },
    "dgn.log.fleeFrom":     { en: "You fled from {name}.", ja: "{name}から逃げた。" },
    "dgn.log.abilityNew":   { en: "New ability learned: <b>{name}</b> — {desc}", ja: "新しいアビリティを習得：<b>{name}</b> — {desc}" },
    "combat.fleeReady":     { en: "You can flee from battle now!", ja: "今なら戦闘から逃げられる！" },
    "combat.speed":         { en: "SPD", ja: "速度" },
    "cb.claim":             { en: "Claim", ja: "受け取る" },
    "cb.backToMenu":        { en: "Back to Menu", ja: "メニューに戻る" },
    "cb.flee":              { en: "Flee", ja: "逃げる" },
    "cb.gemKill":           { en: "EXECUTE — {c} crystals", ja: "クリスタル{c}個で即死" },
    "proc.poison":          { en: "POISON!", ja: "毒！" },
    "proc.moodyUp":         { en: "MOODY+", ja: "気分↑" },
    "proc.moodyDown":       { en: "MOODY-", ja: "気分↓" },
    "proc.decoy":           { en: "DECOY", ja: "おとり" },
    "proc.charge":          { en: "CHARGED!", ja: "チャージ！" },
    "proc.cleave":          { en: "CLEAVE!", ja: "薙ぎ払い！" },
    "proc.sanctuary":       { en: "SANCTUARY", ja: "聖域" },
    "proc.startDash":       { en: "DASH!", ja: "ダッシュ！" },
    "proc.bleed":           { en: "BLEED!", ja: "出血！" },
    "proc.recast":          { en: "RECAST!", ja: "再詠唱！" },
    "proc.trench":          { en: "TRENCH", ja: "塹壕" },
    "proc.entropy":         { en: "ENTROPY", ja: "崩壊" },
    "proc.revenge":         { en: "REVENGE!", ja: "リベンジ！" },
    "proc.worn":            { en: "WORN OUT", ja: "磨耗した" },
    "cb.proc.durabilityWorn": { en: "{name}'s durability protection wears out!", ja: "{name}の耐久加護が磨り減った！" },
    "cb.proc.poison":       { en: "{name} is poisoned!", ja: "{name}は毒に侵された！" },
    "cb.proc.recast":       { en: "{name}'s ability is instantly recast!", ja: "{name}のアビリティが即座に再詠唱できる！" },
    "cb.proc.entropy":      { en: "{name}'s very essence crumbles!", ja: "{name}の存在そのものが崩れ始める！" },
    "cb.proc.guardian":     { en: "{name} covers {target}!", ja: "{name}が{target}をかばった！" },
    "cb.proc.moodyUp":      { en: "Mood swings high — damage +{pct}%!", ja: "気分上々 — 与ダメージ+{pct}%！" },
    "cb.proc.moodyDown":    { en: "Mood swings low — damage -{pct}%...", ja: "気分低下 — 与ダメージ-{pct}%…" },
    "cb.proc.decoy":        { en: "{name} readies a decoy!", ja: "{name}はおとりの構えを取った！" },
    "cb.proc.decoyBlock":   { en: "The decoy takes the hit for {name}!", ja: "おとりが{name}への攻撃を受けた！" },
    "cb.proc.charge":       { en: "{name}'s charged strike lands!", ja: "{name}のチャージ攻撃が炸裂した！" },
    "cb.proc.sanctuary":    { en: "A sanctuary blossoms around {name}!", ja: "{name}の周囲に聖域が展開された！" },
    "cb.proc.startDash":    { en: "Start dash — attack speed +{pct}%!", ja: "スタートダッシュ — 攻撃速度+{pct}%！" },
    "cb.proc.gemKill":      { en: "{name} spends 100 crystals — {target} falls!", ja: "{name}はクリスタル100個を捧げた — {target}は滅した！" },
    "cb.proc.supRevenge":   { en: "{name}'s final spite deals {dmg} damage!", ja: "{name}の最期の一撃が{dmg}ダメージを与えた！" },
    "cb.revive":            { en: "Revive — {c} crystals", ja: "復活 — クリスタル{c}個" },
    "cb.crystalDrop":       { en: "{name} dropped {n} crystal(s)!", ja: "{name}がクリスタルを{n}個落とした！" },
    "cb.diffUnlocked":      { en: "New difficulty unlocked: {name}!", ja: "新しい難易度が解放された：{name}！" },
    "cb.dungeonClear":      { en: "You have cleared the dungeon!", ja: "ダンジョンを制覇した！" },
    "cb.ngPlus":            { en: "Cap boss down! NG+{n} — the dungeon extends to floor {floor}!", ja: "最奥ボス撃破！NG+{n} — ダンジョンが{floor}階まで拡張！" },

    // ---- Equipment / Inventory ----
    "eq.equip":             { en: "Equip", ja: "装備" },
    "eq.unequip":           { en: "Unequip", ja: "外す" },
    "eq.close":             { en: "Close", ja: "閉じる" },
    "eq.sell":              { en: "Sell", ja: "売却" },
    "eq.sellQ":             { en: "Sell <span class=\"{r}\">{item}</span>?", ja: "<span class=\"{r}\">{item}</span>を売却しますか？" },
    "eq.nothing":           { en: "Nothing equipped.", ja: "装備なし。" },
    "eq.empty":             { en: "There are no items available.", ja: "アイテムがありません。" },
    "eq.tier":              { en: "Tier", ja: "ティア" },
    "eq.gotItem":           { en: "You got <span class=\"{r}\">{item}</span>.<br>{panel}", ja: "<span class=\"{r}\">{item}</span>を手に入れた。<br>{panel}" },
    "eq.rename":            { en: "Rename", ja: "命名" },
    "eq.renamePh":          { en: "Item name (blank = default)", ja: "アイテム名（空欄=デフォルト）" },
    "eq.nameStyle":         { en: "Name style", ja: "名前装飾" },
    "eq.iconColor":         { en: "Icon color", ja: "アイコン色" },
    "eq.tag":               { en: "Tag", ja: "タグ" },
    "eq.tagPh":             { en: "Add tag (Enter)", ja: "タグを追加（Enter）" },
    "eq.tagMax":            { en: "Max 3 tags per item", ja: "タグは1アイテム3個まで" },
    "eq.autoSold":          { en: "Auto-salvaged <span class=\"{r}\">{item}</span> for {g}G", ja: "<span class=\"{r}\">{item}</span>を自動分解して{g}G獲得" },
    "eq.gift":              { en: "Gift — received from another player", ja: "ギフト — 他のプレイヤーから受け取った" },
    "eq.lock":              { en: "Lock", ja: "ロック" },
    "eq.unlock":            { en: "Unlock", ja: "解除" },
    "eq.locked":            { en: "Locked — cannot be sold or auto-salvaged", ja: "ロック中 — 売却・自動分解できません" },
    "eq.fused":             { en: "FUSED", ja: "合成済み" },
    "eq.fusedTip":          { en: "Fused — crystal enhance cap +5, cannot be fused again", ja: "合成済み — クリスタル強化上限+5・再合成不可" },
    "eq.slot":              { en: "Slot", ja: "部位" },
    "eq.slotTaken":         { en: "That slot is already equipped", ja: "その部位は既に装備しています" },
    "eq.proficient":        { en: "Proficient", ja: "適正" },
    "eq.improper":          { en: "Improper", ja: "不向き" },
    "inv.tagFilter":        { en: "Tag:", ja: "タグ:" },
    "inv.tagAll":           { en: "All", ja: "すべて" },
    "inv.rarityFilterAll":  { en: "Rarity: All", ja: "レア度: すべて" },
    "salvage.title":        { en: "Auto-salvage", ja: "自動分解" },
    "salvage.hint":         { en: "Items matching the rules are sold automatically on drop.", ja: "条件に合うアイテムは入手時に自動で売却されます。" },
    "salvage.rarity":       { en: "Sell up to rarity:", ja: "このレアリティ以下を売却：" },
    "salvage.keepLvl":      { en: "Keep if Lv ≥", ja: "Lv以上は残す" },
    "salvage.keepAff":      { en: "Keep if has affix:", ja: "以下のaffix持ちは残す：" },
    "salvage.sellAff":      { en: "Always sell if has affix:", ja: "以下のaffix持ちは必ず売却：" },
    "cb.speed":             { en: "Speed", ja: "速度" },
    "legacy.title":         { en: "Legacy", ja: "レガシー" },
    "legacy.hint":          { en: "Choose ONE item to carry into the next run. (Storage {n}/{max})", ja: "次のランに持ち越すアイテムを1つ選んでください。（保管庫 {n}/{max}）" },
    "legacy.send":          { en: "Send to Storage", ja: "保管庫へ送る" },
    "legacy.lose":          { en: "Lose All", ja: "すべて失う" },
    "stash.cancel":         { en: "Cancel", ja: "キャンセル" },
    "stash.stored":         { en: "You stored <span class=\"{r}\">{item}</span> in the warehouse.", ja: "<span class=\"{r}\">{item}</span>を倉庫に保管した。" },

    // ---- Warehouse ----
    "wh.info":              { en: "Warehouse {n}/{max}", ja: "倉庫 {n}/{max}" },
    "wh.expand":            { en: "Expand — {c}G", ja: "拡張 — {c}G" },
    "wh.maxed":             { en: "MAX", ja: "MAX" },
    "wh.expanded":          { en: "Warehouse expanded! Capacity: {max}", ja: "倉庫を拡張した！容量: {max}" },
    "wh.full":              { en: "Warehouse is full.", ja: "倉庫がいっぱいです。" },

    // ---- Stash point (every 5 floors; every loop during Floor Replay) ----
    "dgn.log.stashPoint":   { en: "You found a wayside cache. Send items to your warehouse, or take items back.", ja: "道端の物置を見つけた。アイテムを倉庫へ送るか、倉庫からアイテムを取り出せる。" },
    "dgn.log.stashPointRetrieve": { en: "You found a wayside cache. Take items back from your warehouse.", ja: "道端の物置を見つけた。倉庫からアイテムを取り出せる。" },
    "dgn.c.stash":          { en: "Open cache", ja: "物置を開ける" },
    "dgn.c.stashSend":      { en: "Send to Warehouse", ja: "倉庫へ送る" },
    "stash.locked":         { en: "You can only send items to the warehouse during Floor Replay.", ja: "倉庫への送付は階層周回中のみ可能です。" },
    "wh.section":           { en: "Warehouse ({n}/{max})", ja: "倉庫（{n}/{max}）" },
    "wh.retrieve":          { en: "Take", ja: "取り出す" },
    "wh.retrieved":         { en: "You retrieved <span class=\"{r}\">{item}</span> from the warehouse.", ja: "倉庫から<span class=\"{r}\">{item}</span>を取り出した。" },
    "wh.empty":             { en: "The warehouse is empty.", ja: "倉庫は空です。" },

    // ---- Blacksmith ----
    "dgn.log.blacksmith":   { en: "A burly blacksmith works a forge by the roadside. The ring of his hammer sounds like a promise.", ja: "道端で屈強な鍛冶屋が炉を打っている。金槌の音が約束を奏でる。" },
    "dgn.c.visit":          { en: "Visit the blacksmith", ja: "鍛冶屋を訪ねる" },
    "smith.title":          { en: "Blacksmith", ja: "鍛冶屋" },
    "smith.tabEnhance":      { en: "Enhance", ja: "強化" },
    "smith.tabFusion":       { en: "Fusion", ja: "合成" },
    "smith.tabReforge":      { en: "Reforge", ja: "打ち直し" },
    "smith.fusionHint":      { en: "Pick a base item, then exactly {n} same-kind same-rarity fodder items. One stat line and optionally one special/super affix transfer per fodder.", ja: "合成先を選び、同種類・同レアの素材をちょうど{n}個選んでください。素材1つにつきstat行1つと特殊/スーパーアフィックス1つを移植できます。" },
    "smith.fusionNeed":      { en: "Needs exactly {n} fodder", ja: "素材はちょうど{n}個必要" },
    "smith.fusionCost":      { en: "Cost", ja: "費用" },
    "smith.fusionExec":      { en: "Fuse", ja: "合成する" },
    "smith.fusionPickBase":  { en: "Pick a base item", ja: "合成先を選択" },
    "smith.fusionPickFodder":{ en: "Pick fodder", ja: "素材を選択" },
    "smith.fusionPickStat":  { en: "Pick 1 stat to transfer", ja: "移植するstatを1つ選択" },
    "smith.fusionPickAffix": { en: "Pick an affix (optional)", ja: "アフィックスを選択（任意）" },
    "smith.fusionFused":     { en: "Fused", ja: "合成済み" },
    "smith.fusionDone":      { en: "Fusion complete!", ja: "合成完了！" },
    "smith.reforgeHint":     { en: "Reforge into a different equipment type. All values, affixes, tier and enhancements are preserved.", ja: "別の種類の装備に打ち直します。値・アフィックス・tier・強化はすべて保持されます。" },
    "smith.reforgeExec":     { en: "Reforge", ja: "打ち直す" },
    "smith.reforgeNeedCat":  { en: "pick a type first", ja: "種類を選択してください" },
    "smith.goldShort":       { en: "not enough gold", ja: "gold不足" },
    "smith.reforgePickType": { en: "Pick the new type, then confirm with the bottom button", ja: "新しい種類を選び、下のボタンで確定してください" },
    "smith.reforgeSlotTaken": { en: "That slot is already occupied", ja: "そのスロットは装備済みです" },
    "smith.fusionBaseLabel": { en: "Base (kept)", ja: "合成先（残る）" },
    "smith.fusionFodderLabel": { en: "Fodder (destroyed)", ja: "素材（消滅）" },
    "smith.fusionResultT":  { en: "Result: T{a} → T{b} — base values rescale, transferred values unchanged", ja: "結果: T{a} → T{b} — 基礎値のみ再計算、移植分は不変" },
    "smith.reforgePreview": { en: "{a} → {b}", ja: "{a} → {b}" },
    "smith.noStat":          { en: "No stat picked", ja: "stat未選択" },
    "smith.crystals":       { en: "Crystals: {n}", ja: "クリスタル: {n}" },
    "smith.hint":           { en: "Pick an item: gold enhances stats (G), crystals boost random stat lines, or Ward it against death.", ja: "アイテムを選択：ゴールドで能力強化（G）、クリスタルでランダムな行を強化、または死亡防止ワード。" },
    "smith.enhanceTitle":   { en: "Enhance this item's stats with gold", ja: "ゴールドでこのアイテムの能力値を強化" },
    "smith.pickStats":      { en: "Choose up to 2 stats on this item to enhance with gold.", ja: "ゴールドで強化する能力をこのアイテムから2つまで選んでください。" },
    "smith.pickFirst":      { en: "Select stats first", ja: "先に能力を選択" },
    "smith.noStats":        { en: "This item has no enhanceable stats.", ja: "このアイテムに強化可能な能力がありません。" },
    "smith.enhanceStatus":  { en: "Gold enhance level: {t}/{max}", ja: "ゴールド強化レベル: {t}/{max}" },
    "smith.enhMax":         { en: "MAX", ja: "MAX" },
    "smith.rankUp":         { en: "Enhance — {n} crystals (boosts up to {picks} random stat lines by +{pct}%, special/super affixes excluded, cost +{step} per use, max {max} per item)", ja: "クリスタル強化 — クリスタル{n}個（ランダム最大{picks}行の値を+{pct}%強化、特殊・スーパーは対象外、使用毎に+{step}個、1アイテム最大{max}回）" },
    "smith.wardItem":       { en: "Ward — {n} crystals (this item survives death and returns next run)", ja: "ワード — クリスタル{n}個（この装備は死亡時に失われず次のランで返還）" },
    "smith.wardedTag":      { en: "Warded", ja: "ワード済" },
    "smith.equipped":       { en: "Equipped", ja: "装備中" },
    "smith.items":          { en: "Equipment", ja: "装備" },
    "smith.noItems":        { en: "No equipment.", ja: "装備がありません。" },
    "smith.close":          { en: "Leave", ja: "立ち去る" },

    // ---- Combat log ----
    "cb.secondWind":        { en: "{name} refuses to fall! (Second Wind)", ja: "{name}は倒れない！（Second Wind）" },
    "cb.trueInvuln":        { en: "{name} becomes untouchable for {s}s!", ja: "{name}が{s}秒間無敵になった！" },
    "cb.died":              { en: "You died!", ja: "あなたは死亡した！" },
    "cb.sup.died":          { en: "{name} is down!", ja: "{name}は倒れた！" },
    "cb.sup.cast":          { en: "{name} uses {ab}!", ja: "{name}が{ab}を発動！" },
    "cb.explode":           { en: "{name} explodes! You take {dmg} damage.", ja: "{name}が爆発した！{dmg}のダメージを受けた。" },
    "cb.enemyDied":         { en: "{name} died! ({time})", ja: "{name}を倒した！（{time}）" },
    "cb.earnedExp":         { en: "You earned {exp} exp.", ja: "{exp} EXPを獲得した。" },
    "cb.droppedGold":       { en: "{name} dropped {icon}{g} gold.", ja: "{name}が{icon}{g}ゴールドを落とした。" },
    "cb.drainKill":         { en: "{name} drains {hp} HP from the kill!", ja: "{name}がキルから{hp}HPを吸収した！" },
    "cb.dealt":             { en: "{name} dealt {dmg} to {target}.", ja: "{name}が{target}に{dmg}を与えた。" },
    "cb.afterimages":       { en: "{name}'s afterimages strike {n} more time{s}!", ja: "{name}の残像がさらに{n}回攻撃した！" },
    "cb.fragments":         { en: "{name}'s attack bursts into {n} fragment{s}!", ja: "{name}の攻撃が{n}つの破片に分裂した！" },
    "cb.flourish":          { en: "{name} flourishes — {target} is struck twice!", ja: "{name}の華麗な連撃が{target}に炸裂した！" },
    "cb.echo":              { en: "Echo — {name} strikes again!", ja: "{name}の攻撃がエコーした！" },
    "cb.petrifiedNoAtk":    { en: "{name} is petrified solid and cannot attack!", ja: "{name}は石化して攻撃できない！" },
    "cb.attackMisses":      { en: "{name}'s attack misses {target}!", ja: "{name}の攻撃は{target}を外れた！" },
    "cb.piercesGuard":      { en: "{name}'s attack pierces {target}'s guard!", ja: "{name}の攻撃は{target}の防御を貫いた！" },
    "cb.passesThrough":     { en: "{name}'s attack passes through {target}!", ja: "{name}の攻撃は{target}を通り抜けた！" },
    "cb.reflects":          { en: "{name} reflects {dmg} damage!", ja: "{name}が{dmg}のダメージを反射した！" },
    "cb.dealtShield":       { en: "{name} dealt {dmg} to {target}.{abs}", ja: "{name}が{target}に{dmg}を与えた。{abs}" },
    "cb.shieldAbsorbed":    { en: " (Shield absorbed {abs})", ja: "（シールドが{abs}を吸収）" },
    "cb.levelUp":           { en: "You leveled up! (Lv.{from} > Lv.{to})", ja: "レベルアップした！（Lv.{from} > Lv.{to}）" },
    "cb.itemDropped":       { en: "{name} dropped <span class=\"{r}\">{item}</span>.<br>{panel}", ja: "{name}が<span class=\"{r}\">{item}</span>を落とした。<br>{panel}" },
    "cb.dmgNormal":         { en: "damage", ja: "ダメージ" },
    "cb.dmgCrit":           { en: "crit damage", ja: "クリティカルダメージ" },
    "cb.dmgTypeLabel":      { en: "{dmg} {type}", ja: "{dmg}{type}" },

    // ---- Combat log: abilities ----
    "cb.ab.petrified4s":    { en: "{name} is petrified solid! (Cannot attack for 4s, takes +25% damage)", ja: "{name}は完全に石化した！（4秒間攻撃不可、被ダメ+25%）" },
    "cb.ab.unleashed":      { en: "{name} unleashed an ability, dealing {dmg} damage to {target}.", ja: "{name}がアビリティを放ち、{target}に{dmg}のダメージを与えた。" },
    "cb.ab.recovers":       { en: "{name} recovers {hp} HP!", ja: "{name}は{hp}HPを回復した！" },
    "cb.ab.timeSlows":      { en: "{name}'s time slows! (ATK.SPD -50% for 6s)", ja: "{name}の時間が遅くなった！（6秒間ATK.SPD-50%）" },
    "cb.ab.shieldWall":     { en: "{name} raises a shield wall! (Shield: {s}, -25% damage taken for 8s)", ja: "{name}がシールドの壁を展開した！（シールド:{s}、8秒間被ダメージ-25%）" },
    "cb.ab.warcry":         { en: "{name} lets out a war cry! (+35% damage for 12s)", ja: "{name}が戦意を高らかに上げた！（12秒間ダメージ+35%）" },
    "cb.ab.pickTarget":     { en: "Choose a target — click a party member. (Esc / right-click to cancel)", ja: "対象を選択 — パーティメンバーをクリック（Esc / 右クリックでキャンセル）" },
    "cb.ab.oath":           { en: "{name} swears an undying oath! (Regen 3% max HP/s for 10s)", ja: "{name}が不死の誓いを立てた！（10秒間最大HPの3%/秒回復）" },
    "cb.ab.executes":       { en: "{name} executes {target}!", ja: "{name}が{target}を処刑した！" },
    "cb.ab.petrifying":     { en: "{name} is petrifying... ({n}/5 stacks)", ja: "{name}が石化しつつある…（{n}/5スタック）" },
    "cb.ab.flames":         { en: "{name} is engulfed in flames!", ja: "{name}が炎に包まれた！" },
    "cb.ab.movementsSlow":  { en: "{name}'s movements slow down!", ja: "{name}の動きが鈍くなった！" },
    "cb.ab.frozenStasis":   { en: "{name} is frozen in stasis!", ja: "{name}がスタシスに凍りついた！" },
    "cb.ab.manaShield":     { en: "{name} surrounds themself in mana! (Shield: {s})", ja: "{name}がマナに包まれた！（シールド:{s}）" },
    "cb.ab.fanKnives":      { en: "{name} fans a volley of knives! (+30% ATK.SPD for 6s)", ja: "{name}がナイフの一斉攻撃を放った！（6秒間ATK.SPD+30%）" },
    "cb.ab.envenomed":      { en: "{name} is envenomed!", ja: "{name}が毒に侵された！" },
    "cb.ab.godspeed":       { en: "{name} shifts into godspeed! (+100% ATK.SPD for 10s)", ja: "{name}が神速にシフトした！（10秒間ATK.SPD+100%）" },
    "cb.ab.deadlyStance":   { en: "{name} enters a deadly stance! (+30% crit rate for 8s)", ja: "{name}が致命的な構えに入った！（8秒間クリティカル率+30%）" },
    "cb.ab.surges":         { en: "{name} surges forward! (+40% ATK.SPD for 5s)", ja: "{name}が前方に突進した！（5秒間ATK.SPD+40%）" },
    "cb.ab.afterimageSplit":{ en: "{name} splits into afterimages! (30% double strike for 8s)", ja: "{name}が残像に分裂した！（8秒間30%の確率で二重攻撃）" },
    "cb.ab.impaled":        { en: "{name} is impaled from above!", ja: "{name}が上空から串刺しにされた！" },
    "cb.ab.dragonRoar":     { en: "{name} reels from the dragon's roar! (ATK -40% for 5s)", ja: "{name}がドラゴンの咆哮にひるんだ！（5秒間ATK-40%）" },
    "cb.ab.judgment":       { en: "{name} calls down judgment! (Reflect 200%, but takes +30% damage for 8s)", ja: "{name}がジャッジメントを呼び降ろした！（8秒間反射200%、ただし被ダメ+30%）" },
    "cb.ab.thornsNova":     { en: "{name} blooms with thorns! (Reflected damage +50% burst for 10s)", ja: "{name}が茨の花を咲かせた！（10秒間反射ダメージ+50%バースト）" },
    "cb.ab.aegisOath":      { en: "{name} swears the aegis oath! (Shield: {s}, reflect 50% for 10s)", ja: "{name}がイージスの誓いを立てた！（シールド:{s}、10秒間反射50%）" },
    "cb.ab.aegisEmpowered": { en: "{name}'s judgement is empowered by the aegis!", ja: "{name}のジャッジメントがイージスに強化された！" },
    "cb.ab.sanctuary":      { en: "{name} calls down sanctuary! (Heal 30%, Shield 20%, reflect 40% for 12s)", ja: "{name}がサンクチュアリを呼び降ろした！（12秒間回復30%、シールド20%、反射40%）" },

    // ---- Character creation (stat allocation) ----
    "cc.alloc":             { en: "Allocate Stats", ja: "ステータス配分" },
    "cc.statPoints":        { en: "Stat Points: {p}", ja: "ステータスポイント: {p}" },
    "common.reset":         { en: "Reset", ja: "リセット" },
    "common.back":          { en: "Back", ja: "戻る" },
    "cc.class":             { en: "Class", ja: "クラス" },
    "cc.passive":           { en: "Passive", ja: "パッシブ" },
    "cc.difficulty":        { en: "Difficulty", ja: "難易度" },
    "cc.legacy":            { en: "Legacy Storage ({n}/{max})", ja: "レガシー保管庫（{n}/{max}）" },
    "cc.legacyHint":        { en: "Select up to {n} items to start equipped.", ja: "開始時に装備するアイテムを最大{n}個選んでください。" },
    "cc.optNormal":         { en: "Normal", ja: "ノーマル" },
    "cc.optHard":           { en: "Hard", ja: "ハード" },
    "cc.optInferno":        { en: "Inferno", ja: "インフェルノ" },
    "cc.classdesc.warrior": { en: "Frontline fighter. High HP/ATK/DEF.", ja: "前衛の戦士。高いHP/ATK/DEF。" },
    "cc.classdesc.mage":    { en: "Glass cannon. High ATK and crit damage.", ja: "ガラスキャノン。高いATKとクリティカルダメージ。" },
    "cc.classdesc.rogue":   { en: "Speed star. High ATK.SPD and crit rate.", ja: "スピードスター。高いATK.SPDとクリティカル率。" },
    "cc.classdesc.lancer":  { en: "Reach fighter. High ATK.SPD, solid ATK/DEF.", ja: "リーチファイター。高いATK.SPDと安定したATK/DEF。" },
    "cc.classdesc.paladin": { en: "Holy defender. Reflects damage, shields and heals.", ja: "聖なる防御者。ダメージ反射・シールド・回復。" },
    "cc.diffdesc.normal":   { en: "Floors {range}. The baseline difficulty.", ja: "フロア{range}。基準となる難易度。" },
    "cc.diffdesc.hard":     { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.terror":   { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.abyss":    { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.inferno":  { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.eclipse":  { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.oblivion": { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.genesis":  { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.apocalypse": { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。" },
    "cc.diffdesc.omega":    { en: "Floors {range}. Enemies: +{hp}% HP, +{spd}% ATK.SPD, +{atk}% ATK, +{def}% DEF. Final difficulty. Clearing it unlocks NG+ cycles.", ja: "フロア{range}。敵: HP+{hp}%、ATK.SPD+{spd}%、ATK+{atk}%、DEF+{def}%。最終難易度。制覇するとNG+周回が解放される。" },

    // ---- Supporter selection ----
    "cc.supporter":         { en: "Supporter", ja: "サポーター" },
    "sup.none":             { en: "None", ja: "なし" },
    "sup.guardian":         { en: "Guardian", ja: "ガーディアン" },
    "sup.cleric":           { en: "Cleric", ja: "クレリック" },
    "sup.hate":             { en: "HT", ja: "HT" },
    "cc.supdesc.none":      { en: "Fight alone without a supporter.", ja: "サポーターを連れずに単独で挑む。" },
    "cc.supdesc.guardian":  { en: "A shield-bearer who draws enemy attacks and naturally takes 20% less damage. Provoke / Bulwark / Shield Slam.", ja: "敵の攻撃を引き受ける盾役。常時ダメージ20%軽減。挑発/鉄壁/シールドスラム。" },
    "cc.supdesc.cleric":    { en: "A healer who supports from the backline and restores 1% of the hero's HP each second in battle. Heal / Blessing / Smite.", ja: "後衛から回復と支援を行う僧侶。戦闘中は主人公を毎秒最大HPの1%ずつ回復する。ヒール/祝福/スマイト。" },

    // Supporter ability names (tooltips + combat log)
    "sup.ab.s_provoke":     { en: "Provoke", ja: "挑発" },
    "sup.ab.s_bulwark":     { en: "Bulwark", ja: "鉄壁" },
    "sup.ab.s_slam":        { en: "Shield Slam", ja: "シールドスラム" },
    "sup.ab.s_heal":        { en: "Heal", ja: "ヒール" },
    "sup.ab.s_blessing":    { en: "Blessing", ja: "祝福" },
    "sup.ab.s_smite":       { en: "Smite", ja: "スマイト" },

    // Supporter ability descriptions (tooltip)
    "sup.abdesc.s_provoke":  { en: "Draw all enemy attacks to this ally for {sec}s.", ja: "{sec}秒間、敵の攻撃を全て自身に引き付ける。" },
    "sup.abdesc.s_bulwark":  { en: "Take {pct}% less damage for {sec}s.", ja: "{sec}秒間、受けるダメージを{pct}%軽減する。" },
    "sup.abdesc.s_slam":     { en: "Deal {pct}% ATK damage to the enemy.", ja: "敵にATKの{pct}%ダメージを与える。" },
    "sup.abdesc.s_heal":     { en: "Heal the hero for {pct}% of max HP.", ja: "主人公のHPを最大値の{pct}%回復する。" },
    "sup.abdesc.s_blessing": { en: "The hero deals +{pct}% damage for {sec}s.", ja: "{sec}秒間、主人公の与ダメージを+{pct}%する。" },
    "sup.abdesc.s_smite":    { en: "Deal {pct}% ATK damage to the enemy.", ja: "敵にATKの{pct}%ダメージを与える。" },
    "sup.hate.desc":         { en: "Share of enemy attacks drawn by this ally", ja: "敵の攻撃を引き受ける割合" },
    "sup.hateP.desc":        { en: "Share of enemy attacks drawn by you", ja: "敵の攻撃を引き受ける割合(あなた)" },
    "sup.down":              { en: "DOWN", ja: "戦闘不能" },
};

// Passive skill descriptions (character creation)
const SKILL_DESC_KEYS = {
    "Remnant Razor":   "cc.skill.remnantRazor",
    "Titan's Will":    "cc.skill.titansWill",
    "Devastator":      "cc.skill.devastator",
    "Rampager":        "cc.skill.rampager",
    "Blade Dance":     "cc.skill.bladeDance",
    "Paladin's Heart": "cc.skill.paladinsHeart",
    "Aegis Thorns":    "cc.skill.aegisThorns",
    "Blood Tithe":     "cc.skill.bloodTithe",
    "Second Wind":     "cc.skill.secondWind",
    "Adrenaline":      "cc.skill.adrenaline",
    "Executioner":     "cc.skill.executioner",
    "Glass Cannon":    "cc.skill.glassCannon",
    "Iron Will":       "cc.skill.ironWill",
    "Momentum":        "cc.skill.momentum",
    "Leech Lord":      "cc.skill.leechLord",
};
const SKILL_DESC_EN = {
    "Remnant Razor":   "Deal +{dmg}% damage. Attacks also deal extra {curHp}% of enemies' current health on hit.",
    "Titan's Will":    "Attacks deal extra {hpMax}% of your maximum health on hit.",
    "Devastator":      "Deal {dmg}% more damage but you lose {spd}% base attack speed.",
    "Rampager":        "Increase attack by {atk} after each hit. Stack resets after battle.",
    "Blade Dance":     "Gain +{spd}% ATK.SPD after each hit (beyond the cap). Ability hits count too. Resets after battle.",
    "Paladin's Heart": "You receive {red}% less damage permanently.",
    "Aegis Thorns":    "Enemies receive {ref}% of the damage they dealt.",
    "Blood Tithe":     "Each attack costs {cost}% of your max HP. Taking damage heals {heal}% of your max HP.",
    "Second Wind":     "Once per battle, survive a lethal blow at 1 HP and gain {sec}s invulnerability.",
    "Adrenaline":      "Below {thresh}% HP: +{spd}% ATK.SPD and +{dmg}% damage. Once per battle, gain {inv}s invulnerability.",
    "Executioner":     "Enemies below {thresh}% HP take +{dmg}% damage.",
    "Glass Cannon":    "+{dmg}% damage dealt but -{hp}% max HP.",
    "Iron Will":       "Below {thresh}% HP: take {red}% less damage. Hidden: DEF level-up bonus +{defAdd}%.",
    "Momentum":        "Each attack without taking damage grants +{dmg}% damage (max +{maxDmg}%). Resets when hit.",
    "Leech Lord":      "Attacks heal {heal}% of your max HP and deal +{dmg}% damage.",
};
for (const [name, key] of Object.entries(SKILL_DESC_KEYS)) {
    STRINGS[key] = { en: SKILL_DESC_EN[name], ja: "" };
}
// Japanese passive descriptions
const SKILL_DESC_JA = {
    "cc.skill.remnantRazor": "与ダメージ+{dmg}%。攻撃命中時、敵の現在HPの{curHp}%を追加ダメージ。",
    "cc.skill.titansWill": "攻撃命中時、自分の最大HPの{hpMax}%を追加ダメージ。",
    "cc.skill.devastator": "ダメージ+{dmg}%だが、基本攻撃速度-{spd}%。",
    "cc.skill.rampager": "攻撃のたびにATK+{atk}。戦闘終了でリセット。",
    "cc.skill.bladeDance": "攻撃・アビリティの命中ごとにATK.SPD+{spd}%（上限突破）。戦闘終了でリセット。",
    "cc.skill.paladinsHeart": "被ダメージを常時{red}%軽減。",
    "cc.skill.aegisThorns": "敵が与えたダメージの{ref}%を反射。",
    "cc.skill.bloodTithe": "攻撃ごとに最大HPの{cost}%を消費。被ダメ時に最大HPの{heal}%回復。",
    "cc.skill.secondWind": "1戦闘に1度、致命傷をHP1で耐え、{sec}秒間無敵になる。",
    "cc.skill.adrenaline": "HP{thresh}%以下: ATK.SPD+{spd}%、ダメージ+{dmg}%。1戦闘に1度、{inv}秒間無敵になる。",
    "cc.skill.executioner": "HP{thresh}%以下の敵に与えるダメージ+{dmg}%。",
    "cc.skill.glassCannon": "与ダメージ+{dmg}%だが最大HP-{hp}%。",
    "cc.skill.ironWill": "HP{thresh}%以下: 被ダメージ{red}%軽減。隠し効果：レベルアップのDEF上昇量+{defAdd}%。",
    "cc.skill.momentum": "被弾せず攻撃するたびにダメージ+{dmg}%（最大+{maxDmg}%）。被弾でリセット。",
    "cc.skill.leechLord": "攻撃命中時に最大HPの{heal}%回復、与ダメージ+{dmg}%。",
};
for (const [key, ja] of Object.entries(SKILL_DESC_JA)) {
    STRINGS[key].ja = ja;
}
// Skill descriptions built from the live balance.js values (BAL.skills/invuln/levelUp)
const skillDescText = (name) => {
    const key = SKILL_DESC_KEYS[name];
    if (!key) return (SKILL_DESC_EN[name] || "");
    const _sk = ((typeof BAL !== "undefined" && BAL.skills) || {});
    const _iv = ((typeof BAL !== "undefined" && BAL.invuln) || {});
    const _lu = ((typeof BAL !== "undefined" && BAL.levelUp) || {});
    const s = (k) => _sk[k] || {};
    let P = {};
    switch (name) {
        case "Remnant Razor":   P = { dmg: s("remnantRazor").dmg ?? 20, curHp: s("remnantRazor").curHp ?? 2 }; break;
        case "Titan's Will":    P = { hpMax: s("titansWill").hpMax ?? 6 }; break;
        case "Devastator":      P = { dmg: s("devastator").dmg ?? 40, spd: s("devastator").spd ?? 30 }; break;
        case "Rampager":        P = { atk: s("rampager").atk ?? 5 }; break;
        case "Blade Dance":     P = { spd: s("bladeDance").spd ?? 5 }; break;
        case "Paladin's Heart": P = { red: s("paladinsHeart").red ?? 25 }; break;
        case "Aegis Thorns":    P = { ref: s("aegisThorns").ref ?? 20 }; break;
        case "Blood Tithe":     P = { cost: s("bloodTithe").cost ?? 2, heal: s("bloodTithe").heal ?? 6 }; break;
        case "Second Wind":     P = { sec: _iv.secondWindSec ?? 8 }; break;
        case "Adrenaline":      P = { thresh: s("adrenaline").thresh ?? 30, spd: s("adrenaline").spd ?? 40, dmg: s("adrenaline").dmg ?? 20, inv: _iv.adrenalineSec ?? 6 }; break;
        case "Executioner":     P = { thresh: s("executioner").thresh ?? 66, dmg: s("executioner").dmg ?? 33 }; break;
        case "Glass Cannon":    P = { dmg: s("glassCannon").dmg ?? 35, hp: s("glassCannon").hp ?? 25 }; break;
        case "Iron Will":       P = { thresh: s("ironWill").thresh ?? 80, red: s("ironWill").red ?? 30, defAdd: (_lu.defIronWill ?? 10) - ((_lu.picks || {}).def ?? 8) }; break;
        case "Momentum":        P = { dmg: s("momentum").dmg ?? 3, maxDmg: (s("momentum").dmg ?? 3) * (s("momentum").max ?? 20) }; break;
        case "Leech Lord":      P = { heal: s("leechLord").heal ?? 5, dmg: s("leechLord").dmg ?? 5 }; break;
    }
    return tParams(key, P);
};

const t = (key) => {
    const s = STRINGS[key];
    if (!s) return key;
    return s[LANG] || s.en;
};
const tParams = (key, params) => {
    let s = t(key);
    for (const k in params) s = s.replace(`{${k}}`, params[k]);
    return s;
};

// Difficulty description built from the live DIFFICULTY_TIERS row (which
// already carries balance.js diffTiers overrides). Reads at call time so
// i18n.js can load before enemy.js.
const diffDescText = (key) => {
    const d = (typeof DIFFICULTY_MODES !== "undefined" && DIFFICULTY_MODES[key]) || null;
    const tier = (typeof DIFFICULTY_TIERS !== "undefined") ? DIFFICULTY_TIERS.findIndex(x => x.key === key) : -1;
    const lo = tier >= 0 ? tier * 10 + 1 : 1;
    const hi = lo + 9;
    const pct = (v) => Math.round(((d && d[v]) || 1) * 100 - 100);
    return tParams(`cc.diffdesc.${key}`, { range: `${lo}-${hi}`, hp: pct("hp"), spd: pct("atkSpd"), atk: pct("atk"), def: pct("def") });
};

// ---- Item display localization (rarity + category names) ----
const RARITY_JA = { Common: "コモン", Uncommon: "アンコモン", Rare: "レア", Epic: "エピック", Legendary: "レジェンダリー", Heirloom: "ヒアローム", All: "すべて" };
const CAT_JA = {
    Sword: "ソード", Axe: "アクス", Hammer: "ハンマー", Dagger: "ダガー", Flail: "フレイル", Scythe: "サイズ",
    Staff: "スタッフ", Spear: "スピア", Mace: "メイス",
    Plate: "プレート", Chain: "チェイン", Leather: "レザー", Tower: "タワー", Kite: "カイト", Buckler: "バックラー",
    "Great Helm": "グレートヘルム", "Horned Helm": "ホーンヘルム",
    Greaves: "グリーブス", Boots: "ブーツ", Sabatons: "サバトン",
    Gauntlets: "ガントレット", Gloves: "グローブ", Claws: "クロウ",
    Amulet: "アミュレット", Ring: "リング", Talisman: "タリスマン",
    "Mana Stone": "マナストーン", "Void Stone": "ヴォイドストーン", "Ember Stone": "エンバーストーン",
    Weapon: "武器", Armor: "防具", Shield: "盾", Helmet: "兜",
};
// Equipment slot labels shown in the item detail panel
const SLOT_LABEL = {
    Weapon:     { en: "Weapon",     ja: "武器" },
    Armor:      { en: "Chest",      ja: "胸当て" },
    Shield:     { en: "Shield",     ja: "盾" },
    Helmet:     { en: "Helmet",     ja: "兜" },
    Legs:       { en: "Legs",       ja: "脚" },
    Hands:      { en: "Hands",      ja: "手袋" },
    Charm:      { en: "Accessory",  ja: "装飾品" },
    MagicStone: { en: "Magic Stone", ja: "魔石" },
};
const slotLabel = (type) => {
    const s = SLOT_LABEL[type];
    return s ? (LANG === "ja" ? s.ja : s.en) : type;
};
const rarityLabel = (r) => (LANG === "ja" && RARITY_JA[r]) ? RARITY_JA[r] : r;
const catLabel = (c) => (LANG === "ja" && CAT_JA[c]) ? CAT_JA[c] : c;
const ITEM_COLOR_COUNT = 12;
const itemName = (item) => {
    if (item.customName) {
        if (item.nameColor != null) return `<span class="itm-nc${item.nameColor}">${item.customName}</span>`;
        return item.customName;
    }
    return `${rarityLabel(item.rarity)} ${catLabel(item.category)}`;
};
const tierLabel = () => (LANG === "ja") ? "ティア" : "Tier";

// Update static DOM labels (elements tagged with data-i18n or known ids)
const applyStaticI18n = () => {
    document.body.dataset.lang = LANG;
    document.documentElement.lang = LANG;
    document.querySelectorAll("[data-i18n]").forEach(el => {
        el.textContent = t(el.dataset.i18n);
    });
    // Title prompt differs by input modality: touch devices tap, others click
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    document.querySelectorAll('[data-i18n="title.tap"]').forEach(el => {
        el.textContent = coarse ? t("title.tap") : t("title.click");
    });
    document.querySelectorAll("[data-i18n-title]").forEach(el => {
        el.title = t(el.dataset.i18nTitle);
        el.setAttribute("aria-label", el.title);
    });
    const statsTitle = document.querySelector("#stats-title");
    if (statsTitle) statsTitle.textContent = t("stats.title");
    const bonusBox = document.querySelector("#bonus-stats h4");
    if (bonusBox) bonusBox.textContent = t("bonus.title");
    // Rarity dropdown labels localized
    document.querySelectorAll("select option").forEach(el => {
        const v = el.value;
        if (RARITY_JA[v]) el.textContent = rarityLabel(v);
    });
    // Dungeon header controls reflect current pause state
    if (typeof dungeon !== "undefined" && dungeonActivity) {
        dungeonActivity.textContent = dungeon.status.paused ? t("dgn.explore") : t("dgn.pause");
        if (typeof updateSettingsButton === "function") updateSettingsButton();
        if (typeof loadDungeonProgress === "function") loadDungeonProgress();
        if (typeof dungeonAction !== "undefined" && dungeonAction) {
            dungeonAction.textContent = dungeon.status.paused ? t("dgn.resting") : t("dgn.exploring");
        }
        if (typeof updateAutoLabel === "function") updateAutoLabel();
    }
};
