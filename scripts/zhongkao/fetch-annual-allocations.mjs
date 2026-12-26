import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const dir=new URL('../../tmp/zhongkao-official/',import.meta.url);
import {BATCH2_PDFS} from './source-config.mjs';
const guides=Object.entries(BATCH2_PDFS).map(([year,url])=>({year:Number(year),url}));
if(import.meta.main){
  await mkdir(dir,{recursive:true});
  for(const {year,url} of guides){
    try{
      const res=await fetch(url,{signal:AbortSignal.timeout(40000)});
      if(!res.ok)throw Error(res.status+'');
      const bytes=Buffer.from(await res.arrayBuffer());
      if(!bytes.toString('ascii',0,4).startsWith('%PDF'))throw Error('非PDF');
      const file=new URL(year+'-allocations.pdf',dir);
      const old=await readFile(file).catch(()=>null);
      if(old&&!bytes.equals(old))throw Error('原表已变更，需复查');
      if(!old)await writeFile(file,bytes,{flag:'wx'});
      const hash=createHash('sha256').update(bytes).digest('hex');
      const info={year,id:'official-'+year+'-batch-2-pdf',kind:'allocation',title:year+'年广州市第二批名额分配录取结果',url,sha256:hash,fetchedAt:new Date().toISOString(),parserVersion:'historic-allocations-1'};
      await writeFile(new URL(year+'-allocations.source.json',dir),JSON.stringify(info,null,2),{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
      console.log(year,hash,bytes.length);
    } catch(e){console.warn(year,e.message);process.exitCode=1;}
  }
}
