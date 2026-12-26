import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {hashBytes} from './data-lib.mjs';
const tmp=new URL('../../tmp/zhongkao-official/',import.meta.url);
const data=new URL('../../guangzhou-zhongkao/data/',import.meta.url);
const get=async(name,dir=data)=>JSON.parse(await fs.readFile(new URL(name+'.json',dir),'utf8'));
const counts={2021:[25,1265,294],2022:[36,1725,399],2023:[38,1804,404],2024:[50,2068,541],2025:[56,2413,633],2026:[56,2931,832]};
const norm=s=>s.normalize('NFKC').replace(/\s/g,'').replace('(校本部)','');
const zone=s=>s==='全市'?s:s.replace(/区$/,'')+'区';
function control(s,line){
  const level='一二三四'.indexOf(/^普通高中第([一二三四])梯度投档控制线$/.exec(s)?.[1]);
  assert.ok(level>=0&&Number.isInteger(line.gradients[level]),s);
  return line.gradients[level];
}
export function verifyAutoHistory(payload,sources,lines,schools,results,first){
  const {records}=payload;
  const map=new Map(schools.map(s=>[s.id,s]));
  assert.equal(payload.schema,'auto-plans-v1');
  assert.equal(hashBytes(JSON.stringify(records)).slice(0,16),payload.version);
  for(const [s,expected]of Object.entries(counts)){
    const year=Number(s),all=records.filter(r=>r.year===year);
    const sum=key=>all.reduce((n,t)=>n+(t[key]??0),0);
    assert.deepEqual([all.length,sum('plan'),sum('migrantPlanCap')],expected);
    assert.equal(new Set(all.map(t=>t.schoolId)).size,all.length);

    const guide=sources.find(t=>t.id==='official-'+year+'-school-directory-pdf');
    const notice=sources.find(t=>t.id===lines[year].sourceId);
    for(const [index,row] of all.entries()){
      assert.equal(row.sequence,index+1);
      assert.equal(norm(row.schoolName),norm(map.get(row.schoolId).name));
      assert.equal(row.control,control(row.cutoff,lines[year]));
      assert.ok(Number.isInteger(row.plan)&&row.plan>0&&Number.isInteger(row.pdfPage)&&row.pdfPage>0);
      assert.ok(row.ownership==='民办'?row.migrantPlanCap===null:
        Number.isInteger(row.migrantPlanCap)&&row.migrantPlanCap>=0&&row.migrantPlanCap<=row.plan);
      assert.match(row.scope,/^(全市|[\u4e00-\u9fff]{2}区)$/);
      assert.match(row.referenceGrade,year<=2023?/^(5[ABC]|4B1C)$/:/^(4[BC]|3B1C)$/);
      assert.equal(row.guideUrl,guide.url);
      assert.equal(row.guideSha256,guide.sha256);
      assert.equal(row.noticeUrl,notice.url);
      assert.equal(row.noticeSha256,notice.sha256);
      assert.match(row.guideUrl,/^https:\/\/gzzk\.gz\.gov\.cn\/attachment\/[\d/]+\.pdf$/);
      if(year>=2022){
        const match=results.records.find(t=>t.schoolId===row.schoolId&&t.year===year);
        assert.ok(match&&match.ownership===row.ownership,row.schoolName+' '+year);
      }
      if(year===2026){
        const latest=first.autonomous.find(t=>t.schoolId===row.schoolId);
        for(const key of ['scope','ownership','plan','migrantPlanCap','control','referenceGrade'])
          assert.equal(row[key],latest[key],row.schoolName+' '+key);
      }
    }
  }
  assert.equal(records.length,261);
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [sources,lines,schools,results,first]=await Promise.all(['sources','control-lines','schools','autonomous-results','first-batch-2026'].map(n=>get(n)));
  const records=[];
  for(const [s,expected]of Object.entries(counts)){
    const year=Number(s);
    const {rows,sha256}=await get('autonomous-guide-cells-'+year,tmp);
    const guide=sources.find(t=>t.id==='official-'+year+'-school-directory-pdf');
    const notice=sources.find(t=>t.id===lines[year].sourceId);
    assert.equal(guide.sha256,sha256);
    const footer=rows.pop();
    assert.ok(footer.includes('招生计划合计总数'));
    assert.deepEqual([rows.length,+footer[5],+footer[6]],expected);
    for(const [pdfPage,seq,schoolName,ownership,range,p,cap,cutoff,referenceGrade]of rows){
      const ids=schools.filter(t=>norm(schoolName)===norm(t.name));
      assert.equal(ids.length,1,schoolName);
      const schoolId=ids[0].id;
      records.push({year,sequence:+seq,schoolId,schoolName,ownership,scope:zone(range),plan:+p,
        migrantPlanCap:cap==='不限'?null:+cap,cutoff,control:control(cutoff,lines[year]),referenceGrade,pdfPage,
        guideUrl:guide.url,guideSha256:guide.sha256,noticeUrl:notice.url,noticeSha256:notice.sha256});
    }
  }
  const payload={schema:'auto-plans-v1',version:hashBytes(JSON.stringify(records)).slice(0,16),records};
  verifyAutoHistory(payload,sources,lines,schools,results,first);
  if(process.argv.includes('--write'))await fs.writeFile(new URL('autonomous-plan-history.json',data),JSON.stringify(payload)+'\n');
  console.log('Autonomous admission plans:',payload.version,records.length);
}
