import fs from 'node:fs/promises';
import {fetchBytes} from './data-lib.mjs';
import assert from 'node:assert/strict';
const dir=new URL('../../tmp/zhongkao-official/',import.meta.url);
await fs.mkdir(dir,{recursive:true});
const dict={2021:7713527,2022:8443361,2023:9122300,2024:9780469,2025:10373353,2026:10917364};
const extra={
 'plan-2021':'https://gzzk.gz.gov.cn/gkmlpt/content/7/7618/post_7618134.html?jump=false',
 'plan-2022':'https://gzzk.gz.gov.cn/zwgk/zwdt/content/post_8433280.html',
 'plan-2023':'https://gzzk.gz.gov.cn/gkmlpt/content/9/9117/post_9117980.html',
 'plan-2024':'https://gzzk.gz.gov.cn/gkmlpt/content/9/9775/mpost_9775825.html',
 'plan-2025':'https://gzzk.gz.gov.cn/gkmlpt/content/10/10370/post_10370410.html',
 'plan-2026':'https://gzzk.gz.gov.cn/zwgk/zcfg/zcwj/content/post_10915087.html','check-2027':'https://gzzk.gz.gov.cn/gkmlpt/content/11/11062/post_11062930.html'};
for(const year of [...Object.keys(dict),...Object.keys(extra)]){
 if(process.argv.length>2&&!process.argv.slice(2).includes(year))continue;
 const url=extra[year]||'https://gzzk.gz.gov.cn/zkzz/zkxx/lnfs/content/post_'+dict[year]+'.html';
 const ref='supplement-'+year;
 try{
 const doc=await fetchBytes(url),raw=Buffer.from(doc.bytes).toString();
 assert.ok(raw.includes(year.slice(-4)+'年')&&raw.includes(year==='check-2027'?'报名准备':'补录'));
 const found=[...new Set([...raw.matchAll(/(?:https:\/\/gzzk\.gz\.gov\.cn)?\/(?:attachment|img)\/[0-9\/]+\.(?:pdf|png|zip|xlsx?|jpg|docx?|rar)/ig)].map(x=>new URL(x[0],url).href))];
 console.log(year,found.map(f=>f.split('/').slice(-2).join('/')),raw.includes('<table'));
 const meta={year,url,sha256:doc.sha256,fetchedAt:new Date().toISOString(),found};
 const part=({2021:0,2024:0,2025:0,2026:1,'plan-2021':0,'plan-2022':0,'plan-2023':0,'plan-2024':0,'plan-2025':0,'plan-2026':0})[year];
 if(part!=null){
   const fileURL=found[part];assert.match(fileURL,/^https:\/\/gzzk\.gz\.gov\.cn\//);
   const fetched=await fetchBytes(fileURL);
   const ext=fileURL.split('.').at(-1);
   const start=Buffer.from(fetched.bytes).subarray(0,6);
   assert.ok(ext==='doc'?start.toString('hex').startsWith('d0cf11e0'):start.toString().includes(({png:'PNG',pdf:'PDF',zip:'PK',xlsx:'PK',docx:'PK'})[ext]));
   await fs.writeFile(new URL(ref+'.'+ext,dir),fetched.bytes);
   meta.file={url:fileURL,sha256:fetched.sha256};
 }
 await fs.writeFile(new URL(ref+'.html',dir),doc.bytes);
 await fs.writeFile(new URL(ref+'.json',dir),JSON.stringify(meta,null,2));
 }catch(e){console.log(year,e.message);process.exitCode=1;}
}
