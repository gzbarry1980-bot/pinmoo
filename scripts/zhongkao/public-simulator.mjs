import fs from 'node:fs/promises';
import path from 'node:path';

const publicDirectories=new Set(['assets','data','direction','target','verify','special','quota','unlock','serial-key','privacy','schools','plans','my','admissions','resources']);
const publicExtensions=new Set(['.html','.js','.css','.json','.xml','.txt','.svg','.png','.webp','.jpg','.jpeg','.gif','.ico','.woff','.woff2']);
// Shared by the dedicated and parent builds. Never copy private research,
// scripts, helper files or a linked directory into a web publication.
export async function publicSimulatorEntry(source,input) {
  const relative=path.relative(source,input);
  if(!relative)return !(await fs.lstat(input)).isSymbolicLink();
  if(relative.startsWith('..')||path.isAbsolute(relative))return false;
  // Member directories are internal research sources, not a public module.
  if(new Set(['data/member-resources.json','resource-library.js','resource-library.css','resources/resources.js']).has(relative.replaceAll(path.sep,'/')))return false;
  const parts=relative.split(path.sep);
  if(parts.some(part=>part.startsWith('.')||part==='research'||part==='本地核验'))return false;
  const stat=await fs.lstat(input);
  if(stat.isSymbolicLink())return false;
  if(stat.isDirectory())return publicDirectories.has(parts[0]);
  if(parts.length>1&&!publicDirectories.has(parts[0]))return false;
  if(relative===path.join('assets','campus-editorial-20261005.png'))return false; // Keep the full-resolution original local, serve WebP.
  return publicExtensions.has(path.extname(input).toLowerCase());
}

export function copyPublicSimulator(source,target){
  return fs.cp(source,target,{recursive:true,force:true,filter:input=>publicSimulatorEntry(source,input)});
}
