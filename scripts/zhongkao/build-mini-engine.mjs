import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = resolve(here, '../../guangzhou-zhongkao/engine.js');
const targetPath = resolve(here, '../../guangzhou-zhongkao/miniprogram/services/engine.js');
const fromEngine = await readFile(sourcePath, 'utf8');
const modules = ['score-distribution','policy-context','program-history'];
const inline = await Promise.all(modules.map(async name=>{
  const dependency=await readFile(resolve(dirname(sourcePath),name+'.js'),'utf8');
  const found=dependency.matchAll(/^export\s+(?:const|function)\s+([A-Za-z_$][\w$]*)/gm);
  return 'const {'+[...found].map(m=>m[1]).join(',')+'}=(()=>{\n'+
    dependency.replace(/^export\s+(?=(?:const|function)\b)/gm,'')+
    '\nreturn {'+[...dependency.matchAll(/^export\s+(?:const|function)\s+([A-Za-z_$][\w$]*)/gm)].map(m=>m[1]).join(',')+'};\n})();\n';
}));
const source = inline.join('\n') + fromEngine.replace(/^import .* from '\.\/(score-distribution|policy-context|program-history)\.js';\r?\n/gm,'');
if(/^import\b/m.test(source)) throw new Error('小程序引擎含未打包的依赖');
const names = [...source.matchAll(/^export\s+(?:const|function)\s+([A-Za-z_$][\w$]*)/gm)].map((match) => match[1]);
if (!names.length) throw new Error('未找到可导出的中考引擎函数');
const commonjs = source.replace(/^export\s+(?=(?:const|function)\b)/gm, '')
  + `\n\n// Generated from guangzhou-zhongkao/engine.js. Do not edit by hand.\nmodule.exports = { ${names.join(', ')} };\n`;
await writeFile(targetPath, commonjs, 'utf8');
console.log(`Generated ${targetPath} (${names.length} exports)`);
