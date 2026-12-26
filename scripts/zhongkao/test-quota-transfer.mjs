import test from 'node:test';
import assert from 'node:assert/strict';
import {transferIssue,transferProfile,quotaDraftFor,districtReview,reviewKey,quotaSelectionIssue} from '../../guangzhou-zhongkao/quota/transfer.js';

const manifest={years:[2021,2022,2023,2024,2025,2026],latestAdmissionYear:2026};
const s={id:'junior',quotaHistory:{2026:{district:'海珠区',total:12},2025:{district:'海珠区',total:10}}};
test('区不一致时须显式核对，原方案、户籍不变，第二批按所选初中',()=>{
  const p={schoolDistrict:'天河区',householdDistrict:'越秀区',admissionDistrict:'天河区',score:672};
  const junior={id:'y',quotaHistory:{2026:{district:'越秀区',total:8}}};
  const result=districtReview(p,junior,2026,manifest);
  assert.equal(result.area,'越秀区');
  assert.equal(p.schoolDistrict,'天河区');
  assert.match(transferIssue(p,junior,2026,manifest),/学籍区/);
  const next=transferProfile(result.corrected,junior,2026,manifest);
  assert.deepEqual([next.schoolDistrict,next.admissionDistrict,next.householdDistrict,next.score],['越秀区','越秀区','越秀区',672]);
  assert.equal(districtReview(next,junior,2026,manifest),null);
  assert.equal(districtReview({...p,crossDistrict:true},s,2026,manifest).corrected.crossDistrict,false);
  const cross=districtReview({...p,crossDistrict:true,householdDistrict:'黄埔区'},s,2026,manifest).corrected;
  assert.deepEqual([cross.admissionDistrict,cross.crossDistrict],['黄埔区',true]);
});
test('调整学籍区不能绕过其他资格、无名额及不符年份',()=>{
  const p={schoolDistrict:'天河区'};
  for(const reason of [{candidateType:'随迁子女'},{candidateType:'仅民办'},{notAdmittedFirstBatch:false},{referenceGrade:'E'},{crossDistrict:true}])
    assert.equal(districtReview({...p,...reason},s,2026,manifest),null);
  assert.equal(districtReview(p,s,2025,manifest),null);
  assert.equal(districtReview(p,{quotaHistory:{2026:{district:'海珠区',total:0}}},2026,manifest),null);
});
test('核对有效范围限定到同版本方案、年度、初中和考生条件',()=>{
  const ws={activePlanId:'a',plans:[{id:'a',savedAt:'v1',profile:{schoolDistrict:'天河区'}}]};
  const key=()=>reviewKey(ws,2026,'j'),original=key();
  assert.notEqual(original,reviewKey(ws,2025,'j'));
  assert.notEqual(original,reviewKey(ws,2026,'k'));
  ws.plans[0].savedAt='v2';assert.notEqual(original,key());
  ws.plans[0].savedAt='v1';ws.plans[0].profile.schoolDistrict='越秀区';assert.notEqual(original,key());
});
test('第二批草稿及合并复用同一选校校验',()=>{
  const rows=[{schoolId:'a',cutoffScore:600},{schoolId:'b',cutoffScore:null},{schoolId:'c',cutoffScore:630}];
  const issue=(p,profile={})=>quotaSelectionIssue(profile,p,rows);
  assert.equal(issue(['a','c','']),'');
  assert.match(issue(['','','']),/至少/);
  assert.match(issue(['a','a','']),/重复/);
  assert.match(issue(['','c','']),/连续/);
  assert.match(issue(['b','','']),/分数/);
  assert.match(issue(['a','',''],{rejectedSchoolIds:['a']}),/排除/);
});
test('未填过估分和户籍区时不推断；学籍来自选定年度的初中',()=>{
  const p=transferProfile({},s,2026,manifest);
  assert.equal(p.admissionDistrict,'海珠区');
  assert.equal(p.schoolDistrict,'海珠区');
  assert.equal(p.householdDistrict,'');
  assert.deepEqual([p.scoreLow,p.score,p.scoreHigh],[null,null,null]);
  assert.equal(p.quotaEligible,true);
});
test('跨区：第二批按学籍，三四批保留已办理的户籍升学区，不能借其他区初中',()=>{
  const p={schoolDistrict:'海珠区',crossDistrict:true,householdDistrict:'黄埔区',admissionDistrict:'黄埔区',score:686};
  const next=transferProfile(p,s,2026,manifest);
  assert.deepEqual([next.sourceSchoolId,next.admissionDistrict,next.schoolDistrict,next.score],['junior','黄埔区','海珠区',686]);
  assert.throws(()=>transferProfile({...p,schoolDistrict:'越秀区'},s,2026,manifest),/学籍区/);
  assert.match(transferIssue({candidateType:'随迁子女'},s,2026,manifest),/随迁/);
  assert.match(transferIssue({notAdmittedFirstBatch:false},s,2026,manifest),/第一批/);
  assert.match(transferIssue({referenceGrade:'E'},s,2026,manifest),/参考科目/);
});
test('只可将与当前模式和方案一致的名额带入模拟',()=>{
  assert.match(transferIssue({},s,2025,manifest),/仅供查询/);
  const profile={mode:'replay',targetYear:2025,quotaEligible:true,sourceSchoolId:s.id};
  assert.equal(transferIssue(profile,s,2025,manifest),'');
  const active={id:'a',savedAt:'v2',profile,plan:[{batch:2,position:1,schoolId:'real'}]};
  const ws={activePlanId:'a',plans:[active],quotaDraft:{year:2025,forPlan:'a',forSavedAt:'v1',sourceSchoolId:'stale',selections:['wrong'],confirmed:true}};
  assert.equal(quotaDraftFor(ws,manifest).sourceSchoolId,'junior');
  assert.deepEqual(quotaDraftFor(ws,manifest).selections,['real','','']);
  ws.quotaDraft.forSavedAt='v2';
  assert.equal(quotaDraftFor(ws,manifest).sourceSchoolId,'stale');
  ws.quotaDraft.forPlan='b';
  assert.equal(quotaDraftFor(ws,manifest).sourceSchoolId,'junior');
});
