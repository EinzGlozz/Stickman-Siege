const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {currentRelease} = require('../tools/sync-web.js');
const {version} = currentRelease(require('../release-manifest.json'));

test(`v${version} caches versioned assets, preserves other apps and serves offline navigation`,async()=>{
  const handlers=new Map(),deleted=[],precache=[];
  const cache={
    addAll(files){precache.push(...files);},
    match(key){return key==='./index.html'?new Response('Spielseite'):undefined;}
  };
  const startup={
    self:{location:{origin:'https://s.test'},skipWaiting:()=>{},clients:{claim:()=>{}},
      addEventListener:(name,handler)=>handlers.set(name,handler)},
    Response,URL,fetch:async()=>{throw new Error('offline');},
    caches:{open:async()=>cache,keys:async()=>['another-project',`stickman-siege-v${version-1}`,`stickman-siege-v${version}`],
      delete:async key=>deleted.push(key)}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/sw.js'),'utf8'),startup);
  const lifecycle=name=>new Promise(resolve=>handlers.get(name)({waitUntil:resolve}));
  await lifecycle('install');
  await lifecycle('activate');
  for(const entry of ['core.js','game.js','style.css'].map(file=>`./${file}?v=${version}`))assert.ok(precache.includes(entry));
  assert.deepEqual(deleted,[`stickman-siege-v${version-1}`]);
  const request=(pathname,mode)=>new Promise(resolve=>handlers.get('fetch')({
    request:{url:`https://s.test/${pathname}`,mode,method:'GET'},respondWith:resolve
  }));
  assert.equal(await (await request('training','navigate')).text(),'Spielseite');
  assert.equal((await request('missing.js','same-origin')).type,'error');
});
