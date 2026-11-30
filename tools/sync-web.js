const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const check = process.argv.includes('--check');
const publicFiles = fs.readdirSync(dist, {recursive:true, withFileTypes:true})
  .filter(entry => entry.isFile())
  .map(entry => path.relative(dist, path.join(entry.parentPath || entry.path, entry.name)));
const staleAssets = fs.existsSync(path.join(root,'assets'))
  ? fs.readdirSync(path.join(root,'assets'), {recursive:true, withFileTypes:true})
    .filter(entry => entry.isFile())
    .map(entry => path.relative(root,path.join(entry.parentPath || entry.path,entry.name)))
    .filter(file => !publicFiles.includes(file))
  : [];

for(const file of publicFiles){
  const source=path.join(dist,file), destination=path.join(root,file);
  if(fs.existsSync(destination)&&fs.readFileSync(source).equals(fs.readFileSync(destination)))continue;
  if(check){console.error(`Veraltet: ${file}`);process.exitCode=1;continue;}
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  fs.copyFileSync(source,destination);
}
for(const file of staleAssets){
  if(check){console.error(`Übrig geblieben: ${file}`);process.exitCode=1;}
  else fs.unlinkSync(path.join(root,file));
}
