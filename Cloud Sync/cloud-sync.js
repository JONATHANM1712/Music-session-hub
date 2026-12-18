/* Shared Google login & account-owned Daily Check-In / cosmetics / best scores only. */
(() => {
  "use strict";
  const SDK = "https://www.gstatic.com/firebasejs/11.10.0/";
  const DAY_MS = 86400000, WIB_OFFSET = 7 * 3600000;
  const dayNumber = () => Math.floor((Date.now() + WIB_OFFSET) / DAY_MS);
  const groups = {
    "flappy-bird": {bird:20, pipe:30, background:10},
    "flappy-dunk": {
      ball:"classic baseball beach black-gold bowling brain diamond disc eight-ball eyeball fire galaxy holiday lifebuoy lime midnight moon ocean pizza planet poker rainbow rose scarlet smile snow soccer spiral sunshine tennis tiger violet volleyball watermelon yin-yang".split(" "),
      hoop:"classic cheese copper galaxy ice lime midnight neon ocean orange rainbow rose smile snow sunshine violet".split(" "),
      background:"sky candy dawn desert forest ice mint night ocean space storm sunset".split(" ")
    },
    "doodle-jump": {character:7, background:9},
    "no-spike-touch": {caveBird:20},
    "stack-up": {block:22},
    "circle-jump": {ring:30, background:12},
    "circle-pass": {character:25, gate:20, background:10}
  };
  const groupIds = (game, kind) => {
    const group = groups[game]?.[kind];
    return typeof group === "number" ? Array.from({length:group},(_,i)=>i) : group || [];
  };
  const token = (game,kind,id) => [game,kind,id].join(":");
  const allowed = new Set(Object.entries(groups).flatMap(([game,kinds]) =>
    Object.keys(kinds).flatMap(kind => groupIds(game,kind).slice(1).map(id=>token(game,kind,id)))));
  const emptyProgress = () => ({day:0,lastDay:-1,total:0,streak:0,longest:0,legacy:false});
  const scoreKeys = ["flappy-bird","flappy-dunk","doodle-jump","no-spike-touch-classic","no-spike-touch-cave","stack-up","circle-jump","circle-pass"];
  const emptyScores = () => Object.fromEntries(scoreKeys.map(key=>[key,0]));
  const validScore = n => Number.isSafeInteger(n) && n >= 0;
  const scoreListeners = new Set();
  let scores = emptyScores(), pendingScores = emptyScores(), scoreTimer = null, scoreWriting = false, urgentScoreFlush = false;
  function bestScore(key) {
    if (!scoreKeys.includes(key)) throw new Error("Unknown score record.");
    return Math.max(scores[key],pendingScores[key]);
  }
  function scoreSnapshot() { return Object.fromEntries(scoreKeys.map(key=>[key,bestScore(key)])); }
  function emitScores() { for(const fn of scoreListeners) try { fn(scoreSnapshot()); } catch(e) { console.error("MSH scores UI:",e); } }
  function watchBestScores(fn) { scoreListeners.add(fn);fn(scoreSnapshot());return ()=>scoreListeners.delete(fn); }
  function mergeScores(data) {
    for(const key of scoreKeys) if(validScore(data?.[key])) scores[key]=Math.max(scores[key],data[key]);
    for(const key of scoreKeys) if(pendingScores[key]<=scores[key])pendingScores[key]=0;
    emitScores();
  }
  function hasPendingScores() {return scoreKeys.some(key=>pendingScores[key]>scores[key]);}
  function scheduleScores() {
    if(scoreTimer!==null||scoreWriting||!ready||!connected||!hasPendingScores())return;
    // Coalesce fast height/point changes into one transaction.
    scoreTimer=setTimeout(()=>{scoreTimer=null;flushBestScores();},500);
  }
  async function flushBestScores() {
    if(scoreTimer!==null){clearTimeout(scoreTimer);scoreTimer=null;}
    if(scoreWriting){urgentScoreFlush=true;return;}
    if(!ready||!connected||!hasPendingScores()||!user)return;
    const uid=user.uid, epoch=generation;
    if(auth.currentUser?.uid!==uid)return;
    const candidates={...pendingScores};
    scoreWriting=true;
    let success=false;
    try {
      const merged=await api.runTransaction(db,async tx=>{
        const doc=ref(uid,"bestScores"), current=await tx.get(doc);
        const old=current.data()||{}, next=emptyScores();
        for(const key of scoreKeys) next[key]=Math.max(validScore(old[key])?old[key]:0,candidates[key]);
        if(!current.exists()||scoreKeys.some(key=>!validScore(old[key])||next[key]>old[key]))tx.set(doc,next);
        return next;
      });
      if(epoch!==generation||auth.currentUser?.uid!==uid)return;
      mergeScores(merged);success=true;
      if(error.startsWith("Best score not yet synchronized:")){error="";emit();}
    } catch(e) {
      if(epoch===generation)report(new Error("Best score not yet synchronized: "+(e.message||e)));
    } finally {
      if(epoch===generation){
        scoreWriting=false;
        const urgent=urgentScoreFlush;urgentScoreFlush=false;
        if(success){if(urgent&&hasPendingScores())void flushBestScores();else scheduleScores();}
      }
    }
  }
  function recordBestScore(key,value) {
    requirePremium();
    if(!user||!ready||auth.currentUser?.uid!==user.uid) return 0;
    if(!scoreKeys.includes(key)||!validScore(value))return 0;
    if(value>bestScore(key)){pendingScores[key]=value;emitScores();}
    scheduleScores();
    return bestScore(key);
  }
  // Session-local pending records are retried when the connection returns.
  // Never read legacy best-score keys or upload a saved run's best value.
  window.addEventListener?.("pagehide",()=>{void flushBestScores();});
  const listeners = new Set();
  let auth, db, api, user = null, status = "loading", error = "", ready = false, connected = false;
  let checkin = emptyProgress(), owned = new Set(), stop = [], generation = 0;
  let signedIn = false, hasCheckin = false;
  function snapshot() { return {user,status,error,ready,connected,checkin:{...checkin},hasCheckin}; }
  function emit() {
    for(const listener of listeners) {
      try { listener(snapshot()); } catch(e) { console.error("MSH UI:",e); }
    }
  }
  function subscribe(fn) { listeners.add(fn); fn(snapshot()); return () => listeners.delete(fn); }
  function report(e) { console.error("MSH Cloud:",e); error=e?.message || String(e); emit(); }
  function ref(uid,id) { return api.doc(db,"users",uid,"sync",id); }
  function requireAccount() {
    if(!user || !ready || !connected || auth.currentUser?.uid !== user.uid)
      throw new Error("Sign in and connect to the cloud first.");
    return user.uid;
  }
  function isOwned(game,kind,id) {
    const ids=groupIds(game,kind);
    return ids.includes(id) && (id===ids[0] || owned.has(token(game,kind,id)));
  }
  function ownedIds(game,kind) { return groupIds(game,kind).filter(id=>isOwned(game,kind,id)); }
  function requirePremium() {
    if(window.MUSIC_SESSION_PLAN?.SPOTIFY_PREMIUM !== true)
      throw new Error("Spotify Premium Required");
  }
  async function addTokens(uid, ids) {
    const values=[...new Set(ids)].filter(x=>allowed.has(x));
    if(!values.length) return;
    await api.runTransaction(db,async tx => {
      const doc=ref(uid,"unlocks"), current=await tx.get(doc);
      const old=current.data()?.items || [];
      const items=[...new Set([...old,...values])];
      if(items.length!==old.length) tx.set(doc,{items});
    });
    if(auth.currentUser?.uid!==uid || user?.uid!==uid) throw new Error("Account changed.");
    values.forEach(x=>owned.add(x)); emit();
  }
  async function unlock(game,kind,id) {
    requirePremium();
    const uid=requireAccount();
    if(!groupIds(game,kind).includes(id)) throw new Error("Unknown cosmetic.");
    if(isOwned(game,kind,id)) return;
    await addTokens(uid,[token(game,kind,id)]);
  }
  async function claim() {
    const uid=requireAccount(), today=dayNumber();
    const result=await api.runTransaction(db,async tx => {
      const doc=ref(uid,"checkin"), current=await tx.get(doc);
      const p=current.exists()?current.data():emptyProgress();
      if(p.lastDay>=today) return p;
      const streak=p.lastDay===today-1?p.streak+1:1;
      const next={day:p.day%7+1,lastDay:today,total:p.total+1,streak,longest:Math.max(p.longest,streak),legacy:false};
      tx.set(doc,next); return next;
    });
    if(auth.currentUser?.uid!==uid || user?.uid!==uid) throw new Error("Account changed.");
    if(result.lastDay>=checkin.lastDay) {checkin=result;hasCheckin=true;emit();}
    return result;
  }
  // Legacy data is imported only on explicit request; it is never trusted for game access.
  function localJSON(key) { try{return JSON.parse(localStorage.getItem(key)||"null");}catch{return null;} }
  function legacyTokens() {
    const tokens=[];
    for(const [game,kinds] of Object.entries(groups)) for(const kind of Object.keys(kinds)) {
      let list;
      if(game==="flappy-dunk") list=localJSON("msh.dunk.svg.unlocked."+kind);
      else if(game.startsWith("circle-")) list=localJSON("msh."+game+".v1."+kind+".unlocked");
      else list=localJSON("msh.cosmetics.v1."+game)?.[kind]?.unlocked;
      if(Array.isArray(list)) for(const id of list) {
        const t=token(game,kind,id); if(allowed.has(t)) tokens.push(t);
      }
    }
    return [...new Set(tokens)];
  }
  function legacyProgress() {
    const p=localJSON("musicSessionDailyCheckIn");
    if(!p || !Number.isInteger(p.day) || p.day<1 || p.day>7 || !/^\d{4}-\d{2}-\d{2}$/.test(p.lastDate||"")) return null;
    const millis=Date.parse(p.lastDate+"T00:00:00Z"), lastDay=millis/DAY_MS;
    if(!Number.isInteger(lastDay)||lastDay<0||lastDay>dayNumber()) return null;
    return {day:p.day,lastDay,total:p.day,streak:1,longest:1,legacy:true};
  }
  async function importLegacy() {
    const uid=requireAccount();
    if(window.MUSIC_SESSION_PLAN?.SPOTIFY_PREMIUM===true) await addTokens(uid,legacyTokens());
    const old=legacyProgress();
    if(old) {
      const result=await api.runTransaction(db,async tx=>{
        const doc=ref(uid,"checkin"), current=await tx.get(doc);
        if(current.exists()) return current.data();
        tx.set(doc,old);return old;
      });
      if(user?.uid!==uid||auth.currentUser?.uid!==uid) throw new Error("Account changed.");
      if(result.lastDay>=checkin.lastDay){checkin=result;hasCheckin=true;emit();}
    }
  }
  function hasLegacy() {return !!legacyProgress() || legacyTokens().length>0;}
  async function login() {
    if(!auth) throw new Error(error || "Firebase is not configured yet.");
    error=""; emit();
    const provider=new api.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    await api.signInWithPopup(auth,provider);
  }
  async function logout() { if(auth) await api.signOut(auth); }
  window.MSHCloud={subscribe,snapshot,bestScore,watchBestScores,recordBestScore,flushBestScores,dayNumber,isOwned,ownedIds,unlock,claim,login,logout,hasLegacy,importLegacy,report};
  async function init() {
    try {
      const config=window.MSH_FIREBASE_CONFIG;
      if(!config?.apiKey || config.apiKey.startsWith("PASTE_") || config.projectId.startsWith("PASTE_"))
        throw new Error("Firebase setup required. Configure Cloud Sync/firebase-config.js.");
      const [appMod, authMod, firestoreMod]=await Promise.all([
        import(SDK+"firebase-app.js"),import(SDK+"firebase-auth.js"),import(SDK+"firebase-firestore.js")
      ]);
      api={...authMod,...firestoreMod};
      const app=appMod.initializeApp(config);
      auth=api.getAuth(app); db=api.getFirestore(app);
      await api.setPersistence(auth,api.browserLocalPersistence);
      api.onAuthStateChanged(auth, next => {
        const epoch=++generation;
        const previous=user?.uid;
        stop.forEach(fn=>fn());stop=[];
        user=next;ready=false;connected=false;error="";owned=new Set();checkin=emptyProgress();hasCheckin=false;
        if(scoreTimer!==null)clearTimeout(scoreTimer);
        scoreTimer=null;scoreWriting=false;urgentScoreFlush=false;scores=emptyScores();pendingScores=emptyScores();emitScores();
        status=next?"syncing":"signed-out";
        // Full reload on account change after an authenticated game was loaded:
        // clears game timers, listeners and all previous-account in-memory data.
        if(signedIn && previous && previous!==next?.uid && document.getElementById("game-content")) {
          document.getElementById("game-content").hidden=true;
          location.reload();return;
        }
        signedIn=!!next;emit();
        if(!next)return;
        let receivedCheck=false,receivedOwned=false,receivedScores=false,checkOnline=false,ownedOnline=false,scoresOnline=false,failed=false;
        function syncDone() {
          if(failed)return;
          const wasConnected=connected;
          ready=receivedCheck&&receivedOwned&&receivedScores;
          connected=checkOnline&&ownedOnline&&scoresOnline;
          status=ready?(connected?"ready":"offline"):"syncing";emit();
          if(connected&&!wasConnected)scheduleScores();
        }
        function fail(e) { if(epoch!==generation)return; failed=true;ready=false;connected=false;status="error";report(e); }
        stop.push(api.onSnapshot(ref(next.uid,"checkin"),{includeMetadataChanges:true}, snap=>{
          if(epoch!==generation || snap.metadata.hasPendingWrites)return;
          checkOnline=!snap.metadata.fromCache;
          if(!checkOnline){syncDone();return;}
          const p=snap.exists()?snap.data():emptyProgress();
          if(p.lastDay>=checkin.lastDay){checkin=p;hasCheckin=snap.exists();}
          receivedCheck=true;syncDone();
        },fail));
        stop.push(api.onSnapshot(ref(next.uid,"unlocks"),{includeMetadataChanges:true}, snap=>{
          if(epoch!==generation || snap.metadata.hasPendingWrites)return;
          ownedOnline=!snap.metadata.fromCache;
          if(!ownedOnline){syncDone();return;}
          (snap.data()?.items||[]).filter(x=>allowed.has(x)).forEach(x=>owned.add(x));
          receivedOwned=true;syncDone();
        },fail));
        stop.push(api.onSnapshot(ref(next.uid,"bestScores"),{includeMetadataChanges:true}, snap=>{
          if(epoch!==generation||snap.metadata.hasPendingWrites)return;
          scoresOnline=!snap.metadata.fromCache;
          if(!scoresOnline){syncDone();return;}
          mergeScores(snap.data());receivedScores=true;syncDone();
        },fail));
      }, e=>{status="error";report(e);});
    } catch(e) {status="error";report(e);}
  }
  init();
})();
