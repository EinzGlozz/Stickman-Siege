const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {currentRelease,stampVersion,syncWeb,VERSION_STAMPS} = require('../tools/sync-web.js');

const root = path.resolve(__dirname,'..');
const manifest = JSON.parse(fs.readFileSync(path.join(root,'release-manifest.json'),'utf8'));

test('the newest manifest entry is the app version',()=>{
  const release=currentRelease({versions:[{version:3,asset:'a.zip'},{version:12,asset:'c.zip'},{version:9,asset:'b.zip'}]});
  assert.deepEqual(release,{version:12,asset:'c.zip'});
  assert.throws(()=>currentRelease({versions:[]}),/release-manifest/);
});

test('stamping rewrites every versioned spot and reports patterns that no longer match',()=>{
  const release={version:31,asset:'downloads/Stickman-Siege-PC-v31.zip'};
  const sw=stampVersion("const CACHE=CACHE_PREFIX+'v27';\nconst FILES=['./style.css?v=27','./core.js?v=27','./game.js?v=27'];",
    VERSION_STAMPS.filter(rule=>rule.file==='dist/sw.js'),release);
  assert.equal(sw.text,"const CACHE=CACHE_PREFIX+'v31';\nconst FILES=['./style.css?v=31','./core.js?v=31','./game.js?v=31'];");
  assert.deepEqual(sw.missing,[]);
  const readme=stampVersion('# Stickman Siege · Version 27\n[ZIP](downloads/Stickman-Siege-PC-v27.zip)',
    VERSION_STAMPS.filter(rule=>rule.file==='README.md'),release);
  assert.equal(readme.text,'# Stickman Siege · Version 31\n[ZIP](downloads/Stickman-Siege-PC-v31.zip)');
  const broken=stampVersion("const UPDATE='v27';",VERSION_STAMPS.filter(rule=>rule.file==='dist/core.js'),release);
  assert.equal(broken.missing.length,1);
});

test('the repository is stamped with the current version and the root mirror is up to date',()=>{
  const result=syncWeb(root,{check:true});
  assert.deepEqual(result.problems,[]);
  const {version}=currentRelease(manifest);
  assert.match(fs.readFileSync(path.join(root,'dist/core.js'),'utf8'),new RegExp(`UPDATE_ID='v${version}'`));
});

test('adding a release to the manifest updates dist, the root mirror and the README in one run',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'siege-version-'));
  try{
    for(const entry of ['dist','release-notes','README.md','release-manifest.json'])
      fs.cpSync(path.join(root,entry),path.join(dir,entry),{recursive:true});
    const {version}=currentRelease(manifest),next=version+1,asset=`downloads/Stickman-Siege-PC-v${next}.zip`;
    const bumped={...manifest,versions:[...manifest.versions,{version:next,asset}]};
    fs.writeFileSync(path.join(dir,'release-manifest.json'),JSON.stringify(bumped,null,2));

    const incomplete=syncWeb(dir,{check:true});
    assert.ok(incomplete.problems.some(problem=>problem.includes('dist/sw.js')));
    assert.ok(incomplete.problems.some(problem=>problem.includes(`release-notes/v${next}.md`)));
    assert.ok(incomplete.problems.some(problem=>problem.includes(`v${next}`)&&problem.includes('Patch Notes')));

    const written=syncWeb(dir);
    assert.ok(written.changed.includes('dist/sw.js'));
    for(const file of ['dist/sw.js','sw.js']){
      const sw=fs.readFileSync(path.join(dir,file),'utf8');
      assert.match(sw,new RegExp(`CACHE_PREFIX\\+'v${next}'`));
      assert.doesNotMatch(sw,new RegExp(`\\?v=${version}\\b`));
    }
    for(const file of ['dist/index.html','index.html'])
      assert.equal(fs.readFileSync(path.join(dir,file),'utf8').match(new RegExp(`\\?v=${next}"`,'g')).length,3);
    assert.match(fs.readFileSync(path.join(dir,'core.js'),'utf8'),new RegExp(`UPDATE_ID='v${next}'`));
    const readme=fs.readFileSync(path.join(dir,'README.md'),'utf8');
    assert.match(readme,new RegExp(`^# Stickman Siege · Version ${next}$`,'m'));
    assert.ok(readme.includes(`](${asset})`));

    fs.mkdirSync(path.join(dir,'downloads'),{recursive:true});
    fs.writeFileSync(path.join(dir,asset),'zip');
    fs.writeFileSync(path.join(dir,`release-notes/v${next}.md`),'## Neu');
    const html=path.join(dir,'dist/index.html');
    fs.writeFileSync(html,fs.readFileSync(html,'utf8').replace('<ul class="updates-list" data-patch="',
      `<ul class="updates-list" data-patch="v${next} · Test" data-date="01.01.2027"></ul>\n      <ul class="updates-list hidden" data-patch="`));
    syncWeb(dir);
    assert.deepEqual(syncWeb(dir,{check:true}).problems,[]);
  }finally{
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
