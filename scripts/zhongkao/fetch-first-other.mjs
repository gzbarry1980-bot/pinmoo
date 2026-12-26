import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fetchBytes} from './data-lib.mjs';
const root=new URL('../../tmp/zhongkao-official/',import.meta.url);
for(const y of [2021,2022]){
  const original=await fs.readFile(new URL('first-'+y+'.html',root));
  const ref=JSON.parse(await fs.readFile(new URL('first-'+y+'.json',root)));
  assert.equal(createHash('sha256').update(original).digest('hex'),ref.sha256);
  const part=original.toString().match(/三、普通高中外语[\s\S]*?五、/)[0];
  const urls=part.match(/https:\/\/gzzk\.gz\.gov\.cn\/img\/[0-9/]+\.png/g);
  assert.equal(urls.length,y===2021?3:2);
  const evidence=await Promise.all(urls.map(async (url,i)=>{
    const {bytes,sha256}=await fetchBytes(url);
    assert.equal(Buffer.from(bytes.subarray(1,4)).toString(),'PNG');
    const file='first-other-'+y+'-'+i+'.png';
    await fs.writeFile(new URL(file,root),bytes);
    return {url,sha256,file,fetchedAt:new Date().toISOString()};
  }));
  await fs.writeFile(new URL('first-other-'+y+'.json',root),JSON.stringify(evidence,null,2));
  console.log(y,evidence.map(t=>t.sha256.slice(0,8)));
}
