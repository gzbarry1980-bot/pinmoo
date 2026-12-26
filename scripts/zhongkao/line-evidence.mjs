import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {cleanHtml,hashBytes,fetchBytes} from './data-lib.mjs';
import {CONTROL_LINES,SOURCE_PAGES} from './source-config.mjs';
import {feederIndex} from './feeder-index.mjs';
import {pathToFileURL,fileURLToPath} from 'node:url';
const v='control-notice-1';
const root=new URL('../../guangzhou-zhongkao/data/',import.meta.url),tmp=new URL('../../tmp/zhongkao-official/',import.meta.url);
const read=async(file,base=root)=>JSON.parse(await fs.readFile(new URL(file+'.json',base),'utf8'));
const write=(file,data)=>fs.writeFile(new URL(file+'.json',root),JSON.stringify(data,null,2)+'\n');
export function controlFromNotice(year,html) {
  const t=cleanHtml(html).replace(/\s+/g,'');
  assert.ok(t.includes(year+'年'),'控制线年度不符');
  const first=Number(t.match(/(\d{3})分作为普通高中第一梯度投档控制线/)?.[1]);
  const section=t.slice(t.indexOf('分作为普通高中第一梯度投档控制线')).slice(0,138);
  const gradients=[first];
  for(const ordinal of '二三四五六七'){
    const found=section.match(new RegExp('第'+ordinal+'梯度投档控制线为?(\\d{3})分'));
    if(found)gradients.push(Number(found[1]));
  }
  const publicMinimum=Number(t.match(/(?:公办)?普通高中录取最低控制线为?(\d{3})分/)?.[1]);
  const privateMinimum=Number(t.match(/民办普通高中录取最低控制线为?(\d{3})分/)?.[1]??publicMinimum);
  const value={gradients,publicMinimum,privateMinimum};
  assert.deepEqual(value,CONTROL_LINES[year],year+' 年控制线发生变化，需要人工核实');
  return value;
}
export function verifyLineSources(lines,sources){
 const reviewed=[];
 for(const year of Object.keys(CONTROL_LINES)){
   const id='official-'+year+'-control-lines';
   const row=sources.find(s=>s.id===id);
   assert.equal(sources.filter(s=>s.id===id).length,1);
   assert.deepEqual(lines[year],{...CONTROL_LINES[year],sourceId:id});
   assert.equal(row.url,SOURCE_PAGES[year].controlLines);
   assert.equal(row.year,+year);
   assert.match(row.sha256,/^[0-9a-f]{64}$/);
   assert.equal(row.parserVersion,v);
   reviewed.push([year,row.sha256,lines[year]]);
 }
 return hashBytes(JSON.stringify(reviewed));
}
export function controlSource(year,hash,fetchedAt){
 return {id:'official-'+year+'-control-lines',year:+year,kind:'control-lines',title:year+'年广州市普通高中录取控制线与梯度线',
   url:SOURCE_PAGES[year].controlLines,fetchedAt,sha256:hash,parserVersion:v};
}
export async function checkInformationPage(item){
  const {bytes,sha256}=await fetchBytes(item.url);
  const text=cleanHtml(new TextDecoder().decode(bytes));
  assert.match(text,item.id==='official-index'?/历年分数|招生录取分数|录取分数线/:/志愿填报|填报志愿/);
  return {...item,year:2026,sha256,fetchedAt:new Date().toISOString(),parserVersion:'reference-check-1'};
}
export function updateEvidence(evidence,sources,digest){
  evidence.officialSourceIds=[...new Set(sources.map(s=>s.id))];
  evidence.controlLineSha256=digest;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [lines,sources,manifest,evidence]=await Promise.all(['control-lines','sources','manifest','evidence-summary'].map(x=>read(x)));
 for(const year of manifest.years){
   const doc=await read('control-'+year,tmp);
   const raw=await fs.readFile(new URL('control-'+year+'.html',tmp));
   assert.equal(doc.sha256,hashBytes(raw));
   assert.equal(doc.url,SOURCE_PAGES[year].controlLines);
   const value=controlFromNotice(year,raw.toString());
   const {sourceId,...existing}=lines[year];
   assert.deepEqual(value,existing);
   const record=controlSource(year,doc.sha256,doc.fetchedAt);
   const index=sources.findIndex(s=>s.id===record.id);
   if(index<0)sources.push(record);else sources[index]=record;
   lines[year].sourceId=record.id;
 }
 for(const s of sources.filter(s=>!s.sha256)){
    assert.ok(['official-index','official-2026-qa'].includes(s.id));
    Object.assign(s,await checkInformationPage(s));
 }
 const digest=verifyLineSources(lines,sources);
 updateEvidence(evidence,sources,digest);
 if(manifest.controlLineSha256!==digest){
   manifest.controlLineSha256=digest;
   manifest.generatedAt=new Date().toISOString();
   manifest.version=manifest.generatedAt.slice(0,10).replaceAll('-','')+'-'+hashBytes(manifest.version+digest).slice(0,8);
 }
 manifest.counts.sources=sources.length;
 console.log(manifest.version,digest,sources.length);
 if(process.argv.includes('--write')){
   await write('control-lines',lines);await write('sources',sources);
   await write('evidence-summary',evidence);await write('manifest',manifest);
   await feederIndex(fileURLToPath(data),true);
 }
}
