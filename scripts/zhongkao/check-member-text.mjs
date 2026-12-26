// Offline only. Compare retained private copies to the historical reader log.
// Do not modify originals, publish member text, or mistake a past observation for a fresh visit.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('../../guangzhou-zhongkao/research/member-update-20261206/',import.meta.url));
const output=path.join(base,'本地核验');
const log=(await fs.readFile(path.join(base,'核对进度.md'),'utf8')).split(/\r?\n/);
const squeeze=s=>s.replace(/\s/g,'');
function fingerprint(s) {
  let hash=2166136261;
  for(let i=0;i<s.length;i++)hash=Math.imul(hash^s.charCodeAt(i),16777619);
  return hash>>>0;
}
const csv=value=>'"'+String(value??'').replaceAll('"','""')+'"';
const save=async(name,rows)=>fs.writeFile(path.join(output,name),'\ufeff'+rows.map(r=>r.map(csv).join(',')).join('\r\n')+'\r\n');
const refs=new Map();
for(const [i,line] of log.entries()){
  const id=line.match(/course\/text\/(i_\w+)/)?.[1];
  const match=line.match(/网页正文去空白为?(\d+)个UTF-16码元、FNV-1a\s*(\d+)/);
  if(!id||!match)continue;
  const local=line.match(/本地.*?(\d+)(?:个(?:UTF-16码元)?)?[，、]FNV-1a\s*(\d+)/);
  refs.set(id,{length:+match[1],hash:+match[2],line:i+1,localLength:+local?.[1],localHash:+local?.[2]});
}
const fileList=(await fs.readdir(base,{recursive:true})).filter(f=>!f.startsWith('本地核验')&&/\.txt$/i.test(f)).sort();
const seen=new Set(), rows=[], titles=[];
for(const f of fileList){
  const content=(await fs.readFile(path.join(base,f),'utf8')).replaceAll('\r','').replace(/^\uFEFF/,'');
  const id=content.match(/course\/text\/(i_\w+)/)?.[1];
  if(!id)continue;
  const ref=refs.get(id), file=f.replaceAll('\\','/');
  const images=(await fs.readdir(path.join(base,path.dirname(f)))).filter(n=>/\.(?:png|jpeg|jpg|webp|gif)$/i.test(n));
  const fullBody=content.split(/\n\s*\n/).slice(1).join('\n');
  if(/正文_页面读取|正文_20/.test(f))titles.push([file,id,images.length,squeeze(fullBody).length,ref?'有历史指纹':'待在线比对','需核图文对应与隐私']);
  if(!ref)continue;
  seen.add(id);
  const body=squeeze(fullBody);
  const localOk=body.length===ref.localLength && fingerprint(body)===ref.localHash;
  const versions=[
    ['去空白',body],
    ['去图片标记',body.replaceAll('（图片另存）','')],
    ['去图片标记和所附句号',body.replace(/（图片另存）。?/g,'')],
    ['去图片标记和所附标点',body.replace(/（图片另存）[。；]?/g,'')],
    ['去图片标记及标题冒号',body.replace(/（图片另存）[。；]?/g,'').replace(/(食宿情况|住宿情况|招生计划|学校环境|校园环境|历史成绩|近年成绩)：/g,'$1')]
  ];
  const hit=versions.find(([,s])=>s.length===ref.length&&fingerprint(s)===ref.hash);
  const filtered=versions[2][1];
  rows.push([file,id,ref.line,ref.length,ref.hash,body.length,fingerprint(body),localOk?'一致':'未证实',filtered.length-ref.length,hit?.[0]||'需重看页面',images.length]);
}
for(const [id,ref] of refs)if(!seen.has(id))rows.push(['',id,ref.line,ref.length,ref.hash,null,null,'未证实',null,'未定位原文']);
await fs.mkdir(output,{recursive:true});
await save('06-学校正文历史指纹复核.csv',[['本次路径','页面标识','台账行','网页长度','网页FNV','本地长度','本地FNV','本地与台账','去图片注后长度差','与网页旧指纹吻合的处理','同目录图片数量'],...rows]);
await save('07-学校正文和同目录图像.csv',[['本次路径','页面标识','同目录图片数','本地去空白长度','核对状态','未完成项'],...titles]);
console.log('文本记录',titles.length,'有指纹的不同页面',refs.size,'定位',seen.size);
for(const [k,items] of Object.entries(Object.groupBy(rows,r=>r[9])))console.log(k,items.length,/需|未/.test(k)?items.map(r=>[r[2],r[7],r[8]].join('/')).join(' '):'');
