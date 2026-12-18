/* Music Session Hub — original, procedurally drawn cosmetics. No APK graphics. */
(() => {
  "use strict";
  const colors = ["#f59f48","#36c5c8","#9f82fa","#ee7195","#8acc76","#f7ce56","#778ee8","#eb675c","#79dacf","#a8b5cb","#fd8baf","#a5e453","#e7a76c","#69a4ef","#d5a4f5","#e8edf7","#c58a6e","#5dd8ad","#d86bd4","#89c4fb","#f8df87","#f15f68","#77a888","#b3a0ff","#2f425b","#92e4ea","#f9a763","#98a7ba","#e3b0ff","#e7f686"];
  const names = ["Amber","Lagoon","Amethyst","Coral","Fern","Honey","Indigo","Ember","Mint","Steel","Rose","Lime","Copper","Azure","Orchid","Pearl","Cocoa","Jade","Magenta","Glacier","Sunbeam","Scarlet","Sage","Lilac","Midnight","Ice","Flame","Silver","Nebula","Citrus"];
  const characterNames = ["Sunfinch","Lagoon Swift","Violet Owl","Coral Puff","Forest Parrot","Honey Bee","Blue Rocket","Ember Dragon","Mint Ghost","Steel UFO","Rose Butterfly","Lime Firefly","Copper Kite","Azure Fish","Orchid Bat","Pearl Robot","Cocoa Penguin","Jade Turtle","Magenta Comet","Glacier Plane","Sun Bird","Scarlet Falcon","Sage Moth","Lilac Jelly","Midnight Raven"];
  const scenes = [
    ["Morning Coast","#b5e8fa","#fdf1cc","#76b6a5","#173e56"],
    ["Peach Dusk","#f5b4a0","#ffdfb2","#c67986","#522b45"],
    ["Deep Ocean","#15394f","#237e91","#215c75","#e8f9ff"],
    ["Pine Valley","#b7e6cb","#e6f2be","#4e957c","#234c44"],
    ["Aurora","#12253e","#287f83","#264f61","#d0fcf1"],
    ["Desert Glow","#f4cf97","#fae4b9","#ce9365","#654b40"],
    ["Cloud Nine","#bcb9f0","#f7def3","#9a9ad1","#473c68"],
    ["Moon Garden","#202d55","#655d96","#41436e","#fcf2fa"],
    ["Candy Sky","#fbc9e6","#cbeaf8","#da9ccb","#61436e"],
    ["Frost Lake","#c3e3ee","#f2fcff","#88b7ce","#21475c"],
    ["Electric Night","#171c38","#543c89","#3d376b","#f4dbff"],
    ["Monochrome Mist","#d8e0e5","#f8f9fb","#a2b0b9","#344654"]
  ];
  const TAU = Math.PI*2;
  function e(c,x,y,rx,ry,fill,stroke=null,w=1){ c.beginPath(); c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}}
  function path(c,pts,color,stroke){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.closePath();c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke();}}
  function ring(c,i,x,y,rx,ry,part="all",width=8) {
    c.save(); c.translate(x,y);
    const start=part==="front"?-Math.PI/2:part==="back"?Math.PI/2:0;
    const end=part==="front"?Math.PI/2:part==="back"?3*Math.PI/2:TAU;
    const a=colors[i%colors.length],b=colors[(i+7)%colors.length];
    function arc(rX,rY,stroke,w,dash=[]){c.beginPath();c.ellipse(0,0,rX,rY,0,start,end);c.lineWidth=w;c.strokeStyle=stroke;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
    const g=c.createLinearGradient(-rx,-ry,rx,ry);g.addColorStop(0,"#ffffff");g.addColorStop(.23,a);g.addColorStop(.8,a);g.addColorStop(1,b);
    arc(rx,ry,"#17273e",width+2);arc(rx,ry,g,width);
    switch(i%6){
      case 0: arc(rx,ry,"#fff9",width*.23);break;
      case 1: arc(rx,ry,b,width*.55,[5,7]);break;
      case 2: arc(rx,ry,"#fff9",width*.25,[2,7]);break;
      case 3: arc(rx,ry,b,width*.40,[18,6]);break;
      case 4: arc(rx,ry,"#17273e99",width*.25,[3,3]);break;
      case 5: arc(rx,ry,"#fff9",width*.32,[10,12]);break;
    }
    c.restore();
  }
  function character(c,i,x,y,scale=1,flap=0,tilt=0) {
    c.save();c.translate(x,y);c.rotate(tilt);c.scale(scale,scale);
    let a=colors[i],b=colors[(i+9)%colors.length],ink="#263346";
    const kind=[0,0,1,2,0,3,4,5,6,7,3,3,8,9,5,7,1,9,4,8,0,0,3,6,1][i];
    if(kind===0||kind===1||kind===2){
      path(c,[[-11,0],[-21,-6],[-17,3],[-22,8],[-10,7]],b,ink);
      e(c,0,0,15,11,a,ink,1.5);
      if(kind===1){path(c,[[-9,-6],[-10,-17],[-2,-10],[7,-16],[10,-6]],a,ink);}
      if(kind===2)e(c,0,5,10,7,"#fff9");
      c.save();c.translate(-6,2);c.rotate(flap);e(c,0,0,9,5,b,ink);c.restore();
      e(c,7,-4,5,5,"white");e(c,9,-4,2.2,2.2,ink);path(c,[[12,-1],[21,2],[12,6]],"#f6bc53",ink);
      if(i%3===0)path(c,[[-7,-9],[-3,-16],[1,-10]],b);
    } else if(kind===3){
      c.save();c.rotate(flap*.5);e(c,-7,-8,10,8,b,ink);e(c,-7,8,10,8,b,ink);c.restore();e(c,1,0,10,7,a,ink);e(c,6,-2,3,3,"white");e(c,7,-2,1.5,1.5,ink);
      c.strokeStyle=ink;c.lineWidth=1.4;c.beginPath();c.moveTo(8,-5);c.lineTo(12,-11);c.moveTo(8,-4);c.lineTo(15,-7);c.stroke();
    } else if(kind===4){
      path(c,[[-13,-7],[4,-12],[19,0],[4,12],[-13,7]],a,ink);
      path(c,[[-12,-6],[-19,-13],[-6,-12]],b,ink);path(c,[[-12,6],[-19,13],[-6,12]],b,ink);
      e(c,4,0,6,6,"#e6fcff",ink);path(c,[[-14,-4],[-24,0],[-14,4]],"#ffd368");
    } else if(kind===5){
      path(c,[[-8,-1],[-18,-15],[-15,4],[-8,9]],b,ink);path(c,[[-3,0],[-12,13],[4,7]],b,ink);e(c,0,0,13,9,a,ink);path(c,[[1,-5],[4,-14],[8,-6]],a,ink);e(c,7,-2,4,4,"#fff");e(c,8,-2,2,2,ink);
    } else if(kind===6){
      c.beginPath();c.moveTo(-13,10);c.lineTo(-13,-1);c.quadraticCurveTo(-13,-15,0,-15);c.quadraticCurveTo(15,-15,15,0);c.lineTo(15,10);c.lineTo(7,6);c.lineTo(0,12);c.lineTo(-7,6);c.closePath();c.fillStyle=a;c.fill();c.strokeStyle=ink;c.stroke();e(c,3,-4,3,4,ink);e(c,10,-4,3,4,ink);
    } else if(kind===7){
      e(c,0,3,18,7,a,ink);e(c,2,-4,10,8,b,ink);e(c,5,-5,4,4,"#f3fcff");for(let j=-10;j<=10;j+=10)e(c,j,5,2,2,"#fff");
    } else if(kind===8){
      path(c,[[-19,3],[-3,-9],[20,0],[-3,9]],a,ink);path(c,[[-7,-2],[-15,-15],[6,-3]],b,ink);path(c,[[-7,1],[-15,14],[6,4]],b,ink);e(c,6,-1,3,2,"#e7fbff");
    } else {
      e(c,0,0,14,10,a,ink);path(c,[[-12,0],[-23,-10],[-21,9]],b,ink);e(c,5,-4,5,5,"#fff");e(c,7,-4,2,2,ink);e(c,-4,5,5,3,b);
    }
    c.restore();
  }
  function background(c,index,w,h,t=0){
    const s=scenes[index],g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,s[1]);g.addColorStop(1,s[2]);c.fillStyle=g;c.fillRect(0,0,w,h);
    const dark=[2,4,7,10].includes(index); const sunX=w*.75,sunY=h*.16;
    e(c,sunX,sunY,w*.10,w*.10,dark?"#e0e8ff70":"#fff5c080");
    if(dark){for(let j=0;j<36;j++)e(c,((j*73.27-t*.07)%w+w)%w,(j*31.7)%(h*.7),j%5===0?1.8:0.8,j%5===0?1.8:.8,"#ffffff85");}
    else for(let j=0;j<4;j++){let x=((j*w*.36-t*.12)%(w+100)+w+100)%(w+100)-50,y=h*(.19+.13*(j%3));e(c,x,y,w*.14,h*.027,"#ffffff45");e(c,x+w*.08,y-5,w*.08,h*.037,"#ffffff45");}
    for(let layer=0;layer<2;layer++){
      c.beginPath();c.moveTo(0,h);for(let x=0;x<=w+8;x+=8){let y=h*(.79+layer*.10)+Math.sin(x/w*6+layer*1.5+t*.006)*h*.055+Math.cos(x/w*11+t*.004)*h*.025;c.lineTo(x,y);}c.lineTo(w,h);c.closePath();c.fillStyle=s[3];c.globalAlpha=layer?.55:.32;c.fill();c.globalAlpha=1;
    }
    if(index===2||index===9){c.strokeStyle="#ffffff28";for(let j=0;j<6;j++){c.beginPath();c.moveTo(0,h*(.73+j*.04));c.lineTo(w,h*(.73+j*.04));c.stroke();}}
    return s[4];
  }
  window.CircleArt={names,characterNames,scenes,ring,character,background};
})();
