import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'guangzhou-zhongkao');
const target = path.join(root, 'dist', 'zhongkao');
import {copyPublicSimulator} from './zhongkao/public-simulator.mjs';

const sourceStat = await fs.stat(source).catch(() => null);
if (!sourceStat?.isDirectory()) {
  throw new Error(`Missing Guangzhou Zhongkao source directory: ${source}`);
}

const previous=await fs.lstat(target).catch(e=>{if(e.code!=='ENOENT')throw e;});
if(previous && (previous.isSymbolicLink() || !previous.isDirectory() ||
  path.relative(await fs.realpath(root),await fs.realpath(target))!==path.join('dist','zhongkao'))) throw new Error('非预期构建目录，请先核对路径');
await fs.rm(target, { recursive: true, force: true });
await fs.mkdir(path.dirname(target), { recursive: true });
await copyPublicSimulator(source,target);

// Use one release key for all entry points and nested imports. Different keys
// for one ES module would create two stores in the same browser session.
const files=(await fs.readdir(target,{recursive:true})).filter(f=>/\.(?:html|js|css)$/.test(f)).sort();
const digest=createHash('sha256');
for(const file of [...files,path.join('data','manifest.json')]){
  digest.update(file.split(path.sep).join('/')).update('\0').update(await fs.readFile(path.join(target,file)));
}
const revision=digest.digest('hex').slice(0,16);
for(const file of files){
  const original=await fs.readFile(path.join(target,file),'utf8');
  const output=original.replace(/(["'`])((?:\.\.?\/|\/(?!\/))[-\w./]+\.(?:js|css))(?:\?v=[\w.-]+)?\1/g,
    (match,q,url)=>q+url+'?v='+revision+q)
    .replace(/((?:src|href)=["'])([-\w]+\.(?:js|css))(?:\?v=[\w.-]+)?(?=["'])/g,(_,prefix,file)=>prefix+file+'?v='+revision)
    .replace(/(\/\$\{file\}\?v=)[\w.-]+/g,(_,prefix)=>prefix+revision);
  if(output!==original)await fs.writeFile(path.join(target,file),output);
}
console.log('UI version',revision);
console.log(`Built Guangzhou Zhongkao site to ${path.relative(root, target)}`);
