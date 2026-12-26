// Local evidence only. Never dereference URLs, external manifest paths or member tokens.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('../../guangzhou-zhongkao/research/member-update-20261206',import.meta.url));
const history=path.resolve(base,'../member-schools-20261014');
const out=path.join(base,'本地核验');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=(name,rows)=>fs.writeFileSync(path.join(out,name),'\ufeff'+rows.map(row=>row.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
const clean=s=>String(s||'').split(/[?#]/)[0].split('/').at(-1);
const files=fs.readdirSync(base,{recursive:true}).map(f=>f.replaceAll(path.sep,'/')).filter(f=>!f.startsWith('本地核验/'));
const pics=files.filter(s=>/\.(gif|webp|jpe?g|png|avif|bmp|svg)$/i.test(s));
const index=new Map(),byHash=new Map(),byId=new Map();
const group=(map,key,value)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(value);};
for(const f of pics){
  const hash=sha(fs.readFileSync(path.join(base,f)));
  index.set(f,hash);group(byHash,hash,f);group(byId,path.parse(f).name,f);
}
const old=read(path.join(history,'extraction-audit.json'));
const oldPhotos=new Map(),oldTexts=[],ocrRows=[],oldImages=[],ordered=[];
for(const i of old.images){
  if(!/^images\/(?:\d+\/[a-f0-9]+|daily-[a-z-]+)\.\w+$/.test(i.file))throw Error(i.file);
  const buf=fs.readFileSync(path.join(history,i.file));
  const pass=i.bytes===buf.length && i.sha256===sha(buf);
  const same=byHash.get(i.sha256)||[];
  oldImages.push([i.file,i.sha256,i.bytes,pass?'原图字节一致':'不一致',same.length,same.join(' | ')]);
  if(pass)group(oldPhotos,clean(i.sourceURL),i);
}
for(const c of old.captures){
  const file=path.join(history,'captured',path.basename(c.file));
  const data=read(file);
  const valid=sha(fs.readFileSync(file))===c.fileSHA256 && sha(data.text)===c.bodySHA256 && data.text.length===c.characters;
  oldTexts.push([c.file,c.characters,valid?'文件及正文一致':'需复核',c.url.match(/course\/text\/(\w+)/)?.[1],data.images.length]);
  const loadedPath=path.join(history,'image-manifests',c.file.slice(0,2)+'.json');
  const loaded=fs.existsSync(loadedPath)?read(loadedPath):null;
  const explicit=Array.isArray(loaded?.images)&&loaded.placeholders===0;
  const images=explicit?loaded.images:data.images;
  for(const [n,image] of images.entries()){
    const name=clean(image.src);
    if(!explicit && /^(lregw9tf0syb\.png|spacer\.gif)$/.test(name))continue;
    const match=(oldPhotos.get(name)||[]).filter(item=>item.sourceURL?.split('?')[0]===image.src.split('?')[0]);
    const one=match.length&&new Set(match.map(m=>m.sha256)).size===1?match[0]:null;
    ordered.push([c.file,n+1,name,one?.file,one?.sha256,(byHash.get(one?.sha256)||[]).join(' | '),one?(explicit?'已加载图片清单有序':'初始快照位置，不代表完整'):'未匹配（含界面装饰，不能认定为缺图）']);
  }
}
const observed=new Set(oldImages.filter(row=>row[3]==='原图字节一致').map(row=>row[1]));
for(const o of old.ocr){
  const data=read(path.join(history,'ocr-all',path.basename(o.file)));
  const valid=observed.has(o.imageSHA256) && data.sourceSHA256===o.imageSHA256 && data.text.length===o.characters && data.width===o.width && data.height===o.height;
  ocrRows.push([o.file,o.imageSHA256,o.characters,valid?'图像关联及文字长度一致，非人工校对':'需复核']);
}
const repairs={'79888223ba119c5d':'dc75494b606a83d97b3ab3b6e47a13650c0ca332d23137845e5e7101eb2e34e9',
  '3a148d3771e01696':'8a303977e213624b3d858c92d98ea00401ccdbee6633885d31e98cb898ed89e9'};
const tracked=new Set(),assets=[],manifests=files.filter(s=>s.endsWith('/manifest.json'));
for(const f of manifests){
  const dir=path.posix.dirname(f);
  const m=read(path.join(base,f));
  for(const [fail,entries] of [[false,m.assets],[true,m.failures]])for(const a of entries){
    const local=(byId.get(a.id)||[]).filter(n=>path.posix.dirname(n)===dir);
    const matches=fail?(byHash.get(repairs[a.id])||[]):local;
    const unique=matches.length&&new Set(matches.map(f=>index.get(f))).size===1;
    if(unique)matches.forEach(n=>tracked.add(n));
    assets.push([dir,a.id,clean(a.name),fail?'原清单失败项':'原清单成功项',unique?(fail?'按补件指纹找回':'同目录标识匹配'):'需复核',unique?index.get(matches[0]):'',matches.join(' | ')]);
  }
}
save('08-本次图片逐条定位.csv',[['清单目录','资源ID','原名','初始状态','复核状态','实际SHA256','本地文件（不代表展示顺序）'],...assets]);
save('09-历史正文原件.csv',[['原件','正文长度','文件与正文指纹','页面ID','快照引用图片数'],...oldTexts]);
save('10-历史原图及补档重合.csv',[['原件','SHA256','字节','复核结果','同图份数','补档中的相同内容'],...oldImages]);
save('11-历史识别稿关联.csv',[['识别稿','来源图SHA256','正文长度','核验范围'],...ocrRows]);
save('12-历史快照顺序.csv',[['历史快照','图片顺序（非正文段落位置）','图片原名','原图','SHA256','补档同图','核验结果'],...ordered]);
save('13-清单外本地图片.csv',[['文件','SHA256','判定'],...pics.filter(f=>!tracked.has(f)).map(f=>[f,index.get(f),observed.has(index.get(f))?'旧快照已有相同字节':'需按页面核对，不能按清单顺序拼接'])]);
console.log({manifests:manifests.length,assets:assets.length,missing:assets.filter(r=>r[4]==='需复核').length,repairs:assets.filter(r=>r[4]==='按补件指纹找回').length,
  tracked:tracked.size,allPics:pics.length,history:oldTexts.length,textOK:oldTexts.filter(r=>r[2].endsWith('一致')).length,
  raw:oldImages.length,verifiedRaw:oldImages.filter(r=>r[3]==='原图字节一致').length,distinctImages:observed.size,overlap:[...observed].filter(k=>byHash.has(k)).length,
  verifiedOCR:ocrRows.filter(r=>r[3]!=='需复核').length,oldPositions:ordered.length,exactPositions:ordered.filter(r=>r[4]).length});
