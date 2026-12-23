/* Music Session Hub: independent Circle Jump + Circle Pass engines.
   Original artwork and tuning; authorized Circle Jump WAV audio only. No APK graphics or native code. */
(() => {
  "use strict";
  if (window.MUSIC_SESSION_PLAN?.SPOTIFY_PREMIUM !== true) return;
  const $=id=>document.getElementById(id), canvas=$("game"), c=canvas.getContext("2d");
  const art=window.CircleArt, mode=document.body.dataset.circleMode, pass=mode==="pass";
  const title=pass?"Circle Pass":"Circle Jump", W=360,H=560,X=106,STEP=1/120,TAU=Math.PI*2;
  const prefix="msh.circle-"+mode+".v1.";
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const get=(k,f)=>{try{return localStorage.getItem(prefix+k)??f;}catch{return f;}};
  const put=(k,v)=>{try{localStorage.setItem(prefix+k,String(v));}catch{}};
  const num=(k,f)=>{const v=Number(get(k,f));return Number.isFinite(v)?v:f;};
  try{localStorage.setItem("musicSessionLastGame","circle-"+mode+".html");}catch{}
  const categories=pass?[
    {id:"character",label:"Characters",names:art.characterNames},
    {id:"gate",label:"Circles",names:art.names.slice(0,20).map(n=>n+" Hoop")},
    {id:"background",label:"Backgrounds",names:art.scenes.slice(0,10).map(s=>s[0])}
  ]:[
    {id:"ring",label:"Circles",names:art.names.map(n=>n+" Ring")},
    {id:"background",label:"Backgrounds",names:art.scenes.map(s=>s[0])}
  ];
  const game="circle-"+mode;
  const cloud=window.MSHCloud;
  const localSelected=g=>clamp(Math.floor(num(g.id,0)),0,g.names.length-1);
  cloud.registerEquipment(game,Object.fromEntries(categories.map(g=>[g.id,localSelected(g)])));
  const selected=Object.fromEntries(categories.map(g=>[g.id,cloud.selectedSkin(game,g.id,localSelected(g))]));
  const unlocked=Object.fromEntries(categories.map(g=>[g.id,new Set(cloud.ownedIds(game,g.id))]));
  function skinStatus(id,i){return selected[id]===i?"Equipped":unlocked[id].has(i)?"Equip":"🔒 Unlock";}
  let active=categories[0].id;
  let best=cloud.bestScore(game),recent=get("recent","")===""?null:num("recent",0);
  let scoreRunOwner=cloud.snapshot().user?.uid,scoreRunId=cloud.newRunId();
  const refreshRecent=cloud.mountRecentScores(game);
  cloud.watchBestScores(scores=>{best=scores[game];$("best").textContent=best;});
  $("sound").checked=get("sound","true")==="true";
  $("volume").value=clamp(num("volume",65),0,100);
  $("sound").onchange=()=>put("sound",$("sound").checked);
  $("volume").oninput=()=>put("volume",$("volume").value);
  // Circle Pass retains the existing Flappy Bird OGG sounds.
  // Circle Jump uses the user-provided, authorized WAV recordings, unchanged.
  const sharedSounds={};
  const soundPaths=pass
    ? Object.fromEntries(["wing","point","hit","die","swoosh"].map(n=>[n,"assets/flappy-bird/audio/"+n+".ogg"]))
    : {
        wing:"assets/circle-jump/sounds/jump.wav",
        point:"assets/circle-jump/sounds/tic.wav",
        hit:"assets/circle-jump/sounds/casse.wav",
        die:"assets/circle-jump/sounds/lose.wav",
        swoosh:"assets/circle-jump/sounds/button.wav"
      };
  // Original two-tone penalty cue, embedded to avoid extra asset dependencies.
  if(pass) soundPaths.miss="data:audio/wav;base64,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";
  for(const [event,path] of Object.entries(soundPaths)){
    const a=new Audio(path);a.preload="auto";sharedSounds[event]=a;
  }
  function sfx(n){
    if(!$("sound").checked||Number($("volume").value)===0)return;
    const a=sharedSounds[n]?.cloneNode();
    if(a){
      a.volume=Number($("volume").value)/100;
      a.play().catch(()=>{});
    }
  }
  function drawPreview(group,index,cv){
    const p=cv.getContext("2d");p.clearRect(0,0,84,62);
    if(group==="background"){art.background(p,index,84,62);return;}
    p.fillStyle="#d9e6f0";p.fillRect(0,0,84,62);
    if(group==="character")art.character(p,index,42,31,1.15);
    else if(group==="ring")art.ring(p,index,42,31,21,21,"all",7);
    else art.ring(p,index,42,31,14,24,"all",6);
  }
  function renderTabs(){
    $("skin-tabs").replaceChildren();
    for(const g of categories){const b=document.createElement("button");b.type="button";b.textContent=g.label+" ("+g.names.length+")";b.setAttribute("aria-pressed",String(g.id===active));b.onclick=()=>{active=g.id;renderTabs();renderSkins();};$("skin-tabs").append(b);}
  }
  function renderSkins(){
    const g=categories.find(g=>g.id===active);$("skin-count").textContent=unlocked[g.id].size+" / "+g.names.length+" unlocked";const grid=$("skin-grid");grid.replaceChildren();
    g.names.forEach((name,i)=>{const b=document.createElement("button");b.className="msh-skin-card";b.type="button";b.setAttribute("aria-pressed",String(selected[g.id]===i));b.title=name;
      const cv=document.createElement("canvas");cv.width=84;cv.height=62;cv.setAttribute("aria-hidden","true");drawPreview(g.id,i,cv);
      const label=document.createElement("span");label.textContent=name;const status=document.createElement("small");status.textContent=skinStatus(g.id,i);b.append(cv,label,status);
      b.onclick=async()=>{b.disabled=true;const uid=cloud.snapshot().user?.uid;try{if(!cloud.isOwned(game,g.id,i))await cloud.unlock(game,g.id,i);if(!uid||cloud.snapshot().user?.uid!==uid)throw new Error("Account changed.");await cloud.equipSkin(game,g.id,i);renderSkins();}catch(e){alert("Unable to choose skin: "+e.message);b.disabled=false;}};grid.append(b);});
  }
  renderTabs();renderSkins();
  cloud.subscribe(()=>{
    for(const g of categories){
      unlocked[g.id]=new Set(cloud.ownedIds(game,g.id));
      selected[g.id]=cloud.selectedSkin(game,g.id,localSelected(g));
    }
    renderSkins();
  });
  let state="ready",score=0,travel=0,elapsed=0,player={y:H/2,vy:0},gates=[],encountered=0,passed=0,misses=0;
  let path=[],flash=[],last=0,acc=0,seed=1;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function ui(){
    $("score").textContent=score;$("hud-score").textContent=score;$("best").textContent=best;refreshRecent();
    if(pass && $("hud-extra")) $("hud-extra").textContent=passed+" passed · "+misses+" missed";
    $("pause").textContent=state==="paused"?"Resume":"Pause";$("pause").disabled=state!=="running"&&state!=="paused";
  }
  function overlay(head,desc,button){$("status").textContent=head;$("hint").textContent=desc;$("start").textContent=button;$("overlay").hidden=false;}
  function addGate(x){
    let n=gates.length?gates[gates.length-1].n+1:encountered;
    const level=Math.min(1,n/65),radius=61-30*level,move=n>=4&&(n%3!==0);
    const base=clamp((gates.at(-1)?.base??H*.48)+(random()-.5)*155,122,H-122);
    gates.push({x,n,base,y:base,ry:radius,rx:17,thickness:12+4*level,moving:move,amp:move?24+25*level:0,phase:random()*TAU,checked:false,entry:null});
  }
  function pathY(x){
    for(let i=1;i<path.length;i++){let b=path[i],a=path[i-1];if(x<=b.x){let t=clamp((x-a.x)/(b.x-a.x),0,1);t=t*t*(3-2*t);return a.y+(b.y-a.y)*t;}}
    return path.at(-1)?.y??H/2;
  }
  function extendPath(){
    while(path.at(-1).x<travel+W+350){
      const prev=path.at(-1),difficulty=Math.min(1,prev.x/7500),step=124-28*difficulty;
      let delta=(random()-.5)*(30+35*difficulty);
      if(prev.y<H*.38)delta=Math.abs(delta);if(prev.y>H*.62)delta=-Math.abs(delta);
      path.push({x:prev.x+step,y:clamp(prev.y+delta,H*.33,H*.67)});
    }
    while(path.length>3&&path[1].x<travel-90)path.shift();
  }
  function reset(){
    scoreRunOwner=cloud.snapshot().user?.uid;scoreRunId=cloud.newRunId();
    score=travel=elapsed=encountered=passed=misses=0;flash=[];gates=[];seed=(Date.now()^Math.floor(Math.random()*1e9))>>>0;
    player={y:H/2,vy:0};path=[{x:-150,y:H/2},{x:180,y:H/2}];
    if(pass){addGate(300);addGate(520);addGate(740);}else extendPath();ui();
  }
  function start(){
    reset();state="running";last=0;acc=0;$("overlay").hidden=true;sfx("swoosh");canvas.focus({preventScroll:true});ui();
  }
  function finish(reason){
    if(state!=="running")return;state="over";recent=score;if(scoreRunOwner&&scoreRunOwner===cloud.snapshot().user?.uid){best=cloud.recordBestScore(game,Math.max(0,score));cloud.recordRecentScore(game,Math.max(0,score),scoreRunOwner,scoreRunId);void cloud.flushBestScores();}put("recent",recent);
    sfx("hit");setTimeout(()=>{if(state==="over")sfx("die");},120);
    overlay("Game Over",reason+" • Score "+score,"Play again");ui();
  }
  function pause(){
    if(state==="running"){state="paused";overlay("Paused","Take a break. Your current run is saved until you resume.","Resume");ui();}
    else if(state==="paused"){state="running";last=0;acc=0;$("overlay").hidden=true;canvas.focus({preventScroll:true});ui();}
  }
  function jump(){
    if(state!=="running")return;player.vy=pass?-235:-155;sfx("wing");
    if(!pass){score++;ui();}
  }
  $("start").onclick=()=>state==="paused"?pause():start();
  $("restart").onclick=start;$("pause").onclick=pause;
  canvas.addEventListener("pointerdown",ev=>{if(ev.button!==0&&ev.pointerType==="mouse")return;ev.preventDefault();jump();});
  addEventListener("keydown",ev=>{
    if(ev.repeat||/INPUT|BUTTON|SELECT|TEXTAREA/.test(ev.target.tagName))return;
    if(ev.code==="Space"||ev.code==="ArrowUp"){if(state==="running"){ev.preventDefault();jump();}}
    else if(ev.code==="KeyP"&&(state==="running"||state==="paused")){ev.preventDefault();pause();}
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&state==="running")pause();});
  function notify(text,x,y,color){flash.push({text,x,y,color,age:0});}
  function stepPass(dt){
    const speed=126+Math.min(120,encountered*1.85);player.vy+=610*dt;player.y+=player.vy*dt;
    if(player.y<12||player.y>H-18){finish("You hit the boundary");return;}
    for(const g of gates){
      const prevX=g.x;g.x-=speed*dt;g.y=g.base+Math.sin(elapsed*(1.1+Math.min(1.7,g.n*.03))+g.phase)*g.amp;
      // The ellipse is a perspective view of a hoop perpendicular to flight.
      // Its top and bottom rim cross-sections are solid; side arcs show depth.
      const dx=Math.abs(g.x-X), dy=player.y-g.y;
      const bodyRadius=11, rimRadius=(g.thickness+2)/2;
      const contactRadius=bodyRadius+rimRadius;
      if(Math.hypot(dx,dy-g.ry)<=contactRadius ||
         Math.hypot(dx,dy+g.ry)<=contactRadius){
        finish("You hit the circle rim");return;
      }
      if(!g.checked&&prevX>=X&&g.x<X){
        g.entry=Math.abs(dy)<g.ry;
      }
      // Award only after the entire collision window has cleared.
      if(!g.checked&&g.x<X-contactRadius){
        g.checked=true;encountered++;
        if(g.entry){score++;passed++;notify("+1",X,player.y-25,"#166e44");sfx("point");}
        else{score-=5;misses++;notify("−5",X,player.y-25,"#b11f39");sfx("miss");}
        ui();
      }
    }
    gates=gates.filter(g=>g.x>-50);
    while(!gates.length||gates.at(-1).x<W+350)addGate((gates.at(-1)?.x??W)+Math.max(170,218-encountered*.6));
  }
  function stepJump(dt){
    const speed=92+Math.min(122,travel/90);
    travel+=speed*dt;extendPath();player.vy+=420*dt;player.y+=player.vy*dt;
    // The ring is shown at an oblique angle: the thread passes through an aperture.
    // Check projected line height at three samples near the central plane.
    const world=travel+X,clearance=31;
    if([-9,0,9].some(dx=>Math.abs(player.y-pathY(world+dx))>clearance)){
      finish("The thread touched the ring");return;
    }
  }
  function step(dt){
    elapsed+=dt;if(pass){travel+=dt*126;stepPass(dt);}else stepJump(dt);
    for(const f of flash)f.age+=dt;flash=flash.filter(f=>f.age<.7);
  }
  function rope(color){
    c.save();c.lineCap="round";c.lineJoin="round";
    const draw=()=>{c.beginPath();for(let x=0;x<=W+2;x+=2){const y=pathY(travel+x);if(x===0)c.moveTo(x,y);else c.lineTo(x,y);}};
    draw();c.lineWidth=7;c.strokeStyle="#11283b";c.stroke();draw();c.strokeStyle=color;c.lineWidth=3;c.stroke();c.restore();
  }
  function draw(){
    const fg=art.background(c,selected.background,W,H,travel);
    if(pass){
      for(const g of gates){if(g.x<-35||g.x>W+35)continue;art.ring(c,selected.gate,g.x,g.y,g.rx,g.ry,"back",g.thickness);}
      art.character(c,selected.character,X,player.y,.83,Math.sin(elapsed*20)*.65,clamp(player.vy/900,-.30,.35));
      for(const g of gates){if(g.x<-35||g.x>W+35)continue;art.ring(c,selected.gate,g.x,g.y,g.rx,g.ry,"front",g.thickness);
        if(g.moving&&!g.checked){c.fillStyle=fg;c.font="600 11px Rubik,Arial";c.textAlign="center";c.fillText("↕",g.x,g.y-g.ry-12);}
      }
      c.fillStyle="#1b304cbb";c.fillRect(0,H-8,W,8);
    }else{
      art.ring(c,selected.ring,X,player.y,29,40,"back",9);
      rope(fg);
      art.ring(c,selected.ring,X,player.y,29,40,"front",9);
    }
    for(const f of flash){c.save();c.globalAlpha=1-f.age/.7;c.textAlign="center";c.font="bold 24px Rubik,Arial";c.lineWidth=3;c.strokeStyle="#fff";c.strokeText(f.text,f.x,f.y-f.age*35);c.fillStyle=f.color;c.fillText(f.text,f.x,f.y-f.age*35);c.restore();}
  }
  function frame(now){
    if(!last)last=now;
    const dt=Math.min(.05,(now-last)/1000);last=now;
    if(state==="running"){acc+=dt;while(acc>=STEP&&state==="running"){step(STEP);acc-=STEP;}}
    draw();requestAnimationFrame(frame);
  }
  reset();overlay(title,pass?"Pass +1. Miss −5. Touch a rim and the game ends.":"Keep the thread inside your ring. Tap to lift it.","Play");requestAnimationFrame(frame);
})();
