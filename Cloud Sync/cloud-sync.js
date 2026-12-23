/* ==================================================
   MUSIC SESSION HUB
   GOOGLE LOGIN & CLOUD SYNCHRONIZATION

   - Premium-exclusive Daily Check-In
   - Seven consecutive days
   - Missing a day resets progression
   - Midnight WIB reset
   - Account-owned cosmetics and equipped selections
   - Account-owned best scores
   ================================================== */

(() => {
    "use strict";

    const SDK = "https://www.gstatic.com/firebasejs/11.10.0/";

    const DAY_MS = 86400000;
    const WIB_OFFSET = 7 * 3600000;
    const TOTAL_DAYS = 7;

    const dayNumber = () =>
        Math.floor((Date.now() + WIB_OFFSET) / DAY_MS);

    const isPremium = () =>
        window.MUSIC_SESSION_PLAN?.SPOTIFY_PREMIUM === true;

    /* ==================================================
       COSMETIC CATALOG
       ================================================== */

    const groups = {

        "flappy-bird": {
            bird: 20,
            pipe: 30,
            background: 10
        },

        "flappy-dunk": {

            ball: (
                "classic baseball beach black-gold bowling " +
                "brain diamond disc eight-ball eyeball fire " +
                "galaxy holiday lifebuoy lime midnight moon " +
                "ocean pizza planet poker rainbow rose scarlet " +
                "smile snow soccer spiral sunshine tennis tiger " +
                "violet volleyball watermelon yin-yang"
            ).split(" "),

            hoop: (
                "classic cheese copper galaxy ice lime midnight " +
                "neon ocean orange rainbow rose smile snow " +
                "sunshine violet"
            ).split(" "),

            background: (
                "sky candy dawn desert forest ice mint night " +
                "ocean space storm sunset"
            ).split(" ")
        },

        "doodle-jump": {
            character: 7,
            background: 9
        },

        "no-spike-touch": {
            caveBird: 20
        },

        "stack-up": {
            block: 22
        },

        "circle-jump": {
            ring: 30,
            background: 12
        },

        "circle-pass": {
            character: 25,
            gate: 20,
            background: 10
        }
    };

    const groupIds = (game, kind) => {

        const group = groups[game]?.[kind];

        return typeof group === "number"
            ? Array.from({ length: group }, (_, i) => i)
            : group || [];
    };

    const token = (game, kind, id) =>
        [game, kind, id].join(":");

    const allowed = new Set(
        Object.entries(groups).flatMap(([game, kinds]) =>
            Object.keys(kinds).flatMap(kind =>
                groupIds(game, kind)
                    .slice(1)
                    .map(id => token(game, kind, id))
            )
        )
    );

    /* ==================================================
       ACCOUNT-OWNED EQUIPPED COSMETICS
       One token per game/category, independent of unlock ownership.
       Confirmed choices and unsent explicit choices have UID-scoped
       local backups. Never import a legacy choice over a cloud choice.
       ================================================== */

    const equipmentSlots = Object.fromEntries(
        Object.entries(groups).flatMap(([game, kinds]) =>
            Object.keys(kinds).map(kind => [
                game + ":" + kind,
                { game, kind, ids: groupIds(game, kind) }
            ])
        )
    );

    function validEquipmentMap(value) {
        const next = {};
        for (const [slot, info] of Object.entries(equipmentSlots)) {
            const item = value?.[slot];
            if (info.ids.some(id => token(info.game, info.kind, id) === item)) {
                next[slot] = item;
            }
        }
        return next;
    }

    let equipped = {};
    let pendingEquipment = {};
    let legacyEquipment = {};
    let equipmentOnline = false;
    let equipmentReceived = false;
    let equipmentWriting = false;
    let equipmentSnapshotRevision = 0;

    function equipmentStorageKey(uid) {
        return "msh.equipped.v1." + uid;
    }

    function resetEquipment(uid) {
        const cache = uid ? localJSON(equipmentStorageKey(uid)) : null;
        equipped = validEquipmentMap(cache?.confirmed);
        pendingEquipment = validEquipmentMap(cache?.pending);
        legacyEquipment = {};
        equipmentOnline = false;
        equipmentReceived = false;
        equipmentWriting = false;
        equipmentSnapshotRevision = 0;
    }

    function persistEquipment() {
        if (!user || auth?.currentUser?.uid !== user.uid) return;
        try {
            localStorage.setItem(equipmentStorageKey(user.uid), JSON.stringify({
                confirmed: equipped,
                pending: pendingEquipment
            }));
        } catch (_) {
            // Cloud synchronization continues if browser storage is unavailable.
        }
    }

    function equipmentId(slot, item) {
        const info = equipmentSlots[slot];
        return info?.ids.find(id => token(info.game, info.kind, id) === item);
    }

    function selectedSkin(game, kind, legacyId) {
        const slot = game + ":" + kind;
        const ids = groupIds(game, kind);
        if (!ids.length) return undefined;
        if (!user || !ready) return ids[0];
        const saved = pendingEquipment[slot] ?? equipped[slot];
        if (saved !== undefined) {
            const id = equipmentId(slot, saved);
            return isOwned(game, kind, id) ? id : ids[0];
        }
        // Old browser choices are only candidates when no cloud choice exists.
        return isOwned(game, kind, legacyId) ? legacyId : ids[0];
    }

    function registerEquipment(game, localSelections) {
        if (!isPremium() || !user || !ready || auth?.currentUser?.uid !== user.uid) return;
        for (const kind of Object.keys(groups[game] || {})) {
            const ids = groupIds(game, kind);
            const id = localSelections?.[kind];
            if (id !== ids[0] && isOwned(game, kind, id)) {
                legacyEquipment[game + ":" + kind] = token(game, kind, id);
            }
        }
        void flushEquipment();
    }

    function equipmentOwned(slot, item) {
        const info = equipmentSlots[slot];
        return Boolean(info && isOwned(info.game, info.kind, equipmentId(slot, item)));
    }

    function equipmentCanWrite() {
        return isPremium() && user && ready && connected &&
            equipmentOnline && equipmentReceived &&
            auth?.currentUser?.uid === user.uid;
    }

    async function flushEquipment() {
        if (!equipmentCanWrite() || equipmentWriting) return;
        const uid = user.uid;
        const epoch = generation;
        const explicit = Object.fromEntries(Object.entries(pendingEquipment)
            .filter(([slot, item]) => equipmentOwned(slot, item)));
        const imports = Object.fromEntries(Object.entries(legacyEquipment)
            .filter(([slot, item]) => equipped[slot] === undefined &&
                explicit[slot] === undefined && equipmentOwned(slot, item)));
        if (!Object.keys(explicit).length && !Object.keys(imports).length) return;

        equipmentWriting = true;
        const snapshotRevision = equipmentSnapshotRevision;
        let success = false;
        try {
            const merged = await api.runTransaction(db, async tx => {
                if (epoch !== generation || auth.currentUser?.uid !== uid) {
                    throw new Error("Account changed.");
                }
                const doc = ref(uid, "equippedSkins");
                const current = await tx.get(doc);
                if (epoch !== generation || auth.currentUser?.uid !== uid) {
                    throw new Error("Account changed.");
                }
                const old = validEquipmentMap(current.data());
                const next = { ...old };
                // Another device may have equipped a skin since our snapshot.
                // Only fill absent fields for legacy data.
                for (const [slot, item] of Object.entries(imports)) {
                    if (next[slot] === undefined) next[slot] = item;
                }
                // Explicit Equip always wins over passive legacy migration.
                Object.assign(next, explicit);
                if (Object.keys(next).some(slot => next[slot] !== old[slot])) {
                    tx.set(doc, next);
                }
                return next;
            });
            if (epoch !== generation || auth.currentUser?.uid !== uid) return;
            // On Firestore, onSnapshot is authoritative; use the transaction
            // result as a fallback until the next server snapshot.
            if (snapshotRevision === equipmentSnapshotRevision) equipped = merged;
            for (const [slot, item] of Object.entries(explicit)) {
                if (pendingEquipment[slot] === item) delete pendingEquipment[slot];
            }
            for (const [slot, item] of Object.entries(imports)) {
                if (legacyEquipment[slot] === item) delete legacyEquipment[slot];
            }
            persistEquipment();
            if (error.startsWith("Equipped skins not yet synchronized:")) error = "";
            emit();
            success = true;
        } catch (e) {
            if (epoch === generation) {
                // Keep unsent choices for retry on reconnect or next visit.
                report(new Error("Equipped skins not yet synchronized: " + (e.message || e)));
            }
        } finally {
            if (epoch === generation) {
                equipmentWriting = false;
                if (success) void flushEquipment();
            }
        }
    }

    async function equipSkin(game, kind, id) {
        requirePremium();
        if (!user || !ready || auth?.currentUser?.uid !== user.uid) {
            throw new Error("Sign in to choose a skin.");
        }
        if (!isOwned(game, kind, id)) {
            throw new Error("Unlock this skin before equipping it.");
        }
        const slot = game + ":" + kind;
        pendingEquipment[slot] = token(game, kind, id);
        delete legacyEquipment[slot];
        persistEquipment();
        emit();
        await flushEquipment();
    }

    /* ==================================================
       DAILY CHECK-IN DEFAULT DATA
       ================================================== */

    const emptyProgress = () => ({
        day: 0,
        lastDay: -1,
        total: 0,
        streak: 0,
        longest: 0,
        legacy: false
    });

    /* ==================================================
       BEST SCORES
       ================================================== */

    const scoreKeys = [
        "flappy-bird",
        "flappy-dunk",
        "doodle-jump",
        "no-spike-touch-classic",
        "no-spike-touch-cave",
        "stack-up",
        "circle-jump",
        "circle-pass"
    ];

    const emptyScores = () =>
        Object.fromEntries(
            scoreKeys.map(key => [key, 0])
        );

    const validScore = n =>
        Number.isSafeInteger(n) && n >= 0;

    /* ==================================================
       FIVE MOST RECENT SCORES PER GAME / MODE
       Merge distinct completed runs by completion time, not by score.
       Keep a per-account browser backup and retry unsent records.
       ================================================== */

    const RECENT_LIMIT = 5;
    const validRunId = id => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
    const newRunId = () => globalThis.crypto?.randomUUID?.().replaceAll("-", "") ||
        Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    const validRecentEntry = e => e && validRunId(e.id) &&
        validScore(e.score) && Number.isSafeInteger(e.at) && e.at >= 0;

    function mergeRecent(...lists) {
        const unique = new Map();
        for (const list of lists) {
            if (!Array.isArray(list)) continue;
            for (const item of list) {
                if (validRecentEntry(item) && !unique.has(item.id)) {
                    unique.set(item.id, { id: item.id, score: item.score, at: item.at });
                }
            }
        }
        return [...unique.values()].sort((a, b) =>
            b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)
        ).slice(0, RECENT_LIMIT);
    }

    function validRecentMap(value) {
        const next = {};
        for (const key of scoreKeys) {
            const list = mergeRecent(value?.[key]);
            if (list.length) next[key] = list;
        }
        return next;
    }

    let recentConfirmed = {};
    let recentPending = {};
    let recentOnline = false;
    let recentReceived = false;
    let recentWriting = false;
    let recentRevision = 0;
    const recentListeners = new Set();

    function recentStorageKey(uid) { return "msh.recentScores.v1." + uid; }

    function resetRecentScores(uid) {
        const cache = uid ? localJSON(recentStorageKey(uid)) : null;
        recentConfirmed = validRecentMap(cache?.confirmed);
        recentPending = validRecentMap(cache?.pending);
        recentOnline = false;
        recentReceived = false;
        recentWriting = false;
        recentRevision = 0;
    }

    function persistRecentScores() {
        if (!user || auth?.currentUser?.uid !== user.uid) return;
        try {
            localStorage.setItem(recentStorageKey(user.uid), JSON.stringify({
                confirmed: recentConfirmed,
                pending: recentPending
            }));
        } catch (_) {}
    }

    function recentScores(key) {
        if (!user || !ready || !scoreKeys.includes(key)) return [];
        return mergeRecent(recentConfirmed[key], recentPending[key]).map(e => e.score);
    }

    function recentScoreSnapshot() {
        return Object.fromEntries(scoreKeys.map(key => [key, recentScores(key)]));
    }

    function emitRecentScores() {
        const data = recentScoreSnapshot();
        for (const fn of recentListeners) {
            try { fn(data); } catch (e) { console.error("MSH recent scores UI:", e); }
        }
    }

    function watchRecentScores(fn) {
        recentListeners.add(fn);
        fn(recentScoreSnapshot());
        return () => recentListeners.delete(fn);
    }

    function recentCanWrite() {
        return isPremium() && user && ready && connected &&
            recentReceived && recentOnline && auth?.currentUser?.uid === user.uid;
    }

    async function flushRecentScores() {
        if (!recentCanWrite() || recentWriting || !Object.keys(recentPending).length) return;
        const uid = user.uid;
        const epoch = generation;
        const candidates = validRecentMap(recentPending);
        const revision = recentRevision;
        recentWriting = true;
        let success = false;
        try {
            const merged = await api.runTransaction(db, async tx => {
                if (epoch !== generation || auth.currentUser?.uid !== uid) throw new Error("Account changed.");
                const doc = ref(uid, "recentScores");
                const current = await tx.get(doc);
                if (epoch !== generation || auth.currentUser?.uid !== uid) throw new Error("Account changed.");
                const old = validRecentMap(current.data());
                const next = { ...old };
                for (const key of Object.keys(candidates)) {
                    next[key] = mergeRecent(old[key], candidates[key]);
                }
                if (JSON.stringify(old) !== JSON.stringify(next)) tx.set(doc, next);
                return next;
            });
            if (epoch !== generation || auth.currentUser?.uid !== uid) return;
            if (revision === recentRevision) recentConfirmed = merged;
            for (const [key, entries] of Object.entries(candidates)) {
                const sent = new Set(entries.map(e => e.id));
                const remaining = (recentPending[key] || []).filter(e => !sent.has(e.id));
                if (remaining.length) recentPending[key] = remaining;
                else delete recentPending[key];
            }
            persistRecentScores();
            emitRecentScores();
            if (error.startsWith("Recent scores not yet synchronized:")) { error = ""; emit(); }
            success = true;
        } catch (e) {
            if (epoch === generation) report(new Error("Recent scores not yet synchronized: " + (e.message || e)));
        } finally {
            if (epoch === generation) {
                recentWriting = false;
                if (success) void flushRecentScores();
            }
        }
    }

    function recordRecentScore(key, score, owner, id = newRunId()) {
        requirePremium();
        if (!user || !ready || owner !== user.uid || auth?.currentUser?.uid !== user.uid ||
            !scoreKeys.includes(key) || !validScore(score) || !validRunId(id)) return false;
        if ([...(recentConfirmed[key] || []), ...(recentPending[key] || [])].some(e => e.id === id)) return false;
        recentPending[key] = mergeRecent(recentPending[key], [{ id, score, at: Date.now() }]);
        persistRecentScores();
        emitRecentScores();
        void flushRecentScores();
        return true;
    }

    // Mount a compact row inside the existing score grid without modifying
    // shared style.css or replacing the existing score cards.
    function mountRecentScores(keyOrGetter) {
        const recent = document.getElementById("recent");
        const panel = recent?.closest(".score-panel, .dj-score-panel");
        if (!panel) return () => {};
        const section = document.createElement("section");
        section.className = "msh-recent-history";
        section.setAttribute("aria-label", "Last five scores, newest first");
        Object.assign(section.style, { gridColumn: "1 / -1", minWidth: "0", color: "inherit" });
        const title = document.createElement("div");
        title.textContent = "Last 5 scores · newest first";
        Object.assign(title.style, { fontSize: "13px", fontWeight: "500", marginBottom: "7px" });
        const list = document.createElement("ol");
        Object.assign(list.style, { display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            gap: "5px", padding: "0", margin: "0", listStyle: "none" });
        const bg = typeof getComputedStyle === "function" ? getComputedStyle(recent.parentElement).backgroundColor : "";
        const cells = Array.from({ length: RECENT_LIMIT }, () => {
            const item = document.createElement("li");
            Object.assign(item.style, { background: bg || "rgba(255,255,255,.10)", borderRadius: "8px",
                padding: "9px 3px", textAlign: "center", fontSize: "16px", fontWeight: "600",
                fontVariantNumeric: "tabular-nums", minWidth: "0", overflowWrap: "anywhere" });
            list.append(item);
            return item;
        });
        section.append(title, list);
        panel.append(section);
        let last = "";
        const refresh = () => {
            const key = typeof keyOrGetter === "function" ? keyOrGetter() : keyOrGetter;
            const scores = recentScores(key);
            const fingerprint = key + ":" + scores.join(",");
            if (fingerprint !== last) {
                last = fingerprint;
                recent.textContent = scores[0] === undefined ? "—" : String(scores[0]);
                cells.forEach((cell, i) => {
                    cell.textContent = scores[i] === undefined ? "—" : String(scores[i]);
                    cell.setAttribute("aria-label", (i === 0 ? "Latest" : "Previous " + i) + ": " +
                        (scores[i] === undefined ? "No score" : scores[i]));
                });
            }
        };
        watchRecentScores(refresh);
        return refresh;
    }

    const scoreListeners = new Set();

    let scores = emptyScores();
    let pendingScores = emptyScores();
    let scoreTimer = null;
    let scoreWriting = false;
    let urgentScoreFlush = false;

    function bestScore(key) {

        if (!scoreKeys.includes(key)) {
            throw new Error("Unknown score record.");
        }

        return Math.max(
            scores[key],
            pendingScores[key]
        );
    }

    function scoreSnapshot() {

        return Object.fromEntries(
            scoreKeys.map(key => [
                key,
                bestScore(key)
            ])
        );
    }

    function emitScores() {

        for (const fn of scoreListeners) {

            try {
                fn(scoreSnapshot());
            }
            catch (e) {
                console.error("MSH scores UI:", e);
            }
        }
    }

    function watchBestScores(fn) {

        scoreListeners.add(fn);
        fn(scoreSnapshot());

        return () => scoreListeners.delete(fn);
    }

    function mergeScores(data) {

        for (const key of scoreKeys) {

            if (validScore(data?.[key])) {

                scores[key] = Math.max(
                    scores[key],
                    data[key]
                );
            }
        }

        for (const key of scoreKeys) {

            if (pendingScores[key] <= scores[key]) {
                pendingScores[key] = 0;
            }
        }

        emitScores();
    }

    function hasPendingScores() {

        return scoreKeys.some(
            key => pendingScores[key] > scores[key]
        );
    }

    function scheduleScores() {

        if (
            scoreTimer !== null ||
            scoreWriting ||
            !ready ||
            !connected ||
            !hasPendingScores()
        ) return;

        scoreTimer = setTimeout(() => {

            scoreTimer = null;
            flushBestScores();

        }, 500);
    }

    async function flushBestScores() {

        if (scoreTimer !== null) {

            clearTimeout(scoreTimer);
            scoreTimer = null;
        }

        if (scoreWriting) {

            urgentScoreFlush = true;
            return;
        }

        if (
            !ready ||
            !connected ||
            !hasPendingScores() ||
            !user
        ) return;

        const uid = user.uid;
        const epoch = generation;

        if (auth.currentUser?.uid !== uid) return;

        const candidates = { ...pendingScores };

        scoreWriting = true;

        let success = false;

        try {

            const merged = await api.runTransaction(
                db,
                async tx => {

                    const doc = ref(uid, "bestScores");
                    const current = await tx.get(doc);

                    const old = current.data() || {};
                    const next = emptyScores();

                    for (const key of scoreKeys) {

                        next[key] = Math.max(
                            validScore(old[key])
                                ? old[key]
                                : 0,
                            candidates[key]
                        );
                    }

                    if (
                        !current.exists() ||
                        scoreKeys.some(
                            key =>
                                !validScore(old[key]) ||
                                next[key] > old[key]
                        )
                    ) {
                        tx.set(doc, next);
                    }

                    return next;
                }
            );

            if (
                epoch !== generation ||
                auth.currentUser?.uid !== uid
            ) return;

            mergeScores(merged);
            success = true;

            if (
                error.startsWith(
                    "Best score not yet synchronized:"
                )
            ) {
                error = "";
                emit();
            }
        }

        catch (e) {

            if (epoch === generation) {

                report(
                    new Error(
                        "Best score not yet synchronized: " +
                        (e.message || e)
                    )
                );
            }
        }

        finally {

            if (epoch === generation) {

                scoreWriting = false;

                const urgent = urgentScoreFlush;
                urgentScoreFlush = false;

                if (success) {

                    if (urgent && hasPendingScores()) {
                        void flushBestScores();
                    }
                    else {
                        scheduleScores();
                    }
                }
            }
        }
    }

    function recordBestScore(key, value) {

        requirePremium();

        if (
            !user ||
            !ready ||
            auth.currentUser?.uid !== user.uid
        ) return 0;

        if (
            !scoreKeys.includes(key) ||
            !validScore(value)
        ) return 0;

        if (value > bestScore(key)) {

            pendingScores[key] = value;
            emitScores();
        }

        scheduleScores();

        return bestScore(key);
    }

    window.addEventListener?.("pagehide", () => {
        void flushBestScores();
        void flushRecentScores();
    });

    /* ==================================================
       FIREBASE ACCOUNT STATE
       ================================================== */

    const listeners = new Set();

    let auth;
    let db;
    let api;

    let user = null;
    let status = "loading";
    let error = "";

    let ready = false;
    let connected = false;

    let checkin = emptyProgress();
    let owned = new Set();

    let stop = [];
    let generation = 0;

    let signedIn = false;
    let hasCheckin = false;

    function snapshot() {

        return {
            user,
            status,
            error,
            ready,
            connected,
            checkin: { ...checkin },
            hasCheckin
        };
    }

    function emit() {

        for (const listener of listeners) {

            try {
                listener(snapshot());
            }
            catch (e) {
                console.error("MSH UI:", e);
            }
        }
    }

    function subscribe(fn) {

        listeners.add(fn);
        fn(snapshot());

        return () => listeners.delete(fn);
    }

    function report(e) {

        console.error("MSH Cloud:", e);

        error = e?.message || String(e);

        emit();
    }

    function ref(uid, id) {

        return api.doc(
            db,
            "users",
            uid,
            "sync",
            id
        );
    }

    /* ==================================================
       ACCOUNT AND PREMIUM VERIFICATION
       ================================================== */

    function requireAccount() {

        if (
            !user ||
            !ready ||
            !connected ||
            auth.currentUser?.uid !== user.uid
        ) {
            throw new Error(
                "Sign in and connect to the cloud first."
            );
        }

        return user.uid;
    }

    function requirePremium() {

        if (!isPremium()) {

            throw new Error(
                "Spotify Premium Required"
            );
        }
    }

    /* ==================================================
       COSMETIC OWNERSHIP
       ================================================== */

    function isOwned(game, kind, id) {

        const ids = groupIds(game, kind);

        return ids.includes(id) && (
            id === ids[0] ||
            owned.has(token(game, kind, id))
        );
    }

    function ownedIds(game, kind) {

        return groupIds(game, kind).filter(
            id => isOwned(game, kind, id)
        );
    }

    async function addTokens(uid, ids) {

        const values = [...new Set(ids)].filter(
            x => allowed.has(x)
        );

        if (!values.length) return;

        await api.runTransaction(db, async tx => {

            const doc = ref(uid, "unlocks");
            const current = await tx.get(doc);

            const old = current.data()?.items || [];

            const items = [
                ...new Set([...old, ...values])
            ];

            if (items.length !== old.length) {

                tx.set(doc, { items });
            }
        });

        if (
            auth.currentUser?.uid !== uid ||
            user?.uid !== uid
        ) {
            throw new Error("Account changed.");
        }

        values.forEach(x => owned.add(x));

        emit();
    }

    async function unlock(game, kind, id) {

        requirePremium();

        const uid = requireAccount();

        if (!groupIds(game, kind).includes(id)) {

            throw new Error("Unknown cosmetic.");
        }

        if (isOwned(game, kind, id)) return;

        await addTokens(
            uid,
            [token(game, kind, id)]
        );
    }

    /* ==================================================
       DAILY CHECK-IN

       Premium required.
       Missing one day resets the cycle to Day 1.
       Day 7 completes the cycle.
       One claim per calendar day in WIB.
       ================================================== */

    async function claim() {

        requirePremium();

        const uid = requireAccount();
        const today = dayNumber();

        const result = await api.runTransaction(
            db,
            async tx => {

                requirePremium();

                if (
                    auth.currentUser?.uid !== uid ||
                    user?.uid !== uid
                ) {
                    throw new Error("Account changed.");
                }

                const doc = ref(uid, "checkin");
                const current = await tx.get(doc);

                const p = current.exists()
                    ? current.data()
                    : emptyProgress();

                // Prevent multiple claims on the same day.
                if (p.lastDay >= today) {
                    return p;
                }

                // Yesterday must have been claimed.
                const consecutive =
                    p.lastDay === today - 1;

                // Missing a day resets progression.
                const nextDay = consecutive
                    ? (p.day % TOTAL_DAYS) + 1
                    : 1;

                // Reset current streak after a missed day.
                const streak = consecutive
                    ? p.streak + 1
                    : 1;

                const next = {

                    day: nextDay,

                    lastDay: today,

                    total: p.total + 1,

                    streak,

                    longest: Math.max(
                        p.longest,
                        streak
                    ),

                    legacy: false
                };

                tx.set(doc, next);

                return next;
            }
        );

        if (
            auth.currentUser?.uid !== uid ||
            user?.uid !== uid
        ) {
            throw new Error("Account changed.");
        }

        if (result.lastDay >= checkin.lastDay) {

            checkin = result;
            hasCheckin = true;

            emit();
        }

        return result;
    }

    /* ==================================================
       LEGACY BROWSER DATA
       ================================================== */

    function localJSON(key) {

        try {

            return JSON.parse(
                localStorage.getItem(key) || "null"
            );
        }

        catch {
            return null;
        }
    }

    function legacyTokens() {

        const tokens = [];

        for (
            const [game, kinds]
            of Object.entries(groups)
        ) {

            for (const kind of Object.keys(kinds)) {

                let list;

                if (game === "flappy-dunk") {

                    list = localJSON(
                        "msh.dunk.svg.unlocked." + kind
                    );
                }

                else if (game.startsWith("circle-")) {

                    list = localJSON(
                        "msh." +
                        game +
                        ".v1." +
                        kind +
                        ".unlocked"
                    );
                }

                else {

                    list = localJSON(
                        "msh.cosmetics.v1." + game
                    )?.[kind]?.unlocked;
                }

                if (Array.isArray(list)) {

                    for (const id of list) {

                        const t = token(game, kind, id);

                        if (allowed.has(t)) {
                            tokens.push(t);
                        }
                    }
                }
            }
        }

        return [...new Set(tokens)];
    }

    function legacyProgress() {

        const p = localJSON(
            "musicSessionDailyCheckIn"
        );

        if (
            !p ||
            !Number.isInteger(p.day) ||
            p.day < 1 ||
            p.day > TOTAL_DAYS ||
            !/^\d{4}-\d{2}-\d{2}$/.test(
                p.lastDate || ""
            )
        ) return null;

        const millis = Date.parse(
            p.lastDate + "T00:00:00Z"
        );

        const lastDay = millis / DAY_MS;

        if (
            !Number.isInteger(lastDay) ||
            lastDay < 0 ||
            lastDay > dayNumber()
        ) return null;

        return {
            day: p.day,
            lastDay,
            total: p.day,
            streak: 1,
            longest: 1,
            legacy: true
        };
    }

    async function importLegacy() {

        requirePremium();

        const uid = requireAccount();

        await addTokens(uid, legacyTokens());

        const old = legacyProgress();

        if (old) {

            const result = await api.runTransaction(
                db,
                async tx => {

                    requirePremium();

                    const doc = ref(uid, "checkin");
                    const current = await tx.get(doc);

                    // Never overwrite existing cloud progress.
                    if (current.exists()) {

                        return current.data();
                    }

                    tx.set(doc, old);

                    return old;
                }
            );

            if (
                user?.uid !== uid ||
                auth.currentUser?.uid !== uid
            ) {
                throw new Error("Account changed.");
            }

            if (result.lastDay >= checkin.lastDay) {

                checkin = result;
                hasCheckin = true;

                emit();
            }
        }
    }

    function hasLegacy() {

        return isPremium() && (
            !!legacyProgress() ||
            legacyTokens().length > 0
        );
    }

    /* ==================================================
       GOOGLE LOGIN AND LOGOUT
       ================================================== */

    async function login() {

        if (!auth) {

            throw new Error(
                error || "Firebase is not configured yet."
            );
        }

        error = "";

        emit();

        const provider = new api.GoogleAuthProvider();

        provider.setCustomParameters({
            prompt: "select_account"
        });

        await api.signInWithPopup(auth, provider);
    }

    async function logout() {

        if (auth) {

            await api.signOut(auth);
        }
    }

    /* ==================================================
       PUBLIC CLOUD API
       ================================================== */

    window.MSHCloud = {

        subscribe,
        snapshot,

        bestScore,
        watchBestScores,
        recordBestScore,
        flushBestScores,
        newRunId,
        recentScores,
        watchRecentScores,
        recordRecentScore,
        flushRecentScores,
        mountRecentScores,

        dayNumber,

        isOwned,
        ownedIds,
        unlock,
        selectedSkin,
        registerEquipment,
        equipSkin,

        claim,

        login,
        logout,

        hasLegacy,
        importLegacy,

        report
    };

    /* ==================================================
       FIREBASE INITIALIZATION
       ================================================== */

    async function init() {

        try {

            const config = window.MSH_FIREBASE_CONFIG;

            if (
                !config?.apiKey ||
                config.apiKey.startsWith("PASTE_") ||
                config.projectId.startsWith("PASTE_")
            ) {
                throw new Error(
                    "Firebase setup required. " +
                    "Configure Cloud Sync/firebase-config.js."
                );
            }

            const [
                appMod,
                authMod,
                firestoreMod
            ] = await Promise.all([

                import(SDK + "firebase-app.js"),

                import(SDK + "firebase-auth.js"),

                import(SDK + "firebase-firestore.js")
            ]);

            api = {
                ...authMod,
                ...firestoreMod
            };

            const app = appMod.initializeApp(config);

            auth = api.getAuth(app);
            db = api.getFirestore(app);

            await api.setPersistence(
                auth,
                api.browserLocalPersistence
            );

            api.onAuthStateChanged(

                auth,

                next => {

                    const epoch = ++generation;
                    const previous = user?.uid;

                    stop.forEach(fn => fn());
                    stop = [];

                    user = next;

                    ready = false;
                    connected = false;
                    error = "";

                    owned = new Set();
                    resetEquipment(next?.uid);
                    resetRecentScores(next?.uid);
                    emitRecentScores();
                    checkin = emptyProgress();
                    hasCheckin = false;

                    if (scoreTimer !== null) {

                        clearTimeout(scoreTimer);
                    }

                    scoreTimer = null;
                    scoreWriting = false;
                    urgentScoreFlush = false;

                    scores = emptyScores();
                    pendingScores = emptyScores();

                    emitScores();

                    status = next
                        ? "syncing"
                        : "signed-out";

                    // Clear previous-account game state.
                    if (
                        signedIn &&
                        previous &&
                        previous !== next?.uid &&
                        document.getElementById("game-content")
                    ) {

                        document.getElementById(
                            "game-content"
                        ).hidden = true;

                        location.reload();

                        return;
                    }

                    signedIn = !!next;

                    emit();

                    if (!next) return;

                    let receivedCheck = false;
                    let receivedOwned = false;
                    let receivedScores = false;

                    let checkOnline = false;
                    let ownedOnline = false;
                    let scoresOnline = false;

                    let failed = false;

                    function syncDone() {

                        if (failed) return;

                        const wasConnected = connected;

                        ready =
                            receivedCheck &&
                            receivedOwned &&
                            receivedScores;

                        connected =
                            checkOnline &&
                            ownedOnline &&
                            scoresOnline;

                        status = ready
                            ? (
                                connected
                                    ? "ready"
                                    : "offline"
                            )
                            : "syncing";

                        emit();

                        if (
                            connected &&
                            !wasConnected
                        ) {
                            scheduleScores();
                        }
                        void flushEquipment();
                        emitRecentScores();
                        void flushRecentScores();
                    }

                    function fail(e) {

                        if (epoch !== generation) return;

                        failed = true;
                        ready = false;
                        connected = false;
                        status = "error";

                        report(e);
                    }

                    /* DAILY CHECK-IN SYNCHRONIZATION */

                    stop.push(

                        api.onSnapshot(

                            ref(next.uid, "checkin"),

                            {
                                includeMetadataChanges: true
                            },

                            snap => {

                                if (
                                    epoch !== generation ||
                                    snap.metadata.hasPendingWrites
                                ) return;

                                checkOnline =
                                    !snap.metadata.fromCache;

                                if (!checkOnline) {

                                    syncDone();
                                    return;
                                }

                                const p = snap.exists()
                                    ? snap.data()
                                    : emptyProgress();

                                if (
                                    p.lastDay >= checkin.lastDay
                                ) {

                                    checkin = p;

                                    hasCheckin = snap.exists();
                                }

                                receivedCheck = true;

                                syncDone();
                            },

                            fail
                        )
                    );

                    /* COSMETIC SYNCHRONIZATION */

                    stop.push(

                        api.onSnapshot(

                            ref(next.uid, "unlocks"),

                            {
                                includeMetadataChanges: true
                            },

                            snap => {

                                if (
                                    epoch !== generation ||
                                    snap.metadata.hasPendingWrites
                                ) return;

                                ownedOnline =
                                    !snap.metadata.fromCache;

                                if (!ownedOnline) {

                                    syncDone();
                                    return;
                                }

                                (snap.data()?.items || [])

                                    .filter(x => allowed.has(x))

                                    .forEach(x => owned.add(x));

                                receivedOwned = true;

                                syncDone();
                            },

                            fail
                        )
                    );

                    /* EQUIPPED SKIN SYNCHRONIZATION
                       Optional to the existing account gate: a missing new
                       rule reports an error without blocking other games. */
                    stop.push(api.onSnapshot(
                        ref(next.uid, "equippedSkins"),
                        { includeMetadataChanges: true },
                        snap => {
                            if (epoch !== generation || snap.metadata.hasPendingWrites) return;
                            equipmentOnline = !snap.metadata.fromCache;
                            if (equipmentOnline) {
                                equipped = validEquipmentMap(snap.data());
                                equipmentSnapshotRevision++;
                                equipmentReceived = true;
                                persistEquipment();
                            }
                            emit();
                            void flushEquipment();
                        },
                        e => {
                            if (epoch !== generation) return;
                            equipmentOnline = false;
                            report(new Error("Equipped skins not yet synchronized: " + (e.message || e)));
                        }
                    ));

                    /* RECENT SCORE HISTORY — optional to the existing gate */
                    stop.push(api.onSnapshot(
                        ref(next.uid, "recentScores"),
                        { includeMetadataChanges: true },
                        snap => {
                            if (epoch !== generation || snap.metadata.hasPendingWrites) return;
                            recentOnline = !snap.metadata.fromCache;
                            if (recentOnline) {
                                recentConfirmed = validRecentMap(snap.data());
                                recentRevision++;
                                recentReceived = true;
                                persistRecentScores();
                            }
                            emitRecentScores();
                            void flushRecentScores();
                        },
                        e => {
                            if (epoch !== generation) return;
                            recentOnline = false;
                            report(new Error("Recent scores not yet synchronized: " + (e.message || e)));
                        }
                    ));

                    /* BEST SCORE SYNCHRONIZATION */

                    stop.push(

                        api.onSnapshot(

                            ref(next.uid, "bestScores"),

                            {
                                includeMetadataChanges: true
                            },

                            snap => {

                                if (
                                    epoch !== generation ||
                                    snap.metadata.hasPendingWrites
                                ) return;

                                scoresOnline =
                                    !snap.metadata.fromCache;

                                if (!scoresOnline) {

                                    syncDone();
                                    return;
                                }

                                mergeScores(snap.data());

                                receivedScores = true;

                                syncDone();
                            },

                            fail
                        )
                    );
                },

                e => {

                    status = "error";

                    report(e);
                }
            );
        }

        catch (e) {

            status = "error";

            report(e);
        }
    }

    init();

})();