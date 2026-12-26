import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {simulateOutcomes,evaluatePlan} from '../../guangzhou-zhongkao/engine.js';
import {openFallbackSlots,checkFallback,fallbackText,compareFallbacks} from '../../guangzhou-zhongkao/backup-proposal.js';
import {familyDestinations} from '../../guangzhou-zhongkao/wish-plan.js';
const get=name=>JSON.parse(fs.readFileSync(new URL('../../guangzhou-zhongkao/data/'+name+'.json',import.meta.url),'utf8'));
const dataset={manifest:get('manifest'),bands:get('score-bands'),lines:get('control-lines'),admissions:get('admissions'),schools:get('schools')};
const profile={mode:'forecast',targetYear:2027,candidateType:'户籍生',referenceGrade:'C',score:699,scoreLow:694,scoreHigh:704,
  schoolDistrict:'越秀区',admissionDistrict:'越秀区',householdDistrict:'越秀区',riskPreference:'均衡',notAdmittedFirstBatch:true,
  ownershipPreference:'公办',acceptedSchoolIds:[]};
const school=(name,batch=3)=>{
  const record=dataset.admissions.find(r=>r.year===2026&&r.batch===batch&&r.schoolName===name&&r.candidateType==='户籍生');
  assert.ok(record,name);
  const {schoolName,schoolId,ownership}=record;
  return {schoolName,schoolId,ownership,batch};
};
const simulate=(plan,seed,n)=>simulateOutcomes(profile,plan,dataset,seed,n);
const plan=[2,3,4].flatMap(batch=>Array.from({length:batch===2?3:6},(_,i)=>({key:'b'+batch+'-'+(i+1),batch,position:i+1,schoolId:'',schoolName:''})));
Object.assign(plan[3],school('广州市培正中学'));
Object.assign(plan[4],school('广州市第十六中学'));
profile.wishSchoolId=plan[3].schoolId;
const analysis=simulate(plan,20260722,10000);
const score=evaluatePlan(profile,plan,analysis);
const candidate=school('广州市第十三中学',4);
const propose=(sim=simulate,source=candidate)=>checkFallback(profile,plan,analysis,score,plan[9],source,sim);
test('越秀实际校区：同组1万次对照不牺牲心愿校，未授权不代选认可，不修改原表',()=>{
  const previous=structuredClone({plan,profile});
  const proposed=propose();
  assert.ok(proposed);
  assert.equal(proposed.change.wishFrom,proposed.change.wishTo);
  assert.ok(proposed.to<proposed.from);
  assert.equal(proposed.added,proposed.from-proposed.to);
  assert.equal(proposed.score>=score.total,true);
  assert.equal(proposed.draft[9].schoolId,candidate.schoolId);
  assert.equal(familyDestinations(profile,proposed.draft,proposed.after).accepted,0);
  assert.deepEqual({plan,profile},previous);
  assert.match(fallbackText(proposed),/第4批第1志愿.*第十三中学/);
});
test('不在第四批心愿校前插入、不替换认可尾项、不跳过空位',()=>{
  const draft=structuredClone(plan);
  Object.assign(draft[9],candidate);
  const fourth={...profile,wishSchoolId:candidate.schoolId};
  assert.deepEqual(openFallbackSlots(fourth,draft).map(r=>r.key),['b4-2']);
  Object.assign(draft[11],{schoolId:'another'});
  assert.equal(openFallbackSlots(fourth,draft).length,0);
  for(const s of draft.filter(s=>s.batch===4&&!s.schoolId))s.schoolId=s.key;
  assert.deepEqual(openFallbackSlots({...fourth,acceptedSchoolIds:[draft.at(-1).schoolId]},draft),[]);
});
test('不同种子、不同可用历史、同校、学费或数据不足时都不得采纳备选',()=>{
  assert.equal(propose((q,s,n)=>simulate(q,s+1,n)),null);
  assert.equal(propose((q,s,n)=>({...simulate(q,s,n),usableYears:[2024]})),null);
  assert.equal(propose((q,s,n)=>({...simulate(q,s,n),dataInsufficient:true})),null);
  assert.equal(propose(simulate,{...candidate,schoolId:plan[3].schoolId}),null);
  assert.equal(propose(simulate,{...candidate,ownership:'民办'}),null);
  assert.equal(checkFallback({...profile,maxAnnualFee:1000},plan,analysis,score,plan[9],candidate,simulate),null);
  assert.equal(compareFallbacks([null]),null);
});
test('候选优先减少整表落空，同次数优先用空位，不能为分数放弃心愿',()=>{
 const c={to:2,score:86,target:{}},d={to:2,score:98,target:{schoolId:'used'}},e={to:6,score:100,target:{}};
 assert.equal(compareFallbacks([d,e,c,null]),c);
 const bad=(q,s,n)=>{
   const a=simulate(q,s,n);
   const from=a.outcomes.find(o=>o.slot?.schoolId===profile.wishSchoolId),to=a.outcomes.find(o=>o.slot?.schoolId===candidate.schoolId);
   from.count--;to.count++;
   return a;
 };
 assert.equal(propose(bad),null);
});
