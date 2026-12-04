const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../dist/core.js');
const patchPages = [...fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8')
  .matchAll(/data-patch="([^"]+)" data-date="([^"]+)"/g)];

function gameHarness(options={}) {
  const elements = new Map();
  const listeners = new Map();
  const storage = options.storage||new Map();
  const observers=[];
  let viewport={width:844,height:390};
  let createdElements=0;
  function el(id) {
    if (!elements.has(id)) {const eventHandlers=new Map();elements.set(id, {
      id, textContent:'', innerHTML:'', firstElementChild:{textContent:''},
      children:[],append(child){this.children.push(child);},querySelector(selector){return el(`${id}:${selector}`);},
      classList:{add(){},remove(){},toggle(){},contains(){return false;}},
      style:{setProperty(name,value){this[name]=value;}},setAttribute(name,value){this[name]=value;},
      addEventListener(name,handler){eventHandlers.set(name,handler);},
      emit(name,event){eventHandlers.get(name)?.(event);},
      setPointerCapture(){},
      getBoundingClientRect(){return {left:0,top:0,...viewport};}
    });}
    return elements.get(id);
  }
  const paintContext=new Proxy({}, {get(target,key){return target[key]||(()=>{});}});
  el('menuHero').getContext=()=>paintContext;
  let transform=[];
  el('game').getContext = () => ({setTransform(...args){transform=args;}});
  const context = {
    SiegeCore:C, SiegeAndroid:options.androidBridge, innerWidth:844, innerHeight:390, devicePixelRatio:1,
    document:{getElementById:el,createElement:()=>el(`created-${createdElements++}`),
      querySelectorAll(selector){
        if(selector==='#settingsTabs button'){
          const mobile=el('settingsMobileTab');
          mobile.dataset={settingsTab:'mobile'};
          return [mobile];
        }
        if(selector!=='#updatesScreen [data-patch]')return [];
        return patchPages.map(([,patch,date],i)=>{
          const page=el(`patch-page-${i}`);
          page.dataset={patch,date};
          page.classList.toggle=(name,hidden)=>{if(name==='hidden')page.hidden=hidden;};
          return page;
        });
      },addEventListener(){},hidden:false},
    localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>{if(options.rejectWrites)throw new Error('Storage blocked');storage.set(key,value);},removeItem:key=>storage.delete(key)},
    location:{hostname:'localhost',search:''}, screen:{orientation:{lock:()=>Promise.resolve()}},
    performance:{now:()=>0}, requestAnimationFrame(){}, setTimeout(){},
    ResizeObserver:class{constructor(handler){observers.push(handler);}observe(){}},
    addEventListener:(name,handler)=>listeners.set(name,handler),
    URLSearchParams, Math, console, File, navigator:options.navigator||{}
  };
  context.window=context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/game.js'),'utf8'),context);
  const qa=context.__SIEGE_QA__;
  function key(name,down){listeners.get(down?'keydown':'keyup')({key:name,preventDefault(){}});}
  function resizeTo(width,height,dpr=1){viewport={width,height};context.innerWidth=width;context.innerHeight=height;context.devicePixelRatio=dpr;for(const notify of observers)notify();}
  return {qa,key,el,storage,resizeTo,emit:(name,event)=>listeners.get(name)?.(event),transform:()=>transform,back:()=>context.SiegeApp.back()};
}

function finishTraining(h) {
  const {qa,key,el}=h;
  qa.startTutorial(false);
  assert.equal(qa.snapshot().tutorialStep,0);
  key('d',true);qa.step(.52);key('d',false);
  assert.equal(qa.snapshot().tutorialStep,1);
  key(' ',true);
  for(let i=0;i<50&&qa.snapshot().tutorialStep===1;i++)qa.step(.08);
  key(' ',false);
  assert.equal(qa.snapshot().tutorialStep,2);
  const loot=qa.snapshot().pickups;
  for(const p of loot){qa.setPlayer(p.x,p.y);qa.step(.05);}
  assert.equal(qa.snapshot().tutorialStep,3);
  const spot=qa.snapshot().tutorial.coverSpot;
  qa.setPlayer(spot.x-50,spot.y);key('d',true);qa.step(.2);key('d',false);qa.step(1.1);
  assert.equal(qa.snapshot().tutorialStep,4);
  const power=qa.snapshot().pickups.find(p=>p.kind==='power');
  qa.setPlayer(power.x,power.y);qa.step(.05);
  assert.equal(qa.snapshot().tutorialStep,5);
  el('tutorialUpgradeBtn').onclick();qa.step(.05);
  assert.equal(qa.snapshot().tutorialStep,6);
  key(' ',true);
  for(let i=0;i<120&&qa.snapshot().mode==='tutorial';i++)qa.step(.08);
  key(' ',false);
  assert.equal(qa.snapshot().mode,'tutorialComplete');
}

test('training map requires actions and rewards one completed run only',()=>{
  const h=gameHarness();
  finishTraining(h);
  assert.equal(h.qa.snapshot().coins,300);
  assert.equal(h.qa.snapshot().rewardClaimed,true);
  finishTraining(h);
  assert.equal(h.qa.snapshot().coins,300);
});

test('skipping training grants no completion bonus',()=>{
  const h=gameHarness();h.qa.startTutorial(false);
  h.el('tutorialSkip').onclick();
  assert.equal(h.qa.snapshot().mode,'menu');
  assert.equal(h.qa.snapshot().coins,0);
  assert.equal(h.qa.snapshot().rewardClaimed,false);
});

test('admin invulnerability and one-hit mode affect only the separate test profile',()=>{
  const h=gameHarness();
  h.el('adminProfileBtn').onclick();
  h.el('adminInvincible').onchange({target:{checked:true}});
  h.el('adminOneHit').onchange({target:{checked:true}});
  h.qa.startLevel(1);
  const hp=h.qa.snapshot().player.hp;
  h.qa.hurtPlayer(1000);
  assert.equal(h.qa.snapshot().player.hp,hp);
  h.qa.spawnEnemy();
  assert.equal(h.qa.snapshot().enemies.length,1);
  h.qa.damageFirstEnemy(1);
  assert.equal(h.qa.snapshot().enemies.length,0);
  assert.equal(h.qa.snapshot().adminMode,true);
  assert.equal(h.storage.has('stickman-siege-v3'),false);
  assert.ok(h.storage.has('stickman-siege-admin-options'));
});

test('all maps start in a clear visible area and tutorial leaves room for guidance',()=>{
  const h=gameHarness();
  h.el('adminProfileBtn').onclick();
  for(const level of [1,30,31,60,61,90,91,120,121,150,151,180]){
    h.qa.startLevel(level);
    const {player,view}=h.qa.snapshot();
    assert.equal(view.spawnClear,true,`level ${level}`);
    assert.equal(player.x,view.mapW/2);
    assert.equal(player.y,view.mapH/2);
    assert.ok(Math.abs(player.x-view.cameraX-view.width/2)<1,`level ${level} horizontal camera`);
    assert.ok(Math.abs(player.y-view.cameraY-view.height/2)<1,`level ${level} vertical camera`);
  }
  h.qa.startTutorial(false);
  const {player,view}=h.qa.snapshot();
  assert.equal(view.spawnClear,true);
  assert.ok(Math.abs(player.y-view.cameraY-view.height*.38)<1);
});

test('the canvas tracks short landscape resizes without stretching game coordinates',()=>{
  const h=gameHarness();
  h.resizeTo(667,300,2);
  assert.equal(h.el('game').width,1334);
  assert.equal(h.el('game').height,600);
  assert.deepEqual(h.transform(),[2,0,0,2,0,0]);
  h.qa.startTutorial(false);
  let {player,view}=h.qa.snapshot();
  assert.ok(Math.abs(player.y-view.cameraY-view.height*.32)<1);
  h.resizeTo(568,320,2);
  assert.equal(h.el('game').width,1136);
  assert.equal(h.el('game').height,640);
  assert.deepEqual(h.transform(),[2,0,0,2,0,0]);
});

test('mobile movement stops when pointer capture is lost and after pausing',()=>{
  const h=gameHarness();
  h.el('adminProfileBtn').onclick();
  h.qa.startLevel(1);
  const stick=h.el('joystick');
  stick.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});
  const start=h.qa.snapshot().player.x;
  stick.emit('pointerdown',{pointerId:3,clientX:80,clientY:50,preventDefault(){}});
  h.qa.step(.1);
  assert.equal(h.qa.snapshot().player.x,start,'touching off center must not move the player');
  h.emit('pointermove',{pointerId:3,clientX:102,clientY:50});
  h.qa.step(.1);
  const moved=h.qa.snapshot().player.x;
  assert.ok(moved>start);
  stick.emit('lostpointercapture',{pointerId:3});
  h.qa.step(.1);
  assert.equal(h.qa.snapshot().player.x,moved);
  stick.emit('pointerdown',{pointerId:4,clientX:53,clientY:50,preventDefault(){}});
  h.qa.step(.1);
  assert.equal(h.qa.snapshot().player.x,moved);
  h.emit('pointermove',{pointerId:4,clientX:80,clientY:50});
  h.qa.step(.1);
  assert.ok(h.qa.snapshot().player.x>moved);
  h.el('pauseBtn').onclick();
  const paused=h.qa.snapshot().player.x;
  h.el('resumeBtn').onclick();
  h.qa.step(.1);
  assert.equal(h.qa.snapshot().player.x,paused);
});

test('at most one elite appears in a regular wave and drops exactly one powerup',()=>{
  const h=gameHarness();
  h.el('adminProfileBtn').onclick();
  h.qa.startLevel(5);
  h.qa.setEliteSlot(0);
  h.qa.spawnEnemy();
  assert.equal(h.qa.snapshot().enemies[0].elite,true);
  h.qa.damageFirstEnemy(1e9);
  assert.equal(h.qa.snapshot().pickups.filter(p=>p.kind==='power').length,1);
  h.qa.spawnEnemy();
  assert.equal(h.qa.snapshot().enemies[0].elite,false);
  h.qa.beginWave(2);
  h.qa.setEliteSlot(0);
  h.qa.spawnEnemy();
  assert.equal(h.qa.snapshot().enemies.at(-1).elite,true);
  h.qa.startLevel(30);
  h.qa.beginWave(3);
  assert.equal(h.qa.snapshot().eliteSlot,-1);
  h.qa.spawnEnemy();
  assert.equal(h.qa.snapshot().enemies[0].type,'boss');
  assert.equal(h.qa.snapshot().enemies[0].elite,false);
  h.qa.startTutorial(false);
  h.qa.setEliteSlot(0);
  h.qa.spawnEnemy();
  assert.equal(h.qa.snapshot().enemies[0].elite,false);
});

test('loot compass points only to an offscreen live powerup',()=>{
  const h=gameHarness();
  h.el('adminProfileBtn').onclick();
  h.qa.startLevel(1);
  const {player,view}=h.qa.snapshot();
  h.qa.dropPower('rapid',player.x+100,player.y);
  assert.equal(h.qa.snapshot().lootCompass,null);
  h.qa.dropPower('rapid',player.x+view.width/2+100,player.y);
  let hint=h.qa.snapshot().lootCompass;
  assert.equal(hint.power,'rapid');
  assert.ok(hint.x<=view.width-34&&hint.x>=34);
  assert.ok(hint.y>=90&&hint.y<=view.height-150);
  h.qa.expirePower();
  assert.equal(h.qa.snapshot().lootCompass,null);
});

test('browser reload retains earned progress, equipment, tutorial reward and settings',()=>{
  const original=C.defaultSave();
  original.settings.music=13;original.upgrades.armor=2;
  original.ownedSkins.push('bat');original.skin='bat';original.tutorialDone=true;original.tutorialRewardClaimed=true;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(original)]]);
  const first=gameHarness({storage});first.qa.startLevel(1);
  first.qa.collectPickup('coin');first.qa.collectPickup('xp');first.qa.finish(true);
  const saved=JSON.parse(storage.get('stickman-siege-v3'));
  assert.equal(saved.coins,100);assert.equal(saved.unlocked,2);
  assert.equal(saved.settings.music,13);assert.equal(saved.skin,'bat');
  assert.equal(saved.upgrades.armor,2);assert.equal(saved.tutorialRewardClaimed,true);
  const second=gameHarness({storage});
  assert.equal(second.qa.snapshot().coins,saved.coins);
  assert.equal(second.qa.snapshot().xp,saved.xp);
  assert.equal(second.qa.snapshot().xpLevel,saved.xpLevel);
  assert.equal(second.qa.snapshot().rewardClaimed,true);
  assert.match(second.el('progressText').textContent,/Level 02/);
  assert.equal(second.el('profileText').textContent,'SPIELER · LOKAL');
  assert.equal(storage.has('stickman-siege-storage-check'),false);
});

test('touch sizes can be changed independently during pause and survive a reload',()=>{
  const legacy=C.defaultSave();
  delete legacy.settings.joySize;
  delete legacy.settings.fireSize;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(legacy)]]);
  const first=gameHarness({storage});
  assert.equal(first.el('app').style['--joy-scale'],1);
  assert.equal(first.el('app').style['--fire-scale'],1);
  first.qa.startLevel(1);
  first.el('pauseBtn').onclick();
  first.el('settingsFromPause').onclick();
  first.el('settingsMobileTab').onclick();
  const [joystick,fire]=first.el('settingsGrid').children.at(-1).children;
  joystick.querySelector('input').oninput({target:{value:'125'}});
  assert.equal(first.el('app').style['--fire-scale'],1);
  fire.querySelector('input').oninput({target:{value:'175'}});
  assert.equal(first.el('app').style['--joy-scale'],1.25);
  assert.equal(first.el('app').style['--fire-scale'],1.75);
  const reopened=gameHarness({storage});
  assert.equal(reopened.el('app').style['--joy-scale'],1.25);
  assert.equal(reopened.el('app').style['--fire-scale'],1.75);
  const stored=JSON.parse(storage.get('stickman-siege-v3'));
  const imported=C.readBackup(C.createBackup(stored));
  assert.equal(imported.settings.joySize,125);
  assert.equal(imported.settings.fireSize,175);
  const bounded=C.sanitizeSave({settings:{joySize:10,fireSize:300}});
  assert.equal(bounded.settings.joySize,75);
  assert.equal(bounded.settings.fireSize,175);
});

test('blocked local storage is visible and failed writes keep the old stored save',()=>{
  const original=C.defaultSave();original.coins=42;
  const raw=JSON.stringify(original),storage=new Map([['stickman-siege-v3',raw]]);
  const options={storage,rejectWrites:true},h=gameHarness(options);
  assert.equal(h.qa.snapshot().coins,42);
  assert.match(h.el('profileText').textContent,/UNGESICHERT/);
  assert.match(h.el('storageStatus').textContent,/blockiert/);
  h.qa.startLevel(1);h.qa.collectPickup('coin');
  assert.equal(storage.get('stickman-siege-v3'),raw);
  assert.match(h.el('profileText').textContent,/UNGESICHERT/);
  options.rejectWrites=false;h.qa.collectPickup('coin');
  assert.equal(JSON.parse(storage.get('stickman-siege-v3')).coins,242);
  assert.equal(h.el('profileText').textContent,'SPIELER · LOKAL');
});

test('shared settings persist from admin mode without storing admin resources',()=>{
  const original=C.defaultSave();original.coins=42;original.unlocked=3;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(original)]]);
  const first=gameHarness({storage});first.el('adminProfileBtn').onclick();
  assert.equal(first.qa.snapshot().adminMode,true);
  first.el('settingsBtn').onclick();
  const settings=first.el('settingsGrid').children.at(-1);
  settings.children[1].querySelector('input').oninput({target:{value:'17'}});
  const stored=JSON.parse(storage.get('stickman-siege-v3'));
  assert.equal(stored.settings.music,17);
  assert.equal(stored.coins,42);assert.equal(stored.unlocked,3);
  assert.deepEqual(stored.ownedWeapons,original.ownedWeapons);
  const second=gameHarness({storage});second.el('adminProfileBtn').onclick();
  assert.equal(second.qa.snapshot().adminMode,false);
  assert.equal(second.qa.snapshot().coins,42);
  second.el('settingsBtn').onclick();
  assert.match(second.el('settingsGrid').children.at(-1).children[1].innerHTML,/value="17"/);
});

test('legacy local profiles are migrated and unknown versions cannot be overwritten',()=>{
  const legacy=C.defaultSave();delete legacy.schemaVersion;legacy.coins=83;legacy.tutorialDone=true;
  const previous=JSON.stringify(legacy),storage=new Map([['stickman-siege-v1',previous]]);
  const h=gameHarness({storage});
  assert.equal(h.qa.snapshot().coins,83);
  assert.equal(JSON.parse(storage.get('stickman-siege-v3')).schemaVersion,C.SAVE_SCHEMA);
  assert.equal(storage.get('stickman-siege-v1'),previous);
  const future=JSON.stringify({...legacy,schemaVersion:99});
  storage.set('stickman-siege-v3',future);
  const blocked=gameHarness({storage});
  blocked.qa.startLevel(1);blocked.qa.collectPickup('coin');
  assert.equal(storage.get('stickman-siege-v3'),future);
  assert.match(blocked.el('storageStatus').textContent,/Version/);
});

test('backup preview does not overwrite the profile and can be restored then undone',async()=>{
  const profile=C.defaultSave();profile.coins=55;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(profile)]]);
  const h=gameHarness({storage}),backup=C.createBackup({...profile,coins:277});
  delete backup.save.schemaVersion;
  const text=JSON.stringify(backup);
  await h.el('saveFileInput').onchange({target:{files:[{size:text.length,text:async()=>text}]}});
  assert.match(h.el('savePreview').textContent,/277 Münzen/);
  assert.equal(JSON.parse(storage.get('stickman-siege-v3')).coins,55);
  h.el('saveRestoreBtn').onclick();
  assert.equal(JSON.parse(storage.get('stickman-siege-v3')).coins,277);
  h.el('saveUndoBtn').onclick();
  assert.equal(JSON.parse(storage.get('stickman-siege-v3')).coins,55);
  assert.equal(storage.has('stickman-siege-before-import'),false);
});

test('endless loot and real shop purchases cannot change campaign progress or upgrades',()=>{
  const original=C.defaultSave();original.coins=1234;original.unlocked=12;original.tutorialDone=true;
  original.upgrades.damage=7;original.upgrades.health=4;original.weapons=['rifle'];original.ownedWeapons.push('rifle');
  const raw=JSON.stringify(original),storage=new Map([['stickman-siege-v3',raw]]),h=gameHarness({storage});
  h.el('endlessBtn').onclick();
  assert.equal(h.qa.snapshot().endless,true);assert.equal(h.qa.snapshot().mode,'playing');
  assert.equal(h.qa.snapshot().map,'garden');assert.equal(h.qa.snapshot().coins,0);
  assert.equal(h.qa.snapshot().player.maxHp,100);assert.equal(h.qa.snapshot().upgrades.damage,0);
  assert.deepEqual([...h.qa.snapshot().weapons],['pistol']);
  for(let i=0;i<5;i++){h.qa.collectPickup('coin');h.qa.collectPickup('xp');}
  h.el('pauseBtn').onclick();h.el('shopFromPause').onclick();
  const cards=()=>h.el('shopGrid').children.slice(-C.UPGRADES.length);
  cards()[0].querySelector('button').onclick();
  cards()[2].querySelector('button').onclick();
  assert.equal(h.qa.snapshot().upgrades.damage,1);assert.equal(h.qa.snapshot().upgrades.health,1);
  assert.equal(h.qa.snapshot().player.maxHp,124);assert.equal(h.qa.snapshot().player.hp,124);
  assert.equal(h.el('hudCoins').textContent,h.qa.snapshot().coins);
  assert.equal(storage.get('stickman-siege-v3'),raw);
  h.el('menuFromPause').onclick();h.el('resultMenu').onclick();
  assert.equal(h.qa.snapshot().endless,false);assert.equal(h.qa.snapshot().coins,1234);
  assert.equal(h.qa.snapshot().upgrades.damage,7);assert.equal(h.qa.snapshot().upgrades.health,4);
  h.qa.startLevel(12);assert.equal(h.qa.snapshot().player.maxHp,196);
  assert.deepEqual([...h.qa.snapshot().weapons],['rifle']);
});

test('endless waves continue past campaign limits and pause for a round-only shop',()=>{
  const h=gameHarness();h.qa.startEndless();
  for(let wave=1;wave<=6;wave++){
    assert.equal(h.qa.snapshot().wave,wave);
    h.qa.endWaveForTest();h.qa.step(1.3);
    assert.equal(h.qa.snapshot().mode,'paused');assert.equal(h.qa.snapshot().completedWaves,wave);
    assert.match(h.el('resumeBtn').innerHTML,new RegExp(`WELLE ${wave+1} STARTEN`));
    h.el('resumeBtn').onclick();assert.equal(h.qa.snapshot().mode,'playing');
  }
  h.qa.beginWave(1000);h.qa.endWaveForTest();h.qa.step(1.3);h.el('resumeBtn').onclick();
  assert.equal(h.qa.snapshot().wave,1001);assert.equal(h.qa.snapshot().mode,'playing');
  assert.equal(h.qa.snapshot().endless,true);
  assert.equal(JSON.parse(h.storage.get('stickman-siege-endless-v1')).wave,1000);
  assert.equal(h.storage.has('stickman-siege-v3'),false);
  const best=JSON.parse(h.storage.get('stickman-siege-endless-v1'));
  h.qa.startEndless();h.qa.step(30);h.el('menuFromPause').onclick();h.el('resultMenu').onclick();
  assert.deepEqual(JSON.parse(h.storage.get('stickman-siege-endless-v1')),best,'a lower-wave run must not mix its longer time into the best run');
});

test('endless restart resets purchases and death leaves the campaign byte-for-byte intact',()=>{
  const original=C.defaultSave();original.coins=77;original.tutorialDone=true;
  const raw=JSON.stringify(original),storage=new Map([['stickman-siege-v3',raw]]),h=gameHarness({storage});
  h.qa.startEndless();h.qa.collectPickup('coin');h.qa.hurtPlayer(99999);
  assert.equal(h.qa.snapshot().mode,'result');assert.equal(storage.get('stickman-siege-v3'),raw);
  h.el('resultPrimary').onclick();assert.equal(h.qa.snapshot().coins,0);
  assert.equal(h.qa.snapshot().wave,1);assert.equal(h.qa.snapshot().player.hp,100);
  h.el('pauseBtn').onclick();h.qa.collectPickup('coin');h.el('restartBtn').onclick();
  assert.equal(h.qa.snapshot().coins,0);assert.equal(h.qa.snapshot().wave,1);
  h.el('menuFromPause').onclick();h.el('resultMenu').onclick();assert.equal(h.qa.snapshot().coins,77);
  const reloaded=gameHarness({storage});assert.equal(reloaded.qa.snapshot().coins,77);
  assert.equal(reloaded.qa.snapshot().endless,false);
});

test('endless disables admin advantages and keeps only shared settings across modes',()=>{
  const original=C.defaultSave();original.coins=42;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(original)],['stickman-siege-profile','admin'],['stickman-siege-admin-options',JSON.stringify({invincible:true,oneHit:true})]]);
  const h=gameHarness({storage});assert.equal(h.qa.snapshot().adminMode,true);
  h.qa.startEndless();assert.equal(h.qa.snapshot().adminMode,false);h.qa.hurtPlayer(10);
  assert.equal(h.qa.snapshot().player.hp,90);
  h.el('pauseBtn').onclick();h.el('settingsFromPause').onclick();
  h.el('settingsGrid').children.at(-1).children[1].querySelector('input').oninput({target:{value:'19'}});
  const disk=JSON.parse(storage.get('stickman-siege-v3'));
  assert.equal(disk.coins,42);assert.equal(disk.settings.music,19);assert.equal(disk.upgrades.health,0);
  h.el('menuFromPause').onclick();h.el('resultMenu').onclick();assert.equal(h.qa.snapshot().adminMode,true);
  h.el('adminProfileBtn').onclick();assert.equal(h.qa.snapshot().coins,42);
});

test('night garden has safe travel lanes, a working boss and a bounded enemy population',()=>{
  const h=gameHarness();h.qa.startEndless();assert.equal(h.qa.snapshot().view.spawnClear,true);
  h.qa.setPlayer(1100,500);h.key('s',true);h.qa.step(1);h.key('s',false);
  assert.equal(h.qa.snapshot().player.y,725);
  h.qa.beginWave(5);h.qa.spawnEnemy();
  assert.equal(h.qa.snapshot().enemies.at(-1).type,'boss');
  h.qa.step(1.6);assert.equal(h.qa.snapshot().enemies.at(-1).charge.name,'GLASSAAT');
  h.qa.step(.9); // Resolve the actual garden attack without an unknown-pattern crash.
  h.qa.step(3.1);assert.equal(h.qa.snapshot().enemies.at(-1).charge.name,'WURZELBEETE');
  assert.equal(h.qa.snapshot().enemies.at(-1).charge.super,true);
  h.qa.step(1.3);assert.equal(h.qa.snapshot().mode,'playing');
  h.qa.startEndless();h.qa.beginWave(999);
  for(let i=0;i<C.ENDLESS.maxActiveEnemies;i++)h.qa.spawnEnemy();
  h.qa.step(.6);assert.equal(h.qa.snapshot().enemies.length,C.ENDLESS.maxActiveEnemies);
});

test('Android backup bridge exports the normal player profile, including from admin mode',()=>{
  const original=C.defaultSave();original.coins=42;original.upgrades.damage=3;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(original)]]);
  let exported;
  const h=gameHarness({storage,androidBridge:{saveFile:(name,json)=>{exported=JSON.parse(json);assert.match(name,/^Stickman-Siege-Spielstand-\d{4}-\d{2}-\d{2}\.json$/);}}});
  h.el('adminProfileBtn').onclick();h.el('saveExportBtn').onclick();
  assert.equal(exported.format,'stickman-siege-save');assert.equal(exported.version,1);
  assert.equal(exported.save.coins,42);assert.equal(exported.save.upgrades.damage,3);
  assert.deepEqual(exported.save.ownedWeapons,['pistol']);
  assert.equal(C.readBackup(exported).coins,42);
  assert.match(h.el('saveStatus').textContent,/Android-Dateiauswahl/);
});

test('all game entry points start with five shots without adding ammo to saved profiles',()=>{
  const original=C.defaultSave();original.tutorialDone=true;
  const raw=JSON.stringify(original),storage=new Map([['stickman-siege-v3',raw]]),h=gameHarness({storage});
  for(const start of [()=>h.qa.startLevel(1),()=>h.qa.startTutorial(false),()=>h.qa.startEndless()]){
    start();assert.equal(h.qa.snapshot().player.ammo,5);assert.equal(h.qa.snapshot().player.reloadTimer,0);
    h.qa.firePlayer();assert.equal(h.qa.snapshot().player.ammo,4);
  }
  assert.equal(storage.get('stickman-siege-v3'),raw);
});

test('only successful volleys spend ammunition; five volleys start one automatic reload',()=>{
  const h=gameHarness();h.qa.startEndless();h.qa.firePlayer();
  assert.equal(h.qa.snapshot().player.ammo,4);
  for(let i=0;i<40;i++)h.qa.firePlayer();
  assert.equal(h.qa.snapshot().player.ammo,4);
  for(let i=0;i<4;i++){h.qa.step(.646);h.qa.firePlayer();}
  assert.equal(h.qa.snapshot().player.ammo,0);assert.equal(h.qa.snapshot().player.reloadTimer,1.8);
  for(let i=0;i<40;i++)h.qa.firePlayer();
  assert.equal(h.qa.snapshot().player.ammo,0);assert.equal(h.qa.snapshot().player.reloadTimer,1.8);
  h.qa.step(.9);assert.equal(h.qa.snapshot().player.ammo,0);
  h.qa.step(.91);assert.equal(h.qa.snapshot().player.ammo,5);assert.equal(h.qa.snapshot().player.reloadTimer,0);
});

test('pause and portrait freeze reload, and held fire resumes after reload',()=>{
  const h=gameHarness();h.qa.startEndless();
  for(let i=0;i<5;i++){if(i)h.qa.step(.646);h.qa.firePlayer();}
  h.el('pauseBtn').onclick();h.qa.step(5);assert.equal(h.qa.snapshot().player.reloadTimer,1.8);
  h.el('resumeBtn').onclick();h.resizeTo(300,600);h.qa.step(.9);
  assert.equal(h.qa.snapshot().player.reloadTimer,1.8);
  assert.equal(h.el('studioScreen').inert,true);
  h.resizeTo(844,390);h.qa.step(1.81);assert.equal(h.qa.snapshot().player.ammo,5);
  assert.equal(h.el('studioScreen').inert,false);
  h.qa.startEndless();h.key(' ',true);
  for(let i=0;i<276;i++)h.qa.step(1/60);
  h.key(' ',false);assert.equal(h.qa.snapshot().player.ammo,4);
});

test('joystick and fire use independent pointers in landscape and release on rotation',()=>{
  const h=gameHarness();
  h.qa.startEndless();
  const stick=h.el('joystick'),fire=h.el('fireBtn'),preventDefault=()=>{};
  stick.getBoundingClientRect=()=>({width:100});
  stick.emit('pointerdown',{pointerId:1,clientX:45,clientY:45,preventDefault});
  h.emit('pointermove',{pointerId:1,clientX:80,clientY:45});
  const shot={pointerId:2,pointerType:'touch',button:0,preventDefault};
  fire.emit('pointerdown',shot);fire.emit('pointerdown',shot);
  assert.equal(h.qa.snapshot().player.ammo,4);
  const start=h.qa.snapshot().player.x;
  h.qa.step(.65);
  assert.equal(h.qa.snapshot().player.ammo,3);
  assert.ok(h.qa.snapshot().player.x>start);
  h.emit('pointercancel',{pointerId:1});
  const stopped=h.qa.snapshot().player.x;
  h.qa.step(.65);
  assert.equal(h.qa.snapshot().player.ammo,2);
  assert.equal(h.qa.snapshot().player.x,stopped);
  h.emit('pointerup',shot);h.qa.step(.65);
  assert.equal(h.qa.snapshot().player.ammo,2);
  fire.emit('pointerdown',shot);
  assert.equal(h.qa.snapshot().player.ammo,1);
  h.resizeTo(360,640);h.qa.step(1);
  fire.emit('pointerdown',{...shot,pointerId:3});
  assert.equal(h.qa.snapshot().player.ammo,1);
  h.resizeTo(640,360);h.qa.step(1);
  assert.equal(h.qa.snapshot().player.ammo,1);
});

test('Safari zoom protection applies in the arena and training without swallowing button taps',()=>{
  const h=gameHarness();
  const app=h.el('app');
  let restricted;
  app.classList.toggle=(name,value)=>{if(name==='playfield-active')restricted=value;};
  const blocked=(name,button=false)=>{
    let prevented=false;
    app.emit(name,{target:{closest:()=>button},preventDefault(){prevented=true;}});
    return prevented;
  };
  assert.equal(blocked('touchend'),false);
  h.qa.startTutorial(false);
  assert.equal(restricted,true);
  assert.equal(blocked('touchend'),true);
  assert.equal(blocked('touchend',true),false);
  assert.equal(blocked('gesturestart'),true);
  h.el('tutorialSkip').onclick();
  assert.equal(restricted,false);
  assert.equal(blocked('gesturechange'),false);
  h.qa.startEndless();
  assert.equal(restricted,true);
  assert.equal(blocked('dblclick'),true);
  h.resizeTo(360,640);
  assert.equal(blocked('touchend'),false);
  h.resizeTo(640,360);
  h.el('pauseBtn').onclick();
  assert.equal(restricted,false);
  assert.equal(blocked('touchend'),false);
});

test('shotgun pellets and a simultaneous three-weapon volley each cost one magazine slot',()=>{
  const original=C.defaultSave();original.tutorialDone=true;original.ownedWeapons.push('shotgun');original.weapons=['shotgun'];
  const h=gameHarness({storage:new Map([['stickman-siege-v3',JSON.stringify(original)]])});
  h.qa.startLevel(1);h.qa.firePlayer();assert.equal(h.qa.snapshot().playerBulletCount,5);
  assert.equal(h.qa.snapshot().player.ammo,4);
  h.el('adminProfileBtn').onclick();h.qa.startLevel(1);h.qa.firePlayer();
  assert.equal(h.qa.snapshot().player.ammo,4);
  for(const id of ['pistol','rifle','bow'])assert.ok(h.qa.snapshot().player.cooldowns[id]>0);
});

test('rapid pickup neither clears an existing cooldown nor bypasses an empty magazine',()=>{
  const h=gameHarness();h.qa.startEndless();h.qa.firePlayer();
  const left=h.qa.snapshot().player.cooldowns.pistol;
  h.qa.collectPickup('power');h.qa.firePlayer();
  assert.equal(h.qa.snapshot().player.cooldowns.pistol,left);assert.equal(h.qa.snapshot().player.ammo,4);
  for(let i=0;i<4;i++){
    h.qa.step(i===0?.646:.485);h.qa.firePlayer();
    if(i===0)assert.equal(h.el('fireBtn').style['--ready'],'0%','rapid fire ring must start empty after a shot');
  }
  assert.equal(h.qa.snapshot().player.ammo,0);
  h.qa.collectPickup('power');h.qa.firePlayer();
  assert.equal(h.qa.snapshot().player.ammo,0);assert.equal(h.qa.snapshot().player.reloadTimer,1.8);
  assert.equal(h.qa.snapshot().player.buffs.rapid,4);
});

test('update notes show once per release, remain manually available and close without touching saves',()=>{
  const original=JSON.stringify(C.defaultSave()),storage=new Map([['stickman-siege-v3',original]]);
  const h=gameHarness({storage});assert.equal(h.qa.snapshot().screen,'updatesScreen');
  h.el('updatesScreen').emit('click',{target:h.el('updatesClose')});
  assert.equal(h.qa.snapshot().screen,'updatesScreen');
  h.el('updatesClose').onclick();assert.equal(h.qa.snapshot().screen,'menu');
  assert.equal(storage.get('stickman-siege-updates-seen'),C.UPDATE_ID);assert.equal(storage.get('stickman-siege-v3'),original);
  const next=gameHarness({storage});assert.equal(next.qa.snapshot().screen,'menu');
  next.el('updatesBtn').onclick();assert.equal(next.qa.snapshot().screen,'updatesScreen');
  next.key('Escape',true);assert.equal(next.qa.snapshot().screen,'menu');
  next.el('updatesBtn').onclick();next.el('updatesDismiss').onclick();assert.equal(next.qa.snapshot().screen,'menu');
  next.el('updatesBtn').onclick();next.el('updatesScreen').emit('click',{target:next.el('updatesScreen')});assert.equal(next.qa.snapshot().screen,'menu');
  storage.set('stickman-siege-updates-seen','older-version');
  assert.equal(gameHarness({storage}).qa.snapshot().screen,'updatesScreen');
});

test('update notes are dismissible when browser storage is blocked',()=>{
  const h=gameHarness({rejectWrites:true});
  assert.equal(h.qa.snapshot().screen,'updatesScreen');h.el('updatesClose').onclick();
  assert.equal(h.qa.snapshot().screen,'menu');h.el('endlessBtn').onclick();
  assert.equal(h.qa.snapshot().mode,'playing');
});

test('patch archive opens at the newest release and keeps Nachtgarten as its earliest entry',()=>{
  const h=gameHarness(),picker=h.el('updatesVersion');
  const older=h.el('updatesOlder'),newer=h.el('updatesNewer');
  const earliest=picker.children.length-1;
  assert.match(picker.children[earliest].textContent,/^Nachtgarten$/);
  assert.equal(newer.disabled,true);
  older.onclick();
  assert.equal(picker.value,'1');
  assert.equal(h.el('patch-page-0').hidden,true);
  assert.equal(h.el('patch-page-1').hidden,false);
  picker.value=String(earliest);
  picker.onchange();
  assert.equal(older.disabled,true);
  older.onclick();
  assert.equal(picker.value,String(earliest));
  assert.equal(h.el('updatesDate').textContent,'30.11.2026');
  h.el('updatesClose').onclick();
  h.el('updatesBtn').onclick();
  assert.equal(picker.value,'0');
  assert.equal(h.el('patch-page-0').hidden,false);
});

test('endless records can be shared, imported, selected as playable ghosts and reloaded',async()=>{
  const h=gameHarness({navigator:{
    canShare:()=>true,
    share:async ({files})=>{shared=await files[0].text();}
  }});
  let shared;
  h.qa.startEndless();
  h.key('d',true);h.qa.step(.6);h.key('d',false);
  h.qa.endWaveForTest();h.qa.step(1.3);
  h.el('menuFromPause').onclick();h.el('resultMenu').onclick();h.el('raceBtn').onclick();
  h.el('raceAlias').value='Nachtläufer';
  await h.el('raceShare').onclick();
  const payload=C.readGhost(JSON.parse(shared),C.raceWeek());
  assert.equal(payload.name,'Nachtläufer');
  assert.equal(payload.wave,1);
  assert.ok(payload.path[2]>payload.path[0]);
  const other=gameHarness();
  other.el('raceBtn').onclick();
  const importFile=raw=>other.el('raceFile').onchange({target:{files:[{size:raw.length,text:async()=>raw}]}});
  await importFile(shared);
  assert.match(other.el('raceStatus').textContent,/Geist hinzugefügt/);
  await importFile(shared);
  assert.match(other.el('raceStatus').textContent,/bereits/);
  await importFile('{');
  assert.match(other.el('raceStatus').textContent,/Ungültige/);
  const reload=gameHarness({storage:other.storage});
  reload.el('raceBtn').onclick();
  reload.el('raceRows').children[0].children[0].children[1].onclick();
  assert.equal(reload.qa.snapshot().ghost,payload.id);
  assert.equal(reload.qa.snapshot().mode,'playing');
  reload.qa.endWaveForTest();reload.qa.step(1.3);
  assert.ok(reload.qa.snapshot().raceDelta<0);
  assert.match(reload.el('pauseHint').textContent,/vor dem Geist/);
  assert.equal(reload.storage.has('stickman-siege-v3'),false);
});

test('wave choices affect enemies and loot for one round, never on boss waves',()=>{
  const original=JSON.stringify(C.defaultSave());
  const storage=new Map([['stickman-siege-v3',original]]);
  const h=gameHarness({storage});
  h.qa.startEndless();
  const clear=()=>{h.qa.endWaveForTest();h.qa.step(1.3);};
  clear();h.el('wave-surge').onclick();h.el('resumeBtn').onclick();
  assert.equal(h.qa.snapshot().modifier,'surge');
  h.qa.spawnEnemy();
  const surged=h.qa.snapshot().enemies[0];
  const baseXp=surged.type==='zombie'?11:14;
  const baseSpeed=surged.type==='zombie'?70:65;
  assert.ok(Math.abs(surged.speed-baseSpeed*C.ENDLESS.speedScale(2)*1.18)<.001);
  h.qa.damageFirstEnemy(999);
  assert.equal(h.qa.snapshot().pickups.find(p=>p.kind==='xp').value,baseXp*2);
  clear();h.el('wave-swarm').onclick();h.el('resumeBtn').onclick();
  assert.equal(h.qa.snapshot().toSpawn,C.ENDLESS.enemiesPerWave(3)+2);
  h.qa.spawnEnemy();
  const swarmed=h.qa.snapshot().enemies[0];
  h.qa.damageFirstEnemy(999);
  const baseCoins={zombie:13,skeleton:17,ghoul:18}[swarmed.type];
  assert.equal(h.qa.snapshot().pickups.find(p=>p.kind==='coin').value,Math.round(baseCoins*1.2));
  clear();h.el('resumeBtn').onclick();
  assert.equal(h.qa.snapshot().modifier,'standard');
  clear();h.el('wave-swarm').onclick();h.el('resumeBtn').onclick();
  assert.equal(h.qa.snapshot().wave,5);
  assert.equal(h.qa.snapshot().modifier,'standard');
  assert.equal(h.qa.snapshot().toSpawn,1);
  assert.equal(storage.get('stickman-siege-v3'),original);
});

test('kill streak celebrates ten eliminations and expires on active time only',()=>{
  const h=gameHarness();
  h.qa.startEndless();
  for(let i=0;i<10;i++){
    h.qa.spawnEnemy();h.qa.damageFirstEnemy(999);
    h.qa.step(.02);
  }
  assert.equal(h.qa.snapshot().combo,10);
  assert.match(h.el('comboCount').textContent,/10er Kill-Serie/);
  assert.match(h.el('comboEffect').textContent,/Magnetimpuls/);
  h.el('pauseBtn').onclick();h.qa.step(15);
  assert.equal(h.qa.snapshot().combo,10);
  h.el('resumeBtn').onclick();h.qa.step(C.COMBO_WINDOW+.1);
  assert.equal(h.qa.snapshot().combo,0);
  assert.equal(h.el('comboEffect').textContent,'');
  assert.equal(h.qa.snapshot().bestCombo,10);
  h.qa.spawnEnemy();h.qa.damageFirstEnemy(999);
  assert.equal(h.qa.snapshot().combo,1);
});

test('bow synergy is shown in equipment and adds piercing without using more ammo',()=>{
  const profile=C.defaultSave();profile.tutorialDone=true;
  profile.ownedWeapons.push('bow');profile.weapons=['bow'];
  profile.ownedPerks=['arrows'];profile.perks=['arrows'];
  const h=gameHarness({storage:new Map([['stickman-siege-v3',JSON.stringify(profile)]])});
  h.el('shopBtn').onclick();
  assert.match(h.el('shopSynergyLabel').textContent,/Doppelte Spitze/);
  h.qa.startLevel(1);h.qa.firePlayer();
  assert.equal(h.qa.snapshot().player.ammo,4);
  assert.equal(h.qa.snapshot().shots[0].pierce,2);
  h.qa.beginWave(3);h.qa.finish(true);
  assert.match(h.el('resultSummary').textContent,/Doppelte Spitze/);
});

test('weapon damage earns mastery in campaign and changes later shots only for that weapon',()=>{
  const profile=C.defaultSave();profile.tutorialDone=true;profile.mastery.pistol.damage=390;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(profile)]]),h=gameHarness({storage});
  h.qa.startLevel(1);h.qa.spawnEnemy();
  const {x,y}=h.qa.snapshot().player;
  h.qa.placeFirstEnemy(x+70,y);h.qa.firePlayer();h.qa.step(.12);
  h.el('pauseBtn').onclick();
  const stored=JSON.parse(storage.get('stickman-siege-v3'));
  assert.equal(C.weaponMastery(stored.mastery.pistol).level,2);
  assert.equal(stored.mastery.bow.damage,0);
  const reloaded=gameHarness({storage});reloaded.qa.startLevel(1);reloaded.qa.firePlayer();
  assert.ok(Math.abs(reloaded.qa.snapshot().shots[0].damage-18.36)<1e-8);
  reloaded.qa.startEndless();reloaded.qa.firePlayer();
  assert.equal(reloaded.qa.snapshot().shots[0].damage,18);
});

test('the campaign boss announces phase two once at half health and retains its attack warning',()=>{
  const profile=C.defaultSave();profile.tutorialDone=true;
  const h=gameHarness({storage:new Map([['stickman-siege-v3',JSON.stringify(profile)]])});
  h.qa.startLevel(30);h.qa.beginWave(3);h.qa.spawnEnemy();
  const {x,y}=h.qa.snapshot().player;h.qa.placeFirstEnemy(x+170,y);
  const hp=h.qa.snapshot().enemies[0].hp;
  h.qa.damageFirstEnemy(hp/2-1);
  assert.equal(h.qa.snapshot().enemies[0].enraged,false);
  h.qa.damageFirstEnemy(1);
  assert.match(h.el('bossPhase').textContent,/PHASE 2/);
  assert.equal(h.qa.snapshot().enemies[0].phaseIntro,C.BOSS_PHASE.announcement);
  h.qa.step(.5);
  h.qa.damageFirstEnemy(1);
  assert.ok(h.qa.snapshot().enemies[0].phaseIntro<C.BOSS_PHASE.announcement);
  assert.equal(h.qa.snapshot().enemies[0].charge,null);
  h.qa.step(.7);h.qa.step(.05);
  const boss=h.qa.snapshot().enemies[0];
  assert.equal(boss.charge.duration,C.BOSS_PATTERNS.grass.normalWarn);
  h.qa.step(boss.charge.duration+.01);
  assert.ok(h.qa.snapshot().enemies[0].attackCd<1.85);
});

test('admin test targets measure damage, freeze in pause and never give progress',()=>{
  const saved=JSON.stringify(C.defaultSave()),storage=new Map([['stickman-siege-v3',saved]]);
  const h=gameHarness({storage});
  h.el('adminLabBtn').onclick();assert.equal(h.qa.snapshot().lab,false);
  h.el('adminProfileBtn').onclick();
  h.el('adminOneHit').onchange({target:{checked:true}});
  h.el('adminLabBtn').onclick();
  assert.equal(h.qa.snapshot().lab,true);
  h.qa.damageFirstEnemy(50);h.qa.step(.08);
  assert.equal(h.el('labDamage').textContent,50);
  assert.equal(h.el('labDps').textContent,'10,0');
  assert.equal(h.qa.snapshot().enemies.length,2);
  assert.equal(h.qa.snapshot().pickups.length,0);
  h.el('pauseBtn').onclick();h.qa.step(6);
  assert.equal(h.el('labDps').textContent,'10,0');
  h.qa.setPlayer(100,100);h.el('resumeBtn').onclick();
  for(let i=0;i<60;i++)h.qa.step(.1);
  assert.equal(h.el('labDps').textContent,'0,0');
  h.el('pauseBtn').onclick();h.el('restartBtn').onclick();
  assert.equal(h.el('labDamage').textContent,0);
  assert.equal(storage.get('stickman-siege-v3'),saved);
});

test('medals combine prior campaign victories with local night garden records',()=>{
  const profile=C.defaultSave();profile.best=30;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(profile)],
    ['stickman-siege-endless-v1',JSON.stringify({wave:5,bestCombo:10})]]);
  const h=gameHarness({storage});
  h.el('updatesClose').onclick();h.el('questBtn').onclick();h.el('careerMedals').onclick();
  assert.equal(h.el('careerTitle').textContent,'Medaillen');
  assert.equal(h.el('careerHint').textContent,'3 / 6 Medaillen erhalten');
});

test('weekly runs save a separate record and can end with a summary',()=>{
  const profile=JSON.stringify(C.defaultSave()),storage=new Map([['stickman-siege-v3',profile]]);
  const h=gameHarness({storage}),mutator=C.weeklyMutator();
  const clear=()=>{h.qa.endWaveForTest();h.qa.step(1.3);};
  h.qa.startEndless();clear();
  h.el('menuFromPause').onclick();h.el('resultMenu').onclick();
  h.el('raceBtn').onclick();h.el('raceMode').onchange({target:{value:'weekly'}});
  h.el('raceStart').onclick();
  assert.equal(h.qa.snapshot().mutator,mutator.id);
  assert.equal(h.qa.snapshot().player.maxHp,mutator.maxHp??100);
  h.qa.firePlayer();
  assert.ok(Math.abs(h.qa.snapshot().shots[0].damage-18*(mutator.weaponDamage??1))<1e-6);
  for(let i=0;i<5;i++){h.qa.spawnEnemy();h.qa.damageFirstEnemy(1000);}
  clear();
  const records=JSON.parse(storage.get('stickman-siege-weekly-races-v1'));
  assert.equal(records.own.mutator,'standard');
  assert.equal(C.readGhost(records.weekly.own,C.raceWeek()).mutator,mutator.id);
  h.el('menuFromPause').onclick();
  assert.equal(h.qa.snapshot().mode,'result');
  assert.match(h.el('resultText').textContent,/1 Welle geschafft/);
  assert.equal(h.el('resultCombo').textContent,5);
  assert.equal(storage.get('stickman-siege-v3'),profile);
});

test('campaign progress can be claimed through the quest and pass screens after reload',()=>{
  const profile=C.defaultSave();
  profile.tutorialDone=true;
  profile.career.weekly.kills=39;
  const storage=new Map([['stickman-siege-v3',JSON.stringify(profile)],['stickman-siege-updates-seen',C.UPDATE_ID]]);
  const h=gameHarness({storage});
  h.qa.startLevel(1);h.qa.spawnEnemy();h.qa.damageFirstEnemy(999);
  h.el('pauseBtn').onclick();h.el('menuFromPause').onclick();
  assert.equal(JSON.parse(storage.get('stickman-siege-v3')).career.weekly.kills,40);
  const reloaded=gameHarness({storage});
  reloaded.el('questBtn').onclick();
  assert.equal(reloaded.qa.snapshot().screen,'careerScreen');
  const questClaim=reloaded.el('careerCards').children[0].children.at(-1);
  assert.equal(questClaim.disabled,false);
  questClaim.onclick();questClaim.onclick();
  assert.equal(reloaded.qa.snapshot().coins,80);
  reloaded.el('careerBack').onclick();reloaded.el('passBtn').onclick();
  const passClaim=reloaded.el('careerCards').children.at(-6).children.at(-1);
  assert.equal(passClaim.disabled,false);
  passClaim.onclick();passClaim.onclick();
  const saved=JSON.parse(storage.get('stickman-siege-v3'));
  assert.equal(saved.coins,155);assert.equal(saved.career.points,1);
  assert.deepEqual(saved.career.claimedPass,['recruit']);
  const blocked=gameHarness({storage:new Map([['stickman-siege-v3',JSON.stringify({...profile,career:{...profile.career,points:1}})],['stickman-siege-updates-seen',C.UPDATE_ID]]),rejectWrites:true});
  blocked.el('passBtn').onclick();blocked.el('careerCards').children[0].children.at(-1).onclick();
  assert.equal(blocked.qa.snapshot().coins,0);
  assert.match(blocked.el('careerStatus').textContent,/Speichern/);
});

test('the Android back gesture pauses fights, resumes them and leaves panels before the app may close',()=>{
  const profile=C.defaultSave();profile.tutorialDone=true;
  const h=gameHarness({storage:new Map([['stickman-siege-v3',JSON.stringify(profile)]])});
  assert.equal(h.qa.snapshot().screen,'updatesScreen');
  assert.equal(h.back(),true);
  assert.equal(h.qa.snapshot().screen,'menu');
  assert.equal(h.back(),false,'main menu lets the app close');
  for(const [button,screen] of [['shopBtn','shopScreen'],['levelsBtn','levelsScreen'],['settingsBtn','settingsScreen'],['raceBtn','raceScreen'],['questBtn','careerScreen']]){
    h.el(button).onclick();
    assert.equal(h.qa.snapshot().screen,screen);
    assert.equal(h.back(),true,screen);
    assert.equal(h.qa.snapshot().screen,'menu',screen);
  }
  h.qa.startLevel(1);
  assert.equal(h.back(),true);
  assert.equal(h.qa.snapshot().mode,'paused');
  assert.equal(h.qa.snapshot().screen,'pauseScreen');
  h.el('settingsFromPause').onclick();
  assert.equal(h.back(),true);
  assert.equal(h.qa.snapshot().screen,'pauseScreen','settings return to the pause screen');
  assert.equal(h.back(),true);
  assert.equal(h.qa.snapshot().mode,'playing');
  assert.equal(h.qa.snapshot().screen,null);
  h.qa.startTutorial(false);
  assert.equal(h.back(),true,'training ignores the gesture instead of closing the app');
  assert.equal(h.qa.snapshot().mode,'tutorial');
});

test('inside the Android app files are saved through the native bridge and the admin lab stays closed',async()=>{
  const files=[];
  const bridge={saveFile:(name,text)=>files.push({name,text})};
  const h=gameHarness({androidBridge:bridge,navigator:{canShare:()=>true,share:async()=>{throw new Error('Web Share is not used in the app');}}});
  h.el('updatesClose').onclick();
  h.el('adminTrigger').emit('click',{});h.el('adminTrigger').emit('click',{});
  assert.equal(h.qa.snapshot().screen,'menu');
  assert.equal(h.qa.snapshot().adminMode,false);
  h.qa.startEndless();
  h.key('d',true);h.qa.step(.6);h.key('d',false);
  h.qa.endWaveForTest();h.qa.step(1.3);
  h.el('menuFromPause').onclick();h.el('resultMenu').onclick();h.el('raceBtn').onclick();
  await h.el('raceShare').onclick();
  assert.equal(files.length,1);
  assert.match(files[0].name,/^Stickman-Siege-Geist-.+\.json$/);
  assert.equal(C.readGhost(JSON.parse(files[0].text),C.raceWeek()).wave,1);
  assert.match(h.el('raceStatus').textContent,/Dateiauswahl/);

  const web=gameHarness();
  web.el('updatesClose').onclick();
  web.el('adminTrigger').emit('click',{});web.el('adminTrigger').emit('click',{});
  assert.equal(web.qa.snapshot().screen,'adminScreen','the web version keeps the hidden lab');
});
