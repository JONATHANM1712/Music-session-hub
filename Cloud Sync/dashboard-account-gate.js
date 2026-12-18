/* Keep existing Free account screen/label unchanged, apply login restriction only to Premium. */
(() => {
  if(window.MUSIC_SESSION_PLAN?.SPOTIFY_PREMIUM!==true)return;
  const cloud=window.MSHCloud, games=document.getElementById("games-tab"),
    nav=document.getElementById("games-nav-link"), tools=document.getElementById("tools-tab");
  if(!games)return;
  const original=games.innerHTML;
  function draw(s) {
    const allowed=!!s?.user&&s.ready;
    games.disabled=!allowed;
    games.classList.toggle("games-locked",!allowed);
    if(allowed){games.removeAttribute("aria-disabled");games.innerHTML=original;}
    else {
      games.setAttribute("aria-disabled","true");
      games.innerHTML='🎮 &nbsp; Games <span class="premium-required-label">'+(s?.user?"Synchronizing…":"🔒 Login Required")+'</span>';
      if(games.getAttribute("aria-selected")==="true")tools?.click();
    }
    if(nav)nav.hidden=!allowed;
  }
  if(cloud) cloud.subscribe(draw); else draw(null);
})();
