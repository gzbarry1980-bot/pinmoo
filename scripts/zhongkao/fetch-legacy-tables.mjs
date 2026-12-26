// Official, public source tables; never writes into a published data directory.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { SOURCE_PAGES } from './source-config.mjs';

export const originals = [
  [2021, 3, '449/449513/7411656', '449/449511/7411656'],
  [2021, 4, '450/450144/7415208', '450/450145/7415208'],
  [2022, 3, '687/687966/8424121', '687/687888/8424121']
];
const dir = new URL('../../tmp/zhongkao-official/', import.meta.url);
if (import.meta.main) {
  await mkdir(dir, {recursive: true});
  for (const [year, batch, ...paths] of originals) {
    const url = SOURCE_PAGES[year]['batch'+batch];
    const html = await (await fetch(url)).text();
    for (const [index, part] of paths.entries()) {
      const file = new URL(year+'-'+batch+'-'+index+'.png', dir);
      if (!html.includes(part+'.png')) throw Error('原始表格地址变更：'+url);
      const imageURL = new URL('/img/0/'+part+'.png', url).href;
      const response = await fetch(imageURL);
      if (!response.ok) throw Error(response.status+': '+imageURL);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.subarray(1,4).toString() !== 'PNG' && bytes[0] !== 255) throw Error('非图片 '+imageURL);
      const old = await readFile(file).catch(()=>null);
      if (old && !old.equals(bytes)) throw Error('原始图片变动，请单独核实：'+imageURL);
      if (!old) await writeFile(file, bytes,{flag:'wx'});
      console.log(year,batch,index,imageURL,bytes.length,createHash('sha256').update(bytes).digest('hex'));
    }
  }
}
