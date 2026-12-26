import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {backupCheck,canBackUp,evaluatePlan} from '../../guangzhou-zhongkao/engine.js';
import {autonomousHistory} from '../../guangzhou-zhongkao/autonomous-history.js';
import {cityTuition} from '../../guangzhou-zhongkao/school-service.js';
import {bucketFor,feederRows} from '../../guangzhou-zhongkao/feeder-records.js';

const read=f=>JSON.parse(fs.readFileSync(new URL('../../guangzhou-zhongkao/data/'+f+'.json',import.meta.url)));
const full=[2,3,4].flatMap(batch=>Array.from({length:batch===2?3:6},(_,i)=>({
  key:batch+'-'+i,schoolId:'school-'+batch+i,schoolName:'测试'+batch+i+'中学',batch,position:i+1,ownership:'公办',annualFee:2350,boarding:true
})));
const student={mode:'forecast',score:660,riskPreference:'均衡',boardingPreference:'需要住宿',maxAnnualFee:3000,ownershipPreference:'公办'};
const sim=(rows,options={})=>({mode:'forecast',noneProbability:1,slotResults:rows.map(r=>({...r,state:'forecast',
  chance:86,tier:'保底',backup:backupCheck(passing(r.batch)), ...options[r.key]}))});
const passing=batch=>({batch,tier:'保底',lowerScoreCheck:{score:650,bufferScore:640,checks:[2024,2025,2026].map(year=>({year,state:'pass',bufferPass:true}))}});

test('保底须连续三年在下限、下限减10分、当前顺位都能明确投档',()=>{
  const valid=passing(4);
  assert.ok(backupCheck(valid).ok);
  for(const state of ['uncertain','no-data','fail']){
    const low=passing(3);
    low.lowerScoreCheck.checks[1].state=state;
    assert.equal(backupCheck(low).ok,false);
  }
  let low=passing(4);
  low.lowerScoreCheck.checks[0].bufferPass=false;
  assert.equal(backupCheck(low).ok,false);
  assert.ok(!backupCheck({...valid,planShift:true}).ok);
  assert.ok(!backupCheck({...valid,programChange:true}).ok);
  low.lowerScoreCheck.checks.shift();
  assert.ok(!backupCheck(low).ok);
  assert.ok(!canBackUp({...valid,batch:2,backup:{ok:true}}));
});

test('名额志愿不能替三四批凑冲稳保；已有心愿不鼓励硬加冲刺',()=>{
  const result=sim(full,{'2-0':{tier:'冲刺',chance:30},'2-1':{tier:'匹配',chance:55},'2-2':{tier:'匹配',chance:60}});
  let scored=evaluatePlan(student,full,result);
  assert.deepEqual(scored.tierCounts,{冲刺:0,匹配:0,保底:12});
  assert.ok(scored.dimensions.structure<25);
  assert.equal(scored.acceptableSafeCount,12);
  const withWish={...student,wishSchoolId:full[3].schoolId};
  scored=evaluatePlan(withWish,full,result);
  assert.equal(scored.dimensions.structure,25);
  assert.ok(!scored.improvements.some(i=>i.action.includes('冲刺')));
  assert.equal(evaluatePlan({...withWish,score:520},full,result).total,scored.total);
});

test('前面志愿抢先录取时优先说明心愿影响，同批可前移，跨批先核对',()=>{
  const p={...student,wishSchoolId:full[4].schoolId};
  const same=evaluatePlan(p,full,sim(full,{'3-1':{blockedBy:[{key:'3-0',count:3700}]}}));
  assert.equal(same.wishAction,'promote');
  assert.match(same.wishConflict,/第3批第1志愿/);
  assert.ok(same.total<100);
  const earlier=evaluatePlan(p,full,sim(full,{'3-1':{blockedBy:[{key:'2-1',count:900}]}}));
  assert.equal(earlier.wishAction,'review');
  assert.match(earlier.wishConflict,/第2批第2志愿/);
  const fourth=full.slice(-6);
  const score=evaluatePlan({...student,wishSchoolId:fourth[0].schoolId},fourth,sim(fourth));
  assert.equal(score.dimensions.utilization,15);
});

test('超出预算、学费不明、无床位、仅要公办、排除学校，均不能充当保底',()=>{
  for(const patch of [{annualFeeMax:3200},{annualFee:null},{boarding:false},{boarding:null},{ownership:'民办'},{schoolName:'不愿去'}]){
    const rows=[{...full[3],...patch}];
    const score=evaluatePlan({...student,excludedSchools:['不愿去']},rows,sim(rows));
    assert.equal(score.acceptableSafeCount,0);
    assert.ok(score.total<=69);
  }
});
test('历史复盘和没有可比较情景时不给数字评分',()=>{
  for(const patch of [{mode:'replay'},{mode:'forecast',dataInsufficient:true}]){
    assert.equal(evaluatePlan(student,[],{...patch,slotResults:[]}).total,null);
  }
});

test('往年自招分项与近年合成分分开，保留广雅同分序号；旧名不分摊到新校区',()=>{
  const results=read('autonomous-results');
  const group=name=>results.records.filter(r=>r.schoolName===name);
  assert.equal(results.records.length,236);
  for(const row of results.records){
    assert.ok(row.schoolId && row.sourceUrl.startsWith('https://gzzk.gz.gov.cn/'));
    if(row.year<2025)assert.equal(row.householdCompositeScore,undefined);
  }
  const first=group('华南师范大学附属中学').find(r=>r.year===2022);
  assert.deepEqual(first.household,{assessment:59,exam:764,tieRank:23});
  assert.equal(first.nonHousehold,null);
  assert.ok(!group('华南师范大学附属中学（石牌校区）').some(r=>r.year===2022));
  assert.match(autonomousHistory([first]),/校考 59 · 中考 764 · 同分序号 23/);
  const gy=autonomousHistory(group('广东广雅中学（荔湾校区）'));
  assert.match(gy,/90.6148/);
  assert.match(gy,/同分序号为 14/);
  assert.match(autonomousHistory(group('广州天省实验学校')),/民办统一/);
});

test('公办学费只用适用范围明确的收费标准',()=>{
  const school=read('schools').find(s=>s.name==='广州市培正中学');
  assert.equal(cityTuition(school),2350);
  for(const patch of [{ownership:'民办'},{administrativeAffiliation:'省属'},{name:'中外合作项目'},{planGuide:null}]){
    assert.equal(cityTuition({...school,...patch}),null);
  }
});

test('所在初中数据分片能还原历年录取结果，混版本应拒绝',()=>{
  const data={schools:read('schools'),sourceSchools:read('source-schools'),manifest:read('manifest')};
  const junior=data.sourceSchools.find(s=>s.quotaTotal2026>0).id;
  const shard=read('feeder-'+bucketFor(junior));
  const result=feederRows(shard,junior,data);
  assert.ok(result.length>0);
  for(const r of result){
    assert.equal(junior,r.sourceSchoolId);
    assert.ok(r.quota>0 && r.planPage>0 && r.sourcePage>0);
    assert.equal(r.admittedCount,null);
  }
  assert.throws(()=>feederRows({...shard,version:'old'},junior,data),/版本/);
  assert.throws(()=>bucketFor('..'),/编号/);
});
