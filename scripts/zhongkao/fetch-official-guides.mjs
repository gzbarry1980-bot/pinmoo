import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const dir=new URL('../../tmp/zhongkao-official/',import.meta.url);
export const guides=[
  {
    "year": 2021,
    "url": "https://gzzk.gz.gov.cn/attachment/7/7453/7453022/7306030.pdf"
  },
  {
    "year": 2022,
    "url": "https://gzzk.gz.gov.cn/attachment/7/7867/7867631/8291629.pdf"
  },
  {
    "year": 2023,
    "url": "https://gzzk.gz.gov.cn/attachment/7/7297/7297107/8985395.pdf"
  },
  {
    "year": 2024,
    "url": "https://gzzk.gz.gov.cn/attachment/7/7604/7604643/9655185.pdf"
  },
  {
    "year": 2025,
    "url": "https://gzzk.gz.gov.cn/attachment/7/7817/7817578/10269376.pdf"
  }
];
if(import.meta.main){
  await mkdir(dir,{recursive:true});
  for(const {year,url} of guides){
    try{
      const res=await fetch(url,{signal:AbortSignal.timeout(40000)});
      if(!res.ok)throw Error(res.status+'');
      const bytes=Buffer.from(await res.arrayBuffer());
      if(!bytes.toString('ascii',0,4).startsWith('%PDF'))throw Error('非PDF');
      const file=new URL(year+'-official-guide.pdf',dir);
      const old=await readFile(file).catch(()=>null);
      if(old&&!bytes.equals(old))throw Error('原表已变更，需复查');
      if(!old)await writeFile(file,bytes,{flag:'wx'});
      const hash=createHash('sha256').update(bytes).digest('hex');
      const info={year,id:'official-'+year+'-school-directory-pdf',kind:'guide',title:year+'年广州市高中阶段学校招生报考指南',url,sha256:hash,fetchedAt:new Date().toISOString(),parserVersion:'historic-guide-1'};
      await writeFile(new URL(year+'-official-guide.source.json',dir),JSON.stringify(info,null,2),{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
      console.log(year,hash,bytes.length);
    } catch(e){console.warn(year,e.message);process.exitCode=1;}
  }
}
