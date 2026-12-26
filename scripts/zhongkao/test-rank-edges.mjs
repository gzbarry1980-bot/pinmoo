import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {compileDistribution,convertScore,outsideBands} from '../../guangzhou-zhongkao/score-distribution.js';
import {orderHistory,observedBoundary,orderBoundaryMessage} from '../../guangzhou-zhongkao/target-order.js';
import {officialLineGuide} from '../../guangzhou-zhongkao/decision-experience.js';
import {simulateOutcomes,evaluateRecord} from '../../guangzhou-zhongkao/engine.js';
const d=n=>JSON.parse(fs.readFileSync(new URL('../../guangzhou-zhongkao/data/'+n+'.json',import.meta.url)));
const dataset={manifest:d('manifest'),bands:d('score-bands'),lines:d('control-lines'),admissions:d('admissions'),schools:d('schools'),sources:d('sources')};
const p={candidateType:'户籍生',admissionDistrict:'越秀区',targetYear:2027,referenceGrade:'C'};
const record=dataset.admissions.find(r=>r.schoolName==='广州市培正中学'&&r.year===2026&&r.batch===3&&r.candidateType==='户籍生');
const band=y=>compileDistribution(dataset.bands.filter(r=>r.year===y));

test('36 组分段映射单调，表内结果不漂移，边界不突然换回原始分',()=>{
 for(const y of dataset.manifest.years)for(const z of dataset.manifest.years){
  const a=band(y),b=band(z);
  let previous=0;
  for(let n=0;n<=810;n++){
   const val=convertScore(n,a,b);
   assert.ok(val>=previous&&val<=810);
   if(n>=400&&n<=750)assert.equal(val,b.score(a.percentile(n)));
   if([400,401,750,751].includes(n))assert.ok(val-previous<=2);
   previous=val;
  }
  assert.equal(previous,810);
 }
 assert.equal(outsideBands(751,band(2026),band(2024)),true);
 assert.equal(convertScore(699,band(2026),null),null);
});

test('高于750的估分按边界说明；对比表与预测同一口径，复盘仍查原分',()=>{
 const x={...p,score:751,scoreLow:751,scoreHigh:751};
 const slot={schoolId:record.schoolId,position:1,batch:3,key:'3-1'};
 const result=simulateOutcomes(x,[slot],dataset).slotResults[0];
 assert.ok(result.usesBandEdge);
 assert.equal(result.confidence,'低');
 const check=orderHistory(x,record,dataset,x.score);
 assert.equal(check.checks[0].mappedScore,x.score);
 assert.ok(check.checks.some(c=>c.edge));
 for(const s of result.lowerScoreCheck.checks)assert.equal(s.mappedScore,check.checks.find(c=>c.row.year===s.year).mappedScore);
 assert.equal(evaluateRecord(p,slot,record,751,dataset.lines).state,'pass');
});

test('培正同分待定、第二志愿要跨梯度；第一梯度已录满时不能靠提分补救',()=>{
 const a=observedBoundary(p,record,dataset,1),b=observedBoundary(p,record,dataset,2);
 assert.deepEqual([a.score,a.pending,b.score,b.protected],[691,690,712,true]);
 assert.match(orderBoundaryMessage(p,record,dataset,699),/相差 13 分/);
 assert.equal(observedBoundary({...p,admissionDistrict:'天河区'},record,dataset,2),null);
 const top={...record,cutoffScore:715,lastCandidateScore:715};
 assert.equal(observedBoundary(p,top,dataset,2).score,null);
 assert.equal(observedBoundary(p,{...record,lastCandidateScore:null},dataset,1).pending,690);
 assert.equal(observedBoundary(p,{...top,lastVolunteerNo:2,lastCandidateScore:724},dataset,2).score,725);
});

test('目标校的六年原表按年度匹配，屏蔽跨站或异常地址',()=>{
 const list=officialLineGuide(dataset,record);
 assert.equal(list.match(/<li>/g).length,6);
 assert.equal(list.match(/<a /g).length,18);
 assert.match(list,/公办 492 · 民办 412/);
 assert.match(list,/452/);
 assert.ok(!officialLineGuide({...dataset,sources:dataset.sources.map(x=>({...x,url:'https://gzzk.gz.gov.cn.example.org/'}))},record).includes('href'));
});
