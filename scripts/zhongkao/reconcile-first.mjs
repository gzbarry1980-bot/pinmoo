import {reconcileFirstPlans} from './first-projects.mjs';
import fs from 'node:fs/promises';
const file=new URL('../../guangzhou-zhongkao/data/first-batch-2026.json',import.meta.url);
const payload=await reconcileFirstPlans(JSON.parse(await fs.readFile(file,'utf8')));
console.log(payload.version,payload.counts);
if(!process.argv.includes('--dry-run')){
  payload.generatedAt=new Date().toISOString();
  await fs.writeFile(file,JSON.stringify(payload,null,2)+'\n');
}
