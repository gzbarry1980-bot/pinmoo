import fs from 'node:fs/promises';
import {cleanHtml,fetchBytes} from './data-lib.mjs';
import {SOURCE_PAGES,CONTROL_LINES} from './source-config.mjs';
const tmp=new URL('../../tmp/zhongkao-official/',import.meta.url);
await fs.mkdir(tmp,{recursive:true});
for(const [year,{controlLines:url}] of Object.entries(SOURCE_PAGES)){
 const r=await fetchBytes(url);
 const source=cleanHtml(new TextDecoder().decode(r.bytes)).replace(/\s+/g,'');
 const l=CONTROL_LINES[year];
 console.log(year,r.sha256.slice(0,8),[...l.gradients,l.publicMinimum,l.privateMinimum].filter(n=>!source.includes(n+'分')),source.match(/.{0,15}第一梯度投档控制线.{0,25}/)?.[0]);
 await fs.writeFile(new URL('control-'+year+'.html',tmp),r.bytes);
 await fs.writeFile(new URL('control-'+year+'.json',tmp),JSON.stringify({year:+year,url,sha256:r.sha256,fetchedAt:new Date().toISOString()}));
}
