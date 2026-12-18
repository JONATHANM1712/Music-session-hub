(() => {
  "use strict";
  const cloud=window.MSHCloud, slot=document.getElementById("msh-account-slot");
  if(!slot || !cloud)return;
  const panel=document.createElement("div");
  panel.className="msh-account";
  panel.innerHTML='<span class="msh-account-status" role="status"></span><button type="button" class="msh-account-action">Sign in with Google</button><button type="button" class="msh-account-import" hidden>Import existing browser rewards</button><span class="msh-account-message" role="status" hidden></span>';
  slot.append(panel);
  const status=panel.querySelector(".msh-account-status"), action=panel.querySelector(".msh-account-action"),
    importer=panel.querySelector(".msh-account-import"), message=panel.querySelector(".msh-account-message");
  let busy=false, lastCloudError="";
  function draw(s) {
    status.textContent=s.user
      ? (s.user.displayName||s.user.email||"Signed in")+" • "+(s.ready?(s.connected?"Rewards synchronized":"Offline · last synced rewards")+" · Check-in Day "+s.checkin.day+"/7"+(s.checkin.lastDay===cloud.dayNumber()?" (claimed today)":""):s.status==="error"?"Sync failed":"Synchronizing…")
      : s.status==="loading"?"Checking sign-in…":s.status==="error"?"Account service unavailable":"Not signed in";
    action.textContent=s.user?"Sign out":"Sign in with Google";
    action.disabled=busy||s.status==="loading"||(!s.user&&s.status==="error");
    importer.hidden=!s.ready||!s.connected||!cloud.hasLegacy();
    importer.disabled=busy;
    if(s.error){message.textContent=s.error;message.hidden=false;}
    else if(lastCloudError && message.textContent===lastCloudError){message.hidden=true;message.textContent="";}
    lastCloudError=s.error||"";
  }
  cloud.subscribe(draw);
  async function perform(fn){
    busy=true;message.hidden=true;draw(cloud.snapshot());
    try{await fn();}
    catch(e){message.textContent=e.message;message.hidden=false;}
    finally{busy=false;draw(cloud.snapshot());}
  }
  action.onclick=()=>perform(()=>cloud.snapshot().user?cloud.logout():cloud.login());
  importer.onclick=()=>{
    if(!confirm("Import old browser rewards into this signed-in account? Existing cloud check-in progress will never be overwritten."))return;
    perform(async()=>{await cloud.importLegacy();message.textContent="Existing eligible rewards imported.";message.hidden=false;});
  };
})();
