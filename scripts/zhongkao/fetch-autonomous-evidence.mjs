import fs from 'node:fs/promises';
import {fetchBytes} from './data-lib.mjs';
import assert from 'node:assert/strict';
const dir=new URL('../../tmp/zhongkao-official/',import.meta.url);
await fs.mkdir(dir,{recursive:true});
for(const [i,id] of [7408833,8417077,9104642,9768845,10363521,10908006].entries()){
  const year=i+2021;
  const url='https://gzzk.gz.gov.cn/zkzz/zkxx/lnfs/content/post_'+id+'.html';
  const doc=await fetchBytes(url);
  const text=new TextDecoder().decode(doc.bytes);
  assert.ok(text.includes(year+'年') && text.includes('自主招生'));
  const refs={year,url,sha256:doc.sha256,fetchedAt:new Date().toISOString()};
  if(year===2022){
    const range=text.match(/二、普通高中自主招生[\s\S]*?三、普通高中外语/)[0];
    const images=range.match(/https:[^'" ]+\.png/g);
    assert.equal(images.length,1);
    const img=await fetchBytes(images[0]);
    assert.equal(img.sha256,'9d9b99313a9589250601b83d1940a96937c37bcef1c2f73dce3a95b6ba996f53');
    refs.imageUrl=images[0];refs.imageSha256=img.sha256;
    await fs.writeFile(new URL('first-2022.png',dir),img.bytes);
  }
  await fs.writeFile(new URL('first-'+year+'.html',dir),doc.bytes);
  await fs.writeFile(new URL('first-'+year+'.json',dir),JSON.stringify(refs,null,2));
  console.log(year,doc.sha256.slice(0,12));
}
