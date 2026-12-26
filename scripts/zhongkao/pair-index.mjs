import {bucketKeys,bucketFor} from '../../guangzhou-zhongkao/feeder-records.js';
import {historicalPair} from '../../guangzhou-zhongkao/quota/history.js';
import {quotaControlExplanation} from '../../guangzhou-zhongkao/quota/control-guide.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

export async function pairIndex(dataDir,write=false) {
  const read=async name=>JSON.parse(await fs.readFile(path.join(dataDir,name+'.json'),'utf8'));
  const [manifest,schools,sourceSchools]=await Promise.all(['manifest','schools','source-schools'].map(read));
  const ids=new Map(schools.map(s=>[s.id,s.name]));
  const lookup={};
  const shards=new Map(bucketKeys.map(bucket=>[bucket,{schema:1,version:manifest.version,bucket,schools:lookup,byJunior:{}}]));
  for (const s of sourceSchools) shards.get(bucketFor(s.id)).byJunior[s.id]=[];
  const expected=new Map();
  for(const year of manifest.years){
    const [raw,controls]=await Promise.all(['allocation-outcomes-'+year,'quota-controls-'+year].map(read));
    assert.equal(controls.year,year);
    for(const r of controls.records){
      assert.equal(r.schoolName,ids.get(r.schoolId));
      assert.ok(quotaControlExplanation(r),'bad control '+r.schoolName+' '+year);
      (lookup[r.schoolId]??={})[year]=r.effectiveMinimum;
    }
    for(const r of raw.records){
      const key=[year,r.sourceSchoolId,r.schoolId].join('|');
      assert.equal(r.year,year);
      assert.ok(!expected.has(key));
      expected.set(key,r);
      shards.get(bucketFor(r.sourceSchoolId)).byJunior[r.sourceSchoolId].push(
        [year,r.schoolId,r.quota,r.cutoffScore,r.lastVolunteerNo,r.sourcePage]);
    }
  }
  let matched=0,nEmpty=0;
  const sizes=[],files=[];
  for(const [k,shard] of shards){
    const base='pair-history-'+k;
    const serialized=JSON.stringify(shard)+'\n';
    const actual=write?JSON.parse(serialized):await read(base);
    assert.deepEqual(actual,shard);
    for(const junior of sourceSchools.filter(s=>bucketFor(s.id)===k)){
      for(const schoolId of Object.keys(lookup)){
        const history=historicalPair(actual,manifest.version,manifest.years,junior,schoolId);
        for(const rec of history){
          const row=expected.get([rec.year,junior.id,schoolId].join('|'));
          if(!row){assert.ok(['no-seat','unknown-junior','unknown-campus'].includes(rec.state));continue;}
          assert.equal(rec.quota,row.quota);
          assert.equal(rec.sourcePage,row.sourcePage);
          assert.equal(rec.planPage,row.planPage);
          assert.equal(rec.cutoff,row.cutoffScore);
          assert.equal(rec.position,row.lastVolunteerNo);
          if(rec.state==='empty')nEmpty++;
          matched++;
        }
      }
    }
    sizes.push(Buffer.byteLength(serialized));
    files.push([path.join(dataDir,base+'.json'),serialized]);
  }
  assert.equal(matched,expected.size);
  assert.equal(matched-nEmpty,manifest.counts.allocations);
  if(write)await Promise.all(files.map(([p,b])=>fs.writeFile(p,b)));
  console.log('Checked quota pairs:',matched,'including',nEmpty,'no-admit rows. Max bytes:',Math.max(...sizes));
}
