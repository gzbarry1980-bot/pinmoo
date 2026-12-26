import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {simulateOutcomes,replayPlan,selectRecord,gradientIndex,qualificationIssue,sameAdmissionRegion,evaluatePlan} from '../../guangzhou-zhongkao/engine.js';
import {declineChoice,wishDiagnosis,estimatedRange,referenceTarget,scoreSummary,retainedChoices,preferenceChange,familyDestinations,familyOptions,protectPreferences,wishSlot,prioritizeWish,wishReview,compareWishScores,matchesConstraints,estimateTargetScore} from '../../guangzhou-zhongkao/wish-plan.js';
test('空白估分只用于目标校反查，部分输入、真实零分和复盘分分别处理',()=>{
  const range=(values={})=>estimatedRange(new Map(Object.entries({mode:'forecast',...values})));
  const blank=range();
  assert.ok(Object.values(blank).every(Number.isNaN));
  const target=referenceTarget({mode:'forecast',...blank});
  assert.equal(target.currentScore,null);
  assert.equal(scoreSummary(target),'估分待填');
  assert.equal(scoreSummary({scoreLow:null,scoreHigh:null}),'估分待填');
  const half=range({scoreLow:'680'});
  assert.ok(Number.isNaN(referenceTarget({mode:'forecast',...half}).currentScore));
  assert.equal(scoreSummary(half),'估分待填');
  assert.deepEqual(range({scoreLow:'680',scoreHigh:'701'}),{scoreLow:680,scoreHigh:701,score:691});
  const zero=range({scoreLow:'0',scoreHigh:'0'});
  assert.equal(referenceTarget({mode:'forecast',...zero}).currentScore,0);
  assert.equal(scoreSummary(zero),'0分');
  assert.equal(scoreSummary({mode:'replay',...range({mode:'replay',score:'0',scoreLow:681})}),'当年 0 分');
  assert.equal(scoreSummary({mode:'replay',...range({mode:'replay',score:'',scoreLow:681})}),'当年成绩待填');
});

import {latestRuleNote,decisionRisks} from '../../guangzhou-zhongkao/decision-experience.js';
import {historyFor,schoolReferenceRows} from '../../guangzhou-zhongkao/school-service.js';
import {buildIntentDraft,intentIssues} from '../../guangzhou-zhongkao/intent-planner.js';
import {parseAnonymousPlan} from '../../guangzhou-zhongkao/workspace-store.js';
import {quotaEvidenceGuard} from './historic-quotas.mjs';
import {validateControls} from './annual-plan-history.mjs';
const get=name=>JSON.parse(fs.readFileSync(new URL('../../guangzhou-zhongkao/data/'+name+'.json',import.meta.url),'utf8'));
const base={manifest:get('manifest'),bands:get('score-bands'),lines:get('control-lines'),admissions:get('admissions'),schools:get('schools')};
const p={mode:'forecast',targetYear:2027,candidateType:'户籍生',referenceGrade:'C',score:710,scoreLow:700,scoreHigh:720,
  schoolDistrict:'海珠区',admissionDistrict:'海珠区',householdDistrict:'黄埔区',riskPreference:'均衡',notAdmittedFirstBatch:true};
const empty=()=>[2,3,4].flatMap(batch=>Array.from({length:batch===2?3:6},(_,i)=>({key:'b'+batch+'-'+(i+1),batch,position:i+1,schoolId:'',schoolName:''})));
const slot=(name,pos=1,batch=3)=>({batch,position:pos,key:'b'+batch+'-'+pos,schoolName:name,schoolId:base.schools.find(t=>t.name===name)?.id||name});
function actual(name,year,profile=p,batch=3){
  const rows=base.admissions.filter(t=>t.year===year&&t.batch===batch&&t.schoolName===name);
  return selectRecord(rows,profile,slot(name,1,batch));
}
const fake=(name,cutoffScore,lastVolunteerNo=1,extra={})=>({year:2026,scope:'全市',candidateType:'户籍生',cutoffScore,
  cutoffTieRank:5,lastVolunteerNo,lastCandidateScore:cutoffScore,lastCandidateTieRank:5,schoolName:name,schoolId:name,batch:3,...extra});
const mini=admissions=>({...base,schools:[],admissions,manifest:{years:[2026],latestAdmissionYear:2026}});
test('官方广州实验中学例：区属口径、随迁学籍、老三区',()=>{
  assert.equal(actual('广州实验中学',2025).cutoffScore,691);
  assert.equal(actual('广州实验中学',2025,{...p,admissionDistrict:'黄埔区',crossDistrict:true}).cutoffScore,672);
  assert.equal(actual('广州实验中学',2025,{...p,admissionDistrict:'黄埔区',candidateType:'随迁子女'}),null);
  assert.equal(actual('广州实验中学',2025,{...p,schoolDistrict:'黄埔区',candidateType:'随迁子女'}).cutoffScore,672);
  assert.ok(sameAdmissionRegion('荔湾区','海珠区'));
  assert.equal(actual('广州市培正中学',2026).candidateType,'户籍生');
  assert.equal(actual('广州市第七中学（桂花校区）',2025).candidateType,'户籍生');
  assert.equal(actual('广州市培英中学（鹤洞校区）',2025).candidateType,'外区生');
  assert.equal(actual('广州市第九十七中学',2021,{...p,admissionDistrict:'天河区'}),null);
  assert.ok(actual('广州市香江中学',2026,{...p,candidateType:'随迁子女'},4)?.unifiedThreshold);
});
test('逐年等级、梯度与先录规则',()=>{
  assert.deepEqual([492,491,452,451,412,411].map(v=>gradientIndex(v,base.lines[2026])),[7,8,8,9,9,10]);
  const year=2023,name='广州市培正中学',row=actual(name,year);
  assert.ok(qualificationIssue({...p,targetYear:year,referenceGrade:'D'},slot(name),null,[row]));
  assert.equal(qualificationIssue({...p,targetYear:2026,referenceGrade:'D'},slot(name),null,[actual(name,2026)]),'');
  assert.ok(qualificationIssue({...p,notAdmittedFirstBatch:false},slot('x')));
  assert.ok(qualificationIssue({...p,quotaEligible:true,sourceSchoolId:'j',referenceGrade:'D'},slot('x',1,2),{schoolDesignation:'国家级示范性普通高中'}));
  assert.ok(qualificationIssue({...p,quotaEligible:true,sourceSchoolId:'j',referenceGrade:'E'},slot('x',1,2)));
  assert.ok(qualificationIssue({...p,quotaEligible:true,sourceSchoolId:'j',candidateType:'随迁子女'},slot('x',1,2)));
});
test('高梯度优先，同梯度按末位志愿，再比末位分和同分序号',()=>{
  const inputs={...p,score:715,mode:'replay',targetYear:2026};
  const data=mini([fake('甲',717),fake('乙',712),fake('丙',698)]);
  const plan=[slot('甲'),slot('乙',2),slot('丙',3)];
  const result=replayPlan(inputs,plan,data);
  assert.deepEqual(result.slotResults.map(t=>t.state),['fail','fail','pass']);
  assert.match(result.slotResults[1].reason,/已完成计划/);
  assert.match(result.slotResults[2].reason,/梯度优先/);
  const tight=mini([fake('甲',715),fake('乙',690),fake('丙',670)]);
  assert.deepEqual(replayPlan(inputs,plan,tight).slotResults.map(t=>t.state),['uncertain','conditional','stopped']);
  assert.equal(replayPlan({...inputs,tieRank:5},plan,tight).admitted.schoolId,'甲');
  assert.equal(replayPlan({...inputs,tieRank:6},plan,tight).admitted.schoolId,'乙');
});
test('心愿校前移和分数对照，用同一组试次，不改原稿',()=>{
  const profile={...p,wishSchoolId:'乙'};
  const plan=[slot('甲'),slot('乙',2),slot('丙',3)];
  const before=JSON.stringify(plan);
  const dataset=mini([fake('甲',706),fake('乙',690,2),fake('丙',650)]);
  const simulate=(inputs,slots,seed,n)=>simulateOutcomes(inputs,slots,dataset,seed,n);
  const result=simulate(profile,plan,13,10000);
  assert.deepEqual(simulate(profile,plan,13,10000),result);
  const report=wishReview(profile,plan,result,(draft,seed,n)=>simulate(profile,draft,seed,n));
  assert.ok(report.blockedCount>0);
  assert.equal(report.row.viableCount,report.blockedCount+report.row.admittedScenarioCount);
  assert.ok(report.alternative.change>0);
  assert.equal(report.alternative.draft[0].schoolId,'乙');
  const table=compareWishScores(profile,plan,result,simulate);
  assert.deepEqual(table.map(r=>r.score),[705,710,715,720]);
  assert.equal(table[1].totalCount,report.totalCount);
  const diagnosis=wishDiagnosis(report,result,table);
  assert.equal(diagnosis.lead,'earlier');
  assert.equal(diagnosis.rows.reduce((n,r)=>n+r.count,0),10000);
  assert.equal(result.wishTrace.earlier,report.blockedCount);
  assert.match(diagnosis.why[0],/第一：多/);
  assert.match(diagnosis.why[1],/5 分：少/);
  assert.equal(wishDiagnosis(report,{...result,iterations:100}),null);
  assert.ok(table[0].totalCount>table[3].totalCount);
  assert.equal(JSON.stringify(plan),before);
  assert.equal(result.outcomes.reduce((n,r)=>n+r.count,0),10000);
  assert.equal(estimateTargetScore(n=>n>=681?62:30,60),681);
});
test('第四批心愿校对照前批留空：不自动删校，同时报出认可去向和落空的代价',()=>{
  const profile={...p,wishSchoolId:'乙',acceptedSchoolIds:['甲']};
  const plan=[slot('甲'),slot('乙',1,4)];
  const initial=structuredClone(plan);
  const data=mini([fake('甲',680),fake('乙',706,1,{batch:4})]);
  const simulate=(draft,seed,n)=>simulateOutcomes(profile,draft,data,seed,n,true);
  const result=simulate(plan,13,10000);
  const report=wishReview(profile,plan,result,simulate);
  assert.equal(report.alternative,null);
  const [check]=report.batchChecks;
  assert.equal(check.batch,3);
  assert.equal(check.accepted,1);
  assert.ok(check.to>check.from);
  assert.ok(check.noneTo>check.noneFrom);
  assert.equal(check.familyTo+check.noneTo,10000);
  assert.equal(check.familyFrom+check.noneFrom,10000);
  assert.deepEqual(plan,initial);
  assert.equal(check.draft,undefined);
  assert.match(wishReview(profile,plan,result,(d,s,n)=>simulate(d,s+1,n)).batchChecks[0].skipped,/变化/);
  const lost=simulate([slot('空白'),slot('乙',1,4)],13,10000);
  assert.match(wishReview(profile,[slot('空白'),slot('乙',1,4)],lost,simulate).batchChecks[0].skipped,/缺口/);
});
test('心愿校结果互斥：最低分、同梯度顺序、末位分、同分未定和前校阻挡',()=>{
  for(const [record,lead] of [
    [fake('乙',711),'below'],[fake('乙',680),'order'],
    [fake('乙',680,2,{lastCandidateScore:711}),'lastScore'],[fake('乙',710,2),'uncertain']
  ]){
    const profile={...p,scoreLow:710,scoreHigh:710,wishSchoolId:'乙'};
    const plan=[slot('甲'),slot('乙',2)];
    const data=mini([fake('甲',735),record]);
    const result=simulateOutcomes(profile,plan,data);
    const report=wishReview(profile,plan,result);
    const diagnosis=wishDiagnosis(report,result);
    assert.equal(diagnosis.lead,lead);
    assert.equal(result.wishTrace[lead]+result.wishTrace.admitted,10000);
    if(lead==='uncertain')assert.ok(result.wishTrace.admitted>0);
    const unlabelled=simulateOutcomes({...profile,wishSchoolId:''},plan,data);
    assert.equal(unlabelled.wishTrace,undefined);
    assert.deepEqual(unlabelled.outcomes,result.outcomes);
    assert.deepEqual(unlabelled.slotResults,result.slotResults);
  }
});
test('同校二批和三批可两次尝试；最终到校只计一次',()=>{
  const profile={...p,wishSchoolId:'甲',quotaEligible:true,sourceSchoolId:'初中'};
  const plan=[slot('甲',1,2),slot('甲'),slot('丙',2)];
  const dataset={...mini([fake('甲',695),fake('丙',675)]),allocations:[fake('甲',710,1,{batch:2,sourceSchoolId:'初中'})]};
  const result=simulateOutcomes(profile,plan,dataset);
  assert.equal(result.outcomes.length,1);
  assert.equal(result.outcomes[0].paths.length,2);
  assert.equal(result.outcomes[0].count,10000);
  const review=wishReview(profile,plan,result);
  assert.equal(review.totalCount,10000);
  assert.equal(result.wishTrace.admitted,10000);
  assert.equal(wishDiagnosis(review,result).lead,'admitted');
  assert.equal(review.blockedCount,0);
  assert.ok(review.sameSchoolOverlap>0);
  assert.equal(wishSlot(profile,plan).batch,3);
  assert.ok(!evaluatePlan(profile,plan,result).suggestions.some(s=>/同批次重复/.test(s)));
  assert.deepEqual(prioritizeWish(plan,wishSlot(profile,plan)),plan);
});
test('最近一年志愿优先和多年模拟结论不同时指出具体位置，不覆盖模拟或同分待定',()=>{
  const profile={...p,score:690,scoreLow:690,scoreHigh:690,wishSchoolId:'甲'};
  const plan=[slot('甲',2)];
  const data=mini(base.manifest.years.map(year=>fake('甲',year===2026?680:580,1,{year})));
  data.manifest=base.manifest;
  const result=simulateOutcomes(profile,plan,data);
  const row=result.slotResults[0];
  assert.ok(row.chance>50);
  assert.equal(row.historicalEvidence.lastCheck.state,'fail');
  assert.equal(row.historicalEvidence.lastCheck.disagrees,true);
  assert.match(latestRuleNote(row),/同梯度.*第1志愿.*两种判断不同/);
  assert.ok(decisionRisks(profile,result,{}).some(s=>s.includes('第3批第2志愿 · 甲')));
  const tie=simulateOutcomes({...profile,score:680,scoreLow:680,scoreHigh:680},[slot('甲')],data).slotResults[0];
  assert.equal(tie.historicalEvidence.lastCheck.disagrees,false);
  assert.match(latestRuleNote(tie),/结果待定/);
});
test('民办新校折算不能击穿旧年度最低控制线，也不能用估算年份冒充保底证据',()=>{
  const profile={...p,score:450,scoreLow:450,scoreHigh:450,wishSchoolId:'甲',candidateType:'仅民办'};
  const plan=[slot('甲',1,4)];
  const target=fake('甲',412,6,{ownership:'民办',batch:4,unifiedThreshold:true});
  const other={...target,schoolId:'乙',year:2025,cutoffScore:487,lastCandidateScore:487};
  const bands=[2025,2026].flatMap(year=>[400,750].map(score=>({year,score,cumulativeRatio:score===400?.83:.02})));
  const d={...mini([target,other]),manifest:{years:[2025,2026],latestAdmissionYear:2026},bands};
  const result=simulateOutcomes(profile,plan,d);
  const row=result.slotResults[0];
  assert.equal(row.yearsWithData,1);
  assert.equal(row.confidence,'低');
  assert.equal(row.backup.ok,false);
  assert.ok(row.imputedRatio>.4&&row.imputedRatio<.5);
  assert.equal(result.wishTrace.below,Math.round(row.imputedRatio*result.iterations));
  assert.ok(row.notes.some(note=>/2025年.*控制线/.test(note)));
  const boundary=simulateOutcomes({...profile,score:487,scoreLow:487,scoreHigh:487},plan,d);
  assert.ok(boundary.wishTrace.uncertain>0);
  assert.equal(boundary.wishTrace.below,0);
  assert.equal(target.cutoffScore,412);
});
test('名额分配无法跨初中插值；缺年不算该志愿单独失败',()=>{
  const profile={...p,quotaEligible:true,sourceSchoolId:'初中'};
  const plan=[slot('甲',1,2),slot('丙')];
  const good=fake('甲',580,1,{batch:2,sourceSchoolId:'初中'}),other={...good,sourceSchoolId:'另一初中',year:2025};
  const dataset={...mini([fake('丙',600),fake('丙',600,1,{year:2025})]),manifest:{years:[2025,2026],latestAdmissionYear:2026},allocations:[good,other]};
  const result=simulateOutcomes(profile,plan,dataset);
  const row=result.slotResults[0];
  assert.ok(row.validTrials>0&&row.validTrials<result.iterations);
  assert.equal(row.chance,95);assert.equal(row.imputedRatio,0);
  assert.equal(row.validTrials,row.viableCount);
  assert.deepEqual(row.usableYears,[2026]);
  const sliced={...dataset,manifest:{...dataset.manifest,coverage:{2025:{batch2:5},2026:{batch2:6}}},allocations:[good]};
  const partial=simulateOutcomes(profile,plan,sliced);
  assert.deepEqual(partial.usableYears,[2025,2026]);
  assert.deepEqual(partial.slotResults[0].usableYears,[2026]);
  assert.deepEqual(partial.slotResults[1].usableYears,[2025,2026]);
  assert.deepEqual(partial.outcomes,result.outcomes,'只加载本初中的分片与整表结果一致');
  const noQuota=simulateOutcomes(profile,plan,{...sliced,allocations:[]});
  assert.deepEqual(noQuota.usableYears,[2025,2026]);
  assert.equal(noQuota.slotResults[0].state,'no-data');
  assert.equal(noQuota.slotResults[1].validTrials,noQuota.iterations);
  assert.deepEqual(simulateOutcomes(profile,plan.slice(1),sliced).outcomes,noQuota.outcomes);
  const absent=simulateOutcomes(profile,plan,{...dataset,allocations:[{...good,year:2025},{...good,cutoffScore:null}]});
  assert.equal(absent.slotResults[0].state,'no-data');
  assert.equal(absent.slotResults[0].chance,undefined);
  assert.equal(absent.outcomes[0].slot.schoolId,'丙');
});
test('意向校按资格和家庭条件解释，估分不构成硬性禁止',()=>{
  const pub=fake('本区学校',740,1,{ownership:'公办',localDistrict:'越秀区'});
  const move={...pub,candidateType:'随迁子女'};
  const out=fake('外区学校',720,1,{ownership:'公办',localDistrict:'黄埔区'});
  const pri=fake('民办学校',630,1,{ownership:'民办',unifiedThreshold:true});
  const program=fake('单列国际部',650,1,{ownership:'民办',unifiedThreshold:true});
  const d={...mini([pub,move,out,pri,program]),schools:[pub,out,pri,program].map(r=>({id:r.schoolId,ownership:r.ownership,boarding:r!==pri,annualFee:r===pri?50000:2000}))};
  assert.equal(intentIssues(d,{...p,score:450}).get(pub.schoolId),'');
  assert.match(intentIssues(d,{...p,ownershipPreference:'公办'}).get(pri.schoolId),/公办/);
  assert.match(intentIssues(d,{...p,boardingPreference:'需要住宿'}).get(pri.schoolId),/没有宿位/);
  assert.match(intentIssues(d,{...p,maxAnnualFee:30000}).get(pri.schoolId),/超出预算/);
  assert.match(intentIssues(d,{...p,excludedSchools:['本区']}).get(pub.schoolId),/排除/);
  assert.match(intentIssues(d,p).get(program.schoolId),/单列/);
  assert.match(intentIssues(d,{...p,candidateType:'随迁子女'}).get(out.schoolId),/学籍/);
  const migrant={...p,candidateType:'仅民办'};
  assert.equal(intentIssues(d,migrant).get(pri.schoolId),'');
  assert.match(intentIssues(d,migrant).get(pub.schoolId),/民办/);
  assert.equal(actual('广州市培正中学',2026,migrant),null);
  assert.match(qualificationIssue({...migrant,quotaEligible:true,sourceSchoolId:'x'},slot('公办',1,2)),/资格/);
  assert.equal(selectRecord([move],migrant,pub),null);
  assert.equal(historyFor(d,pri.schoolId,{candidateType:'仅民办'})[0],pri);
  assert.deepEqual(schoolReferenceRows(d,pub.schoolId,{},migrant),[]);
  assert.deepEqual(historyFor(d,pub.schoolId,{candidateType:'仅民办'}),[]);
});
test('后选的心愿校优先占三批；只有四批可选时避免把跨批备选放在它前面',()=>{
  const simulate=()=>({outcomes:[],noneProbability:0,slotResults:[]});
  const three=fake('早',680), both=fake('跨批',670),first=fake('心愿',705);
  const choices=[both,{...both,batch:4},first,{...first,batch:4},three];
  const generate=records=>buildIntentDraft({records,selections:[{id:'跨批'},{id:'早'},{id:'心愿',priority:true}],emptyPlan:empty(),simulate});
  const t=generate(choices);
  assert.equal(t.draft.find(s=>s.batch===3&&s.position===1).schoolId,'心愿');
  const f=generate(choices.filter(s=>s!==first));
  assert.deepEqual(f.draft.filter(s=>s.schoolId).map(s=>s.schoolId),['早','心愿','跨批']);
  assert.match(f.reasons[0].text,/不再投心愿校/);
});
test('跨批可排校时保留满 6 个三批位置；四批心愿不自动补三批',()=>{
  const records=['X','1','2','3','4','5','6'].map(name=>fake(name,660));
  records.push(fake('X',550,1,{batch:4}));
  const simulate=()=>({outcomes:[],noneProbability:0,slotResults:[]});
  const fit=buildIntentDraft({records,selections:records.slice(0,7).map(r=>({id:r.schoolId})),emptyPlan:empty(),simulate});
  assert.equal(fit.rejected.length,0);
  assert.equal(fit.draft.find(s=>s.schoolId==='X').batch,4);
  const protectedPlan=buildIntentDraft({records:[records.at(-1)],selections:[{id:'X',priority:true}],emptyPlan:empty(),simulate,supplements:[slot('补充'),slot('另一个',1,4)]});
  assert.ok(!protectedPlan.draft.some(t=>t.batch===3&&t.schoolId));
  assert.equal(protectedPlan.wishSchoolId,'X');
});
test('意向分散在三四批，自动追加的学校不能抢先，排序不能用更高效用换更少意向录取',()=>{
  const records=[fake('甲',720),fake('乙',688),fake('丙',686),fake('丁',645,1,{batch:4})];
  const selections=records.map(r=>({id:r.schoolId}));
  const simulate=slots=>{
    const order=slots.filter(r=>r.schoolId);
    const swap=order[1].schoolId==='丙';
    return {outcomes:[{slot:order[swap?1:3],count:swap?9999:10000,probability:100},
        {slot:order.at(-1),count:swap?1:0,probability:0}],iterations:10000,noneProbability:0,slotResults:[]};
  };
  const result=buildIntentDraft({records,selections,emptyPlan:empty(),simulate,
    supplements:[slot('自动补三批'),slot('自动补四批',1,4)]});
  assert.deepEqual(result.draft.filter(s=>s.schoolId).map(s=>s.schoolId),['甲','乙','丙','丁','自动补四批']);
  assert.equal(result.keptEarlierSlots,true);
  assert.deepEqual(result.draft.filter(s=>s.chosenByFamily).map(s=>s.schoolId),['甲','乙','丙','丁']);
  assert.equal(result.draft.find(s=>s.schoolId==='自动补四批').chosenByFamily,undefined);
});
test('补充按真实位置过滤，不误删主动冲刺志愿或被前校先录的后备',()=>{
  const quota=empty();
  Object.assign(quota[0],slot('心愿',1,2));
  let screened;
  const simulate=draft=>({iterations:10000,outcomes:[],slotResults:draft.filter(t=>t.schoolId).map(t=>({
    ...t,state:'forecast',viableCount:['心愿','零次'].includes(t.schoolId)?0:100,admittedScenarioCount:0
  }))});
  const result=buildIntentDraft({records:[fake('心愿',715)],selections:[{id:'心愿',priority:true}],emptyPlan:quota,
    strategy:'priority',simulate,supplements:(selected,start)=>{
      screened=[selected[0].schoolId,start];return [slot('零次'),slot('有机会'),slot('心愿',1,4)];
    }});
  assert.deepEqual(screened,['心愿',3]);
  assert.deepEqual(result.draft.filter(t=>t.schoolId).map(t=>[t.batch,t.position,t.schoolId]),[[2,1,'心愿'],[3,1,'心愿'],[3,2,'有机会']]);
  assert.deepEqual(result.skipped.map(t=>t.schoolId),['零次']);
  assert.deepEqual(result.added.map(t=>t.schoolId),['有机会']);
  assert.deepEqual(quota.filter(t=>t.schoolId).map(t=>t.batch),[2]);
});
test('只有符合住宿、预算、排除要求的学校可被推荐',()=>{
  const r={schoolName:'示例民办',ownership:'民办'};
  const profile={...p,ownershipPreference:'不限',maxAnnualFee:40000,boardingPreference:'需要住宿'};
  assert.equal(matchesConstraints(r,{boarding:true,annualFee:38000,planGuide:{annualFeeMax:52000}},profile),false);
  assert.equal(matchesConstraints(r,{boarding:true,annualFee:null},profile),false);
  assert.equal(matchesConstraints(r,{boarding:null,annualFee:25000},profile),false);
  assert.ok(matchesConstraints(r,{boarding:true,annualFee:35000},profile));
  assert.equal(matchesConstraints(r,{boarding:true,annualFee:35000},{...profile,excludedSchools:['示例']}),false);
});
test('六年计划、结果、控制线完整一致，错一席即失败',()=>{
  const sources=get('sources');
  let sum=0,admitted=0;
  for(const year of base.manifest.years){
    const matrix=get('quota-plans-'+year),outcome=get('allocation-outcomes-'+year),control=get('quota-controls-'+year);
    const source=sources.find(s=>s.id===outcome.sourceId);
    const model=get('allocations-'+year);
    validateControls(control,outcome,base.lines);
    const checked=quotaEvidenceGuard(matrix,outcome,source,model,base.schools);
    assert.equal(checked.length,model.length);
    sum+=outcome.records.length;admitted+=model.length;
    outcome.records[0].quota++;
    assert.throws(()=>quotaEvidenceGuard(matrix,outcome,source));
  }
  assert.equal(sum,34085);assert.equal(admitted,29420);
  const pei=get('allocation-outcomes-2026').records.find(r=>r.schoolName==='广州市培正中学'&&r.sourceSchoolName==='广州市第三中学');
  assert.equal(pei.cutoffScore,663);assert.equal(pei.quota,13);assert.equal(pei.admittedCount,null);
});
test('小程序与网页使用同一判定；计划口径大幅改变时降低参考度',()=>{
  const input={...p,targetYear:2026,mode:'forecast'};
  const testData={...base,admissions:base.manifest.years.map((year,i)=>fake('甲',690,1,{year,quota:i===5?180:100}))};
  const plan=[slot('甲')];
  const web=simulateOutcomes(input,plan,testData,1,400);
  const child=createRequire(import.meta.url)('../../guangzhou-zhongkao/miniprogram/services/engine.js');
  assert.deepEqual(child.simulateOutcomes(input,plan,testData,1,400),web);
  assert.equal(web.slotResults[0].planShift,true);
  assert.equal(web.slotResults[0].confidence,'低');
});
test('意愿只按互斥去向统计；前批到同校不重复，未确认不等于拒绝',()=>{
  const profile={...p,wishSchoolId:'甲',acceptedSchoolIds:['乙']};
  const plan=[slot('乙',1,2),slot('甲',2,2),slot('甲'),slot('乙',2),slot('丙',3)];
  assert.deepEqual(familyOptions(profile,plan).map(x=>[x.schoolId,x.accepted]),[['乙',true],['丙',false]]);
  assert.deepEqual([...protectPreferences(profile,plan)],['b2-1','b2-2','b3-1','b3-2']);
  const outcomes=[{key:'none',count:9},{slot:plan[0],count:16},{slot:plan[2],count:50,paths:[{count:20},{count:30}]},{slot:plan[4],count:25}];
  const result={mode:'forecast',iterations:100,outcomes};
  const stats=familyDestinations(profile,plan,result);
  assert.deepEqual([stats.wish,stats.accepted,stats.unchecked,stats.none],[50,16,25,9]);
  assert.equal(stats.topUnchecked.slot.schoolId,'丙');
  assert.equal(familyDestinations(profile,plan,{...result,iterations:101}),null);
  assert.equal(familyDestinations(profile,plan,{...result,dataInsufficient:true}),null);
  assert.equal(familyDestinations(profile,plan,{...result,mode:'replay'}),null);
  assert.equal(familyDestinations(p,plan,result),null);
  assert.equal(familyDestinations({...p,acceptedSchoolIds:['乙']},plan,result).accepted,16);
});
test('切换策略保留心愿前缀和家庭认可学校，不偷偷换批或用不合格记录填入',()=>{
  const profile={...p,wishSchoolId:'乙',acceptedSchoolIds:['丁','戊']};
  const plan=[slot('戊',1,2),slot('甲'),slot('乙',2),slot('丙',3),slot('丁',4),slot('丙',1,4)];
  const {retained,unavailable}=retainedChoices(profile,plan,plan);
  assert.deepEqual(retained.map(s=>s.schoolId),['甲','乙','丁']);
  assert.equal(unavailable.length,0);
  const missing=retainedChoices(profile,plan,[slot('甲'),slot('乙',1,4),slot('丁')]);
  assert.deepEqual(missing.unavailable.map(r=>r.schoolId),['乙']);
});
test('自选校不是已认可校：换策略和自动补强都保留，不能算进认可的去向',()=>{
  const profile={...p,wishSchoolId:'甲',acceptedSchoolIds:[]};
  const plan=[slot('甲'),slot('乙',2),{...slot('丙',3),chosenByFamily:true},{...slot('丁',1,4),chosenByFamily:true}];
  const records=plan.map(({chosenByFamily,...r})=>Object.freeze(r));
  const {retained}=retainedChoices(profile,plan,records);
  assert.deepEqual(retained.map(s=>[s.schoolId,!!s.chosenByFamily]),[['甲',false],['丙',true],['丁',true]]);
  assert.deepEqual([...protectPreferences(profile,plan)],['b3-1','b3-3','b4-1']);
  assert.equal(familyOptions(profile,plan).some(s=>s.accepted),false);
  assert.deepEqual(retainedChoices(profile,plan,records.slice(0,3)).unavailable.map(s=>s.schoolId),['丁']);
  assert.equal(familyDestinations(profile,plan,{mode:'forecast',iterations:10000,outcomes:[{slot:plan[2],count:10000}]}).unchecked,10000);
});
test('自动补强不能牺牲心愿、孩子认可的去向或放大落空风险',()=>{
  const profile={...p,wishSchoolId:'甲',acceptedSchoolIds:['乙']};
  const plan=[slot('甲'),slot('乙',2),slot('丙',3)];
  const sim=(a,b,c,seed=17)=>({mode:'forecast',iterations:100,seed,
    outcomes:[{slot:plan[0],count:a},{slot:plan[1],count:b},{slot:plan[2],count:c},{key:'none',count:100-a-b-c}]});
  const check=next=>preferenceChange(profile,plan,plan,sim(45,23,21),next);
  assert.equal(check(sim(45,24,21)).blocked,false);
  assert.equal(check(sim(45,20,24)).blocked,true);
  assert.equal(check(sim(44,30,20)).blocked,true);
  assert.match(check(sim(46,23,19)).reason,/均未录取/);
  assert.equal(check(sim(45,23,21,81)).blocked,true);
  assert.equal(preferenceChange(p,plan,plan,sim(45,23,21),sim(50,26,20)),null);
});
test('心愿校和排在之前的学校不是后备；表达意愿不能刷高方案分',()=>{
  const profile={...p,wishSchoolId:'乙'};
  const plan=[slot('甲'),slot('乙',2),slot('丙',3),slot('丙',1,4)];
  const analysis={mode:'forecast',noneProbability:5,slotResults:plan.map(s=>({...s,chance:90,state:'forecast',tier:'保底',backup:{ok:true}}))};
  const score=evaluatePlan(profile,plan,analysis);
  assert.deepEqual(score.checkedBackups,['b3-3']);
  assert.equal(evaluatePlan({...profile,acceptedSchoolIds:['丙']},plan,analysis).total,score.total);
  const solo=evaluatePlan(profile,plan.slice(0,2),{...analysis,slotResults:analysis.slotResults.slice(0,2)});
  assert.equal(solo.acceptableSafeCount,0);
  assert.ok(solo.total<=69);
});
test('明确不考虑的校区按编号跨批移除，其他校区、孩子的排序、位置键与原始方案不动',()=>{
  const plan=empty();
  plan[0]=slot('甲',1,2);plan[1]=slot('甲（水荫）',2,2);
  plan[3]=slot('乙');plan[4]=slot('甲',2);plan[5]={...slot('丙',3),chosenByFamily:true};
  plan[9]=slot('甲（水荫）',1,4);
  const profile={...p,wishSchoolId:'乙',acceptedSchoolIds:['甲','甲（水荫）'],rejectedSchoolIds:['丁']};
  const before=structuredClone({profile,plan});
  assert.equal(declineChoice(profile,plan,'乙'),null);
  assert.equal(declineChoice(profile,plan,'不存在'),null);
  const change=declineChoice(profile,plan,'甲');
  assert.deepEqual({profile,plan},before);
  assert.deepEqual(change.rejectedSchoolIds,['丁','甲']);
  assert.deepEqual(change.acceptedSchoolIds,['甲（水荫）']);
  assert.deepEqual(change.draft.map(s=>s.key),plan.map(s=>s.key));
  assert.deepEqual(change.draft.filter(s=>s.schoolId).map(s=>s.schoolName),['甲（水荫）','乙','丙','甲（水荫）']);
  assert.deepEqual(change.draft[4],{...slot('丙',2),chosenByFamily:true});
  assert.deepEqual(change.draft[1],empty()[1]);assert.deepEqual(change.draft[5],empty()[5]);
  const changed={...profile,rejectedSchoolIds:change.rejectedSchoolIds,acceptedSchoolIds:change.acceptedSchoolIds};
  assert.ok(!matchesConstraints({...slot('甲'),ownership:'公办'},{},changed));
  assert.ok(matchesConstraints({...slot('甲（水荫）'),ownership:'公办'},{},changed));
  const schools=['甲','乙','丙','丁','甲（水荫）'].map(id=>({id,name:id}));
  const packet={profile:{...changed,quotaEligible:true,sourceSchoolId:'初中'},plan:change.draft};
  assert.deepEqual(parseAnonymousPlan(packet,schools).profile.rejectedSchoolIds,['丁','甲']);
  for(const bad of ['乙','不存在','甲（水荫）'])assert.throws(()=>parseAnonymousPlan({...packet,profile:{...packet.profile,rejectedSchoolIds:[bad]}},schools),/不考虑/);
});
test('匿名导入保留心愿和顺序，拒绝同批重复和无效位置',()=>{
  const plan=empty();plan[3]=slot('甲');plan[4]=slot('乙',2);
  const schools=[{id:'甲',name:'甲'},{id:'乙',name:'乙'}];
  const input={profile:{...p,wishSchoolId:'乙'},plan:[...plan].reverse()};
  assert.deepEqual(parseAnonymousPlan(input,schools).plan,plan);
  plan[3].chosenByFamily=true;
  plan[4].chosenByFamily='false';
  const imported=parseAnonymousPlan(input,schools);
  assert.equal(imported.plan[3].chosenByFamily,true);
  assert.equal(imported.plan[4].chosenByFamily,undefined);
  input.profile.acceptedSchoolIds=['乙','甲','甲'];
  assert.deepEqual(parseAnonymousPlan(input,schools).profile.acceptedSchoolIds,['甲']);
  input.profile.acceptedSchoolIds=['丙'];
  assert.throws(()=>parseAnonymousPlan(input,schools),/备选/);
  delete input.profile.acceptedSchoolIds;
  plan[4].schoolId='甲';assert.throws(()=>parseAnonymousPlan(input,schools),/重复/);
  plan[4].position='2';assert.throws(()=>parseAnonymousPlan(input,schools));
});
