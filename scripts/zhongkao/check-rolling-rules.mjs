
// Rolling-origin benchmark of individual slot rules. This is NOT an
// admissions success rate: synthetic scores, no applicant choices or actual
// individual destinations. Historical diagnostics, not prospective accuracy.
// The safeguard is audited retrospectively; future policy changes are not observed.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {simulateOutcomes,selectRecord,evaluateRecord} from '../../guangzhou-zhongkao/engine.js';
import {MODEL_VERSION} from '../../guangzhou-zhongkao/policy-context.js';
import {isOrdinaryProgram} from '../../guangzhou-zhongkao/wish-plan.js';
const root=new URL('../../guangzhou-zhongkao/',import.meta.url);
const get=async name=>JSON.parse(await fs.readFile(new URL('data/'+name+'.json',root),'utf8'));
const [manifest,admissions,bands,lines]=await Promise.all(['manifest','admissions','score-bands','control-lines'].map(get));
function metrics(){
  return {tested:0,met:0,above:0,lastRule:0,model:0,safe:0,miss:0,guarded:0,guardedMiss:0,modelMSE:0,lastMSE:0,aboveMSE:0};
}
function update(t,actual,above,last,row){
  const pass=Number(actual);
  t.tested++;
  t.met+=pass;
  t.above+=Number(above===actual);
  t.lastRule+=Number(last===actual);
  t.model+=Number((row.chance>=50)===actual);
  t.modelMSE+=(row.chance/100-pass)**2;
  t.lastMSE+=(Number(last)-pass)**2;
  t.aboveMSE+=(Number(above)-pass)**2;
  if(row.chance>=75){t.safe++;t.miss+=Number(!actual);}
  if(row.backup?.ok){t.guarded++;t.guardedMiss+=Number(!actual);}
}
function summarize(t){
  const ratio=(x,n=t.tested)=>n?Math.round(x*10000/n)/10000:null;
  return {cases:t.tested,actualPass:t.met,previousCutoffAgreement:ratio(t.above),previousRuleAgreement:ratio(t.lastRule),
    simulatedAgreement:ratio(t.model),safetyCases:t.safe,safetyFailed:t.miss,safetyFailedRatio:ratio(t.miss,t.safe),
    guardedCases:t.guarded,guardedFailed:t.guardedMiss,guardedFailedRatio:ratio(t.guardedMiss,t.guarded),
    modelBrier:ratio(t.modelMSE),previousYearRuleBrier:ratio(t.lastMSE),previousCutoffBrier:ratio(t.aboveMSE)};
}
const report={dataVersion:manifest.version,modelVersion:MODEL_VERSION,iterations:10000,grid:'420:750:5',positions:[1,2,3,4,5,6],testYears:{},
  note:'固定分数网格，不代表考生分布、整表命中、学校质量或个人录取率。剔除无法核对的报考口径和同分未定项。'};
for(const year of [2024,2025,2026]){
  const years=manifest.years.filter(y=>y<year),latest=years.at(-1);
  const past=admissions.filter(r=>r.year<year);
  const training={manifest:{years,latestAdmissionYear:latest,latestScoreDistributionYear:latest},
    admissions:past,schools:[],bands:bands.filter(r=>r.year<year),lines:Object.fromEntries(years.map(y=>[y,lines[y]]))};
  assert.ok(training.admissions.every(r=>r.year<year)&&training.bands.every(r=>r.year<year));
  const reportYear=report.testYears[year]={historyThrough:latest,historicalCandidateLines:0,comparable:0,tiesOrMissing:0};
  const breakdown={total:metrics()};
  const groups=new Map();
  for(const record of past.filter(r=>r.year===latest&&isOrdinaryProgram(r))){
    reportYear.historicalCandidateLines++;
    const district=record.candidateType==='外区生'?(record.localDistrict==='天河区'?'番禺区':'天河区')
      :record.localDistrict||(record.scope==='全市'||record.scope==='老三区'?'越秀区':record.scope);
    const candidateType=record.candidateType==='随迁子女'?'随迁子女':'户籍生';
    const profile={targetYear:year,mode:'forecast',candidateType,schoolDistrict:district,admissionDistrict:district,
      householdDistrict:district,referenceGrade:'C',notAdmittedFirstBatch:true};
    const sameYear=(y)=>admissions.filter(r=>r.year===y&&r.schoolId===record.schoolId&&r.batch===record.batch);
    if(selectRecord(sameYear(latest),profile,record)!==record)continue;
    const actual=selectRecord(sameYear(year),profile,record);
    if(!actual||actual.candidateType!==record.candidateType||!!actual.unifiedThreshold!==!!record.unifiedThreshold||
       actual.ownership!==record.ownership||!isOrdinaryProgram(actual))continue;
    reportYear.comparable++;
    const key=district+candidateType;
    if(!groups.has(key))groups.set(key,{profile,rows:[]});
    groups.get(key).rows.push({record,actual});
  }
  for(const {profile,rows} of groups.values()){
    // Only unconditioned single-slot viability is used; order across this
    // artificial comparison list must never be interpreted as a family plan.
    const samples=report.positions.flatMap(position=>rows.map(({record,actual})=>({
      record,actual,slot:{key:record.schoolId+'-'+position+'-'+record.batch,batch:record.batch,schoolId:record.schoolId,position,schoolName:record.schoolName}
    })));
    samples.sort((a,b)=>a.slot.batch-b.slot.batch||a.slot.position-b.slot.position);
    assert.equal(new Set(samples.map(s=>s.slot.key)).size,samples.length);
    const recordsById=new Set(rows.map(r=>r.record.schoolId));
    const data={...training,admissions:training.admissions.filter(r=>recordsById.has(r.schoolId))};
    for(let score=420;score<=750;score+=5){
      const input={...profile,score,scoreLow:score,scoreHigh:score};
      const predictions=simulateOutcomes(input,samples.map(s=>s.slot),data,20260722,report.iterations).slotResults;
      for(let i=0;i<samples.length;i++){
        const {slot,record,actual}=samples[i],model=predictions[i];
        assert.equal(model.key,slot.key);
        const real=evaluateRecord(input,slot,actual,score,lines).state;
        const prior=evaluateRecord(input,slot,record,score,lines).state;
        if(model.state!=='forecast'||!['pass','fail'].includes(real)||!['pass','fail'].includes(prior)){
          reportYear.tiesOrMissing++;
          continue;
        }
        const near=Math.abs(record.cutoffScore-score)<=20;
        const tags=['total','batch'+slot.batch,slot.position===1?'first':'later',record.candidateType,near?'near':'far'];
        if(near)tags.push('nearBatch'+slot.batch,slot.position===1?'nearFirst':'nearLater');
        if(near){
          const agrees=(model.chance>=50)===(prior==='pass');
          const verdict=agrees?(prior==='pass'?'Pass':'Fail'):(prior==='pass'?'OnlyPrior':'OnlyModel');
          assert.equal(model.historicalEvidence.lastCheck?.state,prior);
          assert.equal(model.historicalEvidence.lastCheck?.disagrees,!agrees);
          tags.push('near'+(agrees?'Agree':'Disagree'),'near'+verdict,'nearB'+slot.batch+verdict,
            'nearEvidence'+(model.yearsWithData<3?'Short':'Long')+verdict,
            'near'+(model.planShift?'Changed':'Stable')+verdict);
          if(record.ownership==='民办')tags.push('nearPrivate'+verdict);
          if(model.tier==='保底'&&!model.backup?.ok)tags.push('nearUnconfirmedBackup');
        }
        if(record.ownership==='民办')tags.push('private',near?'nearPrivate':'farPrivate');
        if(model.imputedRatio>0)tags.push('withImputation',near?'nearImputed':'farImputed');
        if(model.yearsWithData<3)tags.push('shortHistory',near?'nearShortHistory':'farShortHistory');
        if(model.notes?.some(n=>n.includes('低于当年最低控制线')))tags.push('bounded');
        for(const tag of tags){
          const t=breakdown[tag]??=metrics();
          update(t,real==='pass',score>=record.cutoffScore,prior==='pass',model);
        }
      }
    }
  }
  reportYear.metrics=Object.fromEntries(Object.entries(breakdown).map(([k,t])=>[k,summarize(t)]));
  const m=reportYear.metrics;
  assert.equal(m.near.cases,m.nearAgree.cases+m.nearDisagree.cases);
  assert.equal(m.nearDisagree.cases,m.nearOnlyPrior.cases+m.nearOnlyModel.cases);
  assert.equal(m.near.guardedCases+m.nearUnconfirmedBackup.cases,m.near.safetyCases);
  console.log(year,reportYear.comparable,JSON.stringify(reportYear.metrics.near));
}
if(process.argv.includes('--write')){
  const dir=new URL('research/rule-validation/',root);
  await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(new URL('rolling-comparison-'+MODEL_VERSION+'-'+manifest.version+'.json',dir),JSON.stringify(report,null,2)+'\n');
}
