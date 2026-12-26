import {fetchBytes,htmlRows} from './data-lib.mjs';
import fs from 'node:fs/promises';
const urls={
  "2021": "https://gzzk.gz.gov.cn/zkzz/zkxx/zkzx/content/post_7283518.html",
  "2022": "https://gzzk.gz.gov.cn/zwgk/zwdt/content/post_8276484.html",
  "2023": "https://gzzk.gz.gov.cn/zkzz/zkxx/zkzx/content/post_8974532.html",
  "2024": "https://gzzk.gz.gov.cn/zkzz/zkxx/zkzx/content/post_9644605.html",
  "2025": "https://gzzk.gz.gov.cn/zkzz/zkxx/zkzx/content/post_10261832.html"
};
const dir=new URL('../../tmp/zhongkao-official/',import.meta.url);
await fs.mkdir(dir,{recursive:true});
for(const [yr,url] of Object.entries(urls)){
  const year=Number(yr);
  const {sha256,bytes}=await fetchBytes(url);
  const html=new TextDecoder().decode(bytes);
  const rows=htmlRows(html).filter(r=>/^\d+$/.test(r[0]));
  const source={id:'official-'+year+'-quota-minimum-controls',kind:'quota-minimum-controls',url,year,sha256,
    title:year+'年广州市普通高中名额分配录取最低控制线',fetchedAt:new Date().toISOString(),parserVersion:'historical-controls-1'};
  await fs.writeFile(new URL('quota-min-'+year+'.json',dir),JSON.stringify({source,rows},null,2)+'\n');
  console.log(yr,rows.length,rows[0]?.slice(0,5),[...new Set(rows.map(r=>r.length))]);
}
