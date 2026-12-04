/* Shared game rules. The small pure API is also used by the QA tests. */
(function (root, factory) {
  const core = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  if (root) root.SiegeCore = core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LEVELS_PER_MAP = 30;
  const SAVE_SCHEMA = 1;
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const MAPS = [
    {id:'grass',name:'GRASLAND',subtitle:'Wind über grünen Hügeln',ground:'#183c36',tile:'#245346',line:'#6ebc8550',accent:'#8de5a4',cover:'#466e43',edge:'#97ba77',boss:'DORNENKÖNIG'},
    {id:'desert',name:'WÜSTE',subtitle:'Ruinen im heißen Sand',ground:'#564333',tile:'#73583b',line:'#ddae6750',accent:'#ffd58b',cover:'#8b6841',edge:'#e7b06c',boss:'SANDKOLOSS'},
    {id:'grave',name:'FRIEDHOF',subtitle:'Nebel zwischen alten Gräbern',ground:'#252a35',tile:'#343b45',line:'#a2a5c450',accent:'#c2b7ef',cover:'#555365',edge:'#b3a6cc',boss:'GRABWÄCHTER'},
    {id:'volcano',name:'VULKANINSEL',subtitle:'Glut unter schwarzem Stein',ground:'#352928',tile:'#49312d',line:'#f16f4650',accent:'#ff9168',cover:'#5a3936',edge:'#f0784c',boss:'LAVAFÜRST'},
    {id:'frost',name:'FROSTFESTUNG',subtitle:'Eis und Sturm',ground:'#24404b',tile:'#315765',line:'#9ceaf050',accent:'#b6f7ff',cover:'#5a8090',edge:'#b6e3e9',boss:'EISKÖNIGIN'},
    {id:'neon',name:'NEONRUINEN',subtitle:'Die letzte Arena',ground:'#1d253c',tile:'#273651',line:'#7589f050',accent:'#a3b2ff',cover:'#3e4b70',edge:'#a7aaf5',boss:'NACHTTITAN'}
  ];
  const MAX_LEVEL = MAPS.length * LEVELS_PER_MAP;
  const ENVIRONMENTS = {
    grass:{name:'Deckungsgras',detail:'Nahe an Deckung läufst du 8 % schneller.',when:'cover',move:1.08},
    desert:{name:'Rückenwind',detail:'Abseits von Deckung fliegen deine Salven 10 % schneller.',when:'open',shotSpeed:1.10},
    grave:{name:'Grabnebel',detail:'Fernkampfmonster erfassen dich erst aus 12 % kürzerer Distanz.',enemyRange:466},
    volcano:{name:'Glutstein',detail:'Nahe an Deckung richten deine Salven 12 % mehr Schaden an.',when:'cover',damage:1.12},
    frost:{name:'Glatteis',detail:'Auf den markierten Eisfeldern läufst du 10 % schneller.',when:'tile',move:1.10},
    neon:{name:'Leitbahnen',detail:'Auf markierten Feldern ist dein Sammelradius um 30 größer.',when:'tile',magnet:30}
  };
  const ENV_TILE = 104;
  function environmentZone(id,column,row){
    return (id==='frost'||id==='neon')&&(column+row*2)%7===(id==='frost'?2:4);
  }
  function environmentAt(id,x,y,nearCover){
    const environment=ENVIRONMENTS[id];
    if(!environment)return null;
    if(environment.when==='cover'&&!nearCover||environment.when==='open'&&nearCover)return null;
    if(environment.when==='tile'&&!environmentZone(id,Math.floor(x/ENV_TILE),Math.floor(y/ENV_TILE)))return null;
    return environment;
  }
  const TUTORIAL_REWARD = 300;
  const COMBAT={magazineSize:5,reloadSeconds:1.8,normalIntervalScale:1.5,minNormalInterval:.24,rapidIntervalMultiplier:.75,minRapidInterval:.20,rapidDuration:4};
  const UPDATE_ID='v27';
  function freshMagazine(){return{ammo:COMBAT.magazineSize,reloadTimer:0};}
  function reloadProgress(remaining){return clamp(1-remaining/COMBAT.reloadSeconds,0,1);}
  const ENDLESS_MAP={id:'garden',name:'NACHTGARTEN',subtitle:'Glasruinen unter ewiger Nacht',ground:'#102d2b',tile:'#1c423b',line:'#397d7945',accent:'#d6b879',cover:'#31594b',edge:'#91bbaa',boss:'GLASWURZEL'};
  const ENDLESS={bossEvery:5,maxActiveEnemies:18,startCoins:0,startHp:100,enemyUnlocks:{zombie:1,skeleton:2,ghoul:3,wraith:6,golem:8,demon:11},
    bossAttacks:{fanShots:5,fanSpread:.18,fanSpeed:290,fanSlow:.8,fanWarnRadius:340,fanWarnAngle:.52,bedOffsets:[-115,0,115],bedRadius:55,bedDamage:1.1},
    enemiesPerWave:w=>w%ENDLESS.bossEvery===0?1:Math.min(8+2*(w-1),32),
    spawnInterval:w=>Math.max(.42,.70-.012*(w-1)),
    hpScale:w=>1+.075*(w-1),damageScale:w=>Math.min(1+.035*(w-1),1.8),
    speedScale:w=>Math.min(1+.018*(w-1),1.3),bossHpScale:w=>Math.min(1+.16*(w/5-1),2.2)};
  function endlessInfo(wave){const w=Number.isFinite(Number(wave))?Math.max(1,Math.floor(Number(wave))):1;return{global:1,mapIndex:0,local:w,map:ENDLESS_MAP,boss:w%ENDLESS.bossEvery===0};}
  function createEndlessSave(settings){const s=defaultSave();s.settings=settings;s.coins=ENDLESS.startCoins;s.tutorialDone=true;return s;}
  function sanitizeEndlessRecord(raw){const s=raw&&typeof raw==='object'?raw:{};return{wave:finiteInt(s.wave,0,0,1000000000),seconds:finiteInt(s.seconds,0,0,1000000000),kills:finiteInt(s.kills,0,0,1000000000),bestCombo:finiteInt(s.bestCombo,0,0,1000000000)};}

  const WAVE_MODIFIERS = {
    standard: {name:'Standard', detail:'Unveränderte Welle', extra:0, speed:1, xp:1, coins:1},
    surge: {name:'XP-Rausch', detail:'Doppelte XP · Gegner +18 % Tempo', extra:0, speed:1.18, xp:2, coins:1},
    swarm: {name:'Schwarm', detail:'2 Extra-Gegner · +20 % Münzen je Gegner', extra:2, speed:1, xp:1, coins:1.2}
  };
  function waveModifier(wave, choice) {
    return wave > 1 && wave % ENDLESS.bossEvery !== 0 && Object.hasOwn(WAVE_MODIFIERS, choice)
      ? WAVE_MODIFIERS[choice] : WAVE_MODIFIERS.standard;
  }
  const COMBO_WINDOW = 10;
  function advanceCombo(combo, now) {
    const count = now < combo.until ? combo.count + 1 : 1;
    return {count, until:now + COMBO_WINDOW, milestone:count % 5 === 0 ? count : 0};
  }

  const WEEKLY_MUTATORS = [
    {id:'glass',name:'Glas-Kanone',detail:'65 Leben · +25 % Salvenschaden',maxHp:65,weaponDamage:1.25},
    {id:'adrenaline',name:'Adrenalin',detail:'15 % schneller laufen · 15 % mehr erlittener Schaden',move:1.15,damageTaken:1.15},
    {id:'perk-focus',name:'Perk-Fokus',detail:'Start mit Autopfeilen · +25 % Perkschaden · −10 % Salvenschaden',startPerk:'arrows',perkDamage:1.25,weaponDamage:.9}
  ];
  const STANDARD_RACE = {id:'standard',name:'Standard'};
  function weeklyMutator(week=raceWeek()){
    const rotation=WEEKLY_MUTATORS.length;
    const index=Math.floor((Date.parse(week)-Date.UTC(2026,10,30))/604800000);
    return WEEKLY_MUTATORS[((index%rotation)+rotation)%rotation];
  }
  const RACE = {format:'stickman-siege-ghost', version:2, sampleSeconds:.5, maxSamples:3601, maxSplits:250, maxEntries:10, maxFileBytes:96000};
  function raceWeek(now = Date.now()) {
    const monday = new Date(now);
    monday.setUTCHours(0,0,0,0);
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    return monday.toISOString().slice(0,10);
  }
  function raceName(name) {
    return typeof name === 'string'
      ? name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,20) || 'Gast'
      : 'Gast';
  }
  function readGhost(data, week) {
    if (!isRecord(data) || data.format !== RACE.format || (data.version !== 1&&data.version !== RACE.version) ||
        typeof data.id !== 'string' || !/^[a-z0-9-]{8,48}$/.test(data.id) ||
        typeof data.name !== 'string' || data.name.length > 100 ||
        typeof data.week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.week) ||
        !Number.isFinite(Date.parse(data.week)) || raceWeek(Date.parse(data.week)) !== data.week) {
      throw new Error('Ungültige Geisterdatei. Laufdaten fehlen oder haben ein falsches Format.');
    }
    if (data.week !== week) throw new Error('Dieser Lauf gehört zu einer anderen Woche.');
    const mutator=data.version===1?'standard':data.mutator;
    if(mutator!=='standard'&&mutator!==weeklyMutator(week).id)throw new Error('Der Wochenmutator passt nicht zu diesem Lauf.');
    const {wave, ticks, splits, path} = data;
    if (!Number.isSafeInteger(wave) || wave < 1 || wave > 1e9 ||
        !Number.isSafeInteger(ticks) || ticks < wave || ticks > 1e9 ||
        !Array.isArray(splits) || splits.length !== Math.min(wave,RACE.maxSplits) ||
        !Array.from(splits).every((t,i)=>Number.isSafeInteger(t) && t > (splits[i-1] || 0) && t <= ticks) ||
        (wave <= RACE.maxSplits ? splits.at(-1) !== ticks : ticks-splits.at(-1)<wave-splits.length)) {
      throw new Error('Ungültige Geisterdatei. Wellen und Zwischenzeiten passen nicht zusammen.');
    }
    if (!Array.isArray(path) || path.length < 2 || path.length % 2 ||
        path.length > Math.min(RACE.maxSamples,1 + Math.floor(ticks / 5)) * 2 ||
        !Array.from(path).every(n=>Number.isInteger(n) && n >= 0 && n <= 2200)) {
      throw new Error('Ungültige Geisterdatei. Die Bewegungsspur ist beschädigt.');
    }
    return {format:RACE.format,version:RACE.version,id:data.id,week,mutator,name:raceName(data.name),wave,ticks,splits:[...splits],path:[...path]};
  }
  function rankGhosts(entries) {
    const unique = new Map();
    const ordered = [...entries].sort((a,b)=>b.wave-a.wave || a.ticks-b.ticks || a.id.localeCompare(b.id));
    for (const entry of ordered) {
      if (!unique.has(entry.id)) unique.set(entry.id,entry);
      if (unique.size === RACE.maxEntries) break;
    }
    return [...unique.values()];
  }
  function ghostPosition(path, seconds) {
    const index = seconds / RACE.sampleSeconds;
    const last = path.length / 2 - 1;
    if (index < 0 || index >= last+1) return null;
    const from = Math.floor(index), to = Math.min(last,from+1), blend = index-from;
    return {
      x:path[from*2] + (path[to*2]-path[from*2])*blend,
      y:path[from*2+1] + (path[to*2+1]-path[from*2+1])*blend
    };
  }

  const UPGRADES = [
    {id:'damage',icon:'✷',name:'SCHADEN',desc:'Mehr Schaden pro Treffer.',base:90,max:10},
    {id:'rate',icon:'⌁',name:'FEUERRATE',desc:'Kürzere Pause zwischen Schüssen.',base:110,max:8},
    {id:'health',icon:'♥',name:'LEBEN',desc:'Mehr maximale Lebenspunkte.',base:95,max:10},
    {id:'speed',icon:'➤',name:'TEMPO',desc:'Schneller in beide Richtungen.',base:90,max:8},
    {id:'armor',icon:'◇',name:'PANZERUNG',desc:'Weniger Schaden durch Monster.',base:130,max:8},
    {id:'multi',icon:'✹',name:'MEHRSCHUSS',desc:'Zusätzliche Projektile.',base:180,max:4},
    {id:'magnet',icon:'◎',name:'MAGNET',desc:'Größerer Sammelradius.',base:115,max:7},
    {id:'fortune',icon:'◆',name:'GLÜCK',desc:'Mehr Münzen und Powerups.',base:160,max:6}
  ];
  const WEAPONS = [
    {id:'pistol',icon:'✦',name:'BLASTER',desc:'Ausgewogen und zuverlässig.',cost:0,rate:.43,damage:18,speed:690,shots:1,spread:0,color:'#7ff8ef'},
    {id:'shotgun',icon:'✹',name:'SCHROTFLINTE',desc:'Fünf Kugeln auf kurze Distanz.',cost:500,rate:.82,damage:11,speed:610,shots:5,spread:.15,color:'#ffd18b'},
    {id:'rifle',icon:'⌁',name:'STURMGEWEHR',desc:'Schnelle präzise Salven.',cost:850,rate:.27,damage:13,speed:790,shots:1,spread:0,color:'#b6f9ad'},
    {id:'bow',icon:'➶',name:'JÄGERBOGEN',desc:'Pfeile durchdringen Monster.',cost:1100,rate:.72,damage:35,speed:750,shots:1,spread:0,color:'#dcc6ff',pierce:1},
    {id:'brick',icon:'▦',name:'ZIEGELWERFER',desc:'Schwere Steine mit Flächenschaden.',cost:1500,rate:1,damage:42,speed:500,shots:1,spread:0,color:'#ff9a83',splash:52},
    {id:'football',icon:'◉',name:'FUSSBALLKANONE',desc:'Prallende Bälle treffen mehrfach.',cost:1750,rate:.9,damage:31,speed:590,shots:1,spread:0,color:'#f9fcff',bounce:2}
  ];
  const MASTERY_STEPS=[0,400,1200,2600,5000];
  function sanitizeMastery(raw){
    return Object.fromEntries(WEAPONS.map(({id})=>[id,{
      damage:finiteInt(raw?.[id]?.damage,0,0,1e9),kills:finiteInt(raw?.[id]?.kills,0,0,1e9)
    }]));
  }
  function weaponMastery(progress){
    const points=progress?(progress.damage+40*progress.kills):0;
    const level=MASTERY_STEPS.filter(target=>points>=target).length;
    return {points,level,bonus:(level-1)*2,next:MASTERY_STEPS[level]??null};
  }
  const MEDALS=[
    {id:'boss-one',name:'Bossjäger',detail:'Besiege einen Kartenboss.',stat:'bosses',target:1},
    {id:'boss-six',name:'Kartenbezwinger',detail:'Besiege alle sechs Kartenbosse.',stat:'bosses',target:6},
    {id:'combo-ten',name:'Im Lauf',detail:'Erreiche eine Serie von 10 Kills.',stat:'combo',target:10},
    {id:'combo-twenty-five',name:'Unaufhaltsam',detail:'Erreiche eine Serie von 25 Kills.',stat:'combo',target:25},
    {id:'garden-five',name:'Wurzelbrecher',detail:'Schaffe 5 Nachtgarten-Wellen.',stat:'waves',target:5},
    {id:'garden-twenty',name:'Nachtwächter',detail:'Schaffe 20 Nachtgarten-Wellen.',stat:'waves',target:20}
  ];
  function sanitizeMedals(raw){
    return {combo:finiteInt(raw?.combo,0,0,1e9),waves:finiteInt(raw?.waves,0,0,1e9)};
  }
  function medalProgress(save,endless){
    return {bosses:Math.min(MAPS.length,Math.floor(save.best/LEVELS_PER_MAP)),
      combo:Math.max(save.medals.combo,endless?.bestCombo??0),
      waves:Math.max(save.medals.waves,endless?.wave??0)};
  }
  const BOSS_PHASE={hpFraction:.5,announcement:1.15,recovery:.75,superCooldown:.78};
  const BOSS_PATTERNS = {
    grass:{normal:'DORNENFÄCHER',super:'WURZELFALLE',normalWarn:.72,superWarn:1.05},
    desert:{normal:'SANDLANZEN',super:'SANDSTURM',normalWarn:.72,superWarn:1.05},
    grave:{normal:'GEISTERSICHEL',super:'GRABRUF',normalWarn:.72,superWarn:1.05},
    volcano:{normal:'LAVAKUGEL',super:'ERUPTION',normalWarn:.78,superWarn:1.1},
    frost:{normal:'EISSPLITTER',super:'FROSTNOVA',normalWarn:.72,superWarn:1.05},
    neon:{normal:'ENERGIESTRAHL',super:'KREUZBLITZ',normalWarn:.8,superWarn:1.1},
    garden:{normal:'GLASSAAT',super:'WURZELBEETE',normalWarn:.85,superWarn:1.25}
  };
  const PERKS = [
    {id:'arrows',icon:'➶',name:'AUTOPFEILE',desc:'Schießt selbstständig auf Monster.',cost:900,interval:1.35},
    {id:'bricks',icon:'▦',name:'ZIEGELREGEN',desc:'Wirft automatisch Ziegel.',cost:1300,interval:2.1},
    {id:'footballs',icon:'◉',name:'BALLHAGEL',desc:'Schießt springende Fußbälle.',cost:1550,interval:1.8},
    {id:'orb',icon:'◈',name:'SCHUTZORB',desc:'Kreist um dich und trifft Monster.',cost:1900,interval:0}
  ];
  const SYNERGIES = [
    {id:'piercing',weapon:'bow',perk:'arrows',name:'Doppelte Spitze',detail:'Bogen und Autopfeile durchdringen einen zusätzlichen Gegner.',shot:{pierce:1},auto:true},
    {id:'shatter',weapon:'brick',perk:'bricks',name:'Splitterregen',detail:'Ziegel beider Quellen haben 18 mehr Explosionsradius.',shot:{splash:18},auto:true},
    {id:'rebound',weapon:'football',perk:'footballs',name:'Abpraller',detail:'Bälle prallen einmal zusätzlich ab.',shot:{bounce:1},auto:true},
    {id:'slow',weapon:'shotgun',perk:'orb',name:'Frostschrot',detail:'Schrot verlangsamt kurz getroffene Monster.',shot:{slow:.65}},
    {id:'chain',weapon:'rifle',perk:'orb',name:'Kettenfunke',detail:'Der erste Treffer eines Gewehrprojektils kann auf einen nahen Gegner überspringen.',shot:{chain:.32}},
    {id:'magnet',weapon:'pistol',perk:'orb',name:'Sammelfeld',detail:'Der Blaster und der Orb erhöhen den Sammelradius um 35.',magnet:35}
  ];
  function activeSynergies(save){
    return SYNERGIES.filter(rule=>save.weapons.includes(rule.weapon)&&save.perks.includes(rule.perk));
  }
  function synergyShot(save,id,isPerk=false){
    return SYNERGIES.find(rule=>isPerk
      ? rule.auto&&rule.perk===id&&save.weapons.includes(rule.weapon)
      : rule.weapon===id&&save.perks.includes(rule.perk))?.shot;
  }
  const SKINS = [
    {id:'soldier',name:'SIEGE',cost:0,body:'#e6f9f8',accent:'#59e9e5',attack:'Pulsfeuer',power:'normal'},
    // Die IDs stammen aus älteren Versionen und bleiben für vorhandene Spielstände unverändert.
    {id:'spider',name:'FALLENSTELLER',cost:2200,body:'#c9783f',accent:'#62d6b5',attack:'Fangnetz',power:'web'},
    {id:'bat',name:'NACHTFALKE',cost:2700,body:'#2f5566',accent:'#ff9a52',attack:'Falkenbumerang',power:'bat'},
    {id:'wolverine',name:'SICHELJÄGER',cost:3100,body:'#8a5a3c',accent:'#cfe0ea',attack:'Sichelhieb',power:'claw'},
    {id:'hulk',name:'FELSBRECHER',cost:3500,body:'#8f8170',accent:'#ffb347',attack:'Schockwelle',power:'smash'},
    {id:'iron',name:'FUNKENTÜFTLER',cost:3900,body:'#3e8c86',accent:'#ffe08a',attack:'Funkenstrahl',power:'laser'},
    {id:'thor',name:'STURMRUFER',cost:4400,body:'#5d6aa8',accent:'#bdf2ff',attack:'Blitzkette',power:'lightning'},
    {id:'ninja',name:'SCHATTENNINJA',cost:5200,body:'#56557c',accent:'#ba7df7',attack:'Schattenklinge',power:'shadow'}
  ];
  const POWERUPS = [
    {id:'rapid',icon:'⚡',name:'DAUERFEUER',color:'#ffda76',duration:COMBAT.rapidDuration},
    {id:'invincible',icon:'◆',name:'UNSTERBLICH',color:'#87f9ef',duration:5},
    {id:'double',icon:'✷',name:'DOPPELSCHADEN',color:'#ff9d8e',duration:7},
    {id:'magnet',icon:'◎',name:'SUPER-MAGNET',color:'#bca6ff',duration:8},
    {id:'slow',icon:'◷',name:'ZEITLUPE',color:'#a7e7ff',duration:6},
    {id:'heal',icon:'♥',name:'HEILUNG',color:'#9ef1ae',duration:0}
  ];

  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  function normalize(x,y){const n=Math.hypot(x,y);return n>1?{x:x/n,y:y/n}:{x,y};}
  function levelInfo(level){
    const safe=clamp(Math.floor(Number(level)||1),1,MAX_LEVEL);
    const mapIndex=Math.floor((safe-1)/LEVELS_PER_MAP);
    const local=(safe-1)%LEVELS_PER_MAP+1;
    return {global:safe,mapIndex,local,map:MAPS[mapIndex],boss:local===LEVELS_PER_MAP};
  }
  function xpRequired(level){return Math.round(60+Math.pow(Math.max(0,level-1),1.35)*24);}
  function upgradeCost(upgrade,level){return Math.round(upgrade.base*Math.pow(1.52,level));}
  function pointCost(level){return 1+Math.floor(level/2);}
  function weaponInterval(weapon,rateLevel,rapid){const normal=Math.max(COMBAT.minNormalInterval,weapon.rate*COMBAT.normalIntervalScale*Math.pow(.9,rateLevel));return rapid?Math.max(COMBAT.minRapidInterval,normal*COMBAT.rapidIntervalMultiplier):normal;}
  function waveSize(info,wave){return info.boss&&wave===3?1:Math.min(7+Math.floor(info.local*.44)+info.mapIndex*2+wave*3,28);}
  function finiteInt(value,fallback,min,max){
    if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return fallback;
    const number=Number(value);
    return Number.isFinite(number)?clamp(Math.floor(number),min,max):fallback;
  }
  const LOOK_PARTS=['head','body','arms','legs'];
  const SKIN_COLORS={head:'#b7fff1',body:'#78e4d7',arms:'#94f0e0',legs:'#63bfc9'};
  const LOOK_ITEMS={
    pattern:[
      {id:'none',name:'Ohne Muster',price:0},
      {id:'stripes',name:'Streifen',price:0},
      {id:'dots',name:'Punkte',price:120}
    ],
    background:[
      {id:'map',name:'Kartenfarben',price:0},
      {id:'midnight',name:'Mitternacht',price:180,color:'#142a44',accent:'#3b6682'},
      {id:'ember',name:'Abendglut',price:260,color:'#3e252e',accent:'#734355'},
      {id:'lagoon',name:'Gletscherbucht',price:340,color:'#103b42',accent:'#327e81'},
      {id:'aurora',name:'Polarlicht',pass:true,color:'#192d40',accent:'#458479'}
    ],
    effect:[
      {id:'classic',name:'Original',price:0},
      {id:'pixels',name:'Pixel',price:120,color:'#86ebff'},
      {id:'sparks',name:'Funken',price:180,color:'#ffd08b'},
      {id:'ripples',name:'Wellen',price:240,color:'#dab4ff'},
      {id:'afterglow',name:'Nachleuchten',pass:true,color:'#a8ffbd',shape:'ripples'}
    ]
  };
  const SLOT_PRICES=[0,0,0,250,450];
  function freshSkin(){return {...SKIN_COLORS,pattern:'none'};}
  function sanitizeSkin(raw){
    const skin=freshSkin();
    for(const part of LOOK_PARTS){
      const color=raw?.[part];
      if(typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color))skin[part]=color.toLowerCase();
    }
    if(LOOK_ITEMS.pattern.some(item=>item.id===raw?.pattern))skin.pattern=raw.pattern;
    return skin;
  }
  function sanitizeLooks(raw){
    const owned={};
    for(const [type,items] of Object.entries(LOOK_ITEMS)){
      const previous=raw?.owned?.[type];
      owned[type]=items.filter(item=>!item.price&&!item.pass||Array.isArray(previous)&&previous.includes(item.id)).map(item=>item.id);
    }
    const slotCount=Number.isInteger(raw?.slotCount)?clamp(raw.slotCount,3,SLOT_PRICES.length):3;
    const slots=Array.from({length:slotCount},(_,index)=>{
      const entry=Array.isArray(raw?.slots)?raw.slots[index]:null;
      if(!entry||typeof entry!=='object'||Array.isArray(entry))return null;
      const skin=sanitizeSkin(entry);
      if(!owned.pattern.includes(skin.pattern))skin.pattern='none';
      return skin;
    });
    const activeSlot=Number.isInteger(raw?.activeSlot)&&slots[raw.activeSlot]?raw.activeSlot:null;
    return {version:1,owned,slotCount,slots,activeSlot,
      background:owned.background.includes(raw?.background)?raw.background:'map',
      effect:owned.effect.includes(raw?.effect)?raw.effect:'classic'};
  }
  function unlockLook(save,type,id){
    const looks=sanitizeLooks(save.looks);
    if(type==='slot'){
      const price=SLOT_PRICES[looks.slotCount];
      if(!price||id!==looks.slotCount||!Number.isFinite(save.coins)||save.coins<price)return null;
      looks.slotCount++;
      looks.slots.push(null);
      return {...save,coins:save.coins-price,looks};
    }
    const items=Object.hasOwn(LOOK_ITEMS,type)?LOOK_ITEMS[type]:null;
    const item=items?.find(entry=>entry.id===id);
    if(!item?.price||looks.owned[type].includes(id)||!Number.isFinite(save.coins)||save.coins<item.price)return null;
    looks.owned[type].push(id);
    return {...save,coins:save.coins-item.price,looks};
  }
  function joystickVector(dx,dy,radius,deadzone){
    if(![dx,dy,radius,deadzone].every(Number.isFinite)||radius<=0)return {x:0,y:0,offsetX:0,offsetY:0};
    const distance=Math.hypot(dx,dy);
    if(!distance)return {x:0,y:0,offsetX:0,offsetY:0};
    const dead=radius*clamp(deadzone,0,.95);
    const power=clamp((distance-dead)/(radius-dead),0,1);
    const offset=Math.min(distance,radius);
    return {x:dx/distance*power,y:dy/distance*power,offsetX:dx/distance*offset,offsetY:dy/distance*offset};
  }
  const QUESTS={
    weekly:[
      {id:'patrol',title:'Monsterpatrouille',detail:'Besiege 40 Monster in der Kampagne.',stat:'kills',target:40,coins:80},
      {id:'defense',title:'Schicht im Einsatz',detail:'Schließe 3 Kampagnenlevel ab.',stat:'wins',target:3,coins:100},
      {id:'nightwatch',title:'Nachtwache',detail:'Schaffe Welle 2 im Nachtgarten.',stat:'night',target:2,coins:120}
    ],
    milestones:[
      {id:'hunter',title:'Monsterjäger',detail:'Besiege 25 Monster in der Kampagne.',stat:'kills',target:25,coins:60},
      {id:'frontline',title:'Erstürme die Front',detail:'Schließe 5 Kampagnenlevel ab.',stat:'wins',target:5,coins:120},
      {id:'gardener',title:'Wächter des Nachtgartens',detail:'Schaffe Welle 3 im Nachtgarten.',stat:'night',target:3,coins:160}
    ]
  };
  const SIEGE_PASS=[
    {id:'recruit',points:1,coins:75},
    {id:'scout',points:2,coins:120},
    {id:'vanguard',points:3,type:'effect',look:'afterglow'},
    {id:'ranger',points:5,coins:200},
    {id:'warden',points:7,type:'background',look:'aurora'},
    {id:'champion',points:9,coins:300}
  ];
  function sanitizeCareer(raw,week=raceWeek()){
    const sameWeek=raw?.week===week;
    const totals=source=>({kills:finiteInt(source?.kills,0,0,1e9),wins:finiteInt(source?.wins,0,0,1e9)});
    const onlyKnown=(source,defs)=>defs.filter(item=>Array.isArray(source)&&source.includes(item.id)).map(item=>item.id);
    return {
      week,totals:totals(raw?.totals),weekly:totals(sameWeek?raw.weekly:null),points:finiteInt(raw?.points,0,0,1e6),
      claimedWeekly:onlyKnown(sameWeek?raw.claimedWeekly:null,QUESTS.weekly),
      claimedMilestones:onlyKnown(raw?.claimedMilestones,QUESTS.milestones),
      claimedPass:onlyKnown(raw?.claimedPass,SIEGE_PASS)
    };
  }
  function questProgress(career,group,quest,waves){
    if(quest.stat==='night')return waves;
    return (group==='weekly'?career.weekly:career.totals)[quest.stat];
  }
  function questClaims(career,group){
    return group==='weekly'?career.claimedWeekly:career.claimedMilestones;
  }
  function claimQuest(save,group,id,waves,week=raceWeek()){
    if(!Object.hasOwn(QUESTS,group))return null;
    const quest=QUESTS[group].find(item=>item.id===id);
    const career=sanitizeCareer(save.career,week),claimed=questClaims(career,group);
    if(!quest||claimed.includes(id)||!(questProgress(career,group,quest,waves)>=quest.target))return null;
    claimed.push(id);
    career.points=Math.min(career.points+1,1e6);
    return {...save,career,coins:Math.min(save.coins+quest.coins,999999999)};
  }
  function claimPass(save,id){
    const tier=SIEGE_PASS.find(item=>item.id===id);
    const career=sanitizeCareer(save.career);
    if(!tier||career.points<tier.points||career.claimedPass.includes(id))return null;
    career.claimedPass.push(id);
    const looks=sanitizeLooks(save.looks);
    if(tier.look&&!looks.owned[tier.type].includes(tier.look))looks.owned[tier.type].push(tier.look);
    return {...save,career,looks,coins:Math.min(save.coins+(tier.coins||0),999999999)};
  }
  function defaultSave(){
    return {schemaVersion:SAVE_SCHEMA,coins:0,unlocked:1,best:0,xp:0,xpLevel:1,skillPoints:0,
      upgrades:Object.fromEntries(UPGRADES.map(u=>[u.id,0])),
      ownedSkins:['soldier'],skin:'soldier',ownedWeapons:['pistol'],weapons:['pistol'],ownedPerks:[],perks:[],tutorialDone:false,tutorialSkipped:false,tutorialRewardClaimed:false,
      looks:sanitizeLooks(),career:sanitizeCareer(),mastery:sanitizeMastery(),medals:sanitizeMedals(),
      settings:{master:70,music:38,sfx:75,particles:75,shake:65,menuMotion:1,reducedMotion:0,highContrast:0,aimAssist:1,joySize:100,fireSize:100,joyX:6,joyY:7,fireX:6,fireY:8,joyRadius:33,joyDeadzone:18,keys:{up:'w',down:'s',left:'a',right:'d',fire:' ',pause:'p'}}};
  }
  function sanitizeSave(raw){
    const d=defaultSave(),s=isRecord(raw)?raw:{};
    const settings=isRecord(s.settings)?s.settings:{};
    const validIds=(list,defs)=>Array.isArray(list)?[...new Set(list.filter(id=>defs.some(d=>d.id===id)))]:[];
    const ownedSkins=[...new Set(['soldier',...validIds(s.ownedSkins,SKINS)])];
    const ownedWeapons=[...new Set(['pistol',...validIds(s.ownedWeapons,WEAPONS)])];
    const ownedPerks=validIds(s.ownedPerks,PERKS);
    const weapons=validIds(s.weapons,WEAPONS).filter(id=>ownedWeapons.includes(id)).slice(0,3);
    const keys={...d.settings.keys};
    for(const id of Object.keys(keys))if(typeof settings.keys?.[id]==='string'&&settings.keys[id].length<=16&&settings.keys[id])keys[id]=settings.keys[id].toLowerCase();
    return {
      schemaVersion:SAVE_SCHEMA,
      coins:finiteInt(s.coins,0,0,999999999),unlocked:finiteInt(s.unlocked,1,1,MAX_LEVEL),best:finiteInt(s.best,0,0,MAX_LEVEL),
      xp:finiteInt(s.xp,0,0,999999999),xpLevel:finiteInt(s.xpLevel,1,1,999),skillPoints:finiteInt(s.skillPoints,0,0,99999),
      upgrades:Object.fromEntries(UPGRADES.map(u=>[u.id,finiteInt(s.upgrades?.[u.id],0,0,u.max)])),
      ownedSkins,skin:ownedSkins.includes(s.skin)?s.skin:'soldier',ownedWeapons,
      weapons:weapons.length?weapons:['pistol'],
      ownedPerks,perks:validIds(s.perks,PERKS).filter(id=>ownedPerks.includes(id)).slice(0,2),
      looks:sanitizeLooks(s.looks),career:sanitizeCareer(s.career),
      mastery:sanitizeMastery(s.mastery),medals:sanitizeMedals(s.medals),
      tutorialDone:s.tutorialDone===true,tutorialSkipped:s.tutorialSkipped===true,tutorialRewardClaimed:s.tutorialRewardClaimed===true,
      settings:{master:finiteInt(settings.master,d.settings.master,0,100),music:finiteInt(settings.music,d.settings.music,0,100),sfx:finiteInt(settings.sfx,d.settings.sfx,0,100),
        particles:finiteInt(settings.particles,d.settings.particles,0,100),shake:finiteInt(settings.shake,d.settings.shake,0,100),menuMotion:finiteInt(settings.menuMotion,d.settings.menuMotion,0,1),
        reducedMotion:finiteInt(settings.reducedMotion,d.settings.reducedMotion,0,1),
        highContrast:finiteInt(settings.highContrast,d.settings.highContrast,0,1),
        aimAssist:finiteInt(settings.aimAssist,d.settings.aimAssist,0,1),
        joySize:finiteInt(settings.joySize,d.settings.joySize,75,175),fireSize:finiteInt(settings.fireSize,d.settings.fireSize,75,175),
        joyX:finiteInt(settings.joyX,d.settings.joyX,1,36),joyY:finiteInt(settings.joyY,d.settings.joyY,1,36),
        joyRadius:finiteInt(settings.joyRadius,d.settings.joyRadius,18,35),joyDeadzone:finiteInt(settings.joyDeadzone,d.settings.joyDeadzone,0,40),
        fireX:finiteInt(settings.fireX,d.settings.fireX,1,36),fireY:finiteInt(settings.fireY,d.settings.fireY,1,36),keys}
    };
  }
  function migrateSave(raw){
    if(!isRecord(raw))throw new Error('Der Spielstand ist beschädigt.');
    if(Object.hasOwn(raw,'schemaVersion')&&raw.schemaVersion!==SAVE_SCHEMA){
      throw new Error('Diese Spielstand-Version wird hier nicht unterstützt.');
    }
    return sanitizeSave(raw);
  }
  function adminSave(){
    const s=defaultSave();s.coins=999999999;s.unlocked=MAX_LEVEL;s.best=MAX_LEVEL;s.xpLevel=999;s.skillPoints=99999;
    for(const u of UPGRADES)s.upgrades[u.id]=u.max;
    s.ownedSkins=SKINS.map(x=>x.id);s.ownedWeapons=WEAPONS.map(x=>x.id);s.ownedPerks=PERKS.map(x=>x.id);
    s.weapons=['pistol','rifle','bow'];s.perks=['arrows','orb'];s.tutorialDone=true;s.tutorialRewardClaimed=true;
    return s;
  }
  function sanitizeAdminOptions(raw){
    const s=raw&&typeof raw==='object'?raw:{};
    return {invincible:!!s.invincible,oneHit:!!s.oneHit,enemySpeed:finiteInt(s.enemySpeed,100,50,150),spawnRate:finiteInt(s.spawnRate,100,50,200)};
  }
  function completeTutorial(save,adminMode=false){
    const awarded=!adminMode&&!save.tutorialRewardClaimed?TUTORIAL_REWARD:0;
    save.tutorialDone=true;save.tutorialSkipped=false;save.tutorialRewardClaimed=true;
    save.coins=clamp(save.coins+awarded,0,999999999);
    return awarded;
  }
  const BACKUP_FORMAT='stickman-siege-save';
  function createBackup(save){return {format:BACKUP_FORMAT,version:1,save:sanitizeSave(save)};}
  function readBackup(data){
    if(!isRecord(data)||data.format!==BACKUP_FORMAT||data.version!==1)throw new Error('Das ist keine unterstützte Stickman-Siege-Sicherung.');
    const s=data.save;
    if(!isRecord(s)||!Number.isFinite(s.coins)||!Number.isFinite(s.unlocked)||
      !isRecord(s.upgrades)||!Array.isArray(s.ownedWeapons)||!Array.isArray(s.ownedSkins)||!isRecord(s.settings)){
      throw new Error('Die Sicherungsdatei ist unvollständig oder beschädigt.');
    }
    return migrateSave(s);
  }
  return {SAVE_SCHEMA,migrateSave,weaponMastery,MEDALS,medalProgress,BOSS_PHASE,LEVELS_PER_MAP,MAPS,MAX_LEVEL,ENVIRONMENTS,ENV_TILE,environmentZone,environmentAt,TUTORIAL_REWARD,COMBAT,UPDATE_ID,freshMagazine,reloadProgress,ENDLESS_MAP,ENDLESS,endlessInfo,createEndlessSave,sanitizeEndlessRecord,WAVE_MODIFIERS,waveModifier,COMBO_WINDOW,advanceCombo,RACE,raceWeek,WEEKLY_MUTATORS,STANDARD_RACE,weeklyMutator,raceName,readGhost,rankGhosts,ghostPosition,BACKUP_FORMAT,UPGRADES,WEAPONS,PERKS,SYNERGIES,activeSynergies,synergyShot,SKINS,POWERUPS,BOSS_PATTERNS,LOOK_PARTS,LOOK_ITEMS,SLOT_PRICES,freshSkin,sanitizeSkin,sanitizeLooks,unlockLook,joystickVector,QUESTS,SIEGE_PASS,sanitizeCareer,questProgress,questClaims,claimQuest,claimPass,clamp,normalize,levelInfo,xpRequired,upgradeCost,pointCost,weaponInterval,waveSize,defaultSave,sanitizeSave,adminSave,sanitizeAdminOptions,completeTutorial,createBackup,readBackup};
});
