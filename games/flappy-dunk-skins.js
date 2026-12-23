(() => {
 const groups = {"ball": ["classic", "baseball", "beach", "black-gold", "bowling", "brain", "diamond", "disc", "eight-ball", "eyeball", "fire", "galaxy", "holiday", "lifebuoy", "lime", "midnight", "moon", "ocean", "pizza", "planet", "poker", "rainbow", "rose", "scarlet", "smile", "snow", "soccer", "spiral", "sunshine", "tennis", "tiger", "violet", "volleyball", "watermelon", "yin-yang"], "hoop": ["classic", "cheese", "copper", "galaxy", "ice", "lime", "midnight", "neon", "ocean", "orange", "rainbow", "rose", "smile", "snow", "sunshine", "violet"], "background": ["sky", "candy", "dawn", "desert", "forest", "ice", "mint", "night", "ocean", "space", "storm", "sunset"]};
 const root = 'assets/flappy-dunk/skins/';
 const folders = {ball:'balls',hoop:'hoops',background:'backgrounds'};
 const images = new Map();
 function read(k,d){try{return localStorage.getItem(k)??d}catch{return d}}
 const key=k=>'msh.dunk.svg.'+k;
 const legacySelected=k=>read(key(k),groups[k][0]);
 const selected=k=>window.MSHCloud.selectedSkin("flappy-dunk",k,legacySelected(k));
 function image(path){if(!images.has(path)){const i=new Image();i.src=root+path;images.set(path,i)}return images.get(path)}
 function paint(ctx,path,x,y,w,h){const i=image(path);if(i.complete&&i.naturalWidth){ctx.drawImage(i,x,y,w,h);return true}return false}
 for(const [k,ids] of Object.entries(groups))for(const id of ids){if(k==='hoop'){image('hoops/'+id+'-front.svg');image('hoops/'+id+'-back.svg')}else image(folders[k]+'/'+id+'.svg')}
 window.DunkSkins={selected,legacyValue:k=>selected(k),ball(ctx,id,r){if(!paint(ctx,'balls/'+id+'.svg',-r*48/43,-r*48/43,r*96/43,r*96/43)){ctx.fillStyle='#f59a38';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill()}},hoop(ctx,id,front,r){const h=48*r/6.5;paint(ctx,'hoops/'+id+(front?'-front':'-back')+'.svg',-55.65,1.5-h/2,111.3,h)},background(ctx,k,w,h){paint(ctx,'backgrounds/'+selected(k)+'.svg',0,0,w,h)}};
 function unlocked(k){return new Set(window.MSHCloud.ownedIds("flappy-dunk",k))}
 function init(){
 const toolbar=document.querySelector('.toolbar');if(!toolbar)return;
 const cloud=window.MSHCloud;
 cloud.registerEquipment('flappy-dunk',Object.fromEntries(Object.keys(groups).map(k=>[k,legacySelected(k)])));
 for(const id of ['ball','background']){const e=document.getElementById(id);if(e)e.closest('label').hidden=true}
 const panel=document.createElement('details');panel.className='msh-skins';panel.innerHTML='<summary>Choose Skins</summary>';
 const tabs=document.createElement('div');tabs.className='dunk-skin-tabs';tabs.setAttribute('role','tablist');
 const grid=document.createElement('div');grid.className='dunk-skin-grid';grid.setAttribute('role','tabpanel');
 let active='ball';const buttons={};
 function render(){const k=active;const owned=unlocked(k);grid.replaceChildren();for(const [id,b] of Object.entries(buttons)){b.setAttribute('aria-selected',String(id===k));b.tabIndex=id===k?0:-1}
 for(const id of groups[k]){const b=document.createElement('button');b.type='button';const img=document.createElement('img');img.src=root+folders[k]+'/'+id+(k==='hoop'?'-front':'')+'.svg';img.alt='';const name=document.createElement('span');name.textContent=id.replaceAll('-',' ');const status=document.createElement('strong');const equipped=selected(k)===id;status.textContent=equipped?'Equipped':owned.has(id)?'Equip':'🔒 Unlock';b.append(img,name,status);b.setAttribute('aria-pressed',String(equipped));b.onclick=async()=>{b.disabled=true;const uid=cloud.snapshot().user?.uid;try{if(!cloud.isOwned('flappy-dunk',k,id))await cloud.unlock('flappy-dunk',k,id);if(!uid||cloud.snapshot().user?.uid!==uid)throw new Error('Account changed.');await cloud.equipSkin('flappy-dunk',k,id);render();}catch(e){alert('Unable to choose skin: '+e.message);b.disabled=false;}};grid.append(b)}}
 for(const [k,label] of Object.entries({ball:'Balls',hoop:'Hoops',background:'Backgrounds'})){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('role','tab');b.onclick=()=>{active=k;grid.scrollTop=0;render()};buttons[k]=b;tabs.append(b)}
 tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const keys=Object.keys(buttons);active=keys[(keys.indexOf(active)+(e.key==='ArrowRight'?1:2))%3];render();buttons[active].focus()});
 panel.append(tabs,grid);toolbar.prepend(panel);render();window.MSHCloud.subscribe(render);}
 window.DunkSkins.mount=init;
})();