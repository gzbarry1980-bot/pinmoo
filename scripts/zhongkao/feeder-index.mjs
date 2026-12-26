import {bucketKeys,bucketFor,feederRows} from '../../guangzhou-zhongkao/feeder-records.js';
import {pairIndex} from './pair-index.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

export async function feederIndex(dataDir,write=false){
  const read=async name=>JSON.parse(await fs.readFile(path.join(dataDir,name+'.json'),'utf8'));
  const [manifest,schools,sourceSchools]=await Promise.all(['manifest','schools','source-schools'].map(read));
  const shards=new Map(bucketKeys.map(k=>[k,{schema:1,version:manifest.version,bucket:k,count:0,groups:{}}]));
  const expected=new Map();
  for(const s of sourceSchools){
    shards.get(bucketFor(s.id)).groups[s.id]=[];
    expected.set(s.id,[]);
  }
  for(const year of manifest.years){
    const [raw,controls]=await Promise.all(['allocations-'+year,'quota-controls-'+year].map(read));
    assert.equal(raw.length,manifest.coverage[year].batch2);
    assert.equal(controls.year,year);
    const map=new Map(controls.records.map(r=>[r.schoolId,r]));
    for(const r of raw){
      const c=map.get(r.schoolId);
      const shard=shards.get(bucketFor(r.sourceSchoolId));
      const row={...r,designation:c.schoolCategory,controlMinimum:c.effectiveMinimum};
      expected.get(r.sourceSchoolId).push(row);
      shard.groups[r.sourceSchoolId].push([year,r.schoolId,r.cutoffScore,r.cutoffTieRank,r.lastCandidateScore,r.lastVolunteerNo,r.lastCandidateTieRank,r.sourcePage,r.quota,r.planPage,r.gradientIndex,c.schoolCategory,c.effectiveMinimum]);
      shard.count++;
    }
  }
  const files=[],sizes=[];
  let total=0;
  for(const [key,shard] of shards){
    const file='feeder-'+key;
    const raw=JSON.stringify(shard)+'\n';
    const actual=write?JSON.parse(raw):await read(file);
    assert.deepEqual(actual,shard);
    for(const id of Object.keys(actual.groups)){
      const records=feederRows(actual,id,{manifest,schools,sourceSchools});
      assert.deepEqual(records,expected.get(id),id);
      total+=records.length;
    }
    files.push([path.join(dataDir,file+'.json'),raw]);
    sizes.push(Buffer.byteLength(raw));
  }
  assert.equal(total,manifest.counts.allocations);
  await pairIndex(dataDir,write);
  if(write)await Promise.all(files.map(([file,text])=>fs.writeFile(file,text)));
  console.log('Checked feeder groups',expected.size,'schools,',total,'outcomes,',Math.min(...sizes),'to',Math.max(...sizes),'bytes per group');
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await feederIndex(fileURLToPath(new URL('../../guangzhou-zhongkao/data/',import.meta.url)),process.argv.includes('--write'));
}
