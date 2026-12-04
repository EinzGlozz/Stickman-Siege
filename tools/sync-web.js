// Trägt die aktuelle Version überall ein und spiegelt dist/ ins Hauptverzeichnis (GitHub Pages).
// Die Version ist der höchste Eintrag in release-manifest.json; nur dort wird sie geändert.
//   node tools/sync-web.js           Version eintragen und spiegeln
//   node tools/sync-web.js --check   nur prüfen, nichts schreiben (Exit-Code 1 bei Abweichung)
const fs = require('node:fs');
const path = require('node:path');

// Jede Regel: (Präfix)ALTER-WERT(Suffix). Der Wert kommt aus dem aktuellen Release.
const version = release => String(release.version);
const VERSION_STAMPS = [
  {file:'dist/sw.js', label:'Cache-Name', pattern:/(CACHE_PREFIX\+'v)\d+(')/g, value:version},
  {file:'dist/sw.js', label:'Asset-Versionen', pattern:/(\.(?:css|js)\?v=)\d+()/g, value:version},
  {file:'dist/index.html', label:'Asset-Versionen', pattern:/(\.(?:css|js)\?v=)\d+()/g, value:version},
  {file:'dist/core.js', label:'UPDATE_ID', pattern:/(const UPDATE_ID='v)\d+(')/g, value:version},
  {file:'README.md', label:'Titel', pattern:/^(# Stickman Siege · Version )\d+()$/gm, value:version},
  {file:'README.md', label:'ZIP-Link', pattern:/(\]\()downloads\/Stickman-Siege-[\w-]+?-v\d+\.zip(\))/g, value:release => release.asset}
];

function currentRelease(manifest){
  const versions = manifest?.versions || [];
  if(!versions.length) throw new Error('release-manifest.json enthält keine Versionen');
  const {version, asset} = versions.reduce((newest, entry) => entry.version > newest.version ? entry : newest);
  return {version, asset};
}

function stampVersion(text, rules, release){
  const missing = [];
  for(const rule of rules){
    let found = 0;
    text = text.replace(rule.pattern, (match, prefix, suffix) => { found++; return prefix + rule.value(release) + suffix; });
    if(!found) missing.push(`${rule.file}: ${rule.label} nicht gefunden`);
  }
  return {text, missing};
}

function listFiles(dir){
  if(!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, {recursive:true, withFileTypes:true})
    .filter(entry => entry.isFile())
    .map(entry => path.relative(dir, path.join(entry.parentPath || entry.path, entry.name)));
}

function syncWeb(root, {check = false} = {}){
  const problems = [], changed = [], broken = [];
  const release = currentRelease(JSON.parse(fs.readFileSync(path.join(root, 'release-manifest.json'), 'utf8')));
  const tag = `v${release.version}`;

  // 1. Version eintragen.
  for(const file of [...new Set(VERSION_STAMPS.map(rule => rule.file))]){
    const target = path.join(root, file), original = fs.readFileSync(target, 'utf8');
    const {text, missing} = stampVersion(original, VERSION_STAMPS.filter(rule => rule.file === file), release);
    problems.push(...missing);broken.push(...missing);
    if(text === original) continue;
    changed.push(file);
    if(check) problems.push(`${file}: Version ist nicht ${tag}`);
    else fs.writeFileSync(target, text);
  }

  // 2. Vollständigkeit des Releases.
  const html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
  const newestPatch = html.match(/data-patch="([^"]*)"/)?.[1] || '';
  if(!newestPatch.startsWith(`${tag} `)) problems.push(`dist/index.html: Patch Notes für ${tag} fehlen (oberster Eintrag: "${newestPatch}")`);
  if(!fs.existsSync(path.join(root, 'release-notes', `${tag}.md`))) problems.push(`release-notes/${tag}.md fehlt`);
  if(!fs.existsSync(path.join(root, release.asset))) problems.push(`${release.asset} fehlt (ZIP aus dist/ bauen)`);

  // 3. dist/ ins Hauptverzeichnis spiegeln.
  const dist = path.join(root, 'dist'), publicFiles = listFiles(dist);
  for(const file of publicFiles){
    const source = path.join(dist, file), destination = path.join(root, file);
    if(fs.existsSync(destination) && fs.readFileSync(source).equals(fs.readFileSync(destination))) continue;
    changed.push(file);
    if(check){ problems.push(`Veraltet: ${file}`); continue; }
    fs.mkdirSync(path.dirname(destination), {recursive:true});
    fs.copyFileSync(source, destination);
  }
  for(const file of listFiles(path.join(root, 'assets')).map(file => path.join('assets', file))){
    if(publicFiles.includes(file)) continue;
    if(check) problems.push(`Übrig geblieben: ${file}`);
    else fs.unlinkSync(path.join(root, file));
  }
  return {release, problems, changed, broken};
}

module.exports = {VERSION_STAMPS, currentRelease, stampVersion, syncWeb};

if(require.main === module){
  const check = process.argv.includes('--check');
  const {release, problems, changed, broken} = syncWeb(path.resolve(__dirname, '..'), {check});
  for(const problem of problems) console.error(problem);
  if(!check && changed.length) console.log(`Version v${release.version} · aktualisiert: ${changed.join(', ')}`);
  // Beim Schreiben sind fehlende Release-Dateien nur ein Hinweis; --check bricht bei jeder Abweichung ab.
  if(broken.length || check && problems.length) process.exitCode = 1;
}
