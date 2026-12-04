(() => {
  'use strict';
  const C=window.SiegeCore, $=id=>document.getElementById(id);
  if(!C) throw new Error('SiegeCore fehlt');
  // In der Android-App stellt der native Rahmen window.SiegeAndroid bereit (Dateien speichern, Zurück-Geste).
  const nativeApp=!!window.SiegeAndroid&&typeof window.SiegeAndroid.saveFile==='function';
  function saveTextFile(filename,text){if(!nativeApp)return false;window.SiegeAndroid.saveFile(filename,text);return true;}
  const app=$('app'),canvas=$('game'),ctx=canvas.getContext('2d');
  const screens=['menu','levelsScreen','shopScreen','settingsScreen','adminScreen','tutorialScreen','pauseScreen','resultScreen','updatesScreen','raceScreen','studioScreen','careerScreen'];
  const profileKey='stickman-siege-v3';
  let regular=C.defaultSave(),profileError='',needsMigration=false;
  try{
    const primary=localStorage.getItem(profileKey);
    const previous=primary??localStorage.getItem('stickman-siege-v1');
    if(previous!==null){
      const raw=JSON.parse(previous);
      regular=C.migrateSave(raw);
      needsMigration=primary===null||raw.schemaVersion!==C.SAVE_SCHEMA;
    }
  }catch(error){
    profileError=error.name==='Error'?error.message:'Der lokale Spielstand konnte nicht gelesen werden.';
  }
  const admin=C.adminSave();admin.settings=regular.settings;
  let adminMode=false;
  try{adminMode=localStorage.getItem('stickman-siege-profile')==='admin';}catch{}
  let adminOptions;
  try{adminOptions=C.sanitizeAdminOptions(JSON.parse(localStorage.getItem('stickman-siege-admin-options')||'{}'));}
  catch{adminOptions=C.sanitizeAdminOptions({});}
  let save=adminMode?admin:regular;
  let endlessRun=null,endlessPreviousAdmin=false,raceRun=null,labRun=null;
  let nextModifier='standard',activeModifier=C.WAVE_MODIFIERS.standard,activeModifierId='standard';
  let combo={count:0,until:0,milestone:0};
  let comboBannerUntil=0;
  const raceStorageKey='stickman-siege-weekly-races-v1';
  let raceBoard=emptyRaceBoard(C.raceWeek()),raceCategory='standard';
  function emptyRaceBoard(week){return {week,own:null,rivals:[],weekly:{own:null,rivals:[]}};}
  function boardFor(category=raceCategory){return category==='weekly'?raceBoard.weekly:raceBoard;}
  function categoryFor(ghost){return ghost.mutator==='standard'?'standard':'weekly';}
  const SHOP_PAGE_SIZE=4,RACE_PAGE_SIZE=3;
  let shopPage=0,racePage=0;
  let endlessRecord;
  try{endlessRecord=C.sanitizeEndlessRecord(JSON.parse(localStorage.getItem('stickman-siege-endless-v1')||'{}'));}catch{endlessRecord=C.sanitizeEndlessRecord({});}
  function isBossWave(){return state.info.boss&&(!!endlessRun||state.wave===3);}
  function elapsedLabel(seconds){const n=Math.floor(seconds);return`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;}
  function recordEndless(){
    if(!endlessRun)return;
    const candidate={wave:state.completedWaves,seconds:Math.floor(state.time),kills:state.kills,
      bestCombo:Math.max(state.bestCombo,endlessRecord.bestCombo)};
    if(candidate.wave>endlessRecord.wave||candidate.wave===endlessRecord.wave&&
      (candidate.seconds>endlessRecord.seconds||candidate.seconds===endlessRecord.seconds&&candidate.kills>endlessRecord.kills)){
      endlessRecord=candidate;
    }else endlessRecord.bestCombo=candidate.bestCombo;
    try{localStorage.setItem('stickman-siege-endless-v1',JSON.stringify(endlessRecord));}catch{toast('ENDLOSREKORD NICHT GESPEICHERT',3);}
  }
  function leaveEndless(){if(!endlessRun)return;recordEndless();endlessRun=null;raceRun=null;adminMode=endlessPreviousAdmin;save=adminMode?admin:regular;state.endlessBreak=false;state.toastTimer=0;$('toast').classList.add('hidden');}
  let storageAvailable=true,storageWarningShown=false;
  let careerDirty=false,careerSaveAt=0;
  function updateStorageStatus(){
    $('profileText').textContent=adminMode?'ADMIN ∞':storageAvailable?'SPIELER · LOKAL':'SPIELER · UNGESICHERT';
    $('storageStatus').textContent=profileError|| (storageAvailable?'Automatisches Speichern in diesem Browser ist bereit. Münzen, XP, Ausrüstung, Fortschritt und Einstellungen bleiben hier auf deinem Gerät.':'Speichern ist blockiert oder der Browserspeicher ist voll. Sichere deinen Stand als Datei, bevor du das Spiel schließt.');
  }
  function writeProfile(next){
    if(profileError)throw new Error(profileError);
    localStorage.setItem(profileKey,JSON.stringify(next));
  }
  // Auch im Admin-Modus gehören gemeinsame Einstellungen zum normalen Profil; Admin-Ressourcen werden nie serialisiert.
  function persist(sharedSettings=false){if((adminMode||endlessRun)&&!sharedSettings)return;try{writeProfile(regular);careerDirty=false;storageAvailable=true;storageWarningShown=false;updateStorageStatus();}catch{storageAvailable=false;updateStorageStatus();if(!storageWarningShown){storageWarningShown=true;toast('SPIELSTAND NICHT GESPEICHERT · SICHERUNG IN EINSTELLUNGEN',5);}}}
  function recordCareer(stat){
    if(adminMode||endlessRun||state.mode!=='playing')return;
    const week=C.raceWeek();
    if(regular.career.week!==week)regular.career=C.sanitizeCareer(regular.career,week);
    regular.career.totals[stat]=Math.min(1e9,regular.career.totals[stat]+1);
    regular.career.weekly[stat]=Math.min(1e9,regular.career.weekly[stat]+1);
    careerDirty=true;
  }
  function flushCareer(){if(careerDirty)persist();}
  function changeProfile(){leaveEndless();labRun=null;adminMode=!adminMode;save=adminMode?admin:regular;try{localStorage.setItem('stickman-siege-profile',adminMode?'admin':'player');}catch{}renderAdminPanel();renderMenu();toast(adminMode?'ADMIN-PROFIL AKTIV':'SPIELER-PROFIL AKTIV');}
  function persistAdminOptions(){try{localStorage.setItem('stickman-siege-admin-options',JSON.stringify(adminOptions));}catch{}}
  const state={mode:'menu',screen:'menu',level:1,info:C.levelInfo(1),wave:1,spawned:0,toSpawn:0,spawnTimer:0,waveWait:0,eliteSlot:-1,eliteSpawned:false,lootCompass:null,kills:0,earnedCoins:0,earnedXp:0,time:0,last:0,accumulator:0,shake:0,flash:0,toastTimer:0,hpDisplay:100,hpTrail:100,hudTimer:0,musicTimer:0,musicNote:0,shopTab:'upgrades',settingsTab:'sound',selectedMap:0,panelReturn:'menu',tutorialStep:0,tutorialStartsGame:false,tutorial:null};
  const trainingMap={...C.MAPS[0],name:'TRAININGSGELÄNDE',subtitle:'Dein erster Einsatz',ground:'#173d43',tile:'#29545a',line:'#8fe9dd55',accent:'#79f2e3',cover:'#3b7374',edge:'#a0dcd1',boss:'ÜBUNGSWÄCHTER'};
  const world={viewW:0,viewH:0,dpr:1,mapW:2200,mapH:2200,cameraX:0,cameraY:0,obstacles:[],decor:[]};
  const motionPreference=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const reduceMotion=()=>!!(motionPreference?.matches||save.settings.reducedMotion);
  let player=null,enemies=[],bullets=[],enemyBullets=[],particles=[],pickups=[],effects=[],nextEnemyId=1;
  const input={keys:new Set(),joyX:0,joyY:0,fire:false,mouseX:0,mouseY:0,mouseAim:false};
  let joyPointer=null,firePointer=null,portrait=false;
  function resetControls(){
    input.keys.clear();input.fire=false;input.joyX=0;input.joyY=0;input.mouseAim=false;
    joyPointer=null;firePointer=null;
    $('joystickKnob').style.transform='translate(0,0)';
    $('fireBtn').classList.remove('active');
  }
  function gameplayActive(){return !portrait&&(state.mode==='playing'||state.mode==='tutorial');}
  const clamp=C.clamp,rand=(a,b)=>a+Math.random()*(b-a),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const enemyDefs={
    dummy:{hp:55,speed:0,r:18,damage:0,coin:0,xp:0,reach:0,attack:99,color:'#ffcb85'},
    zombie:{hp:46,speed:70,r:17,damage:11,coin:13,xp:11,reach:38,attack:1.15,color:'#8cc27a'},
    skeleton:{hp:35,speed:65,r:15,damage:12,coin:17,xp:14,reach:0,attack:2.05,color:'#e9e4d0',ranged:true},
    ghoul:{hp:34,speed:120,r:15,damage:10,coin:18,xp:16,reach:36,attack:.9,color:'#b184c9'},
    golem:{hp:125,speed:42,r:25,damage:22,coin:30,xp:24,reach:54,attack:1.8,color:'#a5a3a2'},
    wraith:{hp:55,speed:85,r:19,damage:13,coin:23,xp:20,reach:0,attack:1.7,color:'#b5b6ee',ranged:true},
    demon:{hp:75,speed:82,r:19,damage:17,coin:28,xp:24,reach:0,attack:1.45,color:'#e98077',ranged:true},
    boss:{hp:660,speed:56,r:42,damage:25,coin:450,xp:280,reach:66,attack:1.3,color:'#ffb47d',ranged:true}
  };
  const audio={ctx:null,limiter:null};
  function activateAudio(){try{if(!audio.ctx){audio.ctx=new (window.AudioContext||window.webkitAudioContext)();audio.limiter=audio.ctx.createDynamicsCompressor();audio.limiter.threshold.value=-20;audio.limiter.knee.value=22;audio.limiter.ratio.value=5;audio.limiter.attack.value=.008;audio.limiter.release.value=.18;audio.limiter.connect(audio.ctx.destination);}if(audio.ctx.state==='suspended')audio.ctx.resume();}catch{}}
  function tone(freq,duration=.1,wave='sine',gain=.2,music=false,delay=0){
    const a=audio.ctx;if(!a||!freq)return;
    const volume=(save.settings.master/100)*(music?save.settings.music/100:save.settings.sfx/100);
    if(volume<=0)return;
    const oscillator=a.createOscillator(),node=a.createGain(),now=a.currentTime+delay;
    oscillator.type=wave;oscillator.frequency.setValueAtTime(freq,now);
    const peak=Math.max(.0001,Math.min(.14,gain*volume));node.gain.setValueAtTime(.0001,now);node.gain.linearRampToValueAtTime(peak,now+.006);node.gain.exponentialRampToValueAtTime(.0001,now+duration);
    oscillator.connect(node);node.connect(audio.limiter||a.destination);oscillator.start(now);oscillator.stop(now+duration+.01);
  }
  function sfx(kind){
    if(kind==='shot')tone(340,.06,'triangle',.045);
    else if(kind==='hit')tone(155,.085,'triangle',.048);
    else if(kind==='coin')tone(780,.085,'sine',.075);
    else if(kind==='xp')tone(610,.07,'sine',.055);
    else if(kind==='power'){tone(460,.13,'sine',.08);setTimeout(()=>tone(690,.16,'sine',.07),80);}
    else if(kind==='hurt')tone(105,.16,'triangle',.09);
  }
  function updateMusic(dt){
    if(!['playing','tutorial'].includes(state.mode)||!audio.ctx)return;
    state.musicTimer-=dt;if(state.musicTimer>0)return;
    const boss=isBossWave(),step=state.musicNote++%16;
    const melody=boss?[220,0,261,294,0,330,294,0,349,0,330,294,261,0,220,196]:[294,0,330,392,0,330,294,0,349,0,392,440,392,0,330,294];
    const bass=boss?[110,110,130,130,146,146,130,130,110,110,146,146,130,130,98,98]:[147,147,165,165,175,175,165,165,147,147,175,175,165,165,131,131];
    if(melody[step])tone(melody[step],boss?.15:.18,boss?'triangle':'sine',boss?.048:.045,true);
    if(step%2===0)tone(bass[step],.16,'triangle',.032,true);
    if(step%4===0)tone(72,.09,'sine',.045,true);
    if(step%4===2)tone(180,.065,'triangle',.02,true);
    if(step%2===1)tone(1250,.028,'triangle',.012,true);
    state.musicTimer=boss?.19:.24;
  }
  function makeRng(seed){let v=seed>>>0;return()=>{v+=0x6d2b79f5;let t=v;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  function circleRect(x,y,r,o){const px=clamp(x,o.x,o.x+o.w),py=clamp(y,o.y,o.y+o.h);return(x-px)**2+(y-py)**2<r*r;}
  function blocked(x,y,r){return world.obstacles.some(o=>circleRect(x,y,r,o));}
  function overlap(a,b,pad=0){return a.x<b.x+b.w+pad&&a.x+a.w+pad>b.x&&a.y<b.y+b.h+pad&&a.y+a.h+pad>b.y;}
  function generateArena(){
    world.mapW=2200;world.mapH=2200;world.obstacles=[];world.decor=[];
    // A week's recordings share the same cover layout.
    const seed=raceRun?Number(raceRun.week.replaceAll('-','')):Date.now()^state.level*2654435761;
    const rng=makeRng(seed>>>0),occupied=[],center=1100;
    const between=(a,b)=>a+rng()*(b-a);
    function place(w,h,shape){
      for(let tries=0;tries<100;tries++){
        const x=between(100,world.mapW-w-100),y=between(100,world.mapH-h-100),box={x,y,w,h};
        if(Math.hypot(x+w/2-center,y+h/2-center)<290+Math.max(w,h)*.35||occupied.some(o=>overlap(box,o,65)))continue;
        if(endlessRun&&(x<center+70&&x+w>center-70||y<center+70&&y+h>center-70))continue;
        occupied.push(box);world.obstacles.push(...shape(x,y,w,h));return;
      }
    }
    for(let i=0;i<10;i++)place(between(125,205),between(115,190),(x,y,w,h)=>{
      const t=between(27,42),side=Math.floor(rng()*4);
      if(side===0)return[{x,y,w,h:t,kind:'wall'},{x,y:y+t,w:t,h:h-t,kind:'wall'}];
      if(side===1)return[{x,y,w,h:t,kind:'wall'},{x:x+w-t,y:y+t,w:t,h:h-t,kind:'wall'}];
      if(side===2)return[{x,y:y+h-t,w,h:t,kind:'wall'},{x,y,w:t,h:h-t,kind:'wall'}];
      return[{x,y:y+h-t,w,h:t,kind:'wall'},{x:x+w-t,y,w:t,h:h-t,kind:'wall'}];
    });
    for(let i=0;i<18;i++){const size=between(64,94);place(size,size,(x,y,w,h)=>[{x,y,w,h,kind:'crate'}]);}
    for(let i=0;i<220;i++){
      const x=between(25,2175),y=between(25,2175);
      if(Math.hypot(x-center,y-center)<120||blocked(x,y,16))continue;
      world.decor.push({x,y,kind:Math.floor(rng()*4),size:between(4,16),phase:between(0,6.28)});
    }
  }
  function generateTutorialArena(){
    world.mapW=2200;world.mapH=2200;world.obstacles=[
      {x:690,y:730,w:170,h:34,kind:'wall'},{x:740,y:765,w:34,h:120,kind:'wall'},
      {x:1450,y:1310,w:165,h:35,kind:'wall'},{x:1580,y:1190,w:35,h:120,kind:'wall'},
      {x:850,y:1430,w:80,h:80,kind:'crate'},{x:1510,y:800,w:76,h:76,kind:'crate'}
    ];world.decor=[];const rng=makeRng(314159);
    for(let i=0;i<170;i++){const x=80+rng()*2040,y=80+rng()*2040;if(Math.hypot(x-1100,y-1100)<300||blocked(x,y,20))continue;world.decor.push({x,y,kind:i%4,size:5+rng()*10,phase:rng()*6.28});}
  }
  function moveCircle(body,dx,dy){
    body.x=clamp(body.x+dx,body.r+10,world.mapW-body.r-10);
    for(const o of world.obstacles)if(circleRect(body.x,body.y,body.r,o))body.x=dx>0?o.x-body.r:dx<0?o.x+o.w+body.r:body.x;
    body.y=clamp(body.y+dy,body.r+10,world.mapH-body.r-10);
    for(const o of world.obstacles)if(circleRect(body.x,body.y,body.r,o))body.y=dy>0?o.y-body.r:dy<0?o.y+o.h+body.r:body.y;
  }
  function segmentRectT(x1,y1,x2,y2,o,pad=0){
    let enter=0,exit=1;const dx=x2-x1,dy=y2-y1;
    for(const [p,d,min,max] of [[x1,dx,o.x-pad,o.x+o.w+pad],[y1,dy,o.y-pad,o.y+o.h+pad]]){
      if(Math.abs(d)<1e-9){if(p<min||p>max)return null;continue;}
      const a=(min-p)/d,b=(max-p)/d;enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));if(enter>exit)return null;
    }return enter;
  }
  function segmentCircleT(x1,y1,x2,y2,x,y,r){
    const dx=x2-x1,dy=y2-y1,fx=x1-x,fy=y1-y,a=dx*dx+dy*dy;if(a<1e-10)return null;
    const c=fx*fx+fy*fy-r*r;if(c<=0)return 0;
    const b=2*(fx*dx+fy*dy),disc=b*b-4*a*c;if(disc<0)return null;
    const t=(-b-Math.sqrt(disc))/(2*a);return t>=0&&t<=1?t:null;
  }
  function firstCover(x1,y1,x2,y2,pad=0){let hit=null,tmin=Infinity;for(const o of world.obstacles){const t=segmentRectT(x1,y1,x2,y2,o,pad);if(t!==null&&t<tmin){tmin=t;hit=o;}}return hit;}
  function cameraToPlayer(dt=1){if(!player)return;const anchorY=state.mode==='tutorial'?(world.viewH<340?.32:.38):.5,x=clamp(player.x-world.viewW/2,0,Math.max(0,world.mapW-world.viewW)),y=clamp(player.y-world.viewH*anchorY,0,Math.max(0,world.mapH-world.viewH)),f=Math.min(1,dt*10);world.cameraX+=(x-world.cameraX)*f;world.cameraY+=(y-world.cameraY)*f;}
  function lootCompassTarget(){
    if(state.mode!=='playing'||!player)return null;
    let target=null,best=Infinity;
    for(const p of pickups){
      if(p.kind!=='power'||p.life<=0)continue;
      const sx=p.x-world.cameraX,sy=p.y-world.cameraY;
      if(sx>=0&&sx<=world.viewW&&sy>=0&&sy<=world.viewH)continue;
      const distance=dist(p,player);
      if(distance<best){best=distance;target=p;}
    }
    if(!target)return null;
    const w=world.viewW,h=world.viewH,minX=34,maxX=Math.max(35,w-34),minY=Math.min(112,h*.38),maxY=Math.max(minY+1,h-34);
    const ox=clamp(player.x-world.cameraX,minX,maxX),oy=clamp(player.y-world.cameraY,minY,maxY),dx=target.x-world.cameraX-ox,dy=target.y-world.cameraY-oy;
    let scale=Infinity;
    if(dx>0)scale=Math.min(scale,(maxX-ox)/dx);else if(dx<0)scale=Math.min(scale,(minX-ox)/dx);
    if(dy>0)scale=Math.min(scale,(maxY-oy)/dy);else if(dy<0)scale=Math.min(scale,(minY-oy)/dy);
    const x=clamp(ox+dx*scale,minX,maxX),y=clamp(oy+dy*scale,minY,maxY);
    const canvasBounds=canvas.getBoundingClientRect();
    const occupied=['joystick','fireBtn','bossHud','buffBar','challengeHud','comboBadge'].map(id=>$(id))
      .filter(el=>el.offsetWidth&&el.offsetHeight).map(el=>{
        const rect=el.getBoundingClientRect();
        return {left:rect.left-canvasBounds.left-29,right:rect.right-canvasBounds.left+29,
          top:rect.top-canvasBounds.top-29,bottom:rect.bottom-canvasBounds.top+29};
      });
    const playerX=player.x-world.cameraX,playerY=player.y-world.cameraY;
    occupied.push({left:playerX-55,right:playerX+55,top:playerY-77,bottom:playerY+54});
    const clear=(cx,cy)=>occupied.every(r=>cx<=r.left||cx>=r.right||cy<=r.top||cy>=r.bottom);
    let position={x,y};
    if(!clear(x,y)){
      const xs=[x,minX,maxX,w/2,...occupied.flatMap(r=>[r.left,r.right])];
      const ys=[y,minY,maxY,...occupied.flatMap(r=>[r.top,r.bottom])];
      let nearest=Infinity;
      for(const cx of xs)for(const cy of ys){
        if(cx<minX||cx>maxX||cy<minY||cy>maxY||!clear(cx,cy))continue;
        const distance=Math.hypot(cx-x,cy-y);
        if(distance<nearest){nearest=distance;position={x:cx,y:cy};}
      }
      if(nearest===Infinity)return null;
    }
    return{...position,angle:Math.atan2(dy,dx),power:target.power,distance:best};
  }
  function resize(){const r=canvas.getBoundingClientRect(),width=Math.max(1,r.width),height=Math.max(1,r.height),dpr=Math.min(devicePixelRatio||1,2);if(width===world.viewW&&height===world.viewH&&dpr===world.dpr)return false;world.viewW=width;world.viewH=height;world.dpr=dpr;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);cameraToPlayer(1);return true;}
  function refreshViewport(){
    if(resize()&&(joyPointer!==null||firePointer!==null))resetControls();
    const blocked=innerHeight>=innerWidth;
    if(blocked===portrait)return;
    portrait=blocked;
    resetControls();
    state.last=performance.now();state.accumulator=0;
    for(const id of [...screens,'hud','mobileControls'])$(id).inert=portrait;
  }
  addEventListener('resize',refreshViewport);addEventListener('orientationchange',()=>{resetControls();refreshViewport();requestAnimationFrame(refreshViewport);});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(refreshViewport).observe(canvas);
  if(typeof visualViewport!=='undefined')visualViewport.addEventListener('resize',refreshViewport);
  refreshViewport();
  const MAX_PARTICLES=80;
  function burst(x,y,color,count=8,power=120,shape='classic'){
    const reduced=reduceMotion();
    count=Math.min(reduced?3:14,MAX_PARTICLES-particles.length,Math.round(count*save.settings.particles/100));
    for(let i=0;i<count;i++){
      const angle=rand(0,Math.PI*2),speed=rand(power*.25,power)*(reduced?.2:1),life=rand(.25,.6);
      particles.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life,max:life,r:rand(1.5,4),color,shape});
    }
  }
  function hitBurst(x,y,color,count,power){
    const effect=C.LOOK_ITEMS.effect.find(item=>item.id===save.looks.effect);
    burst(x,y,effect.color||color,count,power,effect.shape||effect.id);
  }
  function flashEffect(kind,x,y,color,life=.35,extra={}){effects.push({kind,x,y,color,life,max:life,...extra});}
  function toast(message,duration=1.7){$('toast').textContent=message;$('toast').classList.remove('hidden');state.toastTimer=duration;}
  function renderCombo(){
    const badge=$('comboBadge');
    const visible=state.mode==='playing'&&!state.screen&&combo.count>0;
    badge.classList.toggle('hidden',!visible);
    badge.classList.toggle('combo-milestone',visible&&comboBannerUntil>state.time);
    if(visible)$('comboCount').textContent=comboBannerUntil>state.time
      ? `${combo.milestone}er Kill-Serie!` : `${combo.count} × Serie`;
    const effect=visible&&comboBannerUntil>state.time?'Magnetimpuls · +45 Sammelradius':'';
    if($('comboEffect').textContent!==effect)$('comboEffect').textContent=effect;
  }
  function resetCombo(){
    combo={count:0,until:0,milestone:0};
    comboBannerUntil=0;
    renderCombo();
  }
  function registerComboKill(){
    const next=C.advanceCombo(combo,state.time);
    combo={...next,milestone:next.milestone||combo.milestone};
    state.bestCombo=Math.max(state.bestCombo||0,combo.count);
    if(!endlessRun&&state.bestCombo>regular.medals.combo){
      regular.medals.combo=state.bestCombo;careerDirty=true;
    }
    const pitch=440+Math.min(combo.count,10)*26;
    tone(pitch,.09,'sine',.065);
    if(next.milestone){
      comboBannerUntil=state.time+2;
      player.comboMagnetUntil=comboBannerUntil;
      tone(pitch*1.25,.13,'triangle',.047,false,.08);
      tone(pitch*1.5,.2,'triangle',.038,false,.17);
      burst(player.x,player.y,'#ffd58c',10,85,'sparks');
      if(!reduceMotion())flashEffect('ring',player.x,player.y,'#ffd58c',.55,{r:next.milestone>=10?96:65});
    }
    renderCombo();
  }
  function showScreen(id){
    if(id&&id!=='tutorialScreen')resetControls();
    state.screen=id;
    for(const s of screens)$(s).classList.toggle('hidden',s!==id);
    if(id)$(id).scrollTop=0;
    const active=state.mode==='playing'||state.mode==='tutorial';
    const inField=active&&(!id||id==='tutorialScreen');
    app.classList.toggle('playfield-active',inField);
    $('hud').classList.toggle('hidden',!active&&state.mode!=='paused'||!!id&&id!=='pauseScreen'&&id!=='tutorialScreen');
    $('mobileControls').classList.toggle('hidden',!inField);
    renderCombo();
  }
  function renderMenu(){
    const info=C.levelInfo(Math.min(save.unlocked,C.MAX_LEVEL));
    $('menuCoins').textContent=adminMode?'∞':save.coins;
    $('shopCoins').textContent=adminMode?'∞':save.coins;
    $('progressText').textContent=`${info.map.name} · Level ${String(info.local).padStart(2,'0')} / 30`;
    $('endlessBest').textContent=`Rekord: ${endlessRecord.wave} Wellen`;
    updateStorageStatus();
    renderCareerSummary();
  }
  function updateHud(){
    if(!player)return;
    $('hudMap').textContent=state.info.map.name;$('hudLevel').textContent=labRun?'ZIELTEST':endlessRun?'ENDLOS':state.mode==='tutorial'?'TUTORIAL':`${String(state.info.local).padStart(2,'0')} / 30`;$('hudWave').textContent=labRun?'5 S MESSFENSTER':endlessRun?`W${state.wave} · ${elapsedLabel(state.time)}`:state.mode==='tutorial'?`AUFGABE ${Math.min(state.tutorialStep+1,7)} / 7`:`WELLE ${state.wave}/3`;
    $('hudCoins').textContent=adminMode?'∞':save.coins;$('hpText').textContent=`${Math.ceil(Math.max(0,player.hp))} / ${player.maxHp}`;
    $('hpFill').style.transform=`scaleX(${clamp(state.hpDisplay/player.maxHp,0,1)})`;$('hpLag').style.transform=`scaleX(${clamp(state.hpTrail/player.maxHp,0,1)})`;$('healthWrap').classList.toggle('critical',player.hp/player.maxHp<.3);
    $('hudXpLevel').textContent=adminMode?'XP ∞':`XP ${save.xpLevel}`;$('xpFill').style.width=adminMode?'100%':`${clamp(save.xp/C.xpRequired(save.xpLevel)*100,0,100)}%`;
    const boss=enemies.find(e=>e.type==='boss');
    $('bossHud').classList.toggle('hidden',!boss);
    if(boss){
      $('bossName').textContent=state.info.map.boss;
      $('bossFill').style.width=`${Math.max(0,boss.hp/boss.maxHp*100)}%`;
      const charge=boss.charge;
      $('bossWarning').textContent=charge?`${charge.super?'Super · ':''}${charge.name}`:'';
    }
    const phase=boss?.enraged?(boss.phaseIntro>0?'PHASE 2 · Boss wird schneller':'PHASE 2 · Schnellere Angriffe'):'';
    if($('bossPhase').textContent!==phase)$('bossPhase').textContent=phase;
    renderLabHud();
    $('buffBar').innerHTML=Object.entries(player.buffs).filter(([,v])=>v>0).map(([id,v])=>{const p=C.POWERUPS.find(p=>p.id===id);return `<span style="--buff:${p.color}">${p.icon} ${Math.ceil(v)}s</span>`;}).join('');
    const tags=[];
    if(raceRun&&raceRun.mutator.id!=='standard')tags.push(raceRun.mutator.name);
    if(endlessRun&&activeModifierId!=='standard')tags.push(activeModifier.name);
    if(state.environment)tags.push(state.environment.name);
    if(raceRun?.ghost)tags.push(`Geist · ${raceRun.ghost.splits.filter(t=>t<=state.time*10).length}/${raceRun.ghost.wave} W.`);
    const challenge=$('challengeHud');
    challenge.textContent=tags.join(' · ');
    challenge.classList.toggle('hidden',!tags.length);
    const w=C.WEAPONS.find(w=>w.id===save.weapons[0])||C.WEAPONS[0],rate=C.weaponInterval(w,save.upgrades.rate,player.buffs.rapid>0),left=player.cooldowns[w.id]||0;
    const ready=player.reloadTimer>0?C.reloadProgress(player.reloadTimer):1-clamp(left/Math.max(.05,rate),0,1);
    $('fireBtn').style.setProperty('--ready',`${Math.round(100*ready)}%`);
    $('fireBtn').setAttribute('aria-label',player.reloadTimer>0?'Schießen · Magazin lädt nach':`Schießen · ${player.ammo} von ${C.COMBAT.magazineSize} Salven`);
    state.lootCompass=lootCompassTarget();
  }
  function beginWave(wave,choice='standard'){
    resetCombo();
    state.wave=wave;
    if(endlessRun)state.info=C.endlessInfo(wave);
    activeModifier=C.waveModifier(wave,endlessRun?choice:'standard');
    activeModifierId=activeModifier===C.WAVE_MODIFIERS.standard?'standard':choice;
    state.spawned=0;
    state.toSpawn=endlessRun?C.ENDLESS.enemiesPerWave(wave)+activeModifier.extra:C.waveSize(state.info,wave);
    state.eliteSlot=state.info.local>=5&&!isBossWave()&&Math.random()<.2?Math.floor(Math.random()*state.toSpawn):-1;
    state.eliteSpawned=false;state.spawnTimer=.5;state.waveWait=0;
    const challengeName=activeModifierId!=='standard'?activeModifier.name:raceRun?.category==='weekly'?raceRun.mutator.name:'';
    toast(isBossWave()?`${state.info.map.boss} ERWACHT`:endlessRun?`WELLE ${wave}${challengeName?` · ${challengeName.toUpperCase()}`:''}`:`WELLE ${wave} / 3`);
    updateHud();
  }
  function startEndless(ghost=null,category='standard'){
    labRun=null;leaveEndless();endlessPreviousAdmin=adminMode;adminMode=false;
    const week=C.raceWeek();
    const mutator=category==='weekly'?C.weeklyMutator(week):C.STANDARD_RACE;
    raceRun={
      id:`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,12)}`,
      week,category,mutator,ghost:ghost?.week===week&&ghost.mutator===mutator.id?ghost:null,
      path:[1100,1100],splits:[],delta:null,lastComparison:null
    };
    endlessRun=C.createEndlessSave(regular.settings);
    if(mutator.startPerk){endlessRun.ownedPerks.push(mutator.startPerk);endlessRun.perks.push(mutator.startPerk);}
    endlessRun.looks=C.sanitizeLooks(regular.looks);save=endlessRun;
    state.mode='playing';state.level=1;state.info=C.endlessInfo(1);state.wave=1;state.completedWaves=0;state.endlessBreak=false;
    state.kills=0;state.bestCombo=0;state.environment=null;state.earnedCoins=0;state.earnedXp=0;state.time=0;state.shake=0;state.flash=0;state.musicTimer=0;state.musicNote=0;state.last=performance.now();state.accumulator=0;
    enemies=[];bullets=[];enemyBullets=[];particles=[];pickups=[];effects=[];generateArena();
    const maxHp=mutator.maxHp??C.ENDLESS.startHp;
    player={x:1100,y:1100,r:16,hp:maxHp,maxHp,angle:0,walk:0,attackAnim:0,specialAnim:0,specialCooldown:0,invuln:0,slowTimer:0,...C.freshMagazine(),cooldowns:{},perkTimers:{},buffs:{rapid:0,invincible:0,double:0,magnet:0,slow:0}};
    state.hpDisplay=player.maxHp;state.hpTrail=player.maxHp;cameraToPlayer(1);beginWave(1);activateAudio();showScreen(null);updateHud();
  }
  function endlessWaveCleared(){
    for(const p of [...pickups])if(p.kind==='coin'||p.kind==='xp')collectPickup(p);
    state.completedWaves=state.wave;state.endlessBreak=true;nextModifier='standard';bullets=[];enemyBullets=[];
    recordEndless();recordRaceWave();pause();
  }
  function raceDeltaLabel(delta){
    if(delta===0)return 'Gleichauf mit dem Geist';
    const seconds=(Math.abs(delta)/10).toFixed(1).replace('.',',');
    return `${seconds} s ${delta<0?'vor':'hinter'} dem Geist`;
  }
  function summaryDetails(){
    const names=C.activeSynergies(save).map(rule=>rule.name);
    const comparison=raceRun?.lastComparison;
    const lines=[`Synergien: ${names.length?names.join(', '):'keine aktiv'}`];
    if(comparison)lines.push(`Welle ${comparison.wave}: ${raceDeltaLabel(comparison.delta)}`);
    else if(raceRun?.ghost)lines.push('Noch keine gemeinsame Welle mit dem Geist.');
    return lines.join(' · ');
  }
  function renderResultStats(){
    $('resultKills').textContent=state.kills;
    $('resultCoins').textContent=state.earnedCoins;
    $('resultXp').textContent=state.earnedXp;
    $('resultCombo').textContent=state.bestCombo;
    $('resultSummary').textContent=summaryDetails();
  }
  function finishEndless(){
    recordEndless();state.mode='result';resetControls();
    $('resultKicker').textContent='ENDLOSLAUF BEENDET';$('resultTitle').innerHTML='ENDLOS<span class="title-dot">.</span>';
    $('resultText').textContent=`${raceRun.mutator.name} · ${state.completedWaves} ${state.completedWaves===1?'Welle':'Wellen'} geschafft · ${elapsedLabel(state.time)} aktiv`;
    renderResultStats();
    $('resultPrimary').innerHTML='NEUER ENDLOSLAUF <span>↻</span>';$('resultPrimary').onclick=()=>startEndless(raceRun?.ghost,raceRun?.category);$('resultShop').classList.add('hidden');showScreen('resultScreen');
  }
  function refreshRaceBoard(){
    const week=C.raceWeek();
    if(raceBoard.week!==week)raceBoard=emptyRaceBoard(week);
    try{
      const stored=JSON.parse(localStorage.getItem(raceStorageKey)||'null');
      if(stored?.week!==week)return;
      for(const category of ['standard','weekly']){
        const board=boardFor(category),previous=category==='weekly'?stored.weekly:stored;
        if(!previous)continue;
        const validate=entry=>{
          try{const valid=C.readGhost(entry,week);return categoryFor(valid)===category?valid:null;}
          catch{return null;}
        };
        const own=validate(previous.own);
        if(own&&(!board.own||C.rankGhosts([own,board.own])[0]===own))board.own=own;
        const rivals=Array.isArray(previous.rivals)?previous.rivals.slice(0,C.RACE.maxEntries).map(validate).filter(Boolean):[];
        board.rivals=C.rankGhosts([...board.rivals,...rivals]);
      }
    }catch{}
  }
  function persistRaceBoard(){
    try{localStorage.setItem(raceStorageKey,JSON.stringify(raceBoard));return true;}
    catch{return false;}
  }
  function sampleRacePath(){
    const path=raceRun.path;
    while(path.length<C.RACE.maxSamples*2&&state.time>=path.length/2*C.RACE.sampleSeconds){
      path.push(Math.round(player.x),Math.round(player.y));
    }
  }
  function recordRaceWave(){
    const ticks=Math.max(1,Math.ceil(state.time*10));
    if(raceRun.splits.length<C.RACE.maxSplits)raceRun.splits.push(ticks);
    const rivalSplit=raceRun.ghost?.splits[state.wave-1];
    raceRun.delta=rivalSplit===undefined?null:ticks-rivalSplit;
    if(raceRun.delta!==null)raceRun.lastComparison={wave:state.wave,delta:raceRun.delta};
    refreshRaceBoard();
    if(raceBoard.week!==raceRun.week)return;
    const board=boardFor(raceRun.category),own=board.own;
    if(own&&(own.wave>state.wave||own.wave===state.wave&&own.ticks<=ticks))return;
    board.own={
      format:C.RACE.format,version:C.RACE.version,id:raceRun.id,week:raceRun.week,mutator:raceRun.mutator.id,
      name:'Du',wave:state.wave,ticks,splits:[...raceRun.splits],path:[...raceRun.path]
    };
    if(!persistRaceBoard())toast('WOCHENREKORD NUR FÜR DIESE SITZUNG',3);
  }
  const ghostSkin={body:'#a79bde',accent:'#e9d4ff'};
  function drawRaceGhost(){
    const ghost=raceRun?.ghost;
    if(!ghost||state.time*10>ghost.ticks)return;
    const point=C.ghostPosition(ghost.path,state.time);
    if(!point||!visible(point.x,point.y))return;
    const {x,y}=point,color='#d3bdff';
    ctx.save();ctx.globalAlpha=.52;
    ctx.save();ctx.translate(x,y);paintHero(ctx,ghostSkin);ctx.restore();
    if(dist(point,player)>75){
      ctx.globalAlpha=.9;ctx.fillStyle=color;ctx.font='800 12px system-ui';ctx.textAlign='center';
      ctx.fillText('GEIST',x,y-36);
    }
    ctx.restore();
  }
  function renderRaceBoard(){
    const {own,rivals}=boardFor();
    const rows=C.rankGhosts([...(own?[own]:[]),...rivals]);
    const weekly=C.weeklyMutator(raceBoard.week);
    $('raceMode').value=raceCategory;
    $('raceWeeklyName').textContent=`Woche · ${weekly.name}`;
    $('raceRule').textContent=raceCategory==='weekly'?weekly.detail:'Mehr Wellen gewinnen. Bei Gleichstand zählt die schnellere Zeit.';
    const pageCount=Math.max(1,Math.ceil(rows.length/RACE_PAGE_SIZE));
    racePage=clamp(racePage,0,pageCount-1);
    updatePager('race',racePage,pageCount);
    $('raceWeek').textContent=`Woche ab ${raceBoard.week.split('-').reverse().join('.')} · UTC`;
    $('raceShare').disabled=!own;
    $('raceEmpty').classList.toggle('hidden',rows.length>0);
    const list=$('raceRows');list.innerHTML='';
    list.start=racePage*RACE_PAGE_SIZE+1;
    rows.slice(racePage*RACE_PAGE_SIZE,(racePage+1)*RACE_PAGE_SIZE).forEach(entry=>{
      const row=document.createElement('li');
      const cells=document.createElement('div');
      const score=document.createElement('div');
      const name=document.createElement('strong');
      const time=document.createElement('small');
      const replay=document.createElement('button');
      const local=entry.id===own?.id;
      name.textContent=local?'Du · Wochenrekord':entry.name;
      time.textContent=`${entry.wave} W. · ${elapsedLabel(entry.ticks/10)},${entry.ticks%10}${local?'':' · Importiert'}`;
      score.append(name);score.append(time);
      replay.className='race-button';replay.textContent='Geist starten';
      replay.setAttribute('aria-label',`Geist starten: ${local?'eigener Rekord':entry.name}`);
      replay.onclick=()=>{
        if(entry.week!==C.raceWeek()){openRaceBoard();$('raceStatus').textContent='Eine neue Woche hat begonnen.';return;}
        startEndless(entry,categoryFor(entry));
      };
      cells.className='race-row';
      cells.append(score);cells.append(replay);row.append(cells);list.append(row);
    });
    if(own&&!rows.some(entry=>entry.id===own.id)){
      $('raceStatus').textContent=`Dein Wochenrekord: ${own.wave} Wellen · ${elapsedLabel(own.ticks/10)}.`;
    }
  }
  function openRaceBoard(){
    refreshRaceBoard();
    racePage=0;
    $('raceStatus').textContent='';
    renderRaceBoard();
    showScreen('raceScreen');
    $('raceBack').focus?.();
  }
  async function importGhost(file){
    if(!file)return;
    try{
      if(file.size>C.RACE.maxFileBytes)throw new Error('Geisterdatei zu groß (max. 96 KB).');
      const raw=JSON.parse(await file.text());
      refreshRaceBoard();
      const entry=C.readGhost(raw,raceBoard.week);
      const category=categoryFor(entry),board=boardFor(category);
      raceCategory=category;racePage=0;
      const previous=board.rivals.find(ghost=>ghost.id===entry.id);
      if(entry.id===board.own?.id||previous&&C.rankGhosts([previous,entry])[0]===previous){
        renderRaceBoard();$('raceStatus').textContent='Dieser Lauf steht bereits in der Liste.';
        return;
      }
      board.rivals=C.rankGhosts([...board.rivals,entry]);
      const kept=board.rivals.some(ghost=>ghost.id===entry.id);
      const saved=kept&&persistRaceBoard();
      if(kept){
        const all=C.rankGhosts([...(board.own?[board.own]:[]),...board.rivals]);
        const index=all.findIndex(ghost=>ghost.id===entry.id);
        if(index>=0)racePage=Math.floor(index/RACE_PAGE_SIZE);
      }
      renderRaceBoard();
      $('raceStatus').textContent=kept?(saved?'Geist hinzugefügt.':'Geist für diese Sitzung hinzugefügt.'):'Der Lauf liegt außerhalb deiner zehn besten importierten Läufe.';
    }catch(error){
      $('raceStatus').textContent=error instanceof SyntaxError?'Ungültige Geisterdatei.':error.message;
    }
  }
  async function shareGhost(){
    refreshRaceBoard();
    const {own}=boardFor();
    if(!own){renderRaceBoard();return;}
    try{
      const ghost={...own,name:C.raceName($('raceAlias').value)};
      const filename=`Stickman-Siege-Geist-${ghost.week}-${ghost.mutator}.json`;
      if(saveTextFile(filename,JSON.stringify(ghost))){$('raceStatus').textContent='Wähle den Speicherort in der Android-Dateiauswahl. Deine Freunde können die Datei unter „Datei öffnen“ laden.';return;}
      const file=new File([JSON.stringify(ghost)],filename,{type:'application/json'});
      if(navigator.canShare?.({files:[file]})){
        try{await navigator.share({files:[file],title:'Stickman Siege · Geisterlauf'});return;}
        catch(error){if(error.name==='AbortError')return;}
      }
      const url=URL.createObjectURL(file);
      const link=document.createElement('a');link.href=url;link.download=filename;
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      $('raceStatus').textContent='Datei gespeichert. Deine Freunde können sie unter „Datei öffnen“ laden.';
    }catch{$('raceStatus').textContent='Der Lauf konnte nicht geteilt werden.';}
  }
  function startLevel(level){
    labRun=null;leaveEndless();
    flushCareer();careerSaveAt=0;
    state.level=C.levelInfo(level).global;state.info=C.levelInfo(level);state.wave=1;state.kills=0;state.bestCombo=0;state.environment=null;state.earnedCoins=0;state.earnedXp=0;state.time=0;state.shake=0;state.flash=0;state.musicTimer=0;state.musicNote=0;
    enemies=[];bullets=[];enemyBullets=[];particles=[];pickups=[];effects=[];generateArena();
    const maxHp=100+save.upgrades.health*24;
    player={x:1100,y:1100,r:16,hp:maxHp,maxHp,angle:0,walk:0,attackAnim:0,specialAnim:0,specialCooldown:0,invuln:0,slowTimer:0,...C.freshMagazine(),cooldowns:{},perkTimers:{},buffs:{rapid:0,invincible:0,double:0,magnet:0,slow:0}};
    state.hpDisplay=maxHp;state.hpTrail=maxHp;cameraToPlayer(1);beginWave(1);activateAudio();
    if(!save.tutorialDone&&!save.tutorialSkipped){startTutorial(true);}else{state.mode='playing';showScreen(null);}updateHud();
  }
  function chooseEnemyType(){
    if(endlessRun){const pool=Object.keys(C.ENDLESS.enemyUnlocks).filter(id=>state.wave>=C.ENDLESS.enemyUnlocks[id]);return pool[Math.floor(Math.random()*pool.length)];}
    const roll=Math.random(),m=state.info.mapIndex,l=state.info.local;
    if(m>=3&&roll<.17)return'demon';if(m>=2&&roll<.31)return'wraith';
    if(l>=12&&roll<.42)return'golem';if(roll<.31)return'skeleton';if(roll<.53)return'ghoul';return'zombie';
  }
  function spawnEnemy(){
    const type=isBossWave()?'boss':chooseEnemyType(),d=enemyDefs[type];
    const scale=endlessRun?C.ENDLESS.hpScale(state.wave):1+state.info.mapIndex*.48+(state.info.local-1)*.035+(state.wave-1)*.07;
    let x=1100,y=1100;
    for(let tries=0;tries<100;tries++){
      const a=rand(0,Math.PI*2),radius=rand(370,550);x=clamp(player.x+Math.cos(a)*radius,60,2140);y=clamp(player.y+Math.sin(a)*radius,60,2140);
      if(Math.hypot(x-player.x,y-player.y)>260&&!blocked(x,y,d.r+10))break;
    }
    const elite=type!=='boss'&&state.mode==='playing'&&!state.eliteSpawned&&state.eliteSlot===state.spawned;
    if(elite)state.eliteSpawned=true;
    const hp=d.hp*scale*(type==='boss'?(endlessRun?C.ENDLESS.bossHpScale(state.wave):1+state.info.mapIndex*.35):1)*(elite?1.45:1);
    enemies.push({id:nextEnemyId++,x,y,type,elite,r:d.r,hp,maxHp:hp,speed:d.speed*(endlessRun?C.ENDLESS.speedScale(state.wave)*activeModifier.speed:1+state.info.mapIndex*.08)*(elite?1.08:1),damage:d.damage*(endlessRun?C.ENDLESS.damageScale(state.wave):(1+state.info.mapIndex*.16)*(1+(state.wave-1)*.05)),coin:Math.round(d.coin*(1+state.info.mapIndex*.4)*activeModifier.coins),xp:Math.round(d.xp*(1+state.info.mapIndex*.35)*activeModifier.xp),angle:0,phase:rand(0,6),walk:0,attackCd:rand(.6,1.5),attackAnim:0,hit:0,slow:0,superCd:type==='boss'?5.5:0,charge:null});
  }
  function nearestEnemy(x,y,max=Infinity,visible=false){let hit=null,best=max;for(const e of enemies){const d=Math.hypot(e.x-x,e.y-y);if(d<best&&(!visible||!firstCover(x,y,e.x,e.y,3))){hit=e;best=d;}}return hit;}
  function playerAngle(){
    if(input.mouseAim)return Math.atan2(input.mouseY+world.cameraY-player.y,input.mouseX+world.cameraX-player.x);
    const target=save.settings.aimAssist?nearestEnemy(player.x,player.y,650,true):null;
    return target?Math.atan2(target.y-player.y,target.x-player.x):player.angle;
  }
  function campaignEnvironment(){
    if(state.mode!=='playing'||endlessRun||labRun)return null;
    const id=state.info.map.id,rule=C.ENVIRONMENTS[id];
    const nearCover=(rule?.when==='cover'||rule?.when==='open')&&blocked(player.x,player.y,player.r+24);
    return C.environmentAt(id,player.x,player.y,nearCover);
  }
  function projectile(owner,x,y,a,speed,damage,kind,color,extra={}){const p={owner,x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,r:extra.r||5,damage,kind,color,life:extra.life||1.5,pierce:extra.pierce||0,bounce:extra.bounce||0,splash:extra.splash||0,slow:extra.slow||0,chain:extra.chain||0,weaponId:extra.weaponId||null,hitIds:new Set()};(owner==='player'?bullets:enemyBullets).push(p);}
  function fireWeapon(w,a){
    if((player.cooldowns[w.id]||0)>0)return false;
    player.cooldowns[w.id]=C.weaponInterval(w,save.upgrades.rate,player.buffs.rapid>0);
    const mult=player.buffs.double>0?2:1,environment=campaignEnvironment();
    const mastery=realCampaign()?C.weaponMastery(regular.mastery[w.id]).bonus:0;
    const damage=(w.damage+save.upgrades.damage*4+(player.trainingBonus?12:0))*mult
      *(raceRun?.mutator.weaponDamage??1)*(environment?.damage??1)*(1+mastery/100);
    const speed=w.speed*(environment?.shotSpeed??1);
    const synergy=C.synergyShot(save,w.id);
    const extra=w.id===save.weapons[0]?Math.floor(save.upgrades.multi/2):0;
    for(let i=0;i<w.shots+extra;i++){
      const count=w.shots+extra,off=(i-(count-1)/2)*(w.spread||.075),ang=a+off;
      projectile('player',player.x+Math.cos(ang)*25,player.y+Math.sin(ang)*25,ang,speed,damage,w.id,w.color,{
        r:w.id==='brick'?8:w.id==='football'?9:4,pierce:(w.pierce||0)+(synergy?.pierce||0),
        bounce:(w.bounce||0)+(synergy?.bounce||0),splash:(w.splash||0)+(synergy?.splash||0),
        slow:synergy?.slow,chain:synergy?.chain,weaponId:w.id,life:w.id==='shotgun'?.55:1.6
      });
    }
    player.attackAnim=.22;burst(player.x+Math.cos(a)*25,player.y+Math.sin(a)*25,w.color,3,65);sfx('shot');return true;
  }
  function realCampaign(){return state.mode==='playing'&&!endlessRun&&!adminMode&&!labRun;}
  function damageEnemy(e,amount,x=e.x,y=e.y,weaponId=null){
    if(!enemies.includes(e))return;
    if(e.trainingGuard){e.hit=.13;return;}
    e.hit=.13;hitBurst(x,y,enemyDefs[e.type].color,4,55);sfx('hit');
    if(e.labTarget){
      labRun.damage+=amount;labRun.hits++;
      labRun.samples.push({time:state.time,amount});
      return;
    }
    const hp=e.hp;
    e.hp-=adminMode&&adminOptions.oneHit?hp:amount;
    if(realCampaign()&&weaponId&&Object.hasOwn(regular.mastery,weaponId)){
      const progress=regular.mastery[weaponId];
      progress.damage=Math.min(1e9,progress.damage+Math.round(Math.min(hp,amount)));
      if(e.hp<=0)progress.kills=Math.min(1e9,progress.kills+1);
      careerDirty=true;
    }
    if(e.hp<=0){enemyDead(e);return;}
    if(e.type==='boss'&&!endlessRun&&state.mode==='playing'&&!e.enraged&&e.hp<=e.maxHp*C.BOSS_PHASE.hpFraction){
      e.enraged=true;e.phaseIntro=C.BOSS_PHASE.announcement;e.charge=null;
      e.attackCd=.25;e.superCd=Math.min(e.superCd,2.4);
      tone(185,.18,'triangle',.08);tone(280,.23,'triangle',.065,false,.1);
      if(!reduceMotion()&&save.settings.particles>0)flashEffect('ring',e.x,e.y,'#ffb476',.65,{r:94});
      updateHud();
    }
  }
  function areaDamage(x,y,r,amount,weaponId=null){
    for(const e of [...enemies])if(Math.hypot(e.x-x,e.y-y)<r+e.r)damageEnemy(e,amount,e.x,e.y,weaponId);
  }
  function specialAttack(a){
    if(player.specialCooldown>0)return;
    const skin=C.SKINS.find(s=>s.id===save.skin)||C.SKINS[0],p=skin.power;
    if(p==='normal')return;
    const dmg=(25+save.upgrades.damage*5)*(player.buffs.double>0?2:1);
    player.specialCooldown=p==='smash'?4.4:p==='lightning'?4.2:3.1;player.specialAnim=.48;
    if(p==='web')projectile('player',player.x,player.y,a,600,dmg*.8,'web','#d4faff',{r:10,slow:2.5,life:1.2});
    else if(p==='bat')projectile('player',player.x,player.y,a,690,dmg,'bat','#ffb27a',{r:9,pierce:2,life:1.1});
    else if(p==='claw'){for(const e of [...enemies]){const d=dist(e,player),angle=Math.atan2(e.y-player.y,e.x-player.x);if(d<105+e.r&&Math.abs(Math.atan2(Math.sin(angle-a),Math.cos(angle-a)))<.9)damageEnemy(e,dmg*1.5);}flashEffect('slash',player.x,player.y,'#e4f0f6',.3,{angle:a,r:110});}
    else if(p==='smash'){areaDamage(player.x,player.y,125,dmg*1.7);flashEffect('ring',player.x,player.y,'#ffc46b',.45,{r:135});state.shake=8;}
    else if(p==='laser'){const endX=player.x+Math.cos(a)*520,endY=player.y+Math.sin(a)*520;for(const e of [...enemies])if(segmentCircleT(player.x,player.y,endX,endY,e.x,e.y,e.r+12)!==null)damageEnemy(e,dmg*1.35);flashEffect('beam',player.x,player.y,'#ffe082',.26,{x2:endX,y2:endY});}
    else if(p==='lightning'){let from=player,targets=[...enemies];for(let i=0;i<4;i++){targets.sort((x,y)=>dist(from,x)-dist(from,y));const e=targets[0];if(!e||dist(from,e)>320)break;flashEffect('beam',from.x,from.y,'#aeeaff',.25,{x2:e.x,y2:e.y});damageEnemy(e,dmg*1.1);targets.shift();from=e;}}
    else if(p==='shadow'){moveCircle(player,Math.cos(a)*88,Math.sin(a)*88);areaDamage(player.x,player.y,80,dmg*1.35);flashEffect('ring',player.x,player.y,'#c59cff',.4,{r:90});}
    tone(320,.24,'sawtooth',.16);
  }
  function playerShoot(){if(!player||player.reloadTimer>0||player.ammo<=0||bullets.length>480)return;const a=playerAngle();player.angle=a;let fired=false;for(const id of save.weapons){const w=C.WEAPONS.find(w=>w.id===id);if(w&&fireWeapon(w,a))fired=true;}if(fired){player.ammo--;specialAttack(a);if(player.ammo===0)player.reloadTimer=C.COMBAT.reloadSeconds;updateHud();}}
  function enemyShoot(e){
    const a=Math.atan2(player.y-e.y,player.x-e.x),kind=e.type==='skeleton'?'arrow':e.type==='wraith'?'spirit':'fire';
    projectile('enemy',e.x+Math.cos(a)*e.r,e.y+Math.sin(a)*e.r,a,e.type==='skeleton'?270:230,e.damage,kind,enemyDefs[e.type].color,{r:5,life:3});
    e.attackAnim=.4;burst(e.x,e.y,enemyDefs[e.type].color,5,70);
  }
  function bossVolley(e,charge,count,spread,speed,kind,color,extra={}){
    for(let i=0;i<count;i++){const a=charge.angle+(i-(count-1)/2)*spread;projectile('enemy',e.x+Math.cos(a)*e.r,e.y+Math.sin(a)*e.r,a,speed,e.damage,kind,color,{r:6,life:3,...extra});}
    burst(e.x,e.y,color,10,110);
  }
  function bossImpact(e,x,y,r,color,damage=e.damage){
    flashEffect('ring',x,y,color,.43,{r});burst(x,y,color,14,130);
    if(Math.hypot(player.x-x,player.y-y)<r)hurt(damage);
  }
  function bossBeam(e,x1,y1,x2,y2,color,damage,width=19){
    let end=1;for(const o of world.obstacles){const t=segmentRectT(x1,y1,x2,y2,o,2);if(t!==null)end=Math.min(end,t);}
    const bx=x1+(x2-x1)*end,by=y1+(y2-y1)*end;
    flashEffect('beam',x1,y1,color,.3,{x2:bx,y2:by});
    const hit=segmentCircleT(x1,y1,x2,y2,player.x,player.y,player.r+width);
    if(hit!==null&&hit<end)hurt(damage);
  }
  function summonGraveMinions(e,charge){
    const d=enemyDefs.ghoul,scale=1+state.info.mapIndex*.48+(state.info.local-1)*.035;
    for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4,x=clamp(charge.x+Math.cos(a)*125,45,2155),y=clamp(charge.y+Math.sin(a)*125,45,2155);if(blocked(x,y,d.r+5)||Math.hypot(x-player.x,y-player.y)<35)continue;
      const hp=d.hp*scale;enemies.push({id:nextEnemyId++,x,y,type:'ghoul',r:d.r,hp,maxHp:hp,speed:d.speed,damage:d.damage*(1+state.info.mapIndex*.16),coin:d.coin,xp:d.xp,angle:0,phase:0,walk:0,attackCd:1.1,attackAnim:0,hit:0,slow:0,superCd:0,charge:null});
      flashEffect('ring',x,y,'#c5a9ef',.45,{r:38});
    }
  }
  function resolveBossAttack(e,charge){
    const id=state.info.map.id,color=state.info.map.accent;
    e.attackAnim=.45;state.shake=charge.super?7:3;
    if(!charge.super){
      if(id==='garden'){const a=C.ENDLESS.bossAttacks;bossVolley(e,charge,a.fanShots,a.fanSpread,a.fanSpeed,'thorn','#b8dec2',{slow:a.fanSlow});}
      else if(id==='grass')bossVolley(e,charge,5,.17,300,'thorn','#a3ec93',{slow:.8});
      else if(id==='desert')bossVolley(e,charge,3,.095,385,'spear','#f4cf8d');
      else if(id==='grave')bossVolley(e,charge,3,.23,255,'spirit','#d3b8f5');
      else if(id==='volcano')bossImpact(e,charge.x,charge.y,72,'#ff8052',e.damage*1.05);
      else if(id==='frost')bossVolley(e,charge,5,.15,325,'ice','#b7f4ff',{slow:1.8});
      else bossBeam(e,e.x,e.y,e.x+Math.cos(charge.angle)*620,e.y+Math.sin(charge.angle)*620,'#9baaff',e.damage*1.05,6);
    }else if(id==='garden'){
      const a=C.ENDLESS.bossAttacks;for(const dx of a.bedOffsets)bossImpact(e,charge.x+dx,charge.y,a.bedRadius,'#d6b879',e.damage*a.bedDamage);
    }else if(id==='grass'){
      for(const [dx,dy] of [[0,0],[-120,68],[120,-68]])bossImpact(e,charge.x+dx,charge.y+dy,65,'#9cde8a',e.damage*1.15);
    }else if(id==='desert'){
      for(let i=0;i<14;i++){const a=i*Math.PI/7+charge.spin;projectile('enemy',e.x+Math.cos(a)*e.r,e.y+Math.sin(a)*e.r,a,300,e.damage*.85,'sand','#f6cf8c',{r:7,life:3});}
      flashEffect('ring',e.x,e.y,'#ffdc9a',.5,{r:190});
    }else if(id==='grave')summonGraveMinions(e,charge);
    else if(id==='volcano')for(const [dx,dy] of [[0,0],[-125,-45],[125,45]])bossImpact(e,charge.x+dx,charge.y+dy,82,'#ff7448',e.damage*1.3);
    else if(id==='frost'){
      for(let i=0;i<12;i++){const a=i*Math.PI/6;projectile('enemy',e.x+Math.cos(a)*e.r,e.y+Math.sin(a)*e.r,a,275,e.damage*.8,'ice','#b5efff',{r:7,slow:2.2,life:3});}
      if(Math.hypot(player.x-e.x,player.y-e.y)<230){player.slowTimer=Math.max(player.slowTimer,2.2);flashEffect('ring',player.x,player.y,'#b5efff',.4,{r:40});}
    }else{
      const x=charge.x,y=charge.y,L=340;flashEffect('beam',x-L,y,'#a8b6ff',.5,{x2:x+L,y2:y});flashEffect('beam',x,y-L,'#a8b6ff',.5,{x2:x,y2:y+L});
      if((Math.abs(player.x-x)<26&&Math.abs(player.y-y)<L)||(Math.abs(player.y-y)<26&&Math.abs(player.x-x)<L))hurt(e.damage*1.4);
    }
    tone(charge.super?120:210,.22,'sawtooth',.16);
  }
  function updateBossAttack(e,dt,d){
    if(e.phaseIntro>0){e.phaseIntro=Math.max(0,e.phaseIntro-dt);return;}
    e.superCd-=dt;
    if(e.charge){
      e.charge.timer-=dt;
      if(e.charge.timer<=0){
        const charge=e.charge;e.charge=null;
        resolveBossAttack(e,charge);
        e.attackCd=(charge.super?2.9:1.85)*(e.enraged?C.BOSS_PHASE.recovery:1);
        if(charge.super)e.superCd=8.4*(e.enraged?C.BOSS_PHASE.superCooldown:1);
      }
      return;
    }
    if(e.attackCd>0||d>650)return;
    const pattern=C.BOSS_PATTERNS[state.info.map.id],superAttack=e.superCd<=0;
    e.charge={super:superAttack,timer:superAttack?pattern.superWarn:pattern.normalWarn,duration:superAttack?pattern.superWarn:pattern.normalWarn,x:player.x,y:player.y,angle:Math.atan2(player.y-e.y,player.x-e.x),spin:state.time*.12,name:superAttack?pattern.super:pattern.normal};
    e.attackAnim=.45;
  }
  function enemyDead(e){
    const i=enemies.indexOf(e);if(i<0)return;enemies.splice(i,1);state.kills++;
    if(state.mode==='tutorial'){
      if(e.type==='dummy'){state.tutorial.dummyDown=true;for(const [kind,offset] of [['coin',-18],['xp',18]])pickups.push({kind,x:e.x+offset,y:e.y,r:11,value:0,life:9999,t:0,training:true});}
      if(e.type==='boss')state.tutorial.bossDown=true;
      burst(e.x,e.y,enemyDefs[e.type].color,e.type==='boss'?30:14,150);state.shake=e.type==='boss'?8:2;return;
    }
    if(state.mode==='playing'&&!adminMode){registerComboKill();recordCareer('kills');}
    const fortune=1+save.upgrades.fortune*.14;
    pickups.push({kind:'coin',x:e.x-11,y:e.y,r:9,value:Math.round(e.coin*fortune),life:15,t:0});
    pickups.push({kind:'xp',x:e.x+11,y:e.y,r:9,value:e.xp,life:15,t:0});
    const chance=.14+save.upgrades.fortune*.035;
    const count=e.type==='boss'?2:e.elite?1:Math.random()<chance?1:0;
    for(let j=0;j<count;j++){const type=C.POWERUPS[Math.floor(rand(0,C.POWERUPS.length))];pickups.push({kind:'power',power:type.id,x:e.x+rand(-20,20),y:e.y+rand(-20,20),r:15,life:14,t:0});}
    hitBurst(e.x,e.y,enemyDefs[e.type].color,e.type==='boss'?18:14,e.type==='boss'?220:130);state.shake=e.type==='boss'?10:2.5;
  }
  function collectPickup(p){
    const i=pickups.indexOf(p);if(i<0)return;pickups.splice(i,1);
    if(state.mode==='tutorial'&&p.training){if(p.kind==='coin')state.tutorial.coin=true;else if(p.kind==='xp')state.tutorial.xp=true;else if(p.kind==='power'){state.tutorial.power=true;const power=C.POWERUPS.find(x=>x.id===p.power);player.buffs[power.id]=power.duration;toast(`${power.name} · ${power.duration} SEKUNDEN`);sfx('power');flashEffect('ring',p.x,p.y,power.color,.45,{r:72});}else sfx(p.kind);burst(p.x,p.y,p.kind==='coin'?'#ffd678':'#9cdbff',8,80);updateHud();return;}
    if(p.kind==='coin'){if(!adminMode){save.coins+=p.value;state.earnedCoins+=p.value;persist();}sfx('coin');burst(p.x,p.y,'#ffd678',7,75);}
    else if(p.kind==='xp'){if(!adminMode){save.xp+=p.value;state.earnedXp+=p.value;while(save.xp>=C.xpRequired(save.xpLevel)&&save.xpLevel<999){save.xp-=C.xpRequired(save.xpLevel);save.xpLevel++;save.skillPoints++;toast(`XP-STUFE ${save.xpLevel} · +1 PUNKT`);}persist();}sfx('xp');burst(p.x,p.y,'#9cdbff',7,75);}
    else{const power=C.POWERUPS.find(x=>x.id===p.power);if(power.id==='heal')player.hp=Math.min(player.maxHp,player.hp+player.maxHp*.35);else player.buffs[power.id]=Math.max(player.buffs[power.id],power.duration);toast(power.name);sfx('power');flashEffect('ring',p.x,p.y,power.color,.45,{r:72});}
    updateHud();
  }
  function hurt(amount){if(!player||player.invuln>0||player.buffs.invincible>0||adminMode&&adminOptions.invincible)return;if(state.mode==='tutorial'){player.invuln=.45;flashEffect('ring',player.x,player.y,'#78f6e5',.3,{r:30});return;}const dmg=Math.max(1,amount*(1-save.upgrades.armor*.07)*(raceRun?.mutator.damageTaken??1));player.hp-=dmg;player.invuln=.55;state.shake=7;state.flash=.17;burst(player.x,player.y,'#8ae5e8',12,130);sfx('hurt');updateHud();if(player.hp<=0)finish(false);}
  function finish(won){
    if(state.mode!=='playing')return;
    if(endlessRun){if(!won)finishEndless();return;}
    $('resultShop').classList.remove('hidden');
    if(won)for(const p of [...pickups])if(p.kind==='coin'||p.kind==='xp')collectPickup(p);
    if(won)recordCareer('wins');
    state.mode='result';input.fire=false;
    if(won&&!adminMode){save.unlocked=Math.max(save.unlocked,Math.min(C.MAX_LEVEL,state.level+1));save.best=Math.max(save.best,state.level);persist();}
    flushCareer();
    $('resultKicker').textContent=won?'MISSION ABGESCHLOSSEN':'MISSION GESCHEITERT';$('resultTitle').innerHTML=won?'SIEG<span class="title-dot">.</span>':'NIEDERLAGE<span class="title-dot">.</span>';
    const context=won&&state.info.boss?` · ${state.info.map.boss} besiegt`:'';
    $('resultText').textContent=`${state.info.map.name} · Level ${state.info.local} · Welle ${state.wave}/3${context}`;
    renderResultStats();
    $('resultPrimary').innerHTML=won&&state.level<C.MAX_LEVEL?'NÄCHSTES LEVEL <span>↗</span>':won?'ERNEUT SPIELEN <span>↻</span>':'NOCHMAL VERSUCHEN <span>↻</span>';
    $('resultPrimary').onclick=()=>startLevel(won&&state.level<C.MAX_LEVEL?state.level+1:state.level);showScreen('resultScreen');renderMenu();
  }
  function updateEnemy(e,dt){
    e.hit=Math.max(0,e.hit-dt);e.attackCd-=dt;e.attackAnim=Math.max(0,e.attackAnim-dt);e.slow=Math.max(0,e.slow-dt);e.phase+=dt;
    if(e.type==='dummy')return;
    const d=dist(e,player)||1,dx=(player.x-e.x)/d,dy=(player.y-e.y)/d;e.angle=Math.atan2(dy,dx);
    const cover=firstCover(e.x,e.y,player.x,player.y,e.r*.5);
    const ranged=enemyDefs[e.type].ranged,ideal=e.type==='boss'?190:190;
    let movement=ranged&&!cover?(d>ideal+35?1:d<ideal-35?-.6:0):1,tx=player.x,ty=player.y;
    if(cover){const gap=e.r+20,corners=[{x:cover.x-gap,y:cover.y-gap},{x:cover.x+cover.w+gap,y:cover.y-gap},{x:cover.x-gap,y:cover.y+cover.h+gap},{x:cover.x+cover.w+gap,y:cover.y+cover.h+gap}];corners.sort((a,b)=>(dist(e,a)+dist(a,player))-(dist(e,b)+dist(b,player)));const wp=corners.find(c=>!firstCover(e.x,e.y,c.x,c.y,e.r*.2))||corners[0];tx=wp.x;ty=wp.y;movement=1;}
    if(e.type==='boss'&&(e.charge||e.phaseIntro>0))movement=0;
    const td=Math.hypot(tx-e.x,ty-e.y)||1,slow=(e.slow>0?.46:1)*(player.buffs.slow>0?.55:1),ox=e.x,oy=e.y;
    const adminSpeed=adminMode?adminOptions.enemySpeed/100:1;
    moveCircle(e,(tx-e.x)/td*e.speed*movement*slow*adminSpeed*dt,(ty-e.y)/td*e.speed*movement*slow*adminSpeed*dt);
    const traveled=Math.hypot(e.x-ox,e.y-oy);
    e.walk+=traveled*.1;
    const stride=e.stride||0;
    e.stride=stride+((traveled>.08?1:0)-stride)*Math.min(1,dt*12);
    if(e.type==='boss'){updateBossAttack(e,dt,d);return;}
    if(e.attackCd>0)return;
    const def=enemyDefs[e.type];
    if((!ranged||e.type==='boss')&&d<def.reach+player.r){e.attackAnim=.38;e.attackCd=def.attack;hurt(e.damage);flashEffect('slash',e.x,e.y,e.type==='boss'?'#ffa46e':'#d9efcf',.28,{angle:e.angle,r:def.reach+10});}
    else if(ranged&&d<(state.environment?.enemyRange??530)&&!cover){enemyShoot(e);e.attackCd=def.attack*(e.type==='boss'&&e.hp/e.maxHp<.5?.7:1);}
  }
  function updateProjectile(p,dt,list){
    const nx=p.x+p.vx*dt,ny=p.y+p.vy*dt;let first=1.01,hit=null;
    for(const o of world.obstacles){const t=segmentRectT(p.x,p.y,nx,ny,o,p.r);if(t!==null&&t<first){first=t;hit=o;}}
    if(p.owner==='player')for(const e of enemies){if(p.hitIds.has(e.id))continue;const t=segmentCircleT(p.x,p.y,nx,ny,e.x,e.y,p.r+e.r);if(t!==null&&t<first){first=t;hit=e;}}
    else{const t=segmentCircleT(p.x,p.y,nx,ny,player.x,player.y,p.r+player.r);if(t!==null&&t<first){first=t;hit=player;}}
    p.x+=(nx-p.x)*Math.min(first,1);p.y+=(ny-p.y)*Math.min(first,1);p.life-=dt;
    if(hit){
      if(hit===player){hurt(p.damage);if(p.slow)player.slowTimer=Math.max(player.slowTimer,p.slow);p.life=0;}
      else if(enemies.includes(hit)){
        p.hitIds.add(hit.id);damageEnemy(hit,p.damage,p.x,p.y,p.weaponId);
        if(p.slow)hit.slow=Math.max(hit.slow,p.slow);
        if(p.splash)areaDamage(p.x,p.y,p.splash,p.damage*.55,p.weaponId);
        if(p.chain){
          let linked=null,range=105;
          for(const other of enemies){
            const distance=dist(hit,other);
            if(distance<range&&!p.hitIds.has(other.id)&&!firstCover(hit.x,hit.y,other.x,other.y)){
              linked=other;range=distance;
            }
          }
          if(linked){
            if(!reduceMotion()&&save.settings.particles>0)flashEffect('beam',hit.x,hit.y,'#9cefff',.18,{x2:linked.x,y2:linked.y});
            damageEnemy(linked,p.damage*p.chain,linked.x,linked.y,p.weaponId);
          }
          p.chain=0;
        }
        if(p.pierce>0){p.pierce--;p.x+=p.vx/Math.hypot(p.vx,p.vy)*8;p.y+=p.vy/Math.hypot(p.vx,p.vy)*8;}
        else p.life=0;
      }
      else if(p.bounce>0){p.bounce--;p.vx*=-1;p.vy*=-1;p.x+=p.vx/Math.hypot(p.vx,p.vy)*8;p.y+=p.vy/Math.hypot(p.vx,p.vy)*8;flashEffect('ring',p.x,p.y,p.color,.18,{r:18});}
      else{if(p.splash)areaDamage(p.x,p.y,p.splash,p.damage*.55,p.weaponId);burst(p.x,p.y,p.color,4,55);p.life=0;}
    }
    if(p.life<=0||p.x<0||p.x>world.mapW||p.y<0||p.y>world.mapH){const i=list.indexOf(p);if(i>=0)list.splice(i,1);}
  }
  function updatePerks(dt){
    const damageScale=raceRun?.mutator.perkDamage??1;
    for(const id of save.perks){
      if(id==='orb'){const a=state.time*3.4,x=player.x+Math.cos(a)*64,y=player.y+Math.sin(a)*64;for(const e of [...enemies])if(Math.hypot(e.x-x,e.y-y)<e.r+13&&(!e.orbHit||state.time-e.orbHit>.45)){damageEnemy(e,(13+save.upgrades.damage*2)*damageScale);e.orbHit=state.time;}continue;}
      player.perkTimers[id]=(player.perkTimers[id]||0)-dt;if(player.perkTimers[id]>0)continue;
      const perk=C.PERKS.find(p=>p.id===id),target=nearestEnemy(player.x,player.y,570,true);player.perkTimers[id]=perk.interval;if(!target)continue;
      const a=Math.atan2(target.y-player.y,target.x-player.x),kind=id==='arrows'?'arrow':id==='bricks'?'brick':'football';
      const synergy=C.synergyShot(save,id,true),damage=(kind==='brick'?33:kind==='football'?25:23)*damageScale;
      projectile('player',player.x,player.y,a,kind==='brick'?500:680,damage,kind,id==='arrows'?'#d8c3ff':id==='bricks'?'#ff9b7e':'#f6faff',{
        r:kind==='arrow'?4:8,pierce:(kind==='arrow'?1:0)+(synergy?.pierce||0),
        splash:(kind==='brick'?48:0)+(synergy?.splash||0),bounce:(kind==='football'?2:0)+(synergy?.bounce||0)
      });
    }
  }
  function update(dt){
    if(portrait)return;
    if(state.toastTimer>0){state.toastTimer-=dt;if(state.toastTimer<=0)$('toast').classList.add('hidden');}
    if(!gameplayActive())return;
    state.time+=dt;updateMusic(dt);state.shake=Math.max(0,state.shake-dt*30);state.flash=Math.max(0,state.flash-dt);
    if(careerDirty&&state.time>=careerSaveAt){careerSaveAt=state.time+2;flushCareer();}
    if(combo.count&&state.time>=combo.until)resetCombo();
    else if(comboBannerUntil&&state.time>=comboBannerUntil){comboBannerUntil=0;renderCombo();}
    player.invuln=Math.max(0,player.invuln-dt);player.slowTimer=Math.max(0,player.slowTimer-dt);player.attackAnim=Math.max(0,player.attackAnim-dt);player.specialAnim=Math.max(0,player.specialAnim-dt);player.specialCooldown=Math.max(0,player.specialCooldown-dt);
    for(const id in player.cooldowns)player.cooldowns[id]=Math.max(0,player.cooldowns[id]-dt);
    if(player.reloadTimer>0){player.reloadTimer=Math.max(0,player.reloadTimer-dt);if(player.reloadTimer===0)player.ammo=C.COMBAT.magazineSize;}
    for(const id in player.buffs)player.buffs[id]=Math.max(0,player.buffs[id]-dt);
    const keys=save.settings.keys;let mx=input.joyX,my=input.joyY;
    if(input.keys.has(keys.left)||input.keys.has('arrowleft'))mx-=1;if(input.keys.has(keys.right)||input.keys.has('arrowright'))mx+=1;
    if(input.keys.has(keys.up)||input.keys.has('arrowup'))my-=1;if(input.keys.has(keys.down)||input.keys.has('arrowdown'))my+=1;
    state.environment=campaignEnvironment();
    const v=C.normalize(mx,my),speed=(225+save.upgrades.speed*20)*(player.slowTimer>0?.68:1)
      *(state.environment?.move??1)*(raceRun?.mutator.move??1),ox=player.x,oy=player.y;
    moveCircle(player,v.x*speed*dt,v.y*speed*dt);
    const moved=Math.hypot(player.x-ox,player.y-oy);
    if(!save.settings.aimAssist&&!input.mouseAim&&Math.hypot(v.x,v.y)>.05)player.angle=Math.atan2(v.y,v.x);
    player.walk+=moved*.13;
    const stride=player.stride||0;
    player.stride=stride+((moved>.1?1:0)-stride)*Math.min(1,dt*14);
    if(raceRun)sampleRacePath();
    cameraToPlayer(dt);state.hpDisplay+=(Math.max(0,player.hp)-state.hpDisplay)*Math.min(1,dt*13);state.hpTrail+=(Math.max(0,player.hp)-state.hpTrail)*Math.min(1,dt*2.5);
    if(input.fire||input.keys.has(keys.fire))playerShoot();
    if(state.mode==='playing'&&state.spawned<state.toSpawn&&(!endlessRun||enemies.length<C.ENDLESS.maxActiveEnemies)){state.spawnTimer-=dt*(adminMode?adminOptions.spawnRate/100:1);if(state.spawnTimer<=0){spawnEnemy();state.spawned++;state.spawnTimer=endlessRun?C.ENDLESS.spawnInterval(state.wave):isBossWave()?2:clamp(.65-state.info.local*.008,.31,.65);}}
    for(const e of [...enemies])updateEnemy(e,dt);
    for(const p of [...bullets])updateProjectile(p,dt,bullets);for(const p of [...enemyBullets])updateProjectile(p,dt,enemyBullets);
    if(state.mode==='playing')updatePerks(dt);
    const equipmentMagnet=pickups.length?C.activeSynergies(save).reduce((radius,rule)=>radius+(rule.magnet||0),0):0;
    const magnet=95+save.upgrades.magnet*23+(player.buffs.magnet>0?190:0)+(player.comboMagnetUntil>state.time?45:0)
      +equipmentMagnet+(state.environment?.magnet||0);
    for(const p of [...pickups]){p.t+=dt;p.life-=dt;const d=dist(p,player);if(d<magnet){p.x+=(player.x-p.x)*Math.min(1,dt*7);p.y+=(player.y-p.y)*Math.min(1,dt*7);}if(d<player.r+p.r+5)collectPickup(p);else if(p.life<=0)pickups.splice(pickups.indexOf(p),1);}
    for(const p of [...particles]){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.max(0,1-dt*2);p.vy*=Math.max(0,1-dt*2);p.life-=dt;if(p.life<=0)particles.splice(particles.indexOf(p),1);}
    for(const e of [...effects]){e.life-=dt;if(e.life<=0)effects.splice(effects.indexOf(e),1);}
    if(state.mode==='tutorial')updateTutorial(dt,moved);
    else if(state.mode==='playing'&&!labRun&&state.spawned>=state.toSpawn&&enemies.length===0){state.waveWait+=dt;if(state.waveWait>1.25){if(endlessRun)endlessWaveCleared();else if(state.wave<3)beginWave(state.wave+1);else finish(true);}}else state.waveWait=0;
    state.hudTimer-=dt;if(state.hudTimer<=0){updateHud();state.hudTimer=.08;}
  }
  function line(x1,y1,x2,y2,color,width=3){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
  function circle(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  function visible(x,y,pad=60){return x>=world.cameraX-pad&&x<=world.cameraX+world.viewW+pad&&y>=world.cameraY-pad&&y<=world.cameraY+world.viewH+pad;}
  function drawTerrain(){
    const m=state.info.map,left=Math.max(0,world.cameraX-5),top=Math.max(0,world.cameraY-5),right=Math.min(world.mapW,world.cameraX+world.viewW+5),bottom=Math.min(world.mapH,world.cameraY+world.viewH+5);
    const theme=C.LOOK_ITEMS.background.find(item=>item.id===save.looks.background);
    paintBackdrop(ctx,theme,left,top,right-left,bottom-top,m.ground);
    const step=80;
    if(m.id==='garden'){
      ctx.fillStyle='#274a3b';ctx.fillRect(1030,top,140,bottom-top);ctx.fillRect(left,1030,right-left,140);
      for(let x=Math.floor(left/160)*160;x<right;x+=160)for(let y=Math.floor(top/160)*160;y<bottom;y+=160){
        if(Math.abs(x-1100)<180||Math.abs(y-1100)<180)continue;
        ctx.fillStyle=m.tile;ctx.fillRect(x+18,y+18,116,116);ctx.strokeStyle='#397d7945';ctx.lineWidth=1;ctx.strokeRect(x+18,y+18,116,116);
      }
      for(const r of [66,90]){ctx.strokeStyle=r===90?'#c9a45f88':'#6caa9b66';ctx.lineWidth=2;for(let q=0;q<4;q++){ctx.beginPath();ctx.arc(1100,1100,r,q*Math.PI/2+.18,(q+1)*Math.PI/2-.18);ctx.stroke();}}
      for(const [dx,dy] of [[0,-116],[116,0],[0,116],[-116,0]]){const x=1100+dx,y=1100+dy;line(x-5,y,x,y-5,'#c9a45f',2);line(x,y-5,x+5,y,'#c9a45f',2);line(x+5,y,x,y+5,'#c9a45f',2);line(x,y+5,x-5,y,'#c9a45f',2);}
    }else if(['grave','frost','neon'].includes(m.id)){
      for(let x=Math.floor(left/step)*step;x<right;x+=step)for(let y=Math.floor(top/step)*step;y<bottom;y+=step)if(((x/step+y/step)&1)===0){ctx.fillStyle=m.tile+'49';ctx.fillRect(x,y,step,step);}
      ctx.strokeStyle=m.line;ctx.lineWidth=1;ctx.beginPath();for(let x=Math.floor(left/step)*step;x<right;x+=step){ctx.moveTo(x,top);ctx.lineTo(x,bottom);}for(let y=Math.floor(top/step)*step;y<bottom;y+=step){ctx.moveTo(left,y);ctx.lineTo(right,y);}ctx.stroke();
    }else{
      const patch=150;for(let x=Math.floor(left/patch)*patch;x<right;x+=patch)for(let y=Math.floor(top/patch)*patch;y<bottom;y+=patch){
        const hash=(Math.imul(x+97,73856093)^Math.imul(y+193,19349663))>>>0,px=x+25+hash%85,py=y+20+(hash>>>8)%95;
        const radius=m.id==='grass'?12+(hash>>>16)%18:35+(hash>>>16)%45;ctx.fillStyle=m.id==='grass'?'#64a37928':m.id==='desert'?'#ddad6830':'#ea63391c';ctx.beginPath();ctx.ellipse(px,py,radius,radius*.48,(hash%100)/100,0,6.29);ctx.fill();
        if(m.id==='desert'){ctx.strokeStyle='#eec18827';ctx.lineWidth=2;ctx.beginPath();ctx.arc(px,py,radius+14,.12,2.65);ctx.stroke();}
        if(m.id==='volcano'){ctx.strokeStyle='#fd7b4f55';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(px-radius*.6,py);ctx.lineTo(px,py-radius*.2);ctx.lineTo(px+radius*.5,py+radius*.3);ctx.stroke();}
      }
    }
    if(C.ENVIRONMENTS[m.id]?.when==='tile'){
      const size=C.ENV_TILE;
      ctx.save();ctx.strokeStyle=m.accent;ctx.globalAlpha=save.settings.highContrast?.75:.42;ctx.lineWidth=1.5;
      for(let col=Math.floor(left/size);col*size<right;col++)for(let row=Math.floor(top/size);row*size<bottom;row++){
        if(!C.environmentZone(m.id,col,row))continue;
        const x=col*size,y=row*size;
        ctx.strokeRect(x+3,y+3,size-6,size-6);
        line(x+8,y+16,x+16,y+8,m.accent,2);
        line(x+size-16,y+size-8,x+size-8,y+size-16,m.accent,2);
      }
      ctx.restore();
    }
    for(const d of world.decor){if(!visible(d.x,d.y,30))continue;const x=d.x,y=d.y,s=d.size;
      if(m.id==='garden'){line(x-s*.6,y+s*.2,x+s*.5,y-s*.5,'#679c7a88',2);line(x,y,x-s*.25,y-s*.7,'#679c7a88',2);if(d.kind===0){line(x+s*.3,y,x+s*.7,y+s*.4,'#7fbbb3',1);circle(x,y,2,'#bcaa70');}}
      else if(m.id==='grass'){line(x-s*.4,y,x+s*.3,y-s*.9,'#75b978',2);line(x,y,x+s*.55,y-s*.65,'#9bd184',2);if(d.kind===0)circle(x+s*.3,y-s*.8,2,'#f6d893');}
      else if(m.id==='desert'){ctx.strokeStyle='#c6a16b88';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,s*.9,.1,2.5);ctx.stroke();if(d.kind===0){line(x,y,x,y-s,'#6e976f',3);line(x,y-s*.4,x+s*.4,y-s*.65,'#6e976f',2);}}
      else if(m.id==='grave'){circle(x,y,s*.3,'#777c8a55');if(d.kind===0){ctx.fillStyle='#777989';ctx.fillRect(x-s*.25,y-s*.6,s*.5,s*.8);line(x,y-s*.3,x,y-s*.1,'#b6b6ba',1);}}
      else if(m.id==='volcano'){circle(x,y,s*.7,'#6a3632');circle(x,y,s*.27,'#f46b39');line(x-s,y+s*.5,x+s*.5,y-s*.4,'#ec824a66',1);}
      else if(m.id==='frost'){line(x-s*.5,y,x+s*.5,y,'#b0e8eb8c',1);line(x,y-s*.5,x,y+s*.5,'#b0e8eb8c',1);circle(x,y,1.5,'#e2ffff');}
      else{ctx.strokeStyle='#97a5e977';ctx.lineWidth=2;ctx.strokeRect(x-s*.4,y-s*.4,s*.8,s*.8);circle(x,y,2,'#a1c8ff');}
    }
    const cx=world.mapW/2,cy=world.mapH/2;
    if(m.id!=='garden'&&visible(cx,cy,120)){
      ctx.save();ctx.fillStyle=m.tile+'a8';ctx.strokeStyle=m.accent+'91';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(cx,cy,90,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.globalAlpha=.55;ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,66,0,Math.PI*2);ctx.stroke();
      line(cx-42,cy,cx-23,cy,m.accent+'96',2);line(cx+23,cy,cx+42,cy,m.accent+'96',2);
      line(cx,cy-42,cx,cy-23,m.accent+'96',2);line(cx,cy+23,cx,cy+42,m.accent+'96',2);
      ctx.restore();
    }
    ctx.strokeStyle=m.edge;ctx.lineWidth=7;ctx.strokeRect(8,8,world.mapW-16,world.mapH-16);
  }
  function drawAmbientLights(){
    if(save.settings.particles===0||reduceMotion())return;
    const m=state.info.map,brightness=save.settings.particles/100;
    ctx.save();ctx.fillStyle=m.accent;ctx.strokeStyle=m.accent;
    for(let i=0;i<world.decor.length;i+=7){
      const d=world.decor[i];if(!visible(d.x,d.y,32))continue;
      const pulse=(1+Math.sin(state.time*1.8+d.phase))/2;
      ctx.globalAlpha=(.08+pulse*.24)*brightness;
      ctx.beginPath();ctx.arc(d.x,d.y,2.3+pulse*2.8,0,Math.PI*2);ctx.fill();
      if(i%21===0){ctx.globalAlpha=(.04+pulse*.11)*brightness;ctx.lineWidth=1;ctx.beginPath();ctx.arc(d.x,d.y,9+pulse*6,0,Math.PI*2);ctx.stroke();}
    }
    const cx=world.mapW/2,cy=world.mapH/2;
    if(m.id!=='garden'&&visible(cx,cy,110)){
      ctx.globalAlpha=(.08+.09*(1+Math.sin(state.time*2))/2)*brightness;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(cx,cy,76+Math.sin(state.time*2)*3,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }
  function drawObstacles(){const m=state.info.map;for(const o of world.obstacles){if(o.x>world.cameraX+world.viewW+110||o.x+o.w<world.cameraX-110||o.y>world.cameraY+world.viewH+110||o.y+o.h<world.cameraY-110)continue;
    ctx.fillStyle='#050a1255';ctx.fillRect(o.x,o.y+6,o.w+3,o.h);
    ctx.fillStyle=m.cover;ctx.fillRect(o.x,o.y,o.w,o.h);
    ctx.fillStyle=m.tile;ctx.fillRect(o.x+4,o.y+4,o.w-8,o.h-8);ctx.strokeStyle=m.edge;ctx.lineWidth=2;ctx.strokeRect(o.x+1,o.y+1,o.w-2,o.h-2);
    if(m.id==='garden'){line(o.x+4,o.y+3,o.x+o.w-4,o.y+3,'#c9a45f',2);if(o.kind==='crate'){ctx.fillStyle='#488b833e';ctx.fillRect(o.x+7,o.y+7,o.w-14,o.h-14);line(o.x+8,o.y+o.h-8,o.x+o.w-8,o.y+8,'#91c7bd99',1);}else for(let x=o.x+12;x<o.x+o.w-8;x+=22){line(x,o.y+10,x+5,o.y+Math.min(o.h-7,22),'#78a783',2);}}
    else if(m.id==='grave'&&o.kind==='crate'){ctx.fillStyle='#77788a';ctx.fillRect(o.x+o.w*.3,o.y+8,o.w*.4,o.h-16);line(o.x+o.w*.5,o.y+17,o.x+o.w*.5,o.y+35,'#c6c2c5',2);}
    else if(m.id==='volcano'){line(o.x+7,o.y+7,o.x+o.w*.55,o.y+o.h*.6,'#ff804e88',2);line(o.x+o.w*.55,o.y+o.h*.6,o.x+o.w-8,o.y+o.h-8,'#ff804e88',2);}
    else if(m.id==='frost'){line(o.x+7,o.y+o.h-7,o.x+o.w-7,o.y+7,'#d8ffff99',2);}
    else if(m.id==='neon'){ctx.strokeStyle='#a9b4ff99';ctx.strokeRect(o.x+8,o.y+8,o.w-16,o.h-16);}
    else if(o.kind==='crate'){line(o.x+10,o.y+10,o.x+o.w-10,o.y+o.h-10,m.edge,2);line(o.x+o.w-10,o.y+10,o.x+10,o.y+o.h-10,m.edge,2);}
    else for(let x=o.x+16;x<o.x+o.w-8;x+=24)line(x,o.y+7,x+9,o.y+Math.min(o.h-7,18),m.edge,1);
  }}
  function drawBossTelegraphs(){
    const e=enemies.find(enemy=>enemy.type==='boss'&&enemy.charge);if(!e)return;
    const c=e.charge,id=state.info.map.id,contrast=save.settings.highContrast;
    const color=contrast?'#fff3ad':state.info.map.accent,progress=reduceMotion()?1:1-c.timer/c.duration;
    ctx.save();ctx.globalAlpha=contrast?1:.43+progress*.4;ctx.fillStyle=contrast?'#301907a0':color+'33';
    ctx.shadowColor=color;ctx.shadowBlur=contrast||reduceMotion()?0:12+progress*12;
    const outline=()=>{
      ctx.fill();
      if(contrast){ctx.setLineDash([]);ctx.strokeStyle='#11121e';ctx.lineWidth=8;ctx.stroke();}
      ctx.setLineDash([12,8]);ctx.strokeStyle=color;ctx.lineWidth=contrast?4:3;ctx.stroke();
    };
    const ring=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.closePath();outline();};
    const beam=(x1,y1,x2,y2,width=34)=>{
      ctx.save();ctx.setLineDash([]);ctx.globalAlpha=contrast?.6:.16+progress*.14;
      line(x1,y1,x2,y2,contrast?'#241807':color,width);
      ctx.globalAlpha=contrast?1:.55+progress*.35;
      if(contrast)line(x1,y1,x2,y2,'#11121e',8);
      ctx.setLineDash([12,8]);line(x1,y1,x2,y2,color,contrast?4:3);ctx.restore();
    };
    const cone=(radius,spread)=>{ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.arc(e.x,e.y,radius,c.angle-spread,c.angle+spread);ctx.closePath();outline();};
    if(!c.super){
      if(id==='garden')cone(C.ENDLESS.bossAttacks.fanWarnRadius,C.ENDLESS.bossAttacks.fanWarnAngle);
      else if(id==='grass')cone(340,.46);
      else if(id==='desert')for(const offset of [-.095,0,.095])beam(e.x,e.y,e.x+Math.cos(c.angle+offset)*550,e.y+Math.sin(c.angle+offset)*550,28);
      else if(id==='grave')cone(300,.63);
      else if(id==='volcano')ring(c.x,c.y,72);
      else if(id==='frost')cone(350,.43);
      else beam(e.x,e.y,e.x+Math.cos(c.angle)*620,e.y+Math.sin(c.angle)*620,42);
    }else if(id==='garden')for(const dx of C.ENDLESS.bossAttacks.bedOffsets)ring(c.x+dx,c.y,C.ENDLESS.bossAttacks.bedRadius);
    else if(id==='grass')for(const [dx,dy] of [[0,0],[-120,68],[120,-68]])ring(c.x+dx,c.y+dy,65);
    else if(id==='desert'){ring(e.x,e.y,190);for(let i=0;i<14;i++){const a=i*Math.PI/7+c.spin;beam(e.x,e.y,e.x+Math.cos(a)*280,e.y+Math.sin(a)*280,16);}}
    else if(id==='grave')for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;ring(c.x+Math.cos(a)*125,c.y+Math.sin(a)*125,38);}
    else if(id==='volcano')for(const [dx,dy] of [[0,0],[-125,-45],[125,45]])ring(c.x+dx,c.y+dy,82);
    else if(id==='frost')ring(e.x,e.y,230);
    else{beam(c.x-340,c.y,c.x+340,c.y,52);beam(c.x,c.y-340,c.x,c.y+340,52);}
    ctx.restore();
  }
  function drawEnemyWarnings(){
    if(!save.settings.highContrast)return;
    for(const e of enemies){
      if(e.type==='boss'||e.type==='dummy'||e.attackCd>.27||!visible(e.x,e.y))continue;
      const def=enemyDefs[e.type],range=dist(e,player);
      if(def.ranged?range>=(state.environment?.enemyRange??530)||firstCover(e.x,e.y,player.x,player.y,3):range>def.reach+player.r+8)continue;
      ctx.save();ctx.beginPath();ctx.arc(e.x,e.y,e.r+7,e.angle-.68,e.angle+.68);
      ctx.strokeStyle='#11121e';ctx.lineWidth=7;ctx.stroke();
      ctx.strokeStyle='#fff3ad';ctx.lineWidth=3;ctx.stroke();ctx.restore();
    }
  }
  function drawProjectile(p){if(!visible(p.x,p.y,25))return;ctx.save();
    if(['arrow','bow','thorn','spear','ice'].includes(p.kind)){const a=Math.atan2(p.vy,p.vx);ctx.translate(p.x,p.y);ctx.rotate(a);const length=p.kind==='spear'?23:p.kind==='ice'?17:14;line(-length,0,length,0,p.color,p.kind==='spear'?4:3);line(length,0,length-8,-6,p.color,2);line(length,0,length-8,6,p.color,2);}
    else if(p.kind==='brick'){ctx.translate(p.x,p.y);ctx.rotate(state.time*6);ctx.fillStyle=p.color;ctx.fillRect(-8,-6,16,12);ctx.strokeStyle='#fff8';ctx.strokeRect(-8,-6,16,12);}
    else if(p.kind==='football'){circle(p.x,p.y,p.r,'#f7fafb');ctx.shadowBlur=0;ctx.strokeStyle='#1a2635';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,p.r*.45,0,6.29);ctx.stroke();}
    else if(p.kind==='web'){circle(p.x,p.y,p.r,'#d6fcff');ctx.shadowBlur=0;line(p.x-8,p.y,p.x+8,p.y,'#4da7db',1);line(p.x,p.y-8,p.x,p.y+8,'#4da7db',1);}
    else if(p.kind==='bat'){ctx.translate(p.x,p.y);ctx.rotate(state.time*12);line(-6,-9,4,0,p.color,3.5);line(4,0,-6,9,p.color,3.5);}
    else circle(p.x,p.y,p.r,p.color);
    ctx.restore();
  }
  function drawPickup(p){if(!visible(p.x,p.y,30))return;const y=p.y+Math.sin(p.t*5)*4,pulse=1+Math.sin(p.t*7)*.08;ctx.save();ctx.translate(p.x,y);ctx.scale(pulse,pulse);
    if(p.kind==='power'){const def=C.POWERUPS.find(x=>x.id===p.power);ctx.rotate(p.t*.8);ctx.strokeStyle=def.color;ctx.lineWidth=2;ctx.shadowColor=def.color;ctx.shadowBlur=18;ctx.beginPath();ctx.arc(0,0,p.r+4+Math.sin(p.t*6)*3,0,6.29);ctx.stroke();circle(0,0,p.r,def.color);ctx.rotate(-p.t*.8);ctx.fillStyle='#10202c';ctx.font='bold 19px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(def.icon,0,1);}
    else{const color=p.kind==='coin'?'#ffd078':'#9bdcff';circle(0,0,p.r,color);ctx.fillStyle='#193147';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.kind==='coin'?'◆':'✦',0,1);}
    ctx.restore();
  }
  function drawLootCompass(){
    const target=state.lootCompass;if(!target||state.mode!=='playing')return;
    const power=C.POWERUPS.find(p=>p.id===target.power);if(!power)return;
    ctx.save();ctx.translate(target.x,target.y);ctx.shadowColor=power.color;ctx.shadowBlur=10;ctx.fillStyle='#0a2030e8';ctx.strokeStyle=power.color;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,17+(reduceMotion()?0:Math.sin(state.time*5)*1.5),0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.save();ctx.rotate(target.angle);ctx.beginPath();ctx.moveTo(17,-6);ctx.lineTo(27,0);ctx.lineTo(17,6);ctx.closePath();ctx.fillStyle=power.color;ctx.fill();ctx.restore();
    ctx.shadowBlur=0;ctx.fillStyle=power.color;ctx.font='bold 17px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(power.icon,0,1);ctx.restore();
  }
  const figureInk='#091622',figureShade='#192b3b';
  const bossCrests={
    grass:[-18,-17,-20,-36,-10,-30,-6,-40,0,-32,6,-40,10,-30,20,-36,18,-17],
    desert:[-18,-15,-22,-29,-13,-35,0,-29,13,-35,22,-29,18,-15],
    grave:[-17,-14,-15,-32,0,-42,15,-32,17,-14],
    volcano:[-17,-15,-24,-31,-17,-37,-9,-27,0,-31,9,-27,17,-37,24,-31,17,-15],
    frost:[-19,-15,-22,-29,-12,-27,-7,-35,0,-43,7,-35,12,-27,22,-29,19,-15],
    neon:[-19,-17,-19,-33,-9,-33,-9,-24,9,-24,9,-33,19,-33,19,-17],
    garden:[-20,-17,-23,-28,-16,-38,-9,-30,0,-35,9,-30,16,-38,23,-28,20,-17]
  };
  function figurePath(target,points){
    target.beginPath();
    target.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)target.lineTo(points[i],points[i+1]);
  }
  function ink(target,color,width,...points){
    figurePath(target,points);
    target.lineCap='round';target.lineJoin='round';
    target.strokeStyle=color;target.lineWidth=width;target.stroke();
  }
  function plate(target,color,points,edge=figureInk){
    figurePath(target,points);target.closePath();
    if(edge){target.strokeStyle=edge;target.lineWidth=2.8;target.lineJoin='round';target.stroke();}
    target.fillStyle=color;target.fill();
  }
  function mark(target,x,y,r,color){
    target.beginPath();target.arc(x,y,r,0,Math.PI*2);target.fillStyle=color;target.fill();
  }
  function limb(target,color,width,...points){
    ink(target,figureInk,width+3,...points);
    ink(target,color,width,...points);
  }
  function figureShadow(target,y,radius){
    target.fillStyle='#06101a66';target.beginPath();
    target.ellipse(0,y,radius,5,0,0,Math.PI*2);target.fill();
  }
  function figureLegs(target,color,step,width=5,spread=8){
    limb(target,color,width,-4,8,-spread+step*.68,17,-spread+step,26);
    limb(target,color,width,4,8,spread-step*.68,17,spread-step,26);
    ink(target,figureShade,3,-spread+step-1,26,-spread+step+4,26);
    ink(target,figureShade,3,spread-step-1,26,spread-step+4,26);
  }
  function paintWraith(color,accent,drift){
    ctx.translate(0,drift);
    ctx.beginPath();ctx.moveTo(-16,-9);ctx.quadraticCurveTo(-16,-28,0,-33);
    ctx.quadraticCurveTo(17,-26,17,-10);ctx.lineTo(20,19);
    ctx.quadraticCurveTo(10,15,3,25);ctx.quadraticCurveTo(-3,15,-10,22);
    ctx.quadraticCurveTo(-13,16,-20,18);ctx.closePath();
    ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle=figureInk;ctx.stroke();
    ctx.fillStyle=color;ctx.fill();
    plate(ctx,'#252846',[-11,-15,0,-25,11,-15,7,-4,-5,-3],null);
    plate(ctx,'#605e8d',[-14,-6,-6,1,-8,13,-17,15],null);
    plate(ctx,'#7773a7',[3,0,14,-6,17,13,5,20],null);
    ink(ctx,accent,2,-7,-14,-3,-12);ink(ctx,accent,2,3,-12,7,-14);
    ink(ctx,'#dedaff',1.5,-11,-21,-5,-26);
  }
  function paintGolem(color,accent,step,strike){
    figureLegs(ctx,'#6a737e',step,8,10);
    plate(ctx,'#727984',[-12,-11,-21,-9,-25,5,-22,14,-12,13,-9,2]);
    ctx.save();ctx.translate(strike*.75,-strike*.48);
    plate(ctx,color,[12,-12,21,-10,25,-1,25,10,18,15,11,9,9,0]);
    ink(ctx,'#52606a',2,18,-6,15,0,20,6);ctx.restore();
    plate(ctx,color,[-12,-14,9,-13,16,-4,9,12,-9,14,-15,4]);
    plate(ctx,'#4c5763',[-7,0,3,-7,10,-3,5,8,-4,11],null);
    ink(ctx,accent,2.6,-5,5,1,1,-1,-3,6,-8);
    plate(ctx,color,[-11,-21,-7,-31,8,-31,13,-22,7,-12,-5,-12]);
    ink(ctx,'#545d68',5,-6,-21,7,-21);
    ink(ctx,accent,2,-5,-21,-2,-21);ink(ctx,accent,2,3,-21,6,-21);
    ink(ctx,'#e0dbd2',1.7,-6,-27,2,-28);
  }
  function paintSkeleton(color,accent,step,strike){
    figureLegs(ctx,color,step,4);
    limb(ctx,color,4,0,-12,0,9);
    for(let y=-8;y<=4;y+=6)ink(ctx,color,2.6,-7,y,-4,y+3,4,y+3,7,y);
    limb(ctx,color,3.7,-4,-6,-12,0,4+strike*.4,-2);
    limb(ctx,color,4,4,-5,13,1,21+strike*.25,-1);
    const bow=22+strike*.25;
    ink(ctx,'#867472',4,bow-5,-17,bow+1,-12,bow+6,-2,bow+4,7,bow-3,14);
    ink(ctx,accent,1.2,bow-5,-16,bow-8-strike*.3,-2,bow-3,14);
    ink(ctx,'#f3d3a1',1.7,bow-8,-2,bow+9,-2);
    plate(ctx,color,[-10,-22,-7,-30,3,-32,10,-27,11,-19,6,-15,5,-12,-4,-12,-6,-16,-10,-18]);
    mark(ctx,-4,-22,2.7,figureInk);mark(ctx,5,-22,2.7,figureInk);
    ink(ctx,'#796e69',1.3,-4,-15,4,-15);
  }
  function paintRaider(type,color,accent,step,strike){
    const zombie=type==='zombie',ghoul=type==='ghoul';
    const cloth=zombie?'#456359':ghoul?'#54416e':'#793b4d';
    figureLegs(ctx,cloth,step,5,ghoul?11:8);
    limb(ctx,color,5,-5,-7,-14,-1,-16,6);
    const torso=ghoul?[-10,-5,7,-15,14,-8,8,0,3,2,-5,10,-10,5]:[-9,-9,6,-12,11,-4,5,8,1,7,-4,11,-7,3];
    plate(ctx,cloth,torso);
    ink(ctx,'#adc0a48c',1.5,-5,-5,4,-8);
    const hand=(ghoul?19:15)+strike,handY=(ghoul?7:3)-strike*.35;
    limb(ctx,color,5,5,-7,11,1,hand,handY);
    if(zombie){
      ink(ctx,'#775844',3,hand-1,handY+2,hand+4,handY-2);
      plate(ctx,'#b9c6bf',[hand+2,handY-2,hand+9,handY-14,hand+12,handY-15,hand+10,handY-8,hand+5,handY]);
    }else if(ghoul){
      for(let i=-1;i<=1;i++)ink(ctx,accent,1.9,hand,handY+i*3,hand+9,handY-5+i*4);
    }else{
      mark(ctx,hand,handY-2,6,figureInk);mark(ctx,hand,handY-2,4,accent);
    }
    if(!zombie&&!ghoul){
      plate(ctx,cloth,[-8,-19,-15,-34,-11,-36,-4,-26,4,-26,12,-36,15,-33,9,-19]);
    }
    ctx.save();ctx.translate(ghoul?7:1,ghoul?5:0);
    if(ghoul)plate(ctx,color,[-11,-29,-3,-25,4,-28,12,-23,9,-15,4,-12,-5,-15,-8,-21]);
    else plate(ctx,color,[-9,-24,-5,-31,4,-31,10,-26,10,-18,6,-14,-4,-14,-9,-18]);
    ink(ctx,figureInk,4,-5,-22,6,-22);
    ink(ctx,accent,1.7,-5,-22,-2,-21);ink(ctx,accent,1.7,2,-21,6,-22);
    if(zombie){
      ink(ctx,'#dce3b8',2,-6,-26,0,-28);
      ink(ctx,'#e6e1b5',1.6,1,-17,6,-17);
    }else ink(ctx,cloth,1.8,-4,-17,5,-17);
    ctx.restore();
  }
  function paintBoss(map,color,step,strike,charge){
    const accent=map.accent;
    figureLegs(ctx,'#587084',step,7,11);
    if(charge)ctx.translate(0,2);
    plate(ctx,'#233148',[-14,-11,-25,-7,-26,15,-15,9,-9,18,7,12,13,17,25,10,23,-9]);
    limb(ctx,'#526276',8,-11,-7,-20,-2,-20,9);
    limb(ctx,'#526276',9,10,-7,19,-1,21+strike*.72,9-strike*.45);
    plate(ctx,'#40526b',[-16,-10,-20,-17,-10,-13,-5,-2,-12,1]);
    plate(ctx,'#526780',[5,-2,10,-13,20,-17,17,-5,12,1]);
    plate(ctx,color,[-12,-13,10,-13,12,-3,6,11,-5,11,-11,3]);
    plate(ctx,'#1b283e',[-10,-8,9,-8,6,5,0,9,-6,5],null);
    plate(ctx,charge?'#fff6cf':accent,[0,-8,6,-2,0,5,-6,-2]);
    plate(ctx,color,bossCrests[map.id]||bossCrests.grass);
    plate(ctx,'#29394e',[-10,-24,-5,-29,5,-29,10,-23,8,-16,0,-12,-8,-16]);
    ink(ctx,charge?'#fff6cf':accent,2.5,-7,-22,-3,-21);
    ink(ctx,charge?'#fff6cf':accent,2.5,3,-21,7,-22);
    ink(ctx,'#f0f7ec',1.5,-3,-27,3,-27);
  }
  function drawMonster(e){
    if(!visible(e.x,e.y,e.r+55))return;
    const def=enemyDefs[e.type],map=state.info.map,scale=Math.min(e.r/17,2.12);
    const color=e.hit>0?'#ecf9f3':e.type==='boss'?map.accent:def.color;
    const step=Math.sin(e.walk)*(e.stride||0)*6;
    const strike=e.attackAnim>0?Math.sin(clamp(1-e.attackAnim/.45,0,1)*Math.PI)*10:0;
    ctx.save();ctx.translate(e.x,e.y);ctx.scale(scale,scale);
    figureShadow(ctx,25,e.type==='boss'?24:16);
    const facing=Math.cos(e.angle)<0?-1:1;
    ctx.save();ctx.scale(facing,1);
    if(e.type==='wraith')paintWraith(color,'#d5f4ff',reduceMotion()?0:Math.sin(e.phase*3.8)*3);
    else if(e.type==='golem')paintGolem(color,'#ffbb74',step,strike);
    else if(e.type==='skeleton')paintSkeleton(color,'#e7d6bd',step,strike);
    else if(e.type==='boss')paintBoss(map,color,step,strike,e.charge);
    else if(e.type==='dummy'){
      limb(ctx,'#a27959',5,0,-13,0,25);
      plate(ctx,'#695240',[-13,-21,0,-28,13,-21,13,-3,0,7,-13,-3]);
      mark(ctx,0,-11,9,color);mark(ctx,0,-11,5,'#70494b');mark(ctx,0,-11,2,'#ffe3aa');
      ink(ctx,'#e9bf8e',1.7,-8,-20,0,-24,8,-20);
    }else paintRaider(e.type,color,e.type==='zombie'?'#e4f6a8':e.type==='ghoul'?'#f8cafd':'#ffe391',step,strike);
    ctx.restore();
    if(e.elite){
      ctx.strokeStyle='#ffd978';ctx.lineWidth=1.6;ctx.beginPath();
      ctx.ellipse(0,23,21,8,0,0,Math.PI*2);ctx.stroke();
      plate(ctx,'#ffe095',[0,-41,5,-36,0,-31,-5,-36]);
    }
    ctx.restore();
    if(e.hp<e.maxHp&&e.type!=='boss'){
      const y=e.y-e.r-30-(e.elite?8:0);
      ctx.fillStyle='#07141e';ctx.fillRect(e.x-20,y,40,5);
      ctx.fillStyle=e.elite?'#ffd978':color;ctx.fillRect(e.x-19,y+1,38*clamp(e.hp/e.maxHp,0,1),3);
    }
  }
  function paintBackdrop(target,theme,x,y,w,h,original){
    target.fillStyle=theme.color||original;
    target.fillRect(x,y,w,h);
    if(!theme.accent)return;
    target.strokeStyle=theme.accent;
    target.lineWidth=1;
    target.beginPath();
    for(let offset=Math.ceil(x/104)*104;offset<x+w;offset+=104){
      target.moveTo(offset,y);target.lineTo(offset,y+h);
    }
    for(let offset=Math.ceil(y/104)*104;offset<y+h;offset+=104){
      target.moveTo(x,offset);target.lineTo(x+w,offset);
    }
    target.stroke();
  }
  function paintHero(target,skin,step=0,angle=0,recoil=0){
    const {id,body,head=body,arms=body,legs=body,accent='#dffbf8',pattern}=skin;
    const facing=Math.cos(angle)<0?-1:1;
    const heavy=id==='hulk';
    target.save();target.scale(facing,1);
    if(id==='bat'){
      plate(target,'#1b3340',[-6,-9,-18,4,-22+step*.3,17,-12,14,-14,23,-4,17,4,22,8,-9]);
    }
    figureLegs(target,legs,step,heavy?8:5,heavy?11:8);
    plate(target,body,[-8,-11,7,-11,11,-6,heavy?8:5,9,-6,9,-10,-6]);
    plate(target,figureShade,[-5,-8,5,-8,7,-4,3,3,-3,3,-7,-4],null);
    ink(target,accent,2,-4,-5,0,-3,4,-5);
    ink(target,figureShade,3,-4,7,4,7);
    if(id==='hulk'){
      ink(target,accent,2,-6,-8,-2,-4,-5,1);
      ink(target,accent,2,4,-7,2,-2,5,3);
    }else if(id==='spider'){
      ink(target,'#5b3a22',2.4,-8,4,8,4);
      mark(target,0,4,1.6,accent);
    }
    if(pattern==='stripes'){
      ink(target,'#f0fffb',1.5,-4,1,4,1);
      ink(target,'#f0fffb',1.5,-3,5,3,5);
    }
    if(pattern==='dots')for(const [x,y] of [[-3,0],[2,2],[-1,5]])mark(target,x,y,1.1,'#f0fffb');
    target.restore();

    target.save();target.rotate(angle);target.scale(1,facing);
    const hand=14-recoil;
    limb(target,arms,4.5,-7,-4,2,6,hand-3,2);
    limb(target,arms,heavy?8:5,4,-7,7,-3,hand,0);
    if(id==='wolverine'){
      ink(target,figureInk,5,hand-1,0,hand+8,0);
      ink(target,'#c79a63',3,hand-1,0,hand+8,0);
      ink(target,figureInk,4.5,hand+7,1,hand+11,-6,hand+17,-8,hand+22,-4,hand+23,1);
      ink(target,accent,2.4,hand+7,1,hand+11,-6,hand+17,-8,hand+22,-4,hand+23,1);
    }else if(id==='thor'){
      ink(target,figureInk,5,hand-12,0,hand+15,0);
      ink(target,'#9a845f',3,hand-12,0,hand+15,0);
      plate(target,accent,[hand+14,0,hand+19,-6,hand+25,0,hand+19,6]);
    }else if(heavy){
      mark(target,hand+4,0,7,figureInk);mark(target,hand+4,0,5,arms);
      ink(target,accent,1.2,hand+2,-2,hand+5,1);
    }else if(id==='iron'){
      plate(target,'#c9d3d8',[hand-2,-3,hand+11,-3,hand+11,3,hand-2,3]);
      ink(target,'#7c8b93',1.4,hand+3,-3,hand+3,3);
      mark(target,hand+13,0,3.4,figureInk);mark(target,hand+13,0,2.4,accent);
    }else if(id==='bat'){
      ink(target,figureInk,5,hand+3,-7,hand+11,0,hand+3,7);
      ink(target,accent,3,hand+3,-7,hand+11,0,hand+3,7);
    }else{
      plate(target,figureShade,[hand-2,-4,hand+8,-5,hand+12,-3,hand+14,-3,hand+14,2,hand+8,2,hand+5,6,hand+1,6,hand+1,2,hand-2,1]);
      ink(target,accent,1.9,hand+1,-2,hand+9,-2);
      ink(target,'#c4e6ee',2,hand+13,-2,hand+13,1);
    }
    target.restore();

    target.save();target.scale(facing,1);
    if(id==='bat')plate(target,accent,[-5,-29,-18,-33,-12,-27,-19,-25,-10,-22]);
    if(id==='wolverine'){
      mark(target,-1,-22,13.5,figureInk);mark(target,-1,-22,11.5,'#5a3a26');
      plate(target,'#5a3a26',[-9,-28,-18,-18,-8,-15]);
    }
    mark(target,0,-21,heavy?12:11,figureInk);
    mark(target,0,-21,heavy?10:9,head);
    plate(target,figureShade,[-8,-24,7,-24,9,-21,6,-18,-5,-18,-8,-20],null);
    if(id==='iron'){
      ink(target,figureInk,2,-9,-23,9,-23);
      mark(target,-2,-22,3.2,figureInk);mark(target,-2,-22,2.2,accent);
      mark(target,5,-22,3.2,figureInk);mark(target,5,-22,2.2,accent);
    }else{
      if(id==='ninja')ink(target,accent,2,-8,-26,6,-26);
      ink(target,accent,2.2,-4,-21,6,-21);
      if(id==='soldier'||!id)ink(target,'#e5fbf7',1.4,-5,-27,1,-28);
    }
    if(id==='spider'){
      plate(target,'#5b3a22',[-15,-27,15,-27,12,-24,-12,-24]);
      plate(target,'#7a5233',[-8,-27,-6,-35,6,-35,8,-27]);
      ink(target,accent,1.6,-7,-29,7,-29);
    }
    target.restore();
  }
  function drawPlayer(){
    if(!player||(!reduceMotion()&&!player.buffs.invincible&&player.invuln>0&&Math.floor(state.time*18)%2))return;
    const skin=save.looks.slots[save.looks.activeSlot]||C.SKINS.find(s=>s.id===save.skin)||C.SKINS[0];
    const step=Math.sin(player.walk)*7*(player.stride||0),recoil=player.attackAnim/.22*4;
    ctx.save();ctx.translate(player.x,player.y);figureShadow(ctx,25,18);
    paintHero(ctx,skin,step,player.angle,recoil);
    if(player.buffs.invincible>0||player.buffs.double>0){
      ctx.strokeStyle=player.buffs.invincible>0?'#86fff0':'#ff9f81';ctx.lineWidth=2;ctx.beginPath();
      ctx.arc(0,0,32+(reduceMotion()?0:Math.sin(state.time*8)*2),0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }
  function paintMenuFigure(){
    const target=$('menuHero').getContext('2d');
    target.save();target.translate(136,194);target.scale(4.8,4.8);
    figureShadow(target,29,21);
    paintHero(target,C.SKINS[0],2,-.12);
    target.restore();
  }
  function drawMagazine(){
    if(!player)return;
    const x=player.x-32,y=player.y-53,reloading=player.reloadTimer>0;
    ctx.save();ctx.shadowBlur=0;ctx.fillStyle='#07151e';ctx.fillRect(x-4,y-3,71,reloading?21:14);
    for(let i=0;i<C.COMBAT.magazineSize;i++){ctx.fillStyle=!reloading&&i<player.ammo?(player.ammo<=2?'#f0bf76':'#7ef4df'):'#344b58';ctx.fillRect(x+i*13,y,11,8);}
    if(reloading){
      ctx.fillStyle='#594a39';ctx.fillRect(x,y+11,63,4);
      ctx.fillStyle='#ffe19a';ctx.fillRect(x,y+11,63*C.reloadProgress(player.reloadTimer),4);
    }
    ctx.restore();
  }
  function drawEffects(){for(const e of effects){const f=clamp(e.life/e.max,0,1);ctx.save();ctx.globalAlpha=f;ctx.shadowColor=e.color;ctx.shadowBlur=14;
    if(e.kind==='ring'){ctx.strokeStyle=e.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(e.x,e.y,(e.r||60)*(1-f*.7),0,6.29);ctx.stroke();}
    else if(e.kind==='beam'){line(e.x,e.y,e.x2,e.y2,e.color,5*f+2);line(e.x,e.y,e.x2,e.y2,'#fff',2*f+1);}
    else if(e.kind==='slash'){ctx.strokeStyle=e.color;ctx.lineWidth=7*f+2;ctx.beginPath();ctx.arc(e.x,e.y,e.r||80,e.angle-1,e.angle+1);ctx.stroke();}
    ctx.restore();}}
  function paintParticle(target,p){
    target.fillStyle=p.color;
    if(p.shape==='pixels'){target.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2);return;}
    target.beginPath();
    if(p.shape==='sparks'){
      target.strokeStyle=p.color;target.lineWidth=1.5;
      target.moveTo(p.x,p.y);target.lineTo(p.x-p.vx*.07,p.y-p.vy*.07);target.stroke();
    }else{
      target.arc(p.x,p.y,p.shape==='ripples'?p.r*2:p.r,0,Math.PI*2);
      if(p.shape==='ripples'){target.strokeStyle=p.color;target.lineWidth=1;target.stroke();}
      else target.fill();
    }
  }
  function draw(){
    if(portrait)return;
    const w=world.viewW,h=world.viewH;ctx.clearRect(0,0,w,h);ctx.fillStyle='#081725';ctx.fillRect(0,0,w,h);
    if(player&&state.mode!=='menu'){
      const shake=reduceMotion()?0:state.shake*save.settings.shake/100;ctx.save();ctx.translate((shake?rand(-shake,shake):0)-world.cameraX,(shake?rand(-shake,shake):0)-world.cameraY);
      drawTerrain();drawAmbientLights();drawObstacles();drawTutorialMarker();drawBossTelegraphs();drawEnemyWarnings();for(const p of pickups)drawPickup(p);for(const p of bullets)drawProjectile(p);for(const p of enemyBullets)drawProjectile(p);
      for(const e of enemies)drawMonster(e);
      drawRaceGhost();
      if(save.perks.includes('orb')){const a=state.time*3.4,x=player.x+Math.cos(a)*64,y=player.y+Math.sin(a)*64;ctx.save();ctx.shadowColor='#8deaff';ctx.shadowBlur=18;circle(x,y,12,'#baf6ff');ctx.restore();}
      drawPlayer();drawEffects();for(const p of particles){if(!visible(p.x,p.y,15))continue;ctx.globalAlpha=clamp(p.life/p.max,0,1);paintParticle(ctx,p);}ctx.globalAlpha=1;drawMagazine();ctx.restore();
    }
    drawLootCompass();
    if(state.flash>0&&!reduceMotion()){ctx.fillStyle=`rgba(255,78,73,${state.flash*.5})`;ctx.fillRect(0,0,w,h);}
  }
  function drawTutorialMarker(){if(state.mode!=='tutorial'||state.tutorialStep!==3||!state.tutorial?.coverSpot)return;const p=state.tutorial.coverSpot;ctx.save();ctx.strokeStyle='#7af6e8';ctx.lineWidth=3;ctx.shadowColor='#7af6e8';ctx.shadowBlur=18;ctx.beginPath();ctx.arc(p.x,p.y,28+Math.sin(state.time*5)*4,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#d5fffa';ctx.font='900 13px sans-serif';ctx.textAlign='center';ctx.fillText('DECKUNG',p.x,p.y-39);ctx.restore();}
  function frame(t){const elapsed=Math.min((t-(state.last||t))/1000,.12);state.last=t;state.accumulator+=elapsed;let steps=0;while(state.accumulator>=1/60&&steps<8){update(1/60);state.accumulator-=1/60;steps++;}if(steps===8)state.accumulator=0;draw();requestAnimationFrame(frame);}requestAnimationFrame(frame);
  function renderLevels(){
    $('mapGrid').innerHTML='';
    C.MAPS.forEach((map,i)=>{const first=i*C.LEVELS_PER_MAP+1,unlocked=save.unlocked>=first,b=document.createElement('button');b.className=`map-card ${state.selectedMap===i?'selected':''}`;b.disabled=!unlocked;b.style.setProperty('--map-accent',map.accent);b.innerHTML=`<strong>${String(i+1).padStart(2,'0')} · ${map.name}</strong><small>${map.subtitle}</small><span>${unlocked?'30 LEVELS · BOSS AM ENDE':'GESPERRT'}</span>`;b.onclick=()=>{state.selectedMap=i;renderLevels();};$('mapGrid').append(b);});
    const map=C.MAPS[state.selectedMap];$('mapTitle').textContent=`${map.name} · 30 LEVELS`;$('mapTitle').style.color=map.accent;$('levelGrid').innerHTML='';
    const environment=C.ENVIRONMENTS[map.id];
    $('mapMechanic').textContent=`${environment.name} · ${environment.detail}`;
    for(let local=1;local<=C.LEVELS_PER_MAP;local++){
      const n=state.selectedMap*C.LEVELS_PER_MAP+local,b=document.createElement('button');b.className=`level-card ${local===30?'boss':''} ${n===save.unlocked?'current':''}`;b.disabled=n>save.unlocked;
      b.innerHTML=`<span class="number">${String(local).padStart(2,'0')}</span><span class="status">${n>save.unlocked?'GESPERRT':local===30?'BOSS':n<save.unlocked?'GESCHAFFT':'BEREIT'}</span>`;
      b.onclick=()=>startLevel(n);$('levelGrid').append(b);
    }
  }
  function openLevels(){leaveEndless();state.selectedMap=C.levelInfo(Math.min(save.unlocked,C.MAX_LEVEL)).mapIndex;renderLevels();state.mode='menu';state.panelReturn='menu';showScreen('levelsScreen');}
  function createShopCard(icon,name,desc,level,buyText,disabled,onClick,accent){const card=document.createElement('article');card.className='shop-card';card.innerHTML=`<div class="shop-icon" style="${accent?`color:${accent};border-color:${accent}55`:''}">${icon}</div><div><div class="shop-title">${name}</div><p class="shop-desc">${desc}</p><div class="shop-level">${level}</div></div><button class="shop-buy" ${disabled?'disabled':''}>${buyText}</button>`;card.querySelector('button').onclick=onClick;return card;}
  function updatePager(id,page,count){
    $(`${id}Pager`).classList.toggle('hidden',count<=1);
    $(`${id}Prev`).disabled=page===0;
    $(`${id}Next`).disabled=page===count-1;
    $(`${id}Page`).textContent=`${page+1} / ${count}`;
  }
  let careerTab='weekly';
  const careerTabs={weekly:'careerWeekly',milestones:'careerMilestones',pass:'careerPass',medals:'careerMedals'};
  function questWaves(group,career){
    if(group==='milestones')return endlessRecord.wave;
    return raceBoard.week===career.week?Math.max(raceBoard.own?.wave??0,raceBoard.weekly.own?.wave??0):0;
  }
  function renderCareerSummary(){
    const career=C.sanitizeCareer(regular.career);
    let ready=0;
    for(const [group,quests] of Object.entries(C.QUESTS)){
      const claimed=C.questClaims(career,group),waves=questWaves(group,career);
      ready+=quests.filter(q=>!claimed.includes(q.id)&&C.questProgress(career,group,q,waves)>=q.target).length;
    }
    $('homeQuestHint').textContent=ready?`${ready} ${ready===1?'Belohnung':'Belohnungen'} bereit`:'Wochenziele & Medaillen';
    const unclaimed=C.SIEGE_PASS.find(tier=>!career.claimedPass.includes(tier.id));
    $('homePassHint').textContent=unclaimed?(career.points>=unclaimed.points?'Belohnung bereit':`${career.points} / ${unclaimed.points} Punkte`):'Alle Stufen geschafft';
  }
  function addCareerCard(title,detail,reward,count,target,claimed,claim){
    const card=document.createElement('article');card.className='career-card';
    const name=document.createElement('h3');name.textContent=title;
    const description=document.createElement('p');description.textContent=detail;description.classList.toggle('hidden',!detail);
    const rewardLine=document.createElement('strong');rewardLine.textContent=reward;
    const progress=document.createElement('progress');
    progress.max=target;progress.value=Math.min(count,target);progress.setAttribute('aria-label',`Fortschritt: ${title}`);
    card.append(name);card.append(description);card.append(rewardLine);card.append(progress);
    if(claim){
      const action=document.createElement('button');action.type='button';action.className='race-button career-claim';
      action.disabled=claimed||count<target;
      action.textContent=claimed?'Abgeholt':count>=target?'Abholen':`${count} / ${target}`;
      action.setAttribute('aria-label',`${action.textContent}: ${title}`);
      action.onclick=claim;card.append(action);
    }else card.classList.toggle('medal-earned',claimed);
    $('careerCards').append(card);
  }
  function renderCareer(){
    const isPass=careerTab==='pass',isMedals=careerTab==='medals',career=C.sanitizeCareer(regular.career);
    $('careerTitle').textContent=isPass?'Siege Pass':isMedals?'Medaillen':'Aufträge';
    $('careerCoins').textContent=regular.coins;
    for(const [tab,id] of Object.entries(careerTabs))$(id).setAttribute('aria-pressed',String(tab===careerTab));
    const cards=$('careerCards');cards.innerHTML='';
    cards.classList.toggle('career-pass-cards',isPass);
    cards.classList.toggle('medal-cards',isMedals);
    if(isMedals){
      const progress=C.medalProgress(regular,endlessRecord);
      const earned=C.MEDALS.filter(medal=>progress[medal.stat]>=medal.target).length;
      $('careerHint').textContent=`${earned} / ${C.MEDALS.length} Medaillen erhalten`;
      for(const medal of C.MEDALS){
        const count=progress[medal.stat],completed=count>=medal.target;
        addCareerCard(medal.name,medal.detail,completed?'Erhalten':`${count} / ${medal.target}`,count,medal.target,completed);
      }
    }else if(isPass){
      const pending=C.SIEGE_PASS.filter(tier=>!career.claimedPass.includes(tier.id));
      const ready=pending.filter(tier=>career.points>=tier.points).length;
      let passStatus='Alle 6 Stufen geschafft';
      if(ready)passStatus=`${ready} ${ready===1?'Belohnung':'Belohnungen'} bereit`;
      else if(pending.length)passStatus=`Nächste Stufe bei ${pending[0].points} Punkten`;
      $('careerHint').textContent=`Kostenlos · ${career.points} ${career.points===1?'Passpunkt':'Passpunkte'} · ${passStatus}`;
      C.SIEGE_PASS.forEach((tier,index)=>{
        const cosmetic=tier.look&&C.LOOK_ITEMS[tier.type].find(item=>item.id===tier.look);
        const reward=cosmetic?cosmetic.name:`${tier.coins} Münzen`;
        addCareerCard(`Stufe ${index+1}`,'',reward,career.points,tier.points,career.claimedPass.includes(tier.id),
          ()=>collectCareerReward(C.claimPass(regular,tier.id),reward));
      });
    }else{
      const group=careerTab,waves=questWaves(group,career);
      $('careerHint').textContent=group==='weekly'
        ? `Woche ab ${career.week.split('-').reverse().join('.')} · Wochenziele starten montags neu`
        : 'Dauerhafte Ziele für die Kampagne und den Nachtgarten';
      for(const quest of C.QUESTS[group]){
        const reward=`${quest.coins} Münzen · 1 Passpunkt`;
        addCareerCard(quest.title,quest.detail,reward,C.questProgress(career,group,quest,waves),quest.target,
          C.questClaims(career,group).includes(quest.id),()=>{
            refreshRaceBoard();
            const current=C.sanitizeCareer(regular.career);
            collectCareerReward(C.claimQuest(regular,group,quest.id,questWaves(group,current)),reward);
          });
      }
    }
  }
  function collectCareerReward(next,reward){
    if(!next){renderCareer();$('careerStatus').textContent='Noch keine Belohnung verfügbar.';return;}
    if(!commitProfile(next,'careerStatus'))return;
    renderCareer();$('careerStatus').textContent=`Abgeholt · ${reward}`;
    activateAudio();sfx('power');
  }
  function openCareer(tab){
    if(state.mode!=='menu'||portrait)return;
    refreshRaceBoard();
    careerTab=tab;$('careerStatus').textContent='';
    renderCareer();showScreen('careerScreen');
  }
  $('questBtn').onclick=()=>openCareer('weekly');
  $('passBtn').onclick=()=>openCareer('pass');
  $('careerBack').onclick=openMenu;
  for(const [tab,id] of Object.entries(careerTabs))$(id).onclick=()=>openCareer(tab);
  function renderShop(){
    const synergies=C.activeSynergies(save);
    const list=$('shopSynergies');
    list.innerHTML='';
    for(const rule of synergies){
      const item=document.createElement('li');item.title=rule.detail;
      const name=document.createElement('strong');name.textContent=rule.name;
      const description=document.createElement('span');description.textContent=` · ${rule.detail}`;
      item.append(name);item.append(description);list.append(item);
    }
    $('shopSynergyPanel').classList.toggle('hidden',!synergies.length);
    $('shopSynergyLabel').textContent=`Synergien · ${synergies.map(rule=>rule.name).join(' · ')}`;
    if(endlessRun&&player)updateHud();
    $('shopTitle').innerHTML=endlessRun?'RUNDEN<em>-UPGRADES.</em>':'RÜSTE DICH <em>AUF.</em>';$('shopHint').textContent=endlessRun?'Nur für diesen Endloslauf. Eigene Münzen und XP; keine Wirkung auf normale Levels.':'Monster lassen XP und Münzen fallen. XP-Stufen geben Upgrade-Punkte.';
    $('shopCoins').textContent=adminMode?'∞':save.coins;$('shopXp').textContent=adminMode?'XP ∞':`XP ${save.xpLevel} · ${save.xp}/${C.xpRequired(save.xpLevel)}`;$('shopPoints').textContent=adminMode?'∞ UPGRADE-PUNKTE':`${save.skillPoints} UPGRADE-PUNKTE`;
    document.querySelectorAll('#shopTabs button').forEach(b=>b.classList.toggle('selected',b.dataset.tab===state.shopTab));
    const grid=$('shopGrid'),cards=[];
    grid.innerHTML='';
    if(state.shopTab==='upgrades')for(const u of C.UPGRADES){const level=save.upgrades[u.id],price=C.upgradeCost(u,level),points=C.pointCost(level),maxed=level>=u.max,afford=adminMode||save.coins>=price&&save.skillPoints>=points;
      cards.push(createShopCard(u.icon,u.name,u.desc,`STUFE ${level} / ${u.max}`,maxed?'MAXIMUM':`◆ ${price} + ✦ ${points}`,maxed||!afford,()=>{if(maxed||!afford)return;save.coins-=price;save.skillPoints-=points;save.upgrades[u.id]++;if(endlessRun&&u.id==='health'&&player){player.maxHp+=24;player.hp=Math.min(player.maxHp,player.hp+24);updateHud();}persist();renderShop();renderMenu();}));}
    else if(state.shopTab==='weapons')for(const w of C.WEAPONS){const owned=save.ownedWeapons.includes(w.id),equipped=save.weapons.includes(w.id),text=!owned?`KAUFEN · ◆ ${w.cost}`:equipped?'ABLEGEN':'AUSRÜSTEN';
      const mastery=C.weaponMastery(save.mastery[w.id]);
      const masteryLine=endlessRun||adminMode?'':`MEISTER ${mastery.level}/5 · +${mastery.bonus} % SCHADEN`;
      const detail=masteryLine&&mastery.next?`${w.desc} · ${mastery.points}/${mastery.next} MP`:w.desc;
      const status=[equipped?'AUSGERÜSTET':'',masteryLine||'MAX. 3 WAFFEN'].filter(Boolean).join(' · ');
      cards.push(createShopCard(w.icon,w.name,detail,status,text,!owned&&!adminMode&&save.coins<w.cost,()=>{if(!owned){if(save.coins<w.cost)return;save.coins-=w.cost;save.ownedWeapons.push(w.id);}else if(equipped){if(save.weapons.length===1){toast('MINDESTENS EINE WAFFE');return;}save.weapons=save.weapons.filter(id=>id!==w.id);}else{if(save.weapons.length>=3){toast('MAXIMAL 3 WAFFEN');return;}save.weapons.push(w.id);}persist();renderShop();renderMenu();},w.color));}
    else if(state.shopTab==='perks')for(const p of C.PERKS){const owned=save.ownedPerks.includes(p.id),equipped=save.perks.includes(p.id),text=!owned?`KAUFEN · ◆ ${p.cost}`:equipped?'ABLEGEN':'AUSRÜSTEN';
      cards.push(createShopCard(p.icon,p.name,p.desc,`${equipped?'AKTIV · ':''}MAX. 2 PERKS`,text,!owned&&!adminMode&&save.coins<p.cost,()=>{if(!owned){if(save.coins<p.cost)return;save.coins-=p.cost;save.ownedPerks.push(p.id);}else if(equipped)save.perks=save.perks.filter(id=>id!==p.id);else{if(save.perks.length>=2){toast('MAXIMAL 2 PERKS');return;}save.perks.push(p.id);}persist();renderShop();renderMenu();}));}
    else for(const skin of C.SKINS){const owned=save.ownedSkins.includes(skin.id),equipped=save.skin===skin.id&&save.looks.activeSlot===null,text=!owned?`KAUFEN · ◆ ${skin.cost}`:equipped?'AUSGERÜSTET':'AUSRÜSTEN';
      cards.push(createShopCard('✦',skin.name,`Spezialattacke: ${skin.attack}`,equipped?'AKTIV':'HELDEN-SKIN',text,equipped||!owned&&!adminMode&&save.coins<skin.cost,()=>{if(!owned){if(save.coins<skin.cost)return;save.coins-=skin.cost;save.ownedSkins.push(skin.id);}save.skin=skin.id;save.looks.activeSlot=null;persist();renderShop();renderMenu();},skin.accent));}
    const pageCount=Math.max(1,Math.ceil(cards.length/SHOP_PAGE_SIZE));
    shopPage=clamp(shopPage,0,pageCount-1);
    updatePager('shop',shopPage,pageCount);
    for(const card of cards.slice(shopPage*SHOP_PAGE_SIZE,(shopPage+1)*SHOP_PAGE_SIZE))grid.append(card);
  }
  function openShop(fromPause=false){shopPage=0;if(fromPause){state.mode='paused';state.panelReturn='pauseScreen';}else{state.mode='menu';state.panelReturn='menu';}renderShop();showScreen('shopScreen');}
  let studioSlot=0,studioDraft=C.freshSkin(),studioTab='skin';
  const studioOptions={background:'map',effect:'classic'};
  const studioSelect={pattern:'studioPattern',background:'studioBackground',effect:'studioEffect'};
  const studioAction={pattern:'studioBuyPattern',background:'studioUseBackground',effect:'studioUseEffect'};
  function studioStatus(message){$('studioStatus').textContent=message;}
  function commitProfile(next,statusId){
    try{writeProfile(next);}
    catch{$(statusId).textContent=profileError||'Speichern ist in diesem Browser gerade nicht möglich.';return false;}
    regular=next;
    if(!adminMode&&!endlessRun)save=regular;
    storageAvailable=true;storageWarningShown=false;careerDirty=false;
    renderMenu();
    return true;
  }
  function drawStudio(){
    const preview=$('studioPreview'),target=preview.getContext('2d');
    const theme=C.LOOK_ITEMS.background.find(item=>item.id===studioOptions.background);
    const effect=C.LOOK_ITEMS.effect.find(item=>item.id===studioOptions.effect);
    paintBackdrop(target,theme,0,0,preview.width,preview.height,C.MAPS[0].ground);
    target.save();
    target.translate(preview.width/2,preview.height/2+8);
    target.scale(2,2);figureShadow(target,26,18);paintHero(target,studioDraft);target.restore();
    if(studioTab==='themes'){
      for(let i=0;i<9;i++){
        const angle=i*Math.PI*2/9;
        const vx=Math.cos(angle)*95,vy=Math.sin(angle)*95;
        paintParticle(target,{x:preview.width*.76+vx*.25,y:preview.height*.45+vy*.25,r:3+i%2,vx,vy,color:effect.color||'#a8ffe8',shape:effect.shape||effect.id});
      }
    }
  }
  function renderStudio(){
    const looks=regular.looks;
    $('studioCoins').textContent=regular.coins;
    $('studioSkinPanel').classList.toggle('hidden',studioTab!=='skin');
    $('studioThemePanel').classList.toggle('hidden',studioTab!=='themes');
    $('studioSkinTab').setAttribute('aria-pressed',String(studioTab==='skin'));
    $('studioThemeTab').setAttribute('aria-pressed',String(studioTab==='themes'));
    $('studioSlot').value=String(studioSlot);
    const slotPrice=C.SLOT_PRICES[looks.slotCount];
    $('studioBuySlot').classList.toggle('hidden',!slotPrice||studioTab!=='skin');
    $('studioBuySlot').textContent=`Weiterer Platz · ${slotPrice||0} Münzen`;
    $('studioBuySlot').disabled=regular.coins<slotPrice;
    for(const part of C.LOOK_PARTS)$(`color-${part}`).value=studioDraft[part];
    for(const [type,selectId] of Object.entries(studioSelect)){
      const id=type==='pattern'?studioDraft.pattern:studioOptions[type];
      const select=$(selectId),action=$(studioAction[type]);
      for(const option of select.options){
        const item=C.LOOK_ITEMS[type].find(entry=>entry.id===option.value);
        const owned=looks.owned[type].includes(item.id);
        option.textContent=owned||item.id===id?item.name:`${item.name} · ${item.pass?'Siege Pass':item.price+' Münzen'}`;
      }
      select.value=id;
      const owned=looks.owned[type].includes(id),item=C.LOOK_ITEMS[type].find(item=>item.id===id);
      action.classList.toggle('hidden',type==='pattern'&&owned);
      action.disabled=owned?looks[type]===id:item.pass||regular.coins<item.price;
      action.textContent=owned?(looks[type]===id?'Aktiv':'Aktivieren'):item.pass?'Im Siege Pass':`Kaufen · ${item.price} Münzen`;
    }
    $('studioSave').disabled=!looks.owned.pattern.includes(studioDraft.pattern);
    drawStudio();
  }
  function loadStudioSlots(){
    const select=$('studioSlot');select.innerHTML='';
    regular.looks.slots.forEach((slot,index)=>{
      const option=document.createElement('option');
      option.value=String(index);
      const label=index===regular.looks.activeSlot?' · Aktiv':slot?' · Gespeichert':' · Leer';
      option.textContent=`Platz ${index+1}${label}`;
      select.append(option);
    });
  }
  function openStudio(){
    studioSlot=regular.looks.activeSlot??0;
    studioDraft=C.sanitizeSkin(regular.looks.slots[studioSlot]);
    studioTab='skin';
    studioOptions.background=regular.looks.background;
    studioOptions.effect=regular.looks.effect;
    loadStudioSlots();studioStatus('');
    showScreen('studioScreen');renderStudio();
    $('studioBack').focus?.();
  }
  function applyStudioOption(type){
    const id=type==='pattern'?studioDraft.pattern:studioOptions[type];
    const owned=regular.looks.owned[type].includes(id);
    const next=owned?{...regular,looks:C.sanitizeLooks(regular.looks)}:C.unlockLook(regular,type,id);
    if(!next){studioStatus('Dafür fehlen Münzen.');return;}
    if(type!=='pattern')next.looks[type]=id;
    if(commitProfile(next,'studioStatus')){studioStatus(owned?'Aktiviert.':'Freigeschaltet.');renderStudio();}
  }
  function saveStudioSkin(){
    const looks=C.sanitizeLooks(regular.looks);
    if(!looks.owned.pattern.includes(studioDraft.pattern))return;
    looks.slots[studioSlot]=C.sanitizeSkin(studioDraft);
    looks.activeSlot=studioSlot;
    if(commitProfile({...regular,looks},'studioStatus')){
      loadStudioSlots();renderStudio();studioStatus(`Platz ${studioSlot+1} gespeichert und angelegt.`);
    }
  }
  $('studioBtn').onclick=openStudio;
  $('studioBack').onclick=openMenu;
  $('studioSkinTab').onclick=()=>{studioTab='skin';studioStatus('');renderStudio();};
  $('studioThemeTab').onclick=()=>{studioTab='themes';studioStatus('');renderStudio();};
  $('studioSlot').onchange=e=>{
    studioSlot=Number(e.target.value);
    studioDraft=C.sanitizeSkin(regular.looks.slots[studioSlot]);
    studioStatus('');renderStudio();
  };
  $('studioBuySlot').onclick=()=>{
    const next=C.unlockLook(regular,'slot',regular.looks.slotCount);
    if(next&&commitProfile(next,'studioStatus')){
      studioSlot=next.looks.slotCount-1;
      studioDraft=C.freshSkin();
      loadStudioSlots();renderStudio();studioStatus(`Platz ${studioSlot+1} freigeschaltet.`);
    }
  };
  $('studioSave').onclick=saveStudioSkin;
  $('studioReset').onclick=()=>{studioDraft=C.freshSkin();renderStudio();studioStatus('Entwurf zurückgesetzt.');};
  for(const part of C.LOOK_PARTS)$(`color-${part}`).oninput=e=>{
    studioDraft[part]=e.target.value;studioStatus('');drawStudio();
  };
  for(const [type,selectId] of Object.entries(studioSelect)){
    const select=$(selectId);
    for(const item of C.LOOK_ITEMS[type]){
      const option=document.createElement('option');
      option.value=item.id;option.textContent=item.name;select.append(option);
    }
    select.onchange=e=>{
      if(type==='pattern')studioDraft.pattern=e.target.value;
      else studioOptions[type]=e.target.value;
      studioStatus('');renderStudio();
    };
    $(studioAction[type]).onclick=()=>applyStudioOption(type);
  }
  function keyLabel(key){return key===' '?'LEERTASTE':key.startsWith('arrow')?key.replace('arrow','PFEIL ').toUpperCase():key.toUpperCase();}
  function applySettings(){
    const s=save.settings,app=$('app');
    for(const [property,value] of [['joy-left',s.joyX],['joy-bottom',s.joyY],['fire-right',s.fireX],['fire-bottom',s.fireY],['joy-range',s.joyRadius]]){
      app.style.setProperty(`--${property}`,`${value}%`);
    }
    app.style.setProperty('--joy-scale',s.joySize/100);
    app.style.setProperty('--fire-scale',s.fireSize/100);
    app.classList.toggle('motion-off',!s.menuMotion||reduceMotion());
    app.classList.toggle('reduce-motion',reduceMotion());
  }
  const sliderDefs={
    sound:[['master','GESAMTLAUTSTÄRKE',0,100],['music','MUSIK',0,100],['sfx','SFX',0,100]],
    graphics:[['particles','PARTIKELEFFEKTE',0,100],['shake','KAMERAWACKELN',0,100],['menuMotion','MENÜ-EFFEKTE',0,1],['reducedMotion','BEWEGUNG REDUZIEREN',0,1],['highContrast','HOHER KONTRAST FÜR GEFAHRENZONEN',0,1]],
    mobile:[['joySize','JOYSTICK-GRÖSSE',75,175],['fireSize','FEUERBUTTON-GRÖSSE',75,175],
      ['aimAssist','ZIELHILFE',0,1],['joyX','JOYSTICK: ABSTAND LINKS',1,36],['joyY','JOYSTICK: ABSTAND UNTEN',1,36],['fireX','FEUER: ABSTAND RECHTS',1,36],['fireY','FEUER: ABSTAND UNTEN',1,36],['joyRadius','JOYSTICK-RADIUS',18,35],['joyDeadzone','JOYSTICK-TOTZONE',0,40]]
  };
  motionPreference?.addEventListener?.('change',applySettings);
  const keyDefs=[['up','NACH OBEN'],['down','NACH UNTEN'],['left','NACH LINKS'],['right','NACH RECHTS'],['fire','SCHIESSEN'],['pause','PAUSE']];
  let armedBinding=null;
  function renderSettings(){
    const grid=$('settingsGrid');grid.innerHTML='';armedBinding=null;
    const backup=state.settingsTab==='backup';
    grid.classList.toggle('hidden',backup);
    $('backupPanel').classList.toggle('hidden',!backup);
    document.querySelectorAll('#settingsTabs button').forEach(b=>{const selected=b.dataset.settingsTab===state.settingsTab;b.classList.toggle('selected',selected);b.setAttribute('aria-selected',String(selected));b.tabIndex=0;});
    if(backup)return;
    const card=document.createElement('div');card.className='settings-card';
    const headings={sound:'TON & MUSIK',graphics:'GRAFIK',mobile:'HANDY-STEUERUNG',keyboard:'PC-STEUERUNG'};
    const descriptions={sound:'Stelle Musik und Spielgeräusche getrennt ein.',graphics:'Passe Effekte und die Sichtbarkeit von Angriffen an.',mobile:'100 % passt sich dem Gerät an. Die Zielhilfe erfasst sichtbare Gegner. Ohne Hilfe zielst du mit der letzten Bewegungsrichtung.',keyboard:'Tippe eine Taste an und drücke die neue Taste.'};
    card.innerHTML=`<h3>${headings[state.settingsTab]}</h3><p>${descriptions[state.settingsTab]}</p>`;
    if(state.settingsTab==='keyboard'){
      for(const [id,label] of keyDefs){const row=document.createElement('div');row.className='key-row';row.innerHTML=`<span>${label}</span><button type="button" data-bind="${id}">${keyLabel(save.settings.keys[id])}</button>`;row.querySelector('button').onclick=()=>{armedBinding=id;row.querySelector('button').textContent='TASTE DRÜCKEN';};card.append(row);}
    }else for(const [id,label,min,max] of sliderDefs[state.settingsTab]){
      const box=document.createElement('label');box.className='setting-slider';
      const display=value=>max===1?(value?'AN':'AUS'):`${value}%`;
      box.innerHTML=`<span>${label}<strong>${display(save.settings[id])}</strong></span><input type="range" min="${min}" max="${max}" value="${save.settings[id]}" aria-label="${label}">`;
      box.querySelector('input').oninput=e=>{const v=Number(e.target.value);save.settings[id]=v;regular.settings[id]=v;admin.settings=regular.settings;box.querySelector('strong').textContent=display(v);applySettings();persist(true);};card.append(box);
    }
    grid.append(card);
  }
  function renderAdminPanel(){
    $('adminProfileBtn').innerHTML=adminMode?'SPIELER-PROFIL AKTIVIEREN <span>◆</span>':'ADMIN-PROFIL AKTIVIEREN <span>∞</span>';
    $('adminLabBtn').disabled=!adminMode;
    $('adminInvincible').checked=adminOptions.invincible;$('adminOneHit').checked=adminOptions.oneHit;
    for(const [id,key] of [['adminEnemySpeed','enemySpeed'],['adminSpawnRate','spawnRate']]){$(id).value=adminOptions[key];$(`${id}Value`).textContent=`${adminOptions[key]}%`;}
    $('adminStatus').textContent=adminMode?'Admin-Profil aktiv. Die Regler gelten nur für dieses Profil.':'Spieler-Profil aktiv. Die Regler wirken erst nach Aktivierung des Admin-Profils.';
  }
  function renderLabHud(){
    $('labHud').classList.toggle('hidden',!labRun);
    if(!labRun)return;
    const threshold=state.time-5;
    while(labRun.samples[0]?.time<=threshold)labRun.samples.shift();
    const dps=labRun.samples.reduce((sum,sample)=>sum+sample.amount,0)/5;
    $('labDps').textContent=dps.toFixed(1).replace('.',',');
    $('labDamage').textContent=Math.round(labRun.damage);
    $('labHits').textContent=labRun.hits;
  }
  function startLab(){
    if(!adminMode)return;
    startLevel(1);
    labRun={samples:[],damage:0,hits:0};
    state.info={...state.info,map:{...trainingMap,name:'ADMIN-LABOR'}};
    state.toSpawn=0;
    generateTutorialArena();
    tutorialEnemy('dummy',player.x+120,player.y,1,{labTarget:true});
    tutorialEnemy('dummy',player.x+200,player.y,1,{labTarget:true});
    state.toastTimer=0;$('toast').classList.add('hidden');
    updateHud();
  }
  function openAdminPanel(){labRun=null;state.mode='menu';state.panelReturn='menu';renderAdminPanel();showScreen('adminScreen');}
  function openSettings(fromPause=false){
    state.mode=fromPause?'paused':'menu';state.panelReturn=fromPause?'pauseScreen':'menu';
    $('settingsActions').classList.toggle('hidden',fromPause);
    $('settingsBackupTab').classList.toggle('hidden',fromPause);
    if(fromPause&&state.settingsTab==='backup')state.settingsTab='sound';
    renderSettings();showScreen('settingsScreen');
  }
  let pendingBackup=null,backupRead=0;
  const backupBeforeImportKey='stickman-siege-before-import';
  function backupStatus(message){$('saveStatus').textContent=message;}
  function refreshUndo(){try{$('saveUndoBtn').classList.toggle('hidden',!localStorage.getItem(backupBeforeImportKey));}catch{$('saveUndoBtn').classList.add('hidden');}}
  function exportSave(){
    try{
      const {combo,waves}=C.medalProgress(regular,endlessRecord);
    const backup={...C.createBackup({...regular,medals:{combo,waves}}),exportedAt:new Date().toISOString()};
      const json=JSON.stringify(backup,null,2);
      const filename=`Stickman-Siege-Spielstand-${new Date().toISOString().slice(0,10)}.json`;
      if(saveTextFile(filename,json)){backupStatus('Wähle den Speicherort in der Android-Dateiauswahl.');return;}
      const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download=filename;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      backupStatus('Sicherung des normalen Profils heruntergeladen. Bewahre die Datei sicher auf.');
    }catch{backupStatus('Die Sicherung konnte nicht heruntergeladen werden.');}
  }
  async function selectBackup(file){
    const selection=++backupRead;
    pendingBackup=null;$('saveRestoreBtn').classList.add('hidden');$('savePreview').classList.add('hidden');
    if(!file)return;
    if(file.size>1024*1024){backupStatus('Die Datei ist zu groß (maximal 1 MB).');return;}
    try{
      const contents=await file.text();
      if(selection!==backupRead)return;
      pendingBackup=C.readBackup(JSON.parse(contents));
      const info=C.levelInfo(pendingBackup.unlocked),skin=C.SKINS.find(x=>x.id===pendingBackup.skin);
      $('savePreview').textContent=`Vorschau: ${pendingBackup.coins} Münzen · ${info.map.name}, Level ${info.local} · ${pendingBackup.ownedSkins.length} Skins · aktiv: ${skin.name}. Dein aktueller normaler Spielstand wird erst beim Bestätigen ersetzt.`;
      $('savePreview').classList.remove('hidden');$('saveRestoreBtn').classList.remove('hidden');
      backupStatus('Sicherung geprüft. Bestätige die Wiederherstellung, wenn diese Daten richtig sind.');
    }catch(error){if(selection===backupRead)backupStatus(error.name==='SyntaxError'?'Die Sicherungsdatei ist kein gültiges JSON.':error.message||'Die Sicherung konnte nicht gelesen werden.');}
  }
  function applyRegularSave(next){
    regular=next;admin.settings=regular.settings;save=adminMode?admin:regular;
    careerDirty=false;storageAvailable=true;storageWarningShown=false;
    applySettings();renderSettings();renderMenu();
    ++backupRead;pendingBackup=null;$('saveRestoreBtn').classList.add('hidden');$('savePreview').classList.add('hidden');refreshUndo();
  }
  function restoreBackup(){
    if(!pendingBackup)return;
    if(profileError){backupStatus(profileError);return;}
    let priorUndo;
    try{
      priorUndo=localStorage.getItem(backupBeforeImportKey);
      localStorage.setItem(backupBeforeImportKey,JSON.stringify(regular));
      writeProfile(pendingBackup);
    }catch{
      try{
        if(priorUndo===null)localStorage.removeItem(backupBeforeImportKey);
        else if(priorUndo!==undefined)localStorage.setItem(backupBeforeImportKey,priorUndo);
      }catch{}
      backupStatus('Speichern ist in diesem Browser nicht möglich. Dein bisheriger Stand bleibt aktiv.');return;
    }
    applyRegularSave(pendingBackup);backupStatus('Spielstand wiederhergestellt. Der vorherige Stand kann hier zurückgeholt werden.');
  }
  function undoBackup(){
    try{
      const previous=JSON.parse(localStorage.getItem(backupBeforeImportKey)||'null');
      if(!previous)throw new Error('Kein vorheriger Spielstand gefunden.');
      const restored=C.migrateSave(previous);writeProfile(restored);
      try{localStorage.removeItem(backupBeforeImportKey);}catch{}
      applyRegularSave(restored);backupStatus('Der vorherige Spielstand wurde zurückgeholt.');
    }catch(error){backupStatus(error.message||'Der vorherige Stand konnte nicht zurückgeholt werden.');}
  }
  const tutorialSteps=[
    {title:'Bewegen',body:'Linker Stick oder WASD / Pfeiltasten.',goal:'0 / 110 Schritte'},
    {title:'Schießen',body:'Halte Feuer oder Leertaste. Triff die Puppe. Nach 5 Salven wird nachgeladen.'},
    {title:'Beute sammeln',body:'Sammle Münze und XP ein.',goal:'Münze ○ · XP ○'},
    {title:'Deckung nutzen',body:'Bleib im Ring hinter der Wand.',goal:'Deckung: 0,0 / 1,0 s'},
    {title:'Powerup holen',body:'Sammle den Blitz für 4 Sekunden schnelleres Feuer.'},
    {title:'Upgrade testen',body:''},
    {title:'Boss besiegen',body:'Weiche den Warnflächen aus und besiege den Übungswächter.'}
  ];
  function showTutorialStep(){
    const done=state.mode==='tutorialComplete',step=tutorialSteps[state.tutorialStep];
    $('tutorialScreen').classList.toggle('completed',done);
    $('tutorialCount').textContent=`${state.tutorialStep+1} / 7`;
    $('tutorialTitle').textContent=done?'Tutorial geschafft':step.title;
    $('tutorialBody').textContent=done?(state.tutorial.awarded
      ? `+${state.tutorial.awarded} Münzen für deinen Spielstand.`
      : 'Du hast alle 7 Aufgaben abgeschlossen.'):step.body;
    $('tutorialGoal').textContent=done?'':(step.goal||'');
    $('tutorialUpgradeBtn').classList.toggle('hidden',done||state.tutorialStep!==5);
    $('tutorialNext').classList.toggle('hidden',!done);
    $('tutorialNext').textContent=state.tutorialStartsGame?'Level starten':'Zum Menü';
    $('tutorialSkip').classList.toggle('hidden',done);
    updateHud();
  }
  function tutorialEnemy(type,x,y,hp,extra={}){
    const d=enemyDefs[type];const e={id:nextEnemyId++,x,y,type,r:d.r,hp,maxHp:hp,speed:d.speed,damage:d.damage,coin:0,xp:0,angle:0,phase:0,walk:0,attackCd:.5,attackAnim:0,hit:0,slow:0,superCd:type==='boss'?0:0,charge:null,...extra};enemies.push(e);return e;
  }
  function setTutorialStep(step){
    state.tutorialStep=step;const t=state.tutorial;
    if(step===1){const x=clamp(player.x+190,70,2130),y=player.y;t.dummyDown=false;tutorialEnemy('dummy',x,y,54);flashEffect('ring',x,y,'#ffda96',.8,{r:55});}
    if(step===3){const x=clamp(player.x+145,200,1850),y=player.y;t.coverWall={x,y:y-67,w:32,h:134,kind:'wall'};world.obstacles.push(t.coverWall);t.coverSpot={x:x-70,y};t.coverMove=0;t.coverHold=0;const guard=tutorialEnemy('skeleton',x+190,y,100,{speed:0,damage:0,trainingGuard:true});t.guardId=guard.id;}
    if(step===4){world.obstacles=world.obstacles.filter(o=>o!==t.coverWall);enemies=enemies.filter(e=>e.id!==t.guardId);enemyBullets=[];t.power=false;const x=clamp(player.x+150,60,2140),y=player.y;pickups.push({kind:'power',power:'rapid',x,y,r:16,life:9999,t:0,training:true});}
    if(step===5)t.upgraded=false;
    if(step===6){state.wave=3;state.info.boss=true;t.bossDown=false;const x=clamp(player.x+270,70,2130),y=player.y;const boss=tutorialEnemy('boss',x,y,260,{speed:38,damage:0,attackCd:.2,superCd:0});flashEffect('ring',boss.x,boss.y,'#8df3e4',.8,{r:90});}
    showTutorialStep();
  }
  function updateTutorial(dt,moved){
    const t=state.tutorial;if(!t)return;
    if(state.tutorialStep===0){t.move+=moved;$('tutorialGoal').textContent=`${Math.min(110,Math.floor(t.move))} / 110 Schritte`;if(t.move>=110)setTutorialStep(1);}
    else if(state.tutorialStep===1&&t.dummyDown)setTutorialStep(2);
    else if(state.tutorialStep===2){$('tutorialGoal').textContent=`Münze ${t.coin?'✓':'○'} · XP ${t.xp?'✓':'○'}`;if(t.coin&&t.xp)setTutorialStep(3);}
    else if(state.tutorialStep===3){t.coverMove+=moved;const guard=enemies.find(e=>e.id===t.guardId),inPlace=dist(player,t.coverSpot)<42&&guard&&!!firstCover(guard.x,guard.y,player.x,player.y,4);t.coverHold=inPlace&&t.coverMove>=30?t.coverHold+dt:0;$('tutorialGoal').textContent=`Deckung: ${Math.min(1,t.coverHold).toFixed(1)} / 1,0 s`;if(t.coverHold>=1)setTutorialStep(4);}
    else if(state.tutorialStep===4&&t.power)setTutorialStep(5);
    else if(state.tutorialStep===5&&t.upgraded)setTutorialStep(6);
    else if(state.tutorialStep===6&&t.bossDown)completeInteractiveTutorial();
  }
  function startTutorial(startsGame=false){
    leaveEndless();labRun=null;state.environment=null;
    state.tutorialStartsGame=startsGame;state.tutorial={move:0,coin:false,xp:false,power:false,upgraded:false,bossDown:false,awarded:0};
    resetCombo();
    state.level=Math.min(save.unlocked,C.MAX_LEVEL);state.info={...C.levelInfo(1),map:trainingMap,boss:false};state.wave=1;state.toSpawn=0;state.spawned=0;state.time=0;state.musicTimer=0;state.musicNote=0;state.tutorialStep=0;
    enemies=[];bullets=[];enemyBullets=[];particles=[];pickups=[];effects=[];generateTutorialArena();
    const maxHp=100+save.upgrades.health*24;player={x:1100,y:1100,r:16,hp:maxHp,maxHp,angle:0,walk:0,attackAnim:0,specialAnim:0,specialCooldown:0,invuln:0,slowTimer:0,...C.freshMagazine(),cooldowns:{},perkTimers:{},buffs:{rapid:0,invincible:0,double:0,magnet:0,slow:0}};
    state.hpDisplay=maxHp;state.hpTrail=maxHp;state.mode='tutorial';input.fire=false;input.keys.clear();cameraToPlayer(1);activateAudio();showScreen('tutorialScreen');showTutorialStep();
  }
  function completeInteractiveTutorial(){
    state.tutorial.awarded=C.completeTutorial(save,adminMode);persist();state.mode='tutorialComplete';input.fire=false;renderMenu();showScreen('tutorialScreen');showTutorialStep();sfx('power');
  }
  function skipTutorial(){if(state.mode!=='tutorial')return;if(!adminMode){save.tutorialSkipped=true;persist();}if(state.tutorialStartsGame)startLevel(Math.min(save.unlocked,C.MAX_LEVEL));else openMenu();}
  const updatesPages=[...document.querySelectorAll('#updatesScreen [data-patch]')];
  const updatesVersion=$('updatesVersion');
  updatesPages.forEach((page,index)=>{
    const option=document.createElement('option');
    option.value=String(index);
    option.textContent=page.dataset.patch;
    updatesVersion.append(option);
  });
  let updatesPage=0;
  function showUpdatesPage(index){
    if(!Number.isInteger(index)||index<0||index>=updatesPages.length)return;
    updatesPage=index;
    updatesPages.forEach((page,i)=>page.classList.toggle('hidden',i!==index));
    updatesVersion.value=String(index);
    $('updatesDate').textContent=updatesPages[index].dataset.date;
    $('updatesNewer').disabled=index===0;
    $('updatesOlder').disabled=index===updatesPages.length-1;
  }
  function openUpdates(){
    if(state.mode!=='menu'||state.screen!=='menu')return;
    showUpdatesPage(0);
    showScreen('updatesScreen');
    $('updatesClose').focus?.();
  }
  function closeUpdates(){if(state.screen!=='updatesScreen')return;try{localStorage.setItem('stickman-siege-updates-seen',C.UPDATE_ID);}catch{}showScreen('menu');$('updatesBtn').focus?.();}
  $('updatesBtn').onclick=openUpdates;$('updatesClose').onclick=closeUpdates;$('updatesDismiss').onclick=closeUpdates;
  $('updatesNewer').onclick=()=>showUpdatesPage(updatesPage-1);
  $('updatesOlder').onclick=()=>showUpdatesPage(updatesPage+1);
  updatesVersion.onchange=()=>showUpdatesPage(Number(updatesVersion.value));
  $('updatesScreen').addEventListener('click',e=>{if(e.target===$('updatesScreen'))closeUpdates();});
  function openMenu(){leaveEndless();labRun=null;state.mode='menu';input.fire=false;renderMenu();showScreen('menu');}
  const modifierChoices=Object.keys(C.WAVE_MODIFIERS);
  function renderModifiers(){
    const allow=endlessRun&&state.endlessBreak&&(state.wave+1)%C.ENDLESS.bossEvery!==0;
    $('waveChoices').classList.toggle('hidden',!allow);
    modifierChoices.forEach(id=>$('wave-'+id).setAttribute('aria-pressed',String(nextModifier===id)));
  }
  function pause(){
    if(state.mode!=='playing')return;
    flushCareer();
    state.mode='paused';input.fire=false;
    const between=!!endlessRun&&state.endlessBreak;
    const delta=between?raceRun.delta:null;
    let hint=labRun?'Zieltest · DPS zählt nur aktive Kampfzeit':endlessRun?`Nachtgarten · ${state.completedWaves} Wellen · ${elapsedLabel(state.time)}`:'';
    if(delta!==null)hint+=` · ${raceDeltaLabel(delta)}`;
    const bossWon=between&&state.completedWaves%C.ENDLESS.bossEvery===0;
    $('pauseRunStats').textContent=bossWon?`${state.kills} Kills · Beste Serie ${state.bestCombo} · ${state.earnedCoins} Münzen · ${state.earnedXp} XP`:'';
    $('pauseRunSummary').textContent=bossWon?summaryDetails():'';
    $('pauseTitle').textContent=bossWon?'BOSS BESIEGT.':between?'WELLE GESCHAFFT.':'PAUSE.';
    $('pauseHint').textContent=hint;
    $('resumeBtn').innerHTML=between?`WELLE ${state.wave+1} STARTEN`:'WEITERSPIELEN';
    $('restartBtn').innerHTML=labRun?'MESSUNG NEU STARTEN':endlessRun?'NEUER ENDLOSLAUF':'LEVEL NEU STARTEN';
    $('menuFromPause').textContent=labRun?'ZUM LABOR':endlessRun?'LAUF BEENDEN':'ZUM MENÜ';
    $('shopFromPause').textContent=endlessRun?'RUNDEN-UPGRADES ✦':'UPGRADES & SKINS ✦';
    $('pauseScreen').classList.toggle('wave-break',between);
    renderModifiers();
    showScreen('pauseScreen');
  }
  function resume(){if(state.mode!=='paused')return;if(endlessRun&&state.endlessBreak){state.endlessBreak=false;beginWave(state.wave+1,nextModifier);}state.mode='playing';state.last=performance.now();state.accumulator=0;showScreen(null);}
  function backFromPanel(){armedBinding=null;if(state.panelReturn==='pauseScreen'){state.mode='paused';showScreen('pauseScreen');}else openMenu();}
  $('endlessBtn').onclick=()=>startEndless();
  $('raceBtn').onclick=openRaceBoard;$('raceBack').onclick=openMenu;$('raceStart').onclick=()=>startEndless(null,raceCategory);
  $('raceMode').onchange=event=>{
    raceCategory=event.target.value==='weekly'?'weekly':'standard';racePage=0;
    refreshRaceBoard();$('raceStatus').textContent='';renderRaceBoard();
  };
  $('racePrev').onclick=()=>{racePage--;renderRaceBoard();};
  $('raceNext').onclick=()=>{racePage++;renderRaceBoard();};
  $('shopPrev').onclick=()=>{shopPage--;renderShop();};
  $('shopNext').onclick=()=>{shopPage++;renderShop();};
  $('raceShare').onclick=shareGhost;$('raceImport').onclick=()=>$('raceFile').click();
  $('raceFile').onchange=e=>{
    const file=e.target.files?.[0];
    e.target.value='';
    return importGhost(file);
  };
  for(const id of modifierChoices){
    const button=$('wave-'+id),modifier=C.WAVE_MODIFIERS[id];
    const label=document.createElement('strong'),detail=document.createElement('small');
    label.textContent=modifier.name;detail.textContent=modifier.detail;
    button.append(label);button.append(detail);
    button.onclick=()=>{if(state.mode==='paused'&&state.endlessBreak){nextModifier=id;renderModifiers();}};
  }
  $('playBtn').onclick=()=>startLevel(Math.min(save.unlocked,C.MAX_LEVEL));$('levelsBtn').onclick=openLevels;$('shopBtn').onclick=()=>openShop(false);$('settingsBtn').onclick=()=>openSettings(false);$('tutorialBtn').onclick=()=>startTutorial(false);
  let lastAdminTap=-Infinity;
  $('adminTrigger').addEventListener('click',()=>{if(nativeApp||state.screen!=='menu')return;const now=performance.now();if(now-lastAdminTap<420){lastAdminTap=-Infinity;openAdminPanel();}else lastAdminTap=now;});
  $('adminTrigger').addEventListener('dblclick',e=>e.preventDefault());
  $('adminProfileBtn').onclick=changeProfile;
  $('adminLabBtn').onclick=startLab;
  for(const [id,key] of [['adminInvincible','invincible'],['adminOneHit','oneHit']])$(id).onchange=e=>{adminOptions[key]=e.target.checked;persistAdminOptions();renderAdminPanel();};
  for(const [id,key] of [['adminEnemySpeed','enemySpeed'],['adminSpawnRate','spawnRate']])$(id).oninput=e=>{adminOptions[key]=Number(e.target.value);$(`${id}Value`).textContent=`${adminOptions[key]}%`;persistAdminOptions();};
  document.querySelectorAll('[data-back="menu"]').forEach(b=>b.onclick=backFromPanel);
  document.querySelectorAll('#shopTabs button').forEach(b=>b.onclick=()=>{state.shopTab=b.dataset.tab;shopPage=0;renderShop();});
  document.querySelectorAll('#settingsTabs button').forEach(b=>b.onclick=()=>{state.settingsTab=b.dataset.settingsTab;renderSettings();});
  $('saveExportBtn').onclick=exportSave;$('saveImportBtn').onclick=()=>$('saveFileInput').click();$('saveFileInput').onchange=e=>{const file=e.target.files?.[0];e.target.value='';return selectBackup(file);};$('saveRestoreBtn').onclick=restoreBackup;$('saveUndoBtn').onclick=undoBackup;refreshUndo();
  $('tutorialAgainBtn').onclick=()=>startTutorial(false);$('tutorialUpgradeBtn').onclick=()=>{if(state.mode!=='tutorial'||state.tutorialStep!==5)return;player.trainingBonus=true;state.tutorial.upgraded=true;flashEffect('ring',player.x,player.y,'#a4ffdf',.6,{r:90});sfx('power');};$('tutorialNext').onclick=()=>{if(state.mode!=='tutorialComplete')return;if(state.tutorialStartsGame)startLevel(Math.min(save.unlocked,C.MAX_LEVEL));else openMenu();};$('tutorialSkip').onclick=skipTutorial;
  $('pauseBtn').onclick=pause;$('resumeBtn').onclick=resume;$('restartBtn').onclick=()=>labRun?startLab():endlessRun?startEndless(raceRun?.ghost,raceRun?.category):startLevel(state.level);$('settingsFromPause').onclick=()=>openSettings(true);$('shopFromPause').onclick=()=>openShop(true);$('menuFromPause').onclick=()=>{if(labRun)openAdminPanel();else if(endlessRun)finishEndless();else openMenu();};
  $('resultShop').onclick=()=>openShop(false);$('resultMenu').onclick=openMenu;
  function keyOf(e){return e.key.toLowerCase();}
  addEventListener('keydown',e=>{if(portrait)return;const k=keyOf(e);if(state.screen==='updatesScreen'){if(k==='escape'){e.preventDefault();closeUpdates();}return;}if(['raceScreen','studioScreen','careerScreen'].includes(state.screen)){if(k==='escape'){e.preventDefault();openMenu();}return;}if(k===' '&&state.mode==='paused'&&e.target?.tagName==='BUTTON'&&!armedBinding)return;if(armedBinding){e.preventDefault();if(Object.entries(save.settings.keys).some(([action,key])=>action!==armedBinding&&key===k)){toast('TASTE BEREITS VERGEBEN');return;}save.settings.keys[armedBinding]=k;regular.settings.keys[armedBinding]=k;armedBinding=null;persist(true);renderSettings();return;}
    if(!gameplayActive()&&k!=='escape'&&e.target?.matches?.('input,select,textarea'))return;
    if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)||Object.values(save.settings.keys).includes(k))e.preventDefault();
    if(k===save.settings.keys.pause||k==='escape'){if(state.screen==='settingsScreen'){backFromPanel();return;}if(state.mode==='playing')pause();else if(state.mode==='paused'&&state.screen==='pauseScreen')resume();}
    input.keys.add(k);
  });
  addEventListener('keyup',e=>input.keys.delete(keyOf(e)));
  addEventListener('blur',()=>{resetControls();if(state.mode==='playing')pause();});
  const stick=$('joystick'),knob=$('joystickKnob'),fire=$('fireBtn');
  function aimMouse(event){
    const rect=canvas.getBoundingClientRect();
    input.mouseX=event.clientX-rect.left;
    input.mouseY=event.clientY-rect.top;
    input.mouseAim=true;
  }
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse'&&joyPointer===null&&(!firePointer||firePointer.target===canvas))aimMouse(event);
  });
  function capture(target,id){
    try{target.setPointerCapture(id);}catch{}
  }
  function startFire(event,target){
    if(!gameplayActive()||firePointer!==null||event.button>0)return;
    event.preventDefault();
    firePointer={id:event.pointerId,target};
    if(target===canvas)aimMouse(event);
    else input.mouseAim=false;
    capture(target,event.pointerId);
    input.fire=true;
    if(target===fire)fire.classList.add('active');
    activateAudio();
    playerShoot();
  }
  canvas.addEventListener('pointerdown',event=>{
    if(event.pointerType==='mouse')startFire(event,canvas);
  });
  fire.addEventListener('pointerdown',event=>startFire(event,fire));
  stick.addEventListener('pointerdown',event=>{
    if(!gameplayActive()||joyPointer!==null||event.button>0)return;
    event.preventDefault();
    const rect=stick.getBoundingClientRect();
    joyPointer={id:event.pointerId,x:event.clientX,y:event.clientY,radius:rect.width*save.settings.joyRadius/100};
    input.mouseAim=false;
    capture(stick,event.pointerId);
    activateAudio();
  });
  addEventListener('pointermove',event=>{
    if(!joyPointer||event.pointerId!==joyPointer.id)return;
    const v=C.joystickVector(event.clientX-joyPointer.x,event.clientY-joyPointer.y,joyPointer.radius,save.settings.joyDeadzone/100);
    input.joyX=v.x;input.joyY=v.y;
    knob.style.transform=`translate(${v.offsetX}px,${v.offsetY}px)`;
  });
  function releasePointer(event){
    if(event.pointerId===joyPointer?.id){
      joyPointer=null;input.joyX=0;input.joyY=0;knob.style.transform='translate(0,0)';
    }
    if(event.pointerId===firePointer?.id){
      firePointer=null;input.fire=false;fire.classList.remove('active');
    }
  }
  addEventListener('pointerup',releasePointer);
  addEventListener('pointercancel',releasePointer);
  for(const target of [canvas,stick,fire])target.addEventListener('lostpointercapture',releasePointer);
  for(const name of ['dblclick','contextmenu','gesturestart','gesturechange']){
    app.addEventListener(name,event=>{if(gameplayActive())event.preventDefault();},{passive:false});
  }
  // Safari can zoom before a dblclick event is dispatched.
  app.addEventListener('touchend',event=>{
    if(gameplayActive()&&!event.target.closest('button:not(#fireBtn)'))event.preventDefault();
  },{passive:false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){resetControls();if(state.mode==='playing')pause();}});
  addEventListener('pagehide',()=>{flushCareer();if(endlessRun)recordEndless();resetControls();});
  function appBack(){
    const screen=state.screen;
    if(screen==='updatesScreen'){closeUpdates();return true;}
    if(['raceScreen','studioScreen','careerScreen','resultScreen'].includes(screen)){openMenu();return true;}
    if(['levelsScreen','shopScreen','settingsScreen','adminScreen'].includes(screen)){backFromPanel();return true;}
    if(state.mode==='playing'){pause();return true;}
    if(state.mode==='paused'&&screen==='pauseScreen'){resume();return true;}
    if(state.mode==='tutorial')return true;
    return screen!=='menu';
  }
  window.SiegeApp={back:appBack};
  if(location.hostname==='localhost'||location.hostname==='127.0.0.1')window.__SIEGE_QA__={
    snapshot:()=>({screen:state.screen,lab:!!labRun,playerBulletCount:bullets.length,shots:bullets.map(({kind,damage,pierce,bounce,splash,slow,chain})=>({kind,damage,pierce,bounce,splash,slow,chain})),mutator:raceRun?.mutator.id||'standard',bestCombo:state.bestCombo,endless:!!endlessRun,completedWaves:state.completedWaves||0,record:{...endlessRecord},upgrades:{...save.upgrades},weapons:[...save.weapons],skillPoints:save.skillPoints,mode:state.mode,level:state.level,map:state.info.map.id,wave:state.wave,eliteSlot:state.eliteSlot,eliteSpawned:state.eliteSpawned,lootCompass:state.lootCompass?{...state.lootCompass}:null,adminMode,adminOptions:{...adminOptions},tutorialStep:state.tutorialStep,tutorial:state.tutorial?{...state.tutorial}:null,
      player:player?{x:player.x,y:player.y,hp:player.hp,maxHp:player.maxHp,ammo:player.ammo,reloadTimer:player.reloadTimer,cooldowns:{...player.cooldowns},buffs:{...player.buffs}}:null,
      view:{width:world.viewW,height:world.viewH,cameraX:world.cameraX,cameraY:world.cameraY,mapW:world.mapW,mapH:world.mapH,spawnClear:player?!blocked(player.x,player.y,player.r+30):false},
      enemies:enemies.map(e=>({type:e.type,elite:!!e.elite,hp:e.hp,x:e.x,y:e.y,speed:e.speed,enraged:!!e.enraged,phaseIntro:e.phaseIntro||0,attackCd:e.attackCd,charge:e.charge?{...e.charge}:null})),pickups:pickups.map(p=>({kind:p.kind,power:p.power,x:p.x,y:p.y,life:p.life,value:p.value})),coins:save.coins,xp:save.xp,xpLevel:save.xpLevel,rewardClaimed:save.tutorialRewardClaimed,
      modifier:activeModifierId,toSpawn:state.toSpawn,combo:combo.count,ghost:raceRun?.ghost?.id??null,raceDelta:raceRun?.delta??null}),
    startLevel,startEndless,startTutorial,spawnEnemy,beginWave,finish,firePlayer:playerShoot,
    endWaveForTest:()=>{if(!endlessRun)return;enemies=[];state.spawned=state.toSpawn;state.waveWait=0;},
    setEliteSlot:slot=>{state.eliteSlot=slot;state.eliteSpawned=false;},
    dropPower:(power,x,y,life=14)=>{pickups.push({kind:'power',power,x,y,r:15,life,t:0});updateHud();},
    expirePower:()=>{for(const p of pickups)if(p.kind==='power')p.life=0;updateHud();},
    damageFirstEnemy:amount=>{if(enemies[0])damageEnemy(enemies[0],amount);},hurtPlayer:hurt,
    placeFirstEnemy:(x,y)=>{if(enemies[0]){enemies[0].x=x;enemies[0].y=y;}},
    collectPickup:kind=>{if(!player)return;const p={kind,power:kind==='power'?'rapid':undefined,x:player.x,y:player.y,r:9,value:100,life:10,t:0};pickups.push(p);collectPickup(p);},
    setPlayer:(x,y)=>{if(player){player.x=x;player.y=y;cameraToPlayer(1);updateHud();}},step:update
  };
  try{const probe='stickman-siege-storage-check';localStorage.setItem(probe,'1');storageAvailable=!profileError&&localStorage.getItem(probe)==='1';localStorage.removeItem(probe);}catch{storageAvailable=false;}
  if(storageAvailable&&needsMigration)persist(true);
  refreshRaceBoard();applySettings();renderMenu();paintMenuFigure();showScreen('menu');
  try{if(localStorage.getItem('stickman-siege-updates-seen')!==C.UPDATE_ID)openUpdates();}catch{openUpdates();}
  if(!storageAvailable){storageWarningShown=true;toast('LOKALES SPEICHERN NICHT MÖGLICH · EINSTELLUNGEN ÖFFNEN',5);}
  if((location.hostname==='localhost'||location.hostname==='127.0.0.1')&&new URLSearchParams(location.search).has('qaBoss')){
    const args=new URLSearchParams(location.search),mapIndex=C.MAPS.findIndex(m=>m.id===args.get('qaBoss'));
    if(mapIndex>=0){startLevel(mapIndex*30+30);beginWave(3);spawnEnemy();state.spawned=1;state.toSpawn=1;const boss=enemies.find(e=>e.type==='boss');boss.attackCd=.2;boss.superCd=args.get('qaSuper')==='1'?0:5.5;state.mode='playing';showScreen(null);updateHud();}
  }
  if((location.hostname==='localhost'||location.hostname==='127.0.0.1')&&new URLSearchParams(location.search).has('qaLoot')){
    save.tutorialSkipped=true;startLevel(5);state.eliteSlot=0;state.eliteSpawned=false;spawnEnemy();state.spawned=1;state.toSpawn=1;
    enemies[0].x=player.x+155;enemies[0].y=player.y;enemies[0].speed=0;enemies[0].damage=0;enemies[0].attackCd=9999;
    pickups.push({kind:'power',power:'rapid',x:player.x+world.viewW/2+180,y:player.y,r:15,life:9999,t:0});updateHud();
  }
})();
