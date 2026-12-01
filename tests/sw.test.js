const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('v27 caches versioned assets, preserves other apps and serves offline navigation',async()=>{
  const handlers=new Map(),deleted=[],precache=[];
  const cache={
    addAll(files){precache.push(...files);},
    match(key){return key==='./index.html'?new Response('Spielseite'):undefined;}
  };
  const startup={
    self:{location:{origin:'https://s.test'},skipWaiting:()=>{},clients:{claim:()=>{}},
      addEventListener:(name,handler)=>handlers.set(name,handler)},
    Response,URL,fetch:async()=>{throw new Error('offline');},
    caches:{open:async()=>cache,keys:async()=>['another-project','stickman-siege-v26','stickman-siege-v27'],
      delete:async key=>deleted.push(key)}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/sw.js'),'utf8'),startup);
  const lifecycle=name=>new Promise(resolve=>handlers.get(name)({waitUntil:resolve}));
  await lifecycle('install');
  await lifecycle('activate');
  for(const entry of ['./core.js?v=27','./game.js?v=27','./style.css?v=27'])assert.ok(precache.includes(entry));
  assert.deepEqual(deleted,['stickman-siege-v26']);
  const request=(pathname,mode)=>new Promise(resolve=>handlers.get('fetch')({
    request:{url:`https://s.test/${pathname}`,mode,method:'GET'},respondWith:resolve
  }));
  assert.equal(await (await request('training','navigate')).text(),'Spielseite');
  assert.equal((await request('missing.js','same-origin')).type,'error');
});
