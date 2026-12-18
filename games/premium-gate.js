/* Music Session Hub — preserve Premium screen, then require account sync. */
window.addEventListener("DOMContentLoaded", () => {
  const isPremium=window.MUSIC_SESSION_PLAN?.SPOTIFY_PREMIUM===true;
  const content=document.getElementById("game-content");
  const premium=document.getElementById("premium-required");
  const cloud=window.MSHCloud;
  const login=document.createElement("section");
  login.id="msh-login-required";login.className="premium-required";login.hidden=true;
  login.setAttribute("role","region");
  login.innerHTML='<h1>Login Required</h1><p role="status">Checking your account…</p><button type="button" class="msh-login-button" hidden>Sign in with Google</button><br><a href="../index.html#games">← Back to Games</a>';
  premium.after(login);
  content.hidden=true;
  premium.hidden=isPremium;
  document.body.classList.toggle("premium-access",false);
  document.body.classList.toggle("free-access",!isPremium);
  if(!isPremium)return; // Original Premium restriction has priority.
  let loaded=false;
  const button=login.querySelector("button"), message=login.querySelector("p");
  const lock=(s)=>{
    if(loaded && (!s.user || !s.ready)){
      content.hidden=true;
      location.reload();return;
    }
    const canPlay=!!s.user&&s.ready;
    document.body.classList.toggle("premium-access",canPlay);
    login.hidden=canPlay;
    content.hidden=!canPlay;
    button.hidden=s.status==="loading" || (s.user && s.status!=="error") || (!s.user && s.status==="error");
    button.textContent=s.user?"Sign out":"Sign in with Google";
    login.querySelector("h1").textContent=s.user?"Synchronizing Rewards":"Login Required";
    message.textContent=s.error|| (s.status==="loading"?"Checking your account…":s.user?"Connecting to your cloud rewards…":"Please sign in to your Music Session Hub account to access games.");
    if(!canPlay||loaded)return;
    loaded=true;
    let path;
    try{path=JSON.parse(document.getElementById("game-script-path").textContent);}
    catch(e){console.error("Invalid game script:",e);return;}
    const script=document.createElement("script");
    script.src=path;
    script.onerror=()=>{login.hidden=false;message.textContent="Game could not load. Please reload the page.";content.hidden=true;};
    window.MSHCosmetics?.prepare();
    window.DunkSkins?.mount();
    script.addEventListener("load",()=>window.MSHCosmetics?.mount());
    document.body.append(script);
  };
  if(!cloud){login.hidden=false;message.textContent="Account service unavailable.";return;}
  button.onclick=async()=>{
    button.disabled=true;
    try{if(cloud.snapshot().user)await cloud.logout();else await cloud.login();}catch(e){message.textContent=e.message;}
    finally{button.disabled=false;}
  };
  cloud.subscribe(lock);
});
