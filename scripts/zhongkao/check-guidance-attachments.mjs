import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fetchBytes,hashBytes} from './data-lib.mjs';

const output=new URL('../../guangzhou-zhongkao/research/member-update-20261206/本地核验/',import.meta.url);
const dir=new URL('官方原件对照/2027-2029改革文件/',output);
const landing='https://jyj.gz.gov.cn/gkmlpt/content/10/10296/post_10296980.html';
const refs=[
 ['广州市高中阶段政策性照顾学生分类一览表','af81e4aaca608182c7b05a5f34983e15561c8b290773955f2b72a88f37adefef'],
 ['广州市高中阶段学校考试招生加分或优先录取考生分类一览表','d67974ce6b57fd6d3e61b6d75379a76094dd5e1bf73d91691710e59c41f02597'],
 ['广州市高中阶段学校考试招生负面清单','93a7a5b5ada091fc5a8e10f1e3e1ce791ca9918c45c3b3830a6a15939d91cf28']
];
const oldRoot='E:/中考资料/06_中考政策科普/广州中考招生政策公告+家长必看的中考各批次科普/';
const rows=[];
await fs.mkdir(dir,{recursive:true});
for(const [i,[title,expected]] of refs.entries()){
  const url='https://jyj.gz.gov.cn/attachment/7/7826/'+(7826572+i)+'/10296980.doc';
  const name='附件'+(i+1)+'：'+title+'.doc';
  const out=new URL(name,dir);
  const old=await fs.readFile(oldRoot+name);
  const existing=await fs.readFile(out).catch(e=>{if(e.code!=='ENOENT')throw e;});
  const bytes=existing||Buffer.from((await fetchBytes(url)).bytes);
  assert.equal(hashBytes(bytes),expected,'公开文件已更改，需重新核查标题和来源时间');
  assert.equal(bytes.subarray(0,8).toString('hex'),'d0cf11e0a1b11ae1');
  const extract=b=>b.toString('utf16le').replace(/[^\u4e00-\u9fa5]/g,'');
  assert.ok(extract(bytes).includes(title),name);
  if(!existing)await fs.writeFile(out,bytes,{flag:'wx'});
  const oldTitle=refs.find(([t])=>extract(old).includes(t))?.[0]||'未匹配';
  rows.push([name,hashBytes(old),oldTitle,oldTitle===title?'题名一致，版本需区分':'旧件文不对题，使用独立官方原件',bytes.length,expected,landing,url,(await fs.stat(out)).mtime.toISOString()]);
}
assert.equal(new Set(rows.map(r=>r[5])).size,3);
const head=['原件文件','旧档SHA256','旧档可读标题','结论','现行文件字节','官网原件SHA256','通知页','官方下载','落盘时间UTC'];
await fs.writeFile(new URL('27-政策附件核对.csv',output),'\uFEFF'+[head,...rows].map(r=>r.join(',')).join('\r\n')+'\r\n');
console.log('2027–2029政策附件，官网',rows.length,'旧文档标题错配',rows.filter(r=>r[3].startsWith('旧件')).length);
