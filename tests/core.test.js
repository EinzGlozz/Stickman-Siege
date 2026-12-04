const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../dist/core.js');

test('weekly quests reward coins and one pass point once, then reset independently of the pass',()=>{
  const week='2026-11-30',nextWeek='2026-12-07',save=C.defaultSave();
  save.career=C.sanitizeCareer(null,week);
  save.career.weekly.kills=39;save.career.totals.kills=39;
  assert.equal(C.claimQuest(save,'weekly','patrol',0,week),null);
  save.career.weekly.kills=40;
  const earned=C.claimQuest(save,'weekly','patrol',0,week);
  assert.equal(earned.coins,80);assert.equal(earned.career.points,1);
  assert.equal(C.claimQuest(earned,'weekly','patrol',0,week),null);
  assert.equal(save.coins,0);
  const monday=C.sanitizeCareer(earned.career,nextWeek);
  assert.equal(monday.weekly.kills,0);assert.equal(monday.totals.kills,39);
  assert.deepEqual(monday.claimedWeekly,[]);assert.equal(monday.points,1);
  assert.equal(C.claimQuest(earned,'weekly','nightwatch',1,week),null);
  assert.ok(C.claimQuest(earned,'weekly','nightwatch',2,week));
});

test('pass rewards are free, claimable once, and exclusive looks survive backup',()=>{
  const save=C.defaultSave();
  assert.ok(!save.looks.owned.effect.includes('afterglow'));
  assert.equal(C.unlockLook(save,'effect','afterglow'),null);
  assert.equal(C.claimPass(save,'vanguard'),null);
  save.career.points=7;
  const reward=C.claimPass(save,'vanguard');
  const result=C.claimPass(reward,'warden');
  assert.equal(C.claimPass(result,'vanguard'),null);
  assert.equal(result.coins,0);
  assert.deepEqual(result.upgrades,save.upgrades);
  const restored=C.readBackup(JSON.parse(JSON.stringify(C.createBackup(result))));
  assert.ok(restored.looks.owned.effect.includes('afterglow'));
  assert.ok(restored.looks.owned.background.includes('aurora'));
  assert.equal(restored.career.points,7);
});

test('custom skins and visual unlocks survive save and backup round trips without changing legacy equipment',()=>{
  const legacy=C.defaultSave();
  delete legacy.looks;
  legacy.coins=930;legacy.skin='bat';legacy.ownedSkins.push('bat','thor');legacy.unlocked=42;
  const migrated=C.sanitizeSave(legacy);
  assert.equal(migrated.skin,'bat');
  assert.deepEqual(migrated.ownedSkins,legacy.ownedSkins);
  assert.equal(migrated.looks.slots.length,3);
  const unlocked=C.unlockLook(migrated,'pattern','dots');
  unlocked.looks.slots[2]={head:'#ABCDEF',body:'#032433',arms:'#bc7c68',legs:'#bed343',pattern:'dots'};
  unlocked.looks.activeSlot=2;
  const reloaded=C.sanitizeSave(JSON.parse(JSON.stringify(unlocked)));
  assert.deepEqual(C.readBackup(JSON.parse(JSON.stringify(C.createBackup(unlocked)))),reloaded);
  assert.deepEqual(reloaded.looks.slots[2],{...unlocked.looks.slots[2],head:'#abcdef'});
  assert.equal(reloaded.looks.activeSlot,2);
  assert.equal(reloaded.skin,'bat');
  assert.equal(reloaded.unlocked,42);
  const malformed=C.sanitizeLooks({slots:[{head:'not-a-color',pattern:'dots'}],activeSlot:5,background:'midnight'});
  assert.deepEqual(malformed.slots[0],C.freshSkin());
  assert.equal(malformed.activeSlot,null);
  assert.equal(malformed.background,'map');
});

test('visual purchases deduct the listed price once and cannot spend locked or missing coins',()=>{
  const save=C.defaultSave();save.coins=1000;
  const theme=C.unlockLook(save,'background','midnight');
  assert.equal(save.coins,1000);
  assert.equal(theme.coins,820);
  assert.equal(C.unlockLook(theme,'background','midnight'),null);
  assert.equal(C.unlockLook(theme,'effect','missing'),null);
  const effect=C.unlockLook(theme,'effect','sparks');
  assert.equal(effect.coins,640);
  effect.looks.background='midnight';effect.looks.effect='sparks';
  const expanded=C.unlockLook(effect,'slot',3);
  assert.equal(expanded.coins,390);
  assert.equal(expanded.looks.slots.length,4);
  assert.equal(C.unlockLook(expanded,'slot',4),null);
  assert.equal(C.unlockLook(expanded,'slot',3),null);
  const loaded=C.sanitizeSave(JSON.parse(JSON.stringify(expanded)));
  assert.equal(loaded.looks.background,'midnight');assert.equal(loaded.looks.effect,'sparks');
  assert.deepEqual(loaded.upgrades,save.upgrades);
});

test('joystick uses a radial deadzone, preserves partial speed, and caps diagonals',()=>{
  assert.equal(C.joystickVector(3,0,40,.2).x,0);
  assert.deepEqual(C.joystickVector(24,0,40,.2),{x:.5,y:0,offsetX:24,offsetY:0});
  const diagonal=C.joystickVector(120,-120,40,.2);
  assert.ok(Math.abs(Math.hypot(diagonal.x,diagonal.y)-1)<1e-9);
  assert.ok(Math.abs(Math.hypot(diagonal.offsetX,diagonal.offsetY)-40)<1e-9);
  assert.equal(C.joystickVector(Infinity,0,40,.2).x,0);
});

test('weekly races change on Monday UTC and rank wave first, then time',()=>{
  assert.equal(C.raceWeek(Date.parse('2026-12-06T23:59:59Z')),'2026-11-30');
  assert.equal(C.raceWeek(Date.parse('2026-12-07T00:00:00Z')),'2026-12-07');
  const many=Array.from({length:12},(_,i)=>({id:`ghost-${i}`,wave:4,ticks:100-i}));
  const high={id:'high-wave',wave:5,ticks:500};
  const result=C.rankGhosts([...many,high,{...high,ticks:600}]);
  assert.equal(result.length,10);
  assert.deepEqual(result.slice(0,3),[high,many[11],many[10]]);
});

test('imported ghosts validate their week, trajectory and checkpoint times',()=>{
  const week='2026-11-30';
  const ghost={format:C.RACE.format,version:1,id:'ghost-test-123',week,name:'Test',wave:2,ticks:100,splits:[50,100],path:[1100,1100,1200,1100]};
  const valid=C.readGhost(ghost,week);
  assert.deepEqual(C.ghostPosition(valid.path,.25),{x:1150,y:1100});
  assert.equal(C.ghostPosition(valid.path,1),null);
  assert.throws(()=>C.readGhost(ghost,'2026-12-07'),/anderen Woche/);
  for(const patch of [{path:[1100,2201]},{path:[1100]},{path:Array(100).fill(1200)},{ticks:-1},{splits:[100,50]},{splits:[50,99]}]){
    assert.throws(()=>C.readGhost({...ghost,...patch},week),/Ungültige Geisterdatei/);
  }
});

test('six maps contain thirty levels each and finish with a boss', () => {
  assert.equal(C.MAX_LEVEL, 180);
  assert.equal(new Set(C.MAPS.map(m => m.id)).size, 6);
  for (let index = 0; index < C.MAPS.length; index++) {
    const first = C.levelInfo(index * 30 + 1);
    const last = C.levelInfo(index * 30 + 30);
    assert.equal(first.map.id, C.MAPS[index].id);
    assert.equal(first.local, 1);
    assert.equal(first.boss, false);
    assert.equal(last.local, 30);
    assert.equal(last.boss, true);
  }
  assert.equal(C.levelInfo(31).map.id, 'desert');
  assert.equal(C.levelInfo(181).global, 180);
});

test('every map boss has a distinct normal and super attack with fair warning', () => {
  const normals = new Set();
  const supers = new Set();
  for (const map of C.MAPS) {
    const attack = C.BOSS_PATTERNS[map.id];
    assert.ok(attack);
    assert.ok(attack.normalWarn >= 0.6);
    assert.ok(attack.superWarn >= 0.9);
    assert.ok(attack.normal !== attack.super);
    normals.add(attack.normal);
    supers.add(attack.super);
  }
  assert.equal(normals.size, C.MAPS.length);
  assert.equal(supers.size, C.MAPS.length);
});

test('waves grow harder and a map boss finishes its third wave', () => {
  const early = C.levelInfo(1);
  const late = C.levelInfo(29);
  assert.ok(C.waveSize(early, 1) < C.waveSize(early, 2));
  assert.ok(C.waveSize(early, 1) >= 10);
  assert.ok(C.waveSize(early, 2) < C.waveSize(early, 3));
  assert.ok(C.waveSize(late, 1) > C.waveSize(early, 1));
  assert.equal(C.waveSize(C.levelInfo(30), 3), 1);
  assert.equal(C.waveSize(C.levelInfo(60), 3), 1);
});

test('movement is equally fast on both axes and diagonal movement is normalized', () => {
  const speed = 225;
  const x = C.normalize(1, 0);
  const y = C.normalize(0, 1);
  const diagonal = C.normalize(1, 1);
  assert.equal(x.x * speed, y.y * speed);
  assert.equal(x.y, 0);
  assert.equal(y.x, 0);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) * speed - speed) < 1e-10);
});

test('upgrades become more expensive and XP requirements increase', () => {
  for (const upgrade of C.UPGRADES) {
    assert.ok(C.upgradeCost(upgrade, 1) > C.upgradeCost(upgrade, 0));
    assert.ok(upgrade.max > 0);
  }
  assert.ok(C.xpRequired(3) > C.xpRequired(2));
  assert.ok(C.pointCost(3) > C.pointCost(1));
});

test('normal shots are slower and rapid fire stays a bounded weapon-specific bonus', () => {
  assert.equal(C.weaponInterval(C.WEAPONS.find(w => w.id === 'pistol'), 0, false), 0.645);
  for (const weapon of C.WEAPONS) {
    const normal = C.weaponInterval(weapon, 0, false);
    const rapid = C.weaponInterval(weapon, 0, true);
    assert.ok(normal > weapon.rate);
    assert.ok(rapid >= normal * 0.75);
    assert.ok(rapid >= 0.20);
    assert.ok(rapid < normal);
    assert.ok(C.weaponInterval(weapon, 5, false) <= normal);
    for(let level=0;level<=8;level++){
      const n=C.weaponInterval(weapon,level,false),r=C.weaponInterval(weapon,level,true);
      assert.ok(n>=0.24);assert.ok(r>=0.20);assert.ok(r>=n*0.75&&r<=n);
    }
  }
  assert.equal(C.COMBAT.magazineSize,5);assert.equal(C.COMBAT.reloadSeconds,1.8);
});

test('saved data is bounded and cannot equip unowned items', () => {
  const save = C.sanitizeSave({
    coins: -500, unlocked: 9999, xp: Number.POSITIVE_INFINITY,
    upgrades: { damage: 999 }, skin: 'thor',
    ownedSkins: ['spider', 'invalid'], ownedWeapons: ['bow'],
    weapons: ['bow', 'rifle', 'invalid'], ownedPerks: ['arrows'], perks: ['bricks'],
    settings: { master: 999, joyX: -5, keys: { fire: 'f' } }
  });
  assert.equal(save.coins, 0);
  assert.equal(save.unlocked, 180);
  assert.equal(save.xp, 0);
  assert.equal(save.upgrades.damage, C.UPGRADES.find(u => u.id === 'damage').max);
  assert.equal(save.skin, 'soldier');
  assert.deepEqual(save.weapons, ['bow']);
  assert.deepEqual(save.perks, []);
  assert.equal(save.settings.master, 100);
  assert.equal(save.settings.joyX, 1);
  assert.equal(save.settings.keys.fire, 'f');
});

test('backup roundtrip preserves purchased equipment and the tutorial reward flag', () => {
  const save=C.defaultSave();
  save.coins=731;save.unlocked=34;save.ownedSkins.push('spider');save.skin='spider';
  save.ownedWeapons.push('bow');save.weapons=['pistol','bow'];save.tutorialRewardClaimed=true;
  const restored=C.readBackup(JSON.parse(JSON.stringify(C.createBackup(save))));
  assert.equal(restored.coins,731);
  assert.equal(restored.unlocked,34);
  assert.equal(restored.skin,'spider');
  assert.deepEqual(restored.weapons,['pistol','bow']);
  assert.equal(restored.tutorialRewardClaimed,true);
});

test('backup import rejects unrelated or incomplete files and sanitizes values', () => {
  assert.throws(()=>C.readBackup({format:'other',version:1,save:C.defaultSave()}));
  assert.throws(()=>C.readBackup({format:C.BACKUP_FORMAT,version:2,save:C.defaultSave()}));
  assert.throws(()=>C.readBackup({format:C.BACKUP_FORMAT,version:1,save:{coins:10}}));
  const backup=C.createBackup(C.defaultSave());
  backup.save.coins=-100;
  backup.save.unlocked=9999;
  assert.equal(C.readBackup(backup).coins,0);
  assert.equal(C.readBackup(backup).unlocked,C.MAX_LEVEL);
});

test('legacy saves migrate to a versioned profile without changing purchases or settings',()=>{
  const legacy=C.defaultSave();
  delete legacy.schemaVersion;
  legacy.coins=64;legacy.unlocked=34;legacy.settings.music=15;
  legacy.ownedWeapons.push('bow');legacy.weapons=['bow'];
  const migrated=C.migrateSave(legacy);
  assert.equal(migrated.schemaVersion,C.SAVE_SCHEMA);
  assert.deepEqual(migrated,{...legacy,schemaVersion:C.SAVE_SCHEMA});
  assert.deepEqual(C.readBackup({format:C.BACKUP_FORMAT,version:1,save:legacy}),migrated);
  assert.throws(()=>C.migrateSave({...legacy,schemaVersion:99}),/Version/);
  assert.throws(()=>C.readBackup({format:C.BACKUP_FORMAT,version:1,save:{...legacy,settings:[]}}),/beschädigt/);
  assert.equal(C.migrateSave({...legacy,coins:{toString:4},tutorialDone:'false'}).coins,0);
  assert.equal(C.migrateSave({...legacy,tutorialDone:'false'}).tutorialDone,false);
});

test('ghost validation distinguishes inconsistent times, invalid coordinates and missing fields',()=>{
  const week='2026-11-30';
  const ghost={format:C.RACE.format,version:1,id:'safe-ghost-001',week,name:'Gast',wave:1,ticks:7,splits:[7],path:[1100,1100]};
  assert.throws(()=>C.readGhost({...ghost,name:null},week),/Laufdaten/);
  assert.throws(()=>C.readGhost({...ghost,week:'2026-12-01'},week),/Laufdaten/);
  assert.throws(()=>C.readGhost({...ghost,ticks:6},week),/Zwischenzeiten/);
  assert.throws(()=>C.readGhost({...ghost,path:[1100,null]},week),/Bewegungsspur/);
  assert.throws(()=>C.readGhost({...ghost,wave:251,ticks:251,splits:Array.from({length:250},(_,i)=>i+2)},week),/Zwischenzeiten/);
});

test('all six synergies require both slots and expose only their own projectile effects',()=>{
  assert.equal(C.SYNERGIES.length,6);
  assert.deepEqual(C.activeSynergies(C.defaultSave()),[]);
  for(const rule of C.SYNERGIES){
    const equipped={weapons:[rule.weapon],perks:[rule.perk]};
    assert.deepEqual(C.activeSynergies(equipped),[rule]);
    assert.deepEqual(C.activeSynergies({...equipped,weapons:[]}),[]);
    assert.deepEqual(C.activeSynergies({...equipped,perks:[]}),[]);
    assert.deepEqual(C.synergyShot(equipped,rule.weapon),rule.shot);
    assert.deepEqual(C.synergyShot(equipped,rule.perk,true),rule.auto?rule.shot:undefined);
  }
});

test('weekly mutators rotate on Monday UTC and replays cannot switch their board',()=>{
  const mutator=utc=>C.weeklyMutator(C.raceWeek(Date.parse(utc)));
  const before=mutator('2026-12-06T23:59:59Z'),after=mutator('2026-12-07T00:00:00Z');
  assert.equal(before.id,'glass');assert.equal(before.maxHp,65);assert.equal(before.weaponDamage,1.25);
  assert.equal(after.id,'adrenaline');assert.equal(after.move,1.15);assert.equal(after.damageTaken,1.15);
  assert.equal(mutator('2026-12-14T00:00:00Z').startPerk,'arrows');
  assert.equal(mutator('2026-12-21T00:00:00Z').id,before.id);
  const ghost={format:C.RACE.format,version:C.RACE.version,id:'separate-boards',week:'2026-11-30',
    mutator:before.id,name:'Gast',wave:1,ticks:10,splits:[10],path:[1100,1100]};
  assert.equal(C.readGhost(ghost,ghost.week).mutator,'glass');
  assert.equal(C.readGhost({...ghost,version:1},ghost.week).mutator,'standard');
  assert.throws(()=>C.readGhost({...ghost,mutator:after.id},ghost.week),/Wochenmutator/);
  assert.throws(()=>C.readGhost({...ghost,mutator:undefined},ghost.week),/Wochenmutator/);
});

test('environment rewards follow cover and marked tiles for the six campaigns only',()=>{
  assert.deepEqual(Object.keys(C.ENVIRONMENTS),C.MAPS.map(map=>map.id));
  assert.equal(C.environmentAt('grass',0,0,false),null);
  assert.equal(C.environmentAt('grass',0,0,true).move,1.08);
  assert.equal(C.environmentAt('desert',0,0,true),null);
  assert.equal(C.environmentAt('desert',0,0,false).shotSpeed,1.1);
  assert.equal(C.environmentAt('grave',0,0,false).enemyRange,466);
  assert.equal(C.environmentAt('volcano',0,0,true).damage,1.12);
  assert.equal(C.environmentAt('frost',C.ENV_TILE*2,0,false).move,1.1);
  assert.equal(C.environmentAt('neon',C.ENV_TILE*4,0,false).magnet,30);
  assert.equal(C.environmentAt('frost',0,0,false),null);
  assert.equal(C.environmentAt('garden',0,0,false),null);
});

test('reload progress is bounded and new accessibility options keep older controls intact',()=>{
  assert.equal(C.reloadProgress(1.8),0);
  assert.equal(C.reloadProgress(.9),.5);
  assert.equal(C.reloadProgress(0),1);
  const defaults=C.migrateSave({settings:{music:20}});
  assert.equal(defaults.settings.aimAssist,1);
  assert.equal(defaults.settings.highContrast,0);
  assert.equal(defaults.settings.music,20);
  const restored=C.readBackup(C.createBackup({...defaults,settings:{...defaults.settings,aimAssist:0,highContrast:1}}));
  assert.equal(restored.settings.aimAssist,0);
  assert.equal(restored.settings.highContrast,1);
});

test('mastery on each weapon is independent, capped at five levels and preserved in backups',()=>{
  const legacy=C.defaultSave();delete legacy.mastery;delete legacy.medals;
  const save=C.migrateSave(legacy);
  assert.deepEqual(C.weaponMastery(save.mastery.pistol),{points:0,level:1,bonus:0,next:400});
  save.mastery.pistol={damage:360,kills:1};
  save.mastery.bow={damage:500000,kills:50};
  const restored=C.readBackup(C.createBackup(save));
  assert.equal(C.weaponMastery(restored.mastery.pistol).level,2);
  assert.equal(C.weaponMastery(restored.mastery.bow).bonus,8);
  assert.equal(C.weaponMastery(restored.mastery.bow).next,null);
  assert.equal(C.weaponMastery(restored.mastery.shotgun).level,1);
});

test('medals derive boss, combo and night garden milestones without bonuses',()=>{
  const profile=C.migrateSave({best:60,medals:{combo:10,waves:6}});
  const progress=C.medalProgress(profile,{wave:3,bestCombo:25});
  assert.deepEqual(progress,{bosses:2,combo:25,waves:6});
  assert.equal(C.MEDALS.filter(m=>progress[m.stat]>=m.target).length,4);
  assert.deepEqual(profile.medals,{combo:10,waves:6});
});

test('admin test profile has all maps, equipment and resources', () => {
  const admin = C.adminSave();
  assert.equal(admin.unlocked, C.MAX_LEVEL);
  assert.equal(admin.ownedSkins.length, C.SKINS.length);
  assert.equal(admin.ownedWeapons.length, C.WEAPONS.length);
  assert.equal(admin.ownedPerks.length, C.PERKS.length);
  assert.ok(admin.coins > 1_000_000);
  assert.ok(admin.skillPoints > 1_000);
});

test('admin controls stay bounded and separate from player backups', () => {
  assert.deepEqual(C.sanitizeAdminOptions({}),{invincible:false,oneHit:false,enemySpeed:100,spawnRate:100});
  assert.deepEqual(C.sanitizeAdminOptions({invincible:true,oneHit:true,enemySpeed:900,spawnRate:-5}),{invincible:true,oneHit:true,enemySpeed:150,spawnRate:50});
  const backup=C.createBackup(C.defaultSave());
  assert.equal(Object.hasOwn(backup.save,'adminOptions'),false);
});

test('interactive tutorial awards coins only after completion and only once', () => {
  const save = C.defaultSave();
  assert.equal(save.coins, 0);
  save.tutorialSkipped = true;
  assert.equal(C.completeTutorial(save), C.TUTORIAL_REWARD);
  assert.equal(save.coins, 300);
  assert.equal(save.tutorialDone, true);
  assert.equal(save.tutorialSkipped, false);
  assert.equal(C.completeTutorial(save), 0);
  assert.equal(save.coins, 300);
  const restored = C.sanitizeSave(JSON.parse(JSON.stringify(save)));
  assert.equal(C.completeTutorial(restored), 0);
  assert.equal(restored.coins, 300);
  const oldSave = C.sanitizeSave({tutorialDone:true,coins:10});
  assert.equal(C.completeTutorial(oldSave), 300);
  assert.equal(oldSave.coins, 310);
  const admin = C.adminSave();
  const coins = admin.coins;
  assert.equal(C.completeTutorial(admin,true), 0);
  assert.equal(admin.coins, coins);
});

test('graphics options load safely from older saves and stay within bounds', () => {
  const old = C.sanitizeSave({settings:{music:42}});
  assert.equal(old.settings.music,42);
  assert.equal(old.settings.particles,75);
  assert.equal(old.settings.shake,65);
  assert.equal(old.settings.menuMotion,1);
  const custom = C.sanitizeSave({settings:{particles:130,shake:-20,menuMotion:0}});
  assert.equal(custom.settings.particles,100);
  assert.equal(custom.settings.shake,0);
  assert.equal(custom.settings.menuMotion,0);
});

test('hero skins use original names while keeping the saved skin ids', () => {
  assert.deepEqual(C.SKINS.map(skin=>skin.id),['soldier','spider','bat','wolverine','hulk','iron','thor','ninja']);
  const licensed=/spider|bat ?man|batarang|wolverine|hulk|iron ?man|repulsor|\bthor\b|marvel|\bdc\b/i;
  for(const skin of C.SKINS){
    assert.doesNotMatch(skin.name,licensed,`${skin.id}: ${skin.name}`);
    assert.doesNotMatch(skin.attack,licensed,`${skin.id}: ${skin.attack}`);
  }
  assert.equal(new Set(C.SKINS.map(skin=>skin.name)).size,C.SKINS.length);
});
