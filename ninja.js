// Kage Run — runner ninja (jeu n°4 de la page Jeux).
// Basé sur ninja-runner.html : même logique de jeu, habillage et couleurs adaptés au site.
(() => {
const $=id=>document.getElementById(id);
const c=$('nj-canvas'),x=c.getContext('2d'),wrap=$('nj-stage'),msg=$('nj-msg');
const cfgPanel=$('nj-cfg'),helpPanel=$('nj-help');
const NJ_KEY='mangashelf_ninja_v1';
let saved={};try{saved=JSON.parse(localStorage.getItem(NJ_KEY))||{}}catch(e){}
const persist=()=>{try{localStorage.setItem(NJ_KEY,JSON.stringify({hi,cfg}))}catch(e){}};
const FONT='"Bricolage Grotesque","Segoe UI",system-ui,sans-serif';
// Palettes : la scène suit les couleurs du site (clair / sombre)
const PAL={
 light:{ink:'#161a2e',red:'#e0399f',redA:'rgba(224,57,159,.25)',sun:'#e0399f',sunInk:'#fff',cloud:'rgba(255,255,255,.75)',
  halo:['rgba(255,255,255,.9)','rgba(255,255,255,0)'],glow:'#fff',blur:7,
  sky:[['#e4e6ff','#b9b3ff','#fdeefa'],['#dcf5ee','#9cd9cb','#f2fcf7'],['#ffd3e6','#e27bb0','#7b57ad'],['#dbe6ff','#98aef0','#f1f5ff']],
  gnd:[['#5b4fd0','#1b1747'],['#2f7f6e','#0f2b26'],['#8a3f7a','#2a1230'],['#4a5fa8','#161a3a']],
  ridge:['#9a92d8','#6a5fb0','#3f3780'],ceil:['#161a2e','#2c2f52']},
 dark:{ink:'#090a18',red:'#ff6bb5',redA:'rgba(255,107,181,.3)',sun:'#efeaff',sunInk:'#5b4fd0',cloud:'rgba(190,180,255,.16)',
  halo:['rgba(190,180,255,.5)','rgba(190,180,255,0)'],glow:'rgba(214,206,255,.95)',blur:9,
  sky:[['#161246','#3a30a8','#6d58d0'],['#0b2a2a','#16706c','#35a496'],['#241338','#7a3490','#c4569c'],['#0f1a42','#2c47a0','#5d78d8']],
  gnd:[['#4a3fb8','#120f33'],['#237565','#0a211d'],['#7c3070','#1c0b22'],['#3a4d94','#0f1230']],
  ridge:['#6f64cf','#554bb0','#3d3592'],ceil:['#090a18','#1b1d3a']}};
let K=PAL.light,curDark=null;

const W=800,H=300,G=240,PX=80;
let state='ready',score=0,hi=0,speed=6,frame=0,obs=[],lines=[],pops=[],py=G,vy=0,duck=false,next=0,last=0,mtn=0,flash=0,boss=null,bossLvl=0,banner=null,shake=0,rec=false,bgCur=0,bgPrev=0,bgT=60,gdir=1,spawnDir=1,tip=null,seen={},jbuf=0,lastG=0,air=false,parts=[],dist=0;
hi=+saved.hi||0;
const dots=document.createElement('canvas');dots.width=dots.height=8;
const dx=dots.getContext('2d');
let pat=null;
function makePat(){dx.clearRect(0,0,8,8);dx.fillStyle=K.ink;dx.beginPath();dx.arc(4,4,1.5,0,7);dx.fill();pat=x.createPattern(dots,'repeat')}

function reset(){boss=null;bossLvl=0;banner=null;shake=0;flash=0;tip=null;parts=[];jbuf=0;air=false;dist=0;gdir=1;spawnDir=1;score=0;speed=cfg.v0;frame=0;obs=[];pops=[];py=G;vy=0;duck=false;next=60;wrap.classList.remove('inv');
 lines=Array.from({length:14},()=>({x:Math.random()*W,y:Math.random()*G,l:40+Math.random()*90}))}
function start(){reset();state='run';msg.classList.add('hide')}
function jump(){
 if(state==='pause'){pause();return}
 if(state!=='run'){start();return}
 if(py>=G||(frame-lastG<5&&vy>=0)){vy=-13.5;lastG=-99;pops.push({t:'HA!',x:PX+30,y:py-70,a:30})}
 else{jbuf=7;if(cfg.gd){const cy=gdir<0?280-(py-26):py-26;for(const o of obs)if(o.k==='orb'&&!o.u){const oy=o.f?280-o.y:o.y;if(Math.abs(o.x-(PX+18))<38&&Math.abs(oy-cy)<46){o.u=1;vy=-13.5;pops.push({t:'HOP!',x:PX+30,y:py-70,a:30});jbuf=0;break}}}}
}
function setDuck(v){duck=v}
function over(){
 state='over';shake=18;rec=false;
 if(score>hi){rec=true;hi=Math.floor(score);persist();if(window.GamesFX)window.GamesFX.burst(wrap)}
 msg.innerHTML='<b class="nj-big">KO&nbsp;!</b><p>Score '+Math.floor(score)+' · Record '+hi+'</p>'+(rec?'<p class="nj-rec">Nouveau record !</p>':'')+'<p>Espace ou toucher pour rejouer</p>';
 msg.classList.remove('hide');
}
addEventListener('keydown',e=>{if(!active())return;if(!cfgPanel.hidden||!helpPanel.hidden){if(e.code==='Escape'){cfgPanel.hidden=true;helpPanel.hidden=true;wrap.focus()}return}
 if(['Space','ArrowUp','KeyW'].includes(e.code)){e.preventDefault();if(!e.repeat)jump()}
 if(['ArrowDown','KeyS'].includes(e.code)){e.preventDefault();setDuck(true)}
 if(['KeyP','Escape'].includes(e.code))pause();
});
addEventListener('keyup',e=>{if(['ArrowDown','KeyS'].includes(e.code))setDuck(false)});
c.addEventListener('pointerdown',jump);
const jb=$('nj-jump'),db=$('nj-duck');
jb.addEventListener('pointerdown',e=>{e.preventDefault();jump()});
db.addEventListener('pointerdown',e=>{e.preventDefault();setDuck(true)});
['pointerup','pointerleave','pointercancel'].forEach(n=>db.addEventListener(n,()=>setDuck(false)));

function spawn(){
 const r=Math.random();
 const lv=Math.floor(score/450),ev=lv>0?lv%4:-1;
 if(cfg.gd&&score>150&&Math.random()<.3){next=frame+gdSpawn();return}
 if(score>100&&Math.random()<.3){next=frame+combo();return}
 if(score>250&&r>(ev===2?.62:.8)){obs.push({k:'samurai',x:W+20,y:G,w:34,h:64})}else if(score>350&&r>(ev===1?.5:.7)){obs.push({k:'bird',x:W+20,y:G-75,w:36,h:24,ph:Math.random()*6,flap:0})}else if(r<(ev===0?.4:.6)||score<150){
  const n=1+(Math.random()*(score>400?3:2)|0),w=n*22;
  obs.push({k:'spike',x:W+20,y:G,w:w,h:34+Math.random()*16,n});
 }else{
  const hi_=Math.random()<.5;
  obs.push({k:'star',x:W+20,y:G-(hi_?96:50),w:30,h:30,rot:0,hi:hi_});
 }
 next=frame+Math.max(22,(Math.max(290,400-score*.1)+Math.random()*(190-Math.min(110,score*.07)))*(ev===0?.75:1)/speed/cfg.dens);
}
function hitbox(){const h=duck&&py>=G?28:52;return{x:PX+8,y:py-h+4,w:22,h:h-8}}
function update(dt){
 frame+=dt;score+=dt*.2*speed/6;dist+=speed*dt;speed=cfg.v0+(cfg.vmax-cfg.v0)*(1-Math.exp(-score/700));
 if(duck&&py<G)vy+=1.2*cfg.grav*dt;
 vy+=.7*cfg.grav*dt;py+=vy*dt;if(py>=G){py=G;vy=0;lastG=frame;if(air){air=false;puff(8)}if(jbuf>0){jbuf=0;vy=-13.5}else if(Math.random()<.4)puff(1)}else air=true;jbuf=Math.max(0,jbuf-dt);
 
 if(boss)bossUpdate(dt);else if(frame>=next)spawn();
 for(const o of obs)if(o.f===undefined)o.f=spawnDir<0;
 for(const o of obs){o.x-=speed*dt;if(o.k==='star')o.rot+=.4*dt;if(o.k==='bird'){o.ph+=.08*dt;o.y=G-75+Math.sin(o.ph)*28;o.x-=1.5*dt;o.flap+=dt}if(o.k==='fire')o.x-=2.5*dt}
 obs=obs.filter(o=>o.x>-80);
 for(const o of obs)if(TIPS[o.k]&&!seen[o.k]&&o.x<W-10){seen[o.k]=1;tip={t:TIPS[o.k],a:220}}
 if(tip){tip.a-=dt;if(tip.a<=0)tip=null}
 for(const o of obs){
  if(o.k==='portal'&&!o.u&&o.x<PX+20){o.u=1;gdir=-gdir;py=280-py;vy=-vy;pops.push({t:'GRAVITÉ!',x:PX+40,y:100,a:40})}
  else if(o.k==='pad'&&!o.u&&py>G-14&&o.x<PX+30&&o.x+o.w>PX+8){o.u=1;vy=-19;pops.push({t:'BOING!',x:PX+30,y:py-80,a:30})}
 }
 const p=hitbox();if(gdir<0)p.y=280-p.y-p.h;
 for(const o of obs){
  if(o.k==='portal'||o.k==='pad'||o.k==='orb')continue;let b=o.k==='wall'?{x:o.x+2,y:o.y-o.h,w:o.w-4,h:o.h}:o.k==='spike'?{x:o.x+4,y:o.y-o.h+8,w:o.w-8,h:o.h-8}:o.k==='samurai'?{x:o.x+6,y:o.y-o.h+8,w:o.w-12,h:o.h-8}:o.k==='bird'?{x:o.x-14,y:o.y-8,w:28,h:16}:o.k==='fire'?{x:o.x-10,y:o.y-10,w:20,h:20}:{x:o.x-10,y:o.y-10,w:20,h:20};
  if(o.f)b.y=280-b.y-b.h;
  if(p.x<b.x+b.w&&p.x+p.w>b.x&&p.y<b.y+b.h&&p.y+p.h>b.y){if(!cfg.god){over();return}}
 }
 const lvl=Math.floor(score/450);
 wrap.classList.toggle('inv',false);if(banner){banner.a-=dt;if(banner.a<=0)banner=null}
 if(lvl>0&&lvl!==flash){flash=lvl;levelUp(lvl)}
 for(const l of lines){l.x-=(speed*2.2)*dt;if(l.x<-l.l){l.x=W+Math.random()*100;l.y=Math.random()*G}}
 mtn=(mtn+speed*.25*dt)%400;
 for(const q of pops)q.a-=dt;pops=pops.filter(q=>q.a>0);
}
function ink(){x.fillStyle=K.ink;x.strokeStyle=K.ink}
function drawNinja(){
 const run=Math.floor(frame/5)%2,h=duck&&py>=G?28:52,top=py-h;
 ink();
 // écharpe rouge
 x.strokeStyle=K.red;x.lineWidth=5;x.beginPath();
 const ny=top+(duck&&py>=G?8:12);x.moveTo(PX+10,ny);
 for(let i=1;i<=5;i++)x.lineTo(PX+10-i*9,ny+Math.sin(frame/3+i)*4+i*(py<G?-1.5:.5));
 x.stroke();
 // corps
 x.fillStyle=K.ink;
 x.fillRect(PX+6,top+14,24,h-26);
 // jambes
 x.lineWidth=7;x.strokeStyle=K.ink;x.beginPath();
 if(py<G){x.moveTo(PX+14,py-12);x.lineTo(PX+6,py-2);x.moveTo(PX+24,py-12);x.lineTo(PX+32,py-4)}
 else if(duck){x.moveTo(PX+12,py-12);x.lineTo(PX+8,py);x.moveTo(PX+26,py-12);x.lineTo(PX+30,py)}
 else{const a=run?8:-8;x.moveTo(PX+14,py-14);x.lineTo(PX+14+a,py);x.moveTo(PX+24,py-14);x.lineTo(PX+24-a,py)}
 x.stroke();
 // tête
 x.beginPath();x.arc(PX+22,top+8,10,0,7);x.fill();
 x.fillStyle='#fff';x.fillRect(PX+19,top+4,13,4);
 x.fillStyle=K.red;x.fillRect(PX+11,top+1,22,3);
 x.fillStyle=K.ink;x.fillRect(PX+26,top+5,3,2);
}
function bossUpdate(dt){
 boss.t+=dt;
 if(boss.t<40)boss.x=Math.max(W-130,boss.x-5*dt);
 else if(boss.t>boss.dur-40)boss.x+=5*dt;
 if(boss.t>boss.dur){boss=null;score+=200;pops.push({t:'+200',x:W/2-30,y:100,a:50});next=frame+90;return}
 boss.shot-=dt;
 if(boss.shot<=0&&boss.t>40&&boss.t<boss.dur-60){
  const r=Math.random();
  if(r<.4)obs.push({k:'fire',x:boss.x-30,y:G-14,w:28,h:28});
  else if(r<.8)obs.push({k:'fire',x:boss.x-30,y:G-48,w:28,h:28});
  else obs.push({k:'spike',x:W+20,y:G,w:44,h:40,n:2});
  boss.shot=450/speed+Math.random()*20;
 }
}
function drawSam(o){
 const a=Math.floor(frame/8)%2,t=o.y-o.h,cx=o.x+17;
 x.fillStyle=K.ink;x.strokeStyle=K.ink;
 x.beginPath();x.moveTo(cx-17,o.y);x.lineTo(cx-10,t+22);x.lineTo(cx+10,t+22);x.lineTo(cx+17,o.y);x.closePath();x.fill();
 x.fillRect(cx-9,t+14,18,16);
 x.beginPath();x.arc(cx,t+8,9,0,7);x.fill();
 x.fillRect(cx-3,t-6,6,6);
 x.fillStyle='#fff';x.fillRect(cx-8,t+6,9,3);
 x.fillStyle=K.red;x.fillRect(cx-9,t+22,18,3);
 x.lineWidth=3;x.strokeStyle=K.ink;x.beginPath();x.moveTo(cx-6,t+24);x.lineTo(cx-30,t+(a?10:18));x.stroke();
}
function drawBird(o){
 const f=Math.sin(o.flap*.5)*14;
 ink();x.beginPath();x.ellipse(o.x,o.y,15,9,0,0,7);x.fill();
 x.beginPath();x.moveTo(o.x-10,o.y);x.lineTo(o.x+6,o.y-6-f);x.lineTo(o.x+16,o.y);x.closePath();x.fill();
 x.beginPath();x.moveTo(o.x-14,o.y-2);x.lineTo(o.x-27,o.y+3);x.lineTo(o.x-14,o.y+5);x.closePath();x.fill();
 x.beginPath();x.moveTo(o.x+14,o.y);x.lineTo(o.x+30,o.y+5);x.lineTo(o.x+14,o.y+4);x.closePath();x.fill();
 x.fillStyle=K.red;x.beginPath();x.moveTo(o.x-10,o.y-7);x.lineTo(o.x-8,o.y-16);x.lineTo(o.x-3,o.y-8);x.closePath();x.fill();
 x.fillStyle='#fff';x.beginPath();x.arc(o.x-8,o.y-2,3,0,7);x.fill();
 x.fillStyle=K.red;x.beginPath();x.arc(o.x-9,o.y-2,1.5,0,7);x.fill();
}
function drawFire(o){
 x.fillStyle=K.red;x.strokeStyle=K.ink;x.lineWidth=3;
 x.beginPath();x.moveTo(o.x+8,o.y-9);x.lineTo(o.x+42,o.y);x.lineTo(o.x+8,o.y+9);x.closePath();x.fill();x.stroke();
 x.beginPath();x.arc(o.x,o.y,13,0,7);x.fill();x.stroke();
 x.fillStyle='#fff';x.beginPath();x.arc(o.x-2,o.y,5,0,7);x.fill();
}
function drawBoss(){
 if(!boss)return;
 const bx=boss.x,by=G,sh=Math.sin(frame/6)*2;
 ink();
 x.fillRect(bx-10,by-110+sh,80,90);
 x.fillRect(bx,by-30,25,30);x.fillRect(bx+35,by-30,25,30);
 x.lineWidth=10;x.strokeStyle=K.ink;x.beginPath();x.moveTo(bx-10,by-80);x.lineTo(bx-42,by-(boss.shot<15?125:60));x.stroke();
 x.lineWidth=4;
 x.fillStyle='#fff';
 x.beginPath();x.moveTo(bx+8,by-148+sh);x.lineTo(bx+2,by-184+sh);x.lineTo(bx+22,by-155+sh);x.closePath();x.fill();x.stroke();
 x.beginPath();x.moveTo(bx+52,by-148+sh);x.lineTo(bx+58,by-184+sh);x.lineTo(bx+38,by-155+sh);x.closePath();x.fill();x.stroke();
 x.fillStyle=K.red;x.beginPath();x.arc(bx+30,by-130+sh,28,0,7);x.fill();x.stroke();
 x.fillStyle='#fff';x.fillRect(bx+8,by-140+sh,14,7);x.fillRect(bx+38,by-140+sh,14,7);
 x.fillStyle=K.ink;x.fillRect(bx+13,by-139+sh,5,5);x.fillRect(bx+42,by-139+sh,5,5);
 x.fillRect(bx+10,by-120+sh,40,10);
 x.fillStyle='#fff';for(let i=0;i<4;i++)x.fillRect(bx+13+i*9,by-120+sh,5,5);
 x.fillStyle='#fff';x.fillRect(16,16,180,12);x.fillStyle=K.red;x.fillRect(16,16,180*(1-boss.t/boss.dur),12);
 x.strokeStyle=K.ink;x.lineWidth=3;x.strokeRect(16,16,180,12);
}
const EV=['RAFALE DE SHURIKENS','TEMPÊTE DE VENT','HORDE DE SAMOURAÏS','BOSS : ONI GÉANT'];
function levelUp(l){const k=l%4;banner={t:'NIVEAU '+(l+1),s:EV[k],a:100};shake=0;if(k===3&&!boss&&cfg.boss)boss={x:W+60,t:0,dur:600,shot:60}}
function decoBamboo(){
 const s=dist*.45;
 x.save();x.globalAlpha=.18*ga;x.fillStyle=K.ink;
 for(let i=0;i<5;i++){const bx=((i*210-s)%1050+1050)%1050-60,h=90+(i*37)%60;
  x.fillRect(bx,G-h,6,h);for(let j=1;j<4;j++)x.fillRect(bx-2,G-h*j/4,10,2);
  x.beginPath();x.moveTo(bx+6,G-h+10);x.lineTo(bx+34,G-h+2);x.lineTo(bx+6,G-h+18);x.fill()}
 const tx=((1500-s*.8)%1900+1900)%1900-200;
 x.fillStyle=K.red;x.fillRect(tx,G-110,10,110);x.fillRect(tx+90,G-110,10,110);x.fillRect(tx-14,G-122,128,12);
 x.restore();
 
}
const BIO=['MONTAGNES','FORÊT DE BAMBOUS','VILLAGE','GORGES'],TINT=['rgba(0,0,0,0)','rgba(0,0,0,0)','rgba(0,0,0,0)','rgba(0,0,0,0)'];
const sLv=$('nj-level'),sZone=$('nj-zone'),sSp=$('nj-speed'),sSc=$('nj-score'),sHi=$('nj-hi');
let ga=1;
const BIO_FR=['Montagnes','Forêt de bambous','Village','Gorges'];
let lastHud={};
function hudDom(){
 const l=Math.floor(score/450)+1,z=BIO_FR[bgCur],s=Math.floor(score);
 if(lastHud.l!==l){sLv.textContent=l;lastHud.l=l}
 if(lastHud.z!==z){sZone.textContent=z;lastHud.z=z}
 if(lastHud.s!==s){sSc.textContent=s;lastHud.s=s}
 if(lastHud.h!==hi){sHi.textContent=hi;lastHud.h=hi}
 const p=Math.round(Math.max(0,(speed-cfg.v0)/Math.max(1,cfg.vmax-cfg.v0)*100));
 if(lastHud.p!==p){sSp.style.width=p+'%';lastHud.p=p}
}
function pause(){
 if(state==='run'){state='pause';msg.innerHTML='<b class="nj-big">PAUSE</b><p>Espace ou toucher pour reprendre</p>';msg.classList.remove('hide')}
 else if(state==='pause'){state='run';msg.classList.add('hide')}
}
function layer(b,a){
 ga=a;const s=dist;
 if(b===1){decoBamboo();return}
 x.save();x.globalAlpha=a*.6;x.strokeStyle=K.ink;
 if(b===0){
  const fx=((900-s*.12)%1400+1400)%1400-300;
  x.fillStyle=pat;x.lineWidth=3;
  x.beginPath();x.moveTo(fx,G);x.lineTo(fx+160,70);x.lineTo(fx+320,G);x.closePath();x.fill();x.stroke();
  x.fillStyle='#fff';x.lineWidth=2;
  x.beginPath();x.moveTo(fx+124,93);x.lineTo(fx+160,70);x.lineTo(fx+196,93);x.lineTo(fx+176,101);x.lineTo(fx+160,92);x.lineTo(fx+144,102);x.closePath();x.fill();x.stroke();
 }else if(b===2){
  x.fillStyle=K.ink;
  for(let i=0;i<2;i++){
   const px=((i*650-s*.5)%1300+1300)%1300-150,cx=px+55;
   x.globalAlpha=a*.22;
   for(let t=0;t<3;t++){const w=110-t*26,y=G-22-t*40;
    x.beginPath();x.moveTo(cx-w/2-14,y);x.lineTo(cx-w/4,y-18);x.lineTo(cx+w/4,y-18);x.lineTo(cx+w/2+14,y);x.closePath();x.fill();
    x.fillRect(cx-w/2+8,y,w-16,22)}
   x.fillRect(cx-2,G-144,4,26);
  }
  x.globalAlpha=a*.5;x.fillStyle=K.red;x.lineWidth=2;
  for(let j=0;j<6;j++){x.beginPath();x.arc(((j*150-s*1.3)%900+900)%900-20,G-95+Math.sin(frame/20+j)*3,9,0,7);x.fill();x.stroke()}
 }else{
  x.fillStyle=pat;x.lineWidth=3;
  for(let i=0;i<4;i++){
   const rx=((i*260-s*.7)%1040+1040)%1040-80,hh=120+(i*53)%70,w=50+(i*29)%30;
   x.beginPath();x.moveTo(rx,G);x.lineTo(rx+4,G-hh);x.lineTo(rx+w-6,G-hh+10);x.lineTo(rx+w,G);x.closePath();x.fill();x.stroke()}
 }
 x.restore();
}
function drawDeco(){
 const cur=Math.floor(score/300)%4;
 if(cur!==bgCur){bgPrev=bgCur;bgCur=cur;bgT=score>10?0:60;if(score>10)pops.push({t:BIO[cur],x:W/2-90,y:210,a:70})}
 bgT=Math.min(60,bgT+1);
 const k=bgT/60;
 if(k<1)layer(bgPrev,1-k);
 layer(bgCur,k);
 x.fillStyle=TINT[bgCur];x.fillRect(0,0,W,G);
 x.fillStyle=K.sunInk;x.font='bold 54px serif';x.textAlign='center';x.fillText('影',640,113);x.textAlign='left';
}
function gdSpawn(){
 const q=Math.random(),X=W+20;
 if(q>.7&&score>400&&!boss){obs.push({k:'portal',x:X,y:140,w:24,h:200});spawnDir=-spawnDir;return 55}
 if(q<.5){const n=Math.round(speed*50/22);obs.push({k:'spike',x:X,y:G,w:n*22,h:26,n});obs.push({k:'orb',x:X+n*11,y:G-80});return Math.round(n*22/speed)+40}
 obs.push({k:'pad',x:X,y:G,w:36,h:8});obs.push({k:'wall',x:X+speed*15,y:G,w:30,h:155});return 70;
}
function drawPortal(o){
 const t=frame/6;x.save();x.translate(o.x,140);
 x.fillStyle=K.redA;x.beginPath();x.ellipse(0,0,16,100,0,0,7);x.fill();
 x.strokeStyle=K.ink;x.lineWidth=6;x.stroke();
 x.strokeStyle=K.red;x.lineWidth=3;x.stroke();
 x.fillStyle=K.ink;for(let i=0;i<3;i++){const y=((t*8+i*60)%180)-90;x.beginPath();x.moveTo(-9,y+8);x.lineTo(0,y-6);x.lineTo(9,y+8);x.closePath();x.fill()}
 x.restore();
}
function drawPad(o){
 x.fillStyle=K.ink;x.fillRect(o.x,o.y-6,o.w,6);
 x.fillStyle=K.red;x.strokeStyle=K.ink;x.lineWidth=2;x.beginPath();x.moveTo(o.x+6,o.y-6);x.lineTo(o.x+o.w/2,o.y-18);x.lineTo(o.x+o.w-6,o.y-6);x.closePath();x.fill();x.stroke();
}
function drawOrb(o){
 const r=12+Math.sin(frame/6)*2;x.globalAlpha=o.u?.3:1;x.strokeStyle=K.ink;x.lineWidth=3;
 x.beginPath();x.arc(o.x,o.y,r+5,0,7);x.stroke();
 x.fillStyle=K.red;x.beginPath();x.arc(o.x,o.y,r,0,7);x.fill();x.stroke();x.globalAlpha=1;
}
function drawWall(o){
 const g2=x.createLinearGradient(o.x,0,o.x+o.w,0);g2.addColorStop(0,'#6d6a78');g2.addColorStop(.5,'#aaa7b6');g2.addColorStop(1,'#46434f');x.fillStyle=g2;x.fillRect(o.x,o.y-o.h,o.w,o.h);x.strokeStyle=K.ink;x.lineWidth=3;x.strokeRect(o.x,o.y-o.h,o.w,o.h);
 x.fillStyle='#fff';for(let i=1;i<5;i++)x.fillRect(o.x+4,o.y-o.h+i*o.h/5,o.w-8,2);
 x.fillStyle=K.red;x.fillRect(o.x,o.y-o.h,o.w,8);
}
const TIPS={orb:'ORBE : re-saute en l’air !',pad:'PAD : rebond automatique !',portal:'PORTAIL : la gravité s’inverse !',bird:'OISEAU-DÉMON : baisse-toi ou saute !',samurai:'SAMOURAÏ : saute haut !',star:'SHURIKEN : baisse-toi (↓) !'};
function drawTip(){
 if(!tip||state!=='run')return;
 x.save();x.globalAlpha=Math.min(1,tip.a/30);x.font='800 24px '+FONT;x.textAlign='center';
 const w=x.measureText(tip.t).width+28;
 x.fillStyle='#fff';x.strokeStyle=K.ink;x.lineWidth=3;x.fillRect(W/2-w/2,262,w,30);x.strokeRect(W/2-w/2,262,w,30);
 x.fillStyle=K.ink;x.fillText(tip.t,W/2,285);x.restore();
}
function combo(){
 const X=W+20,u=speed*20,q=Math.random();
 if(q<.34){for(let i=0;i<3;i++)obs.push({k:'spike',x:X+i*u*1.1,y:G,w:22,h:40,n:1});return Math.round(u*2.2/speed)+45}
 if(q<.67||score<300){obs.push({k:'star',x:X,y:G-50,w:30,h:30,rot:0});obs.push({k:'star',x:X+u*1.3,y:G-96,w:30,h:30,rot:0});return Math.round(u*1.3/speed)+45}
 obs.push({k:'samurai',x:X,y:G,w:34,h:64});obs.push({k:'spike',x:X+u*2.25,y:G,w:44,h:40,n:2});return Math.round(u*2.25/speed)+45;
}
function ridge(off,base,amp,col,a){
 x.globalAlpha=a;x.fillStyle=col;x.beginPath();x.moveTo(0,G);
 for(let i=0;i<=W;i+=8){const u=i+off;x.lineTo(i,base-amp*(Math.sin(u*.008)+.55*Math.sin(u*.021+1.3)+.25*Math.sin(u*.05+.4)))}
 x.lineTo(W,G);x.closePath();x.fill();x.globalAlpha=1;
}
function drawBg2(){
 const k=bgT/60,bs=[[bgPrev,1],[bgCur,k]];
 for(const [b,a] of bs){if(a<=0)continue;const p=K.sky[b],g=x.createLinearGradient(0,0,0,G);g.addColorStop(0,p[0]);g.addColorStop(.6,p[1]);g.addColorStop(1,p[2]);x.globalAlpha=a;x.fillStyle=g;x.fillRect(0,0,W,G)}
 x.globalAlpha=1;
 const hg=x.createRadialGradient(640,95,10,640,95,150);hg.addColorStop(0,K.halo[0]);hg.addColorStop(1,K.halo[1]);
 x.fillStyle=hg;x.fillRect(440,0,400,G);
 x.fillStyle=K.sun;x.beginPath();x.arc(640,95,42,0,7);x.fill();x.strokeStyle=K.ink;x.lineWidth=3;x.stroke();
 x.fillStyle=K.cloud;
 for(let i=0;i<4;i++){const cx=((i*300-frame*.25*(1+i%2*.4)-dist*.02)%1200+1200)%1200-200,cy=62+(i*37)%60;
  for(let j=0;j<4;j++){x.beginPath();x.ellipse(cx+j*26,cy+(j%2)*5,34,12+j%2*4,0,0,7);x.fill()}}
 ridge(dist*.05,170,55,K.ridge[0],.55);
 ridge(dist*.12+300,195,45,K.ridge[1],.7);
 ridge(dist*.3+700,220,28,K.ridge[2],.85);
 const mg=x.createLinearGradient(0,150,0,G);mg.addColorStop(0,'rgba(255,255,255,0)');mg.addColorStop(1,'rgba(255,255,255,.35)');x.fillStyle=mg;x.fillRect(0,150,W,G-150);
 x.strokeStyle='rgba(255,255,255,.4)';x.lineWidth=1.5;
 for(const l of lines){x.beginPath();x.moveTo(l.x,l.y);x.lineTo(l.x+l.l,l.y);x.stroke()}
 for(const [b,a] of bs){if(a<=0)continue;const c=K.gnd[b],g=x.createLinearGradient(0,G,0,H);g.addColorStop(0,c[0]);g.addColorStop(1,c[1]);x.globalAlpha=a;x.fillStyle=g;x.fillRect(0,G,W,H-G)}
 x.globalAlpha=1;ink();x.fillRect(0,G,W,3);
 x.fillStyle='rgba(255,255,255,.18)';x.fillRect(0,G+3,W,2);
 x.fillStyle='rgba(0,0,0,.25)';
 for(let i=0;i<22;i++){const gx=((i*83-dist)%(W+83)+W+83)%(W+83)-40;x.beginPath();x.ellipse(gx,G+16+(i*7)%30,10+(i%3)*5,2.5,0,0,7);x.fill()}
}
function drawCeil2(){
 const g=x.createLinearGradient(0,0,0,40);g.addColorStop(0,K.ceil[0]);g.addColorStop(1,K.ceil[1]);
 x.fillStyle=g;x.fillRect(0,0,W,40);ink();x.fillRect(0,39,W,3);
 x.fillStyle='rgba(255,255,255,.12)';x.fillRect(0,36,W,2);
}
function puff(n){for(let i=0;i<n;i++)parts.push({x:PX+14,y:G-1,vx:-speed*.35-Math.random()*1.5,vy:-Math.random()*(n>1?2.6:.9),l:22,m:22,r:2+Math.random()*3})}
function drawNinjaFx(){
 const d=duck&&py>=G,h=d?28:52,top=py-h;
 x.save();x.shadowBlur=0;
 x.fillStyle=K.red;x.fillRect(PX+6,top+h*.5,24,4);
 x.strokeStyle='rgba(255,255,255,.45)';x.lineWidth=2;x.beginPath();x.moveTo(PX+8,top+17);x.lineTo(PX+8,top+h-16);x.stroke();
 x.restore();
}
function drawTrail(){
 if(state!=='run')return;
 const d=duck&&py>=G,h=d?28:52;
 x.fillStyle='rgba(0,0,0,.28)';x.beginPath();x.ellipse(PX+18,G+3,16*(1-Math.min(.6,(G-py)/260)),4,0,0,7);x.fill();
 for(const p of parts){p.x+=p.vx;p.y+=p.vy;p.vy+=.05;p.l--}
 parts=parts.filter(p=>p.l>0);
 for(const p of parts){x.globalAlpha=p.l/p.m*.6;x.fillStyle='#efe2cf';x.beginPath();x.arc(p.x,p.y,p.r,0,7);x.fill()}
 x.globalAlpha=1;
 x.fillStyle='rgba(17,17,17,.14)';
 for(let i=1;i<=3;i++)x.fillRect(PX+6-i*14,py-h+14,24,h-26);
 x.strokeStyle=K.ink;x.lineWidth=2;
 for(let i=0;i<3;i++){const yy=py-40+i*14;x.beginPath();x.moveTo(PX-8,yy);x.lineTo(PX-30-speed*2,yy);x.stroke()}
 x.lineWidth=3;x.beginPath();x.moveTo(PX+8,py-(d?8:22));x.lineTo(PX+34,py-(d?30:54));x.stroke();
}
function drawFx(){
 const lv=Math.floor(score/450),ev=lv>0?lv%4:-1;
 
 x.strokeStyle=K.ink;x.lineWidth=1.5;x.globalAlpha=.15;
 const n=speed>9?Math.floor((speed-9)*2):0;
 for(let i=0;i<n;i++){const a=i/n*6.283+Math.sin(frame*.3+i)*.05,c1=Math.cos(a),s1=Math.sin(a);
  x.beginPath();x.moveTo(400+c1*380,150+s1*185);x.lineTo(400+c1*520,150+s1*260);x.stroke()}
 x.globalAlpha=1;
 if(ev===1){x.globalAlpha=.25;x.lineWidth=2;for(let i=0;i<6;i++){const yy=(i*37)%G,xx=((i*131-dist*3)%W+W)%W;x.beginPath();x.moveTo(xx,yy);x.lineTo(xx+90,yy);x.stroke()}}
 x.lineWidth=1.5;
 x.globalAlpha=1;for(let i=0;i<5;i++){const px=((i*97-(dist*.6+frame*(i%3)))%W+W)%W,qy=(i*53+frame*(.8+i%3*.4))%G;
  x.fillStyle='#fff';x.beginPath();x.ellipse(px,qy,5,3,frame/10+i,0,7);x.fill();x.stroke()}
}
function drawBanner(){
 
 if(!banner)return;
 const p=banner.a/100,sl=Math.max(0,Math.min(1,(1-p)*8,p*8));
 x.save();x.translate(-(1-sl)*W,0);
 x.fillStyle=K.ink;x.beginPath();x.moveTo(0,46);x.lineTo(W,40);x.lineTo(W,92);x.lineTo(0,98);x.closePath();x.fill();
 x.fillStyle=K.red;x.beginPath();x.moveTo(0,98);x.lineTo(W,92);x.lineTo(W,97);x.lineTo(0,103);x.closePath();x.fill();
 x.textAlign='center';x.fillStyle='#fff';x.font='800 38px '+FONT;x.fillText(banner.t,W/2,72);
 x.fillStyle=K.red;x.font='800 20px '+FONT;x.fillText(banner.s,W/2,90);
 x.restore();x.textAlign='left';
}
function drawObs(){
 const all=obs;
 for(const o of all){obs=[o];x.save();x.shadowColor=K.glow;x.shadowBlur=K.blur;if(o.f){x.translate(0,280);x.scale(1,-1)}drawObsOld();x.restore()}
 obs=all;
}
function drawObsOld(){
 for(const o of obs){
  if(o.k==='portal')drawPortal(o);else if(o.k==='pad')drawPad(o);else if(o.k==='orb')drawOrb(o);else if(o.k==='wall')drawWall(o);else if(o.k==='samurai')drawSam(o);else if(o.k==='bird')drawBird(o);else if(o.k==='fire')drawFire(o);else if(o.k==='spike'){
   const sw=o.w/o.n;
   for(let i=0;i<o.n;i++){
    const a=o.x+i*sw;
    const gr=x.createLinearGradient(a,0,a+sw,0);gr.addColorStop(0,'#9aa3b5');gr.addColorStop(.5,'#f1f4f9');gr.addColorStop(1,'#3d4252');x.fillStyle=gr;x.strokeStyle=K.ink;x.lineWidth=2.5;x.beginPath();x.moveTo(a,o.y);x.lineTo(a+sw/2,o.y-o.h);x.lineTo(a+sw,o.y);x.closePath();x.fill();x.stroke();
    x.strokeStyle='#fff';x.lineWidth=2;x.beginPath();x.moveTo(a+sw*.4,o.y-6);x.lineTo(a+sw*.5,o.y-o.h+10);x.stroke();
   }
  }else{
   x.save();x.translate(o.x,o.y);
   x.strokeStyle=K.ink;x.lineWidth=2;
   for(let i=0;i<3;i++){x.beginPath();x.moveTo(18,(i-1)*7);x.lineTo(60+i*10,(i-1)*7);x.stroke()}
   x.rotate(o.rot);ink();x.beginPath();
   for(let i=0;i<8;i++){const r=i%2?5:15,a=i*Math.PI/4;x.lineTo(Math.cos(a)*r,Math.sin(a)*r)}
   x.closePath();x.fill();
   x.fillStyle=K.red;x.beginPath();x.arc(0,0,3.5,0,7);x.fill();
   x.restore();
  }
 }
}
function drawHud(){
 x.font='800 28px '+FONT;x.textAlign='right';x.fillStyle=K.ink;
 
 x.textAlign='left';
 for(const q of pops){
  x.save();x.globalAlpha=Math.min(1,q.a/20);x.font='800 34px '+FONT;
  x.lineWidth=5;x.strokeStyle='#fff';x.strokeText(q.t,q.x,q.y-(50-q.a)*.6);
  x.fillStyle=K.red;x.fillText(q.t,q.x,q.y-(50-q.a)*.6);x.restore();
 }
}
const active=()=>!$('view-ninja').hidden;
let running=false,raf=0;
// Thème clair/sombre + résolution du canvas (net sur les écrans haute densité)
function syncLook(){
 const dark=document.body.classList.contains('dark-mode');
 if(dark!==curDark){curDark=dark;K=dark?PAL.dark:PAL.light;makePat()}
 const sc=Math.max(1,Math.min(3,(c.clientWidth/W)*(window.devicePixelRatio||1)));
 const bw=Math.round(W*sc);
 if(c.width!==bw){c.width=bw;c.height=Math.round(H*sc)}
 const k=c.width/W;x.setTransform(k,0,0,k,0,0);
}
function open(){if(running)return;running=true;last=0;syncLook();raf=requestAnimationFrame(loop);wrap.focus({preventScroll:true})}
function close(){if(state==='run')pause();running=false;cancelAnimationFrame(raf);cfgPanel.hidden=true;helpPanel.hidden=true}
function loop(t){
 if(!running)return;
 syncLook();
 const dt=Math.min((t-last)/16.67||1,2);last=t;
 if(state==='run'){update(dt);hudDom()}
 else if(state==='ready'||state==='over'){if(state==='ready')frame+=dt;hudDom()}
 shake=Math.max(0,shake-dt);x.save();if(shake>0)x.translate((Math.random()-.5)*shake*.7,(Math.random()-.5)*shake*.7);
 drawBg2();drawDeco();drawCeil2();drawObs();drawBoss();x.save();if(gdir<0){x.translate(0,280);x.scale(1,-1)}x.shadowColor=K.glow;x.shadowBlur=K.blur;drawTrail();drawNinja();drawNinjaFx();x.restore();drawFx();drawHud();drawTip();drawBanner();x.restore();
 raf=requestAnimationFrame(loop);
}
$('nj-pause').addEventListener('click',e=>{pause();e.currentTarget.blur()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='run')pause()});
const DEF={v0:6,vmax:14,dens:1,grav:1,boss:true,gd:true,god:false};
const PRE={Facile:{v0:5,vmax:12,dens:.7},Normal:{},Difficile:{v0:7,vmax:20,dens:1.3},'Extrême':{v0:9,vmax:24,dens:1.7,grav:1.1}};
let cfg=Object.assign({},DEF);
Object.assign(cfg,saved.cfg||{});
const NUM=['v0','vmax','dens','grav'],CHK=['boss','gd','god'];
function syncUI(){
 for(const k of NUM){$('nj-s-'+k).value=cfg[k];$('nj-o-'+k).textContent=cfg[k]}
 for(const k of CHK)$('nj-c-'+k).checked=cfg[k];
}
function saveCfg(){persist()}
for(const k of NUM)$('nj-s-'+k).addEventListener('input',e=>{
 cfg[k]=+e.target.value;
 if(cfg.vmax<cfg.v0){if(k==='v0')cfg.vmax=cfg.v0;else cfg.v0=cfg.vmax}
 syncUI();saveCfg();
});
for(const k of CHK)$('nj-c-'+k).addEventListener('change',e=>{cfg[k]=e.target.checked;saveCfg()});
document.querySelectorAll('#nj-cfg .nj-pre button').forEach(b=>b.addEventListener('click',()=>{cfg=Object.assign({},DEF,PRE[b.dataset.p]);syncUI();saveCfg()}));
$('nj-cfg-btn').addEventListener('click',()=>{if(state==='run')pause();syncUI();cfgPanel.hidden=false;$('nj-cfg-close').focus()});
$('nj-cfg-close').addEventListener('click',()=>{cfgPanel.hidden=true;wrap.focus()});
syncUI();
$('nj-help-btn').addEventListener('click',()=>{if(state==='run')pause();helpPanel.hidden=false;$('nj-help-close').focus()});
$('nj-help-close').addEventListener('click',()=>{helpPanel.hidden=true;wrap.focus()});
reset();
c.addEventListener('contextmenu',e=>e.preventDefault());
for(const m of [cfgPanel,helpPanel])m.addEventListener('pointerdown',e=>{if(e.target===m){m.hidden=true;wrap.focus()}});
window.ninjaOpen=open;window.ninjaClose=close;
if(active())open();

})();
