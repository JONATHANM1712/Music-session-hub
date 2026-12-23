/* Original Music Session Hub cosmetic artwork. Canvas only, no imported game art. */
(() => {
  "use strict";
  const colors = ["#f5be3e","#66b5ed","#e97190","#76c684","#ad8beb","#ef9354","#48c7c7","#374151","#e9e9ef","#c83758","#1f83ac","#a8c84b","#f4a9d6","#5670b6","#ab744c","#d5b85e","#7edbd0","#e77b71","#a0a6bc","#9354cf","#447a53","#e1a6ff","#f87c27","#7898fe","#dcf04d","#4d5969","#d06a99","#badef0","#9d5c40","#f2d29b","#59b3a1","#e05259","#6262d9","#1f2937","#fbd34d"];
  const names = ["Gold","Azure","Rose","Leaf","Lavender","Tangerine","Lagoon","Graphite","Pearl","Cherry","Ocean","Lime","Blossom","Indigo","Copper","Honey","Aqua","Coral","Silver","Amethyst","Forest","Orchid","Flame","Periwinkle","Citrus","Slate","Magenta","Ice","Cocoa","Sand","Jade","Scarlet","Royal","Midnight","Sunshine"];
  const scenes = [
    ["Meadow","#74b98d","#d6efd3"],["Aurora","#14284d","#68d4ac"],["Desert","#db9e56","#fbe5b7"],["Berry dusk","#59376e","#e7a0ab"],["Glacier","#4887ad","#e4f7ff"],["Rainforest","#254e43","#8dcfa1"],["Moonrise","#20283e","#8489a8"],["Peach coast","#eaa07f","#ffe1bc"],["Storm","#485571","#b9c3d0"],["Lavender hills","#7c72ad","#e5ddff"]];
  const group=(label,kind,items,legacy=null)=>({label,kind,items,legacy});
  const entries=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
  const item=(name,value=null)=>({name,value});
  const bg=(legacy,n)=>[...legacy.map(([name,value])=>item(name,value)),...scenes.slice(0,n-legacy.length).map(([name])=>item(name))];
  const catalog={
    "flappy-bird":[group("Birds","bird",entries(20,i=>item(names[i]+" Bird"))),group("Pipes","pipe",entries(30,i=>item(names[i]+(i<10?" Smooth":i<20?" Ribbed":" Riveted")))),group("Backgrounds","background",bg([["Day","day"],["Night","night"]],10),"theme")],
    "flappy-dunk":[group("Balls","ball",entries(35,i=>item(i===0?"Basketball":i===1?"Soccer":i===2?"Tennis":i===33?"Yin Yang":i===34?"Smiley Face":names[i]+" "+["Basketball","Soccer","Tennis"][i%3]))),group("Hoops","hoop",entries(16,i=>item(names[i]+" "+(i<8?"Rim":"Striped Rim")))),group("Backgrounds","background",bg([["Sky","sky"],["Sunset","sunset"],["Night","night"],["Mint","mint"]],12),"background")],
    "doodle-jump":[group("Characters","character",["Sprout","Puff","Robot","Fox","Astronaut","Frog","Comet"].map(n=>item(n))),group("Backgrounds","background",bg([["Original Paper","classic"],["Blue Sky","sky"],["Classic Light","mint"],["Sunset","sunset"],["Night","night"]],9),"background")],
    "no-spike-touch":[group("Birds","caveBird",["Classic Pink","Blue Bird","Yellow Bird","Green Bird","Penguin","Owl","Parrot","Black Bird",...names.slice(8,20).map(n=>n+" Bird")].map((n,i)=>item(n,String(i))),"skin")],
    "stack-up":[group("Blocks","block",["Classic","Brick","Candy","Marble","Wave","Jelly",...names.slice(6,22)].map((n,i)=>item(n,String(i))),"skin")]
  };
  const game=location.pathname.split("/").pop().replace(".html","");
  const groups=catalog[game]||[];
  const key="msh.cosmetics.v1."+game;
  let data={};
  try { data=JSON.parse(localStorage.getItem(key))||{}; } catch {}
  if(!data||typeof data!=="object"||Array.isArray(data))data={};
  function state(g) {
    const d=data[g.kind]||{};
    const unlocked=window.MSHCloud.ownedIds(game,g.kind);
    return {unlocked:[...new Set(unlocked)],selected:window.MSHCloud.selectedSkin(game,g.kind,d.selected)};
  }
  function save(){try{localStorage.setItem(key,JSON.stringify(data));}catch{}} // Local light and untouched legacy data only; equipped choices use Cloud Sync.
  function selected(kind){const g=groups.find(g=>g.kind===kind);return g?state(g).selected:0;}
  function legacyValue(kind){const g=groups.find(g=>g.kind===kind);return g?.items[selected(kind)]?.value ?? g?.items[0]?.value;}
  function light(){return Math.min(10,Math.max(1,Math.floor(Number(data.light)||1)));}
  const TAU=Math.PI*2;
  function ellipse(c,x,y,rx,ry,fill,stroke=null,width=1){c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}}
  function path(c,pts,fill){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();}
  function bird(c,i,flap=0,override=null){
    c.save(); const col=override||colors[i];
    path(c,[[-10,-2],[-19,-8],[-16,2],[-19,8],[-8,5]],col);
    ellipse(c,0,0,14,10,col,"#263447",1);
    c.save();c.translate(-6,3);c.rotate(flap);ellipse(c,0,0,7,4,"#ffffff80");c.restore();
    if(i%4===1)path(c,[[-3,-9],[0,-15],[5,-9]],col);
    if(i%4===2)ellipse(c,1,5,7,3,"#ffffff70");
    ellipse(c,7,-3,4,4,"white");ellipse(c,8,-3,1.7,2,"#253046");
    path(c,[[12,-1],[19,2],[12,5]],"#ec933e");c.restore();
  }
  function pipe(c,i,x,y,w,h,flip=false){
    c.save();c.translate(x,y);if(flip){c.translate(w,h);c.rotate(Math.PI);}
    const col=colors[(i+3)%colors.length], g=c.createLinearGradient(0,0,w,0);
    g.addColorStop(0,"#203248");g.addColorStop(.12,col);g.addColorStop(.55,col);g.addColorStop(1,"#25374d");
    c.fillStyle=g;c.fillRect(3,0,w-6,h);
    if(i>=10&&i<20){c.fillStyle="#ffffff40";for(let j=18;j<h;j+=18)c.fillRect(4,j,w-8,3);}
    if(i>=20){for(let j=18;j<h;j+=24){ellipse(c,11,j,2,2,"#f3f5f7");ellipse(c,w-11,j,2,2,"#f3f5f7");}}
    c.fillStyle=col;c.fillRect(0,0,w,13);c.strokeStyle="#263447";c.lineWidth=1;c.strokeRect(.5,.5,w-1,12);c.restore();
  }
  function ball(c,i,r){
    c.save();
    const col=i===0?"#f28b36":i===1?"#f4f2e9":i===2?"#b9dc46":colors[i];
    ellipse(c,0,0,r,r,col,"#273042",1);
    c.beginPath();c.arc(0,0,r-.7,0,TAU);c.clip();
    c.strokeStyle="#263447";c.lineWidth=r*.12;
    if(i===33){
      c.fillStyle="#fff";c.fillRect(-r,-r,2*r,2*r);
      c.beginPath();c.arc(0,0,r,-Math.PI/2,Math.PI/2);c.fillStyle="#20242c";c.fill();
      ellipse(c,0,-r/2,r/2,r/2,"#20242c");ellipse(c,0,r/2,r/2,r/2,"white");
      ellipse(c,0,-r/2,r*.13,r*.13,"white");ellipse(c,0,r/2,r*.13,r*.13,"#20242c");
    }else if(i===34){
      ellipse(c,-r*.32,-r*.22,r*.09,r*.14,"#263447");ellipse(c,r*.32,-r*.22,r*.09,r*.14,"#263447");
      c.beginPath();c.arc(0,0,r*.50,.15,Math.PI-.15);c.stroke();
    }else if(i%3===0){
      c.beginPath();c.moveTo(-r,0);c.lineTo(r,0);c.moveTo(0,-r);c.lineTo(0,r);
      c.moveTo(-r,-r);c.quadraticCurveTo(0,0,-r,r);c.moveTo(r,-r);c.quadraticCurveTo(0,0,r,r);c.stroke();
    }else if(i%3===1){
      const pent=(x,y,s)=>path(c,entries(5,k=>[x+Math.cos(k*TAU/5-Math.PI/2)*s,y+Math.sin(k*TAU/5-Math.PI/2)*s]),"#263447");
      pent(0,0,r*.4);for(let k=0;k<5;k++)pent(Math.cos(k*TAU/5)*r*.94,Math.sin(k*TAU/5)*r*.94,r*.35);
    }else{
      c.strokeStyle="#fff";c.lineWidth=r*.16;c.beginPath();c.arc(-r*.9,0,r*.76,-1.2,1.2);c.stroke();c.beginPath();c.arc(r*.9,0,r*.76,Math.PI-1.2,Math.PI+1.2);c.stroke();
    }
    c.restore();
  }
  function hoop(c,i,front){
    c.save();c.lineCap="round";c.strokeStyle=i===0?"#e44e42":colors[i];c.lineWidth=6;
    c.beginPath();c.ellipse(0,0,42,11,0,front?0:Math.PI,front?Math.PI:TAU);c.stroke();
    if(i>=8){c.setLineDash([5,9]);c.strokeStyle="#ffffffb0";c.lineWidth=2;c.stroke();}
    c.restore();
  }
  function character(c,i,face=1,jump=false){
    c.save();c.scale(face,1);const col=["#72b878","#f3b8cb","#9daac5","#e88e48","#e5e9f3","#83c459","#bc9af0"][i];
    const leg=jump?4:0;
    ellipse(c,-9,16+leg,7,4,"#354454");ellipse(c,9,16-leg,7,4,"#354454");
    if(i===3){path(c,[[-15,-6],[-18,-20],[-5,-12]],col);path(c,[[5,-12],[15,-20],[17,-6]],col);}
    if(i===2){c.fillStyle=col;c.fillRect(-15,-15,30,28);c.strokeStyle="#39475b";c.strokeRect(-15,-15,30,28);}
    else ellipse(c,0,0,17,15,col,"#344457",1.4);
    if(i===0)path(c,[[-3,-15],[-10,-23],[1,-20],[7,-24],[6,-14]],"#438b55");
    if(i===4)ellipse(c,3,-2,12,11,"#83bfdd","#344457",1);
    ellipse(c,4,-3,3,4,"#243447");ellipse(c,12,-3,3,4,"#243447");
    ellipse(c,8,6,4,2,"#ffffff99");c.restore();
  }
  function background(c,kind,w,h) {
    const g=groups.find(g=>g.kind==="background");if(!g)return false;
    const i=selected("background"), legacy=g.items.filter(x=>x.value!==null).length;
    if(i<legacy)return false;
    const [name,top,bottom]=scenes[i-legacy];
    scene(c,w,h,top,bottom,i-legacy);return true;
  }
  function scene(c,w,h,top,bottom,i){
    const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,top);grad.addColorStop(1,bottom);c.fillStyle=grad;c.fillRect(0,0,w,h);
    ellipse(c,w*.76,h*.20,w*.09,w*.09,"#ffffff65");
    for(let row=0;row<3;row++){
      const pts=[[0,h]];for(let x=0;x<=w+1;x+=w/12)pts.push([x,h*(.57+row*.12)+Math.sin(x/w*9+i+row)*h*.08]);pts.push([w,h]);path(c,pts,["#ffffff28","#21354c24","#132b3e32"][row]);
    }
  }
  function preview(canvas,g,i){
    const c=canvas.getContext("2d");c.clearRect(0,0,84,54);c.save();c.translate(42,27);
    if(g.kind==="bird"||g.kind==="caveBird"){c.scale(1.35,1.35);bird(c,i,0,g.kind==="caveBird"?["#ed718c","#55a6e9","#e9bd43","#66ba75","#303b4b","#a57b59","#4fbf77","#303035"][i]:null);}
    if(g.kind==="pipe")pipe(c,i,-16,-23,32,48);
    if(g.kind==="ball")ball(c,i,19);
    if(g.kind==="hoop"){c.scale(.8,.8);hoop(c,i,false);hoop(c,i,true);}
    if(g.kind==="character")character(c,i);
    if(g.kind==="block"){path(c,[[-27,-8],[0,-22],[27,-8],[0,5]],colors[i]);path(c,[[-27,-8],[0,5],[0,23],[-27,10]],colors[i]+"aa");path(c,[[0,5],[27,-8],[27,10],[0,23]],colors[i]+"77");}
    if(g.kind==="background"){
      c.restore();const count=g.items.filter(x=>x.value!==null).length;
      if(i>=count){const s=scenes[i-count];scene(c,84,54,s[1],s[2],i-count);return;}
      const value=g.items[i].value;
      const nativeColors={day:["#78cde6","#dceac8"],night:["#253f68","#56618b"],sky:["#7cd7f5","#d4f5ff"],sunset:["#e98a93","#ffcf8a"],mint:["#9ce5bd","#dcffdc"],classic:["#f6f0df","#e8dfc8"]};
      const [a,b]=nativeColors[value];scene(c,84,54,a,b,i);
      const src=game==="flappy-bird"?"assets/flappy-bird/sprites/background-"+value+".png":game==="doodle-jump"?"assets/doodle-jump/backgrounds/"+(value==="classic"?"classic-paper.png":value+".svg"):null;
      if(src){const image=new Image();image.onload=()=>{c.clearRect(0,0,84,54);c.drawImage(image,0,0,84,54);};image.src=src;}
      return;
    }
    c.restore();
  }
  function prepare(){
    for(const g of groups){
      const el=g.legacy&&document.getElementById(g.legacy);
      if(!el)continue;
      for(const it of g.items)if(it.value!==null&&![...el.options].some(o=>o.value===it.value))el.add(new Option(it.name,it.value));
      el.closest("label")?.setAttribute("hidden","");
      el.closest("label")?.classList.add("msh-legacy-option");
    }
    if(game==="flappy-dunk"){const label=document.getElementById("ball")?.closest("label");label?.setAttribute("hidden","");label?.classList.add("msh-legacy-option");}
  }
  function mount(){
    const anchor=document.querySelector("#game-content #background, #game-content #theme, #game-content #skin")||document.querySelector("#background,#theme,#skin");
    if(!anchor||!groups.length)return;
    const cloud=window.MSHCloud;
    cloud.registerEquipment(game,Object.fromEntries(groups.map(g=>[g.kind,data[g.kind]?.selected])));
    const panel=document.createElement("details");panel.className="msh-skins";
    const summary=document.createElement("summary");summary.textContent="Choose Skins";panel.append(summary);
    const tabs=document.createElement("div");tabs.className="msh-skin-tabs";
    const grid=document.createElement("div");grid.className="msh-skin-grid";panel.append(tabs,grid);
    anchor.closest("label").after(panel);
    let active=0;
    function sync(g){
      const el=g.legacy&&document.getElementById(g.legacy);
      const it=g.items[state(g).selected];
      if(el){const value=it.value??g.items[0].value;if(el.value!==value){el.value=value;el.dispatchEvent(new Event("change"));}}
    }
    function render(){
      tabs.replaceChildren();grid.replaceChildren();
      groups.forEach((g,j)=>{
        const b=document.createElement("button");b.type="button";b.textContent=g.label;b.setAttribute("aria-pressed",String(j===active));b.onclick=()=>{active=j;render();};tabs.append(b);
      });
      if(game==="no-spike-touch"){
        const b=document.createElement("button");b.type="button";b.textContent="Cave Light";b.setAttribute("aria-pressed",String(active===groups.length));b.onclick=()=>{active=groups.length;render();};tabs.append(b);
      }
      if(active===groups.length){
        const info=document.createElement("p");info.textContent="Level "+light()+" / 10 · "+Math.round(100+(light()-1)*120/9)+" px";grid.append(info);
        const b=document.createElement("button");b.type="button";b.textContent=light()===10?"Maximum level":"Upgrade +1";b.disabled=light()===10;b.onclick=()=>{data.light=light()+1;save();const note=document.getElementById("light");if(note)note.textContent="Cave flashlight: Level "+light()+" · "+Math.round(100+(light()-1)*120/9)+" px";render();};grid.append(b);return;
      }
      const g=groups[active],d=state(g);
      g.items.forEach((it,i)=>{
        const b=document.createElement("button");b.type="button";b.className="msh-skin-card";b.setAttribute("aria-pressed",String(d.selected===i));
        const pic=document.createElement("canvas");pic.width=84;pic.height=54;pic.setAttribute("aria-hidden","true");preview(pic,g,i);
        const title=document.createElement("span");title.textContent=it.name;
        const status=document.createElement("small");status.textContent=d.selected===i?"Equipped":d.unlocked.includes(i)?"Equip":"🔒 Unlock";
        b.append(pic,title,status);b.onclick=async()=>{
          b.disabled=true;
          const uid=cloud.snapshot().user?.uid;
          try {
            if(!cloud.isOwned(game,g.kind,i)) await cloud.unlock(game,g.kind,i);
            if(!uid||cloud.snapshot().user?.uid!==uid)throw new Error("Account changed.");
            await cloud.equipSkin(game,g.kind,i);sync(g);render();
          } catch(e){ alert("Unable to choose skin: "+e.message);b.disabled=false; }
        };grid.append(b);
      });
    }
    groups.forEach(sync);render();
    window.MSHCloud.subscribe(()=>{groups.forEach(sync);render();});
    if(game==="doodle-jump")document.getElementById("reset-settings")?.addEventListener("click",async()=>{try{await cloud.equipSkin(game,"background",0);render();}catch(e){alert("Unable to synchronize background reset: "+e.message);}});
  }
  window.MSHCosmetics={catalog,selected,legacyValue,light,prepare,mount,bird,pipe,ball,hoop,character,background,colors};
})();
