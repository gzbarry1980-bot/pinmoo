import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {normalizeSchoolName,idFromName,hashBytes} from './data-lib.mjs';
const data=new URL('../../guangzhou-zhongkao/data/',import.meta.url);
const temp=new URL('../../tmp/zhongkao-official/',import.meta.url);
const get=async (name,from=data)=>JSON.parse(await readFile(new URL(name+'.json',from),'utf8'));
const write=async (name,content)=>writeFile(new URL(name+'.json',data),JSON.stringify(content,null,2)+'\n');
const editions={
  2021:[[87,19615],[45,9867]],2022:[[94,21948],[45,11078]],
  2023:[[107,24369],[57,14761]],2024:[[130,25811],[69,21371]],2025:[[152,27793],[78,27183]]
};
const numeric=s=>/^\d+$/.test(s)?Number(s):null;
const region=s=>s==='全市'||s==='老三区'||s.endsWith('区')?s:s+'区';
const normalize=(value,year)=>{
  const printed=normalizeSchoolName(value).replace('石鸉','石碁').replace('（原中）81','（原81中）')
    .replace('（课程班）AP','（AP课程班）').replace('（白云校区（）中外','（白云校区）（中外');
  if(year<=2022 && printed==='广州市协和中学')return '广州协和学校';
  return printed;
};
function ordinaryPlan({source,pages}){
  const {year}=source;
  const records=[];
  for(const {batch,page,tables} of pages.filter(t=>t.batch!==2)){
    assert.equal(tables.length,1);
    for(const cells of tables[0]){
      if(numeric(cells[0])==null)continue;
      const printed=cells[1],programName=normalize(printed,year);
      const split=batch===3&&year>=2023;
      const i=split?9:8;
      const householdScope=region(cells[7]);
      const outsidePlan=batch===3?cells[i+2]:null;
      const local=outsidePlan && outsidePlan!=='不限';
      const migrantScope=split?region(cells[8]):local?programName==='广州市培英中学'?'白云区':cells[4]:householdScope;
      // 2025 third batch: the official PDF prints 6447 in the migrant total,
      // but its individual numeric cells total 6446 plus a nonnumeric "不少于6".
      // Do not publish or model that column. The ordinary quota total is independent.
      const hideMigrant=year===2025&&batch===3;
      const quota=numeric(cells[i]);
      assert.ok(quota!==null||cells[i]==='不少于50');
      records.push({schoolId:idFromName(programName),programName,guideRow:Number(cells[0]),batch,pdfPage:page,
        ...(programName!==printed?{printedName:printed}:{}),
        ownership:cells[2],designation:cells[3],campusDistrict:cells[4],householdScope,migrantScope,
        quota,minimumQuota:quota==null?50:null,...(hideMigrant?{}:{migrantPlan:cells[i+1]}),outsidePlan});
    }
  }
  return {year,sourceId:source.id,sha256:source.sha256,records,...(year===2025?{unresolved:['第三批随迁计划分项与合计未对齐，此列不入库。']}: {})};
}
function controls(raw,guide,matrix,lines){
  const {source,rows}=raw;
  const {year}=source;
  const pdfRows=guide.pages.filter(p=>p.batch===2).flatMap(p=>p.tables[0].filter(r=>numeric(r[0])!=null).map(r=>({page:p.page,cells:r})));
  if(year!==2021)assert.equal(pdfRows.length,rows.length);
  const seats={};
  for(const j of matrix.schools) for(const [id,v] of Object.entries(j.seats))seats[id]=(seats[id]||0)+v;
  const records=rows.map((rawCells,i)=>{
    const [serial,district,schoolCategory,rawName,...cells]=rawCells;
    const schoolName=normalizeSchoolName(rawName),schoolId=idFromName(schoolName);
    assert.equal(i+1,Number(serial));
    assert.ok(cells.length===5 && cells.every(c=>numeric(c)!=null));
    if(year!==2021){
      const cols=pdfRows[i].cells.filter(Boolean);
      const planName=normalizeSchoolName(cols[2]).replace(/（雅正校$/,'（雅正校区）');
      assert.equal(planName,schoolName);
      assert.deepEqual(cols.slice(-5),cells);
    }
    const [,, ,threeYearAverage,publishedMinimum]=cells.map(Number);
    return {year,schoolId,schoolName,district,schoolCategory,
      previousHouseholdCutoffs:cells.slice(0,3).map((score,j)=>({year:year-3+j,score:Number(score)})),
      threeYearAverage,publishedMinimum,effectiveMinimum:Math.max(lines[year].publicMinimum,publishedMinimum),sourceId:source.id,
      publicFloorSourceId:lines[year].sourceId,planSourceId:matrix.sourceId,quota:seats[schoolId],...(pdfRows[i]?{pdfPage:pdfRows[i].page}:{})};
  });
  return {year,sourceId:source.id,sourceUrl:source.url,sha256:source.sha256,records};
}

export function applyHistory(guide,control,outcome,admissions,schools,lines,sources){
  const year=guide.year;
  assert.equal(control.year,year);
  const planSource=sources.find(s=>s.id===guide.sourceId),controlSource=sources.find(s=>s.id===control.sourceId);
  assert.equal(planSource.sha256,guide.sha256);
  assert.equal(controlSource.sha256,control.sha256);
  assert.equal(controlSource.url,control.sourceUrl);
  const active=admissions.filter(r=>r.year===year);
  const byId=new Map(schools.map(s=>[s.id,s]));
  for(const batch of [3,4]){
    const plans=guide.records.filter(x=>x.batch===batch);
    const [count,total]=editions[year][batch-3];
    assert.equal(plans.length,count);
    assert.equal(plans.reduce((n,p)=>n+(p.quota??0),0),total);
    const ids=new Set();
    plans.forEach((p,i)=>{
      assert.equal(p.guideRow,i+1);
      assert.equal(p.schoolId,idFromName(p.programName));
      assert.ok(!ids.has(p.schoolId));
      ids.add(p.schoolId);
      const school=byId.get(p.schoolId);
      const matching=active.filter(x=>x.batch===batch && x.schoolId===p.schoolId);
      assert.ok(school&&matching.length||year===2025&&p.programName==='广州市博萃德学校',year+' 招生计划未对齐 '+p.programName);
      if(school){
        if(!school.sourceIds.includes(guide.sourceId))school.sourceIds.push(guide.sourceId);
        if(!school.planGuide&&(!school.lastGuideYear||school.lastGuideYear<=year)){
          school.schoolDesignation=p.designation;
          school.lastGuideYear=year;
          if(!school.campusDistrict || school.campusDistrict==='未核准'){
            school.campusDistrict=p.campusDistrict;
            school.campusDistrictSourceId=guide.sourceId;
          }
        }
      }
      for(const row of matching){
        assert.equal(row.ownership,p.ownership,'学校性质 '+p.programName);
        assert.equal(row.scope,p.householdScope,'招生范围 '+p.programName);
        Object.assign(row,{planSourceId:guide.sourceId,planPage:p.pdfPage,planRow:p.guideRow,quota:p.quota,designation:p.designation,
          migrantScope:p.migrantScope,...(p.minimumQuota?{minimumQuota:p.minimumQuota}:{})});
        if(p.outsidePlan && p.outsidePlan!=='不限'){
          const local=p.migrantScope==='老三区'?(row.localDistrict||p.migrantScope):p.migrantScope;
          assert.ok(!row.localDistrict||row.localDistrict===local,year+'属地不符 '+row.schoolName);
          row.localDistrict=local;
        }
      }
    });
    const noPlan=active.filter(r=>r.batch===batch&&!ids.has(r.schoolId));
    assert.ok(noPlan.every(r=>year===2023&&batch===4&&r.schoolName==='广州市衡美高级中学有限公司'));
  }
  validateControls(control,outcome,lines);
}
export function validateControls(control,outcome,lines){
  const {year,records}=control;
  const byId=new Map(records.map(c=>[c.schoolId,c]));
  assert.equal(outcome.year,year);
  assert.equal(byId.size,records.length);
  assert.equal(byId.size,new Set(outcome.records.map(r=>r.schoolId)).size);
  const observed={};
  for(const row of outcome.records){
    const item=byId.get(row.schoolId);
    assert.ok(item,'缺少名额控制线 '+row.schoolName);
    assert.ok(row.cutoffScore==null||row.cutoffScore>=item.effectiveMinimum,year+' '+row.schoolName);
    observed[row.schoolId]=(observed[row.schoolId]||0)+row.quota;
  }
  for(const item of records){
    assert.equal(item.quota,observed[item.schoolId]);
    assert.equal(item.schoolId,idFromName(item.schoolName));
    assert.equal(item.sourceId,control.sourceId);
    assert.equal(item.year,year);
    assert.equal(item.previousHouseholdCutoffs.length,3);
    const previous=item.previousHouseholdCutoffs.filter(r=>Number.isFinite(r.score));
    const newSchool=year===2026&&['广州实验中学','广州市黄埔区苏元学校'].includes(item.schoolName);
    assert.equal(previous.length,newSchool?2:3);
    assert.equal(item.threeYearAverage,Math.floor(previous.reduce((t,r)=>t+r.score,0)/previous.length));
    assert.equal(item.threeYearAverage-item.publishedMinimum,year<=2022?20:40);
    assert.equal(item.effectiveMinimum,Math.max(lines[year].publicMinimum,item.publishedMinimum));
  }
}
export const reviewedAnnualDigest='ebf2fdc457c55d21e1018dbca6cd6ba56fb5a7408597a96a1fca162f8e381119';
export const annualDigest=editions=>hashBytes(JSON.stringify(editions.map(([guide,control])=>[guide,control.records])));
if(import.meta.main){
  const [admissions,schools,sources,manifest,lines,evidence]=await Promise.all(['admissions','schools','sources','manifest','control-lines','evidence-summary'].map(n=>get(n)));
  const output=new Map(),annual=[];
  for(const year of Object.keys(editions).map(Number)){
    const raw=await get('plans-'+year,temp);
    const history=ordinaryPlan(raw);
    const html=await get('quota-min-'+year,temp);
    const matrix=await get('quota-plans-'+year);
    const outcome=await get('allocation-outcomes-'+year);
    const control=controls(html,raw,matrix,lines);
    const known=sources.find(s=>s.id===html.source.id);
    if(known)assert.equal(known.sha256,html.source.sha256);
    else sources.push(html.source);
    applyHistory(history,control,outcome,admissions,schools,lines,sources);
    annual.push([history,control]);
    output.set('plan-guide-'+year,history);
    output.set('quota-controls-'+year,control);
    manifest.counts['quotaControls'+year]=control.records.length;
    manifest.counts['planGuide'+year]=history.records.length;
    console.log(year,'名额控制线',control.records.length,'统招计划',history.records.length);
  }
  validateControls(await get('quota-controls-2026'),await get('allocation-outcomes-2026'),lines);
  const digest=annualDigest(annual);
  console.log('digest',digest);
  if(manifest.annualPlanSha256!==digest){
    manifest.annualPlanSha256=digest;
    manifest.generatedAt=new Date().toISOString();
    manifest.version=manifest.generatedAt.slice(0,10).replaceAll('-','')+'-'+hashBytes(manifest.version+digest).slice(0,8);
  }
  manifest.counts.sources=sources.length;
  evidence.generatedAt=manifest.generatedAt;
  evidence.quotaHistory=Object.fromEntries(manifest.years.map(y=>[y,{schools:manifest.counts['quotaControls'+y],seats:manifest.counts['quotaSeats'+y],juniors:manifest.counts['quotaJuniors'+y],records:manifest.counts['allocationOutcomes'+y],admitted:manifest.coverage[y].batch2}]));
  evidence.quota={...evidence.quota,...evidence.quotaHistory[2026]};
  evidence.admissionRefresh={records:admissions.length,years:manifest.years};
  evidence.officialSourceIds=[...new Set(sources.map(s=>s.id))];
  const note='2023年衡美第四批有录取线但原指南未列分项；2025年博萃德有计划但未见同名录取线。2025第三批随迁计划数字合计与表尾相差1，另含非定额条目，不使用该列。';
  if(!manifest.limitations.includes(note))manifest.limitations.push(note);
  if(process.argv.includes('--write')){
    assert.equal(digest,reviewedAnnualDigest);
    for(const [name,item] of output)await write(name,item);
    await write('schools',schools);await write('admissions',admissions);await write('sources',sources);
    await write('evidence-summary',evidence);await write('manifest',manifest);
  }
}
