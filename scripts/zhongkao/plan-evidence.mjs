import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {idFromName,hashBytes} from './data-lib.mjs';
const file = name => new URL('../../guangzhou-zhongkao/data/'+name+'.json',import.meta.url);
const load = async name => JSON.parse(await readFile(file(name),'utf8'));
const write = async (name,data) => writeFile(file(name),JSON.stringify(data,null,2)+'\n');
const sourceId='official-2026-school-directory-pdf';
const verifiedHash='eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5';
const asDistrict=text=>['全市','老三区'].includes(text)?text:text+'区';
const integer=value=>/^\d+$/.test(value)?Number(value):null;

// Exceptions were read against the numbered rows; never combine a dormitory,
// equipment or meal charge into tuition. Variable years retain the full range.
function tuition(batch,n,remarks){
  const id=batch+'-'+n;
  const reviewed={
    '3-113':[75000,'学费及住宿合计'],'3-115':[98000,'含住宿'],'3-116':[110000,'含住宿'],
    '3-125':[76000,'一费制，含食宿等'],'3-145':[2350,'公费班'],
    '3-159':[188000,'项目收费'],'3-160':[188000,'项目收费'],'3-161':[228000,'项目收费'],
    '3-162':[100000,'项目收费'],'3-163':[144000,'按项目不同',166000],
    '3-164':[168000,'学费及住宿合计'],'3-165':[88000,'项目学费'],
    '3-166':[120000,'含食宿等'],'3-167':[140000,'含食宿等'],'3-168':[142880,'项目学费'],
    '4-7':[3150,'收费标准'],'4-8':[3172,'收费标准'],'4-9':[2782,'收费标准'],
    '4-40':[63600,'高三上调',71400],'4-41':[45600,'高三上调',49600],'4-42':[45600,'高三上调',49600],
    '4-44':[63600,'高三上调',71400],'4-55':[76000,'高三上调',82000],'4-56':[76000,'高三上调',82000],
    '4-58':[39600,'高三上调',53600],'4-60':[120000,'普通班，其他项目另计'],
    '4-64':[47600,'仅列高一'],'4-67':[49600,'高三上调',59600],'4-72':[68400,'学费及住宿合计'],
    '4-78':[47600,'高三上调',57600],'4-79':[54400,'仅列高一学杂费'],'4-80':[29800,'自费班'],
    '4-84':[241800,'项目收费'],'4-85':[241800,'项目收费'],'4-86':[128000,'高三上调',165000]
  }[id];
  if(reviewed)return {annualFee:reviewed[0],feeBasis:reviewed[1],...(reviewed[2]?{annualFeeMax:reviewed[2]}:{})};
  const fee=remarks.replaceAll(',','').match(/学杂?费(?:标准)?[为：:￥]*([\d.]+)(万)?元?(?:\/生)?(?:\/|每|一)(学期|学年|年)/);
  if (fee) {
    const annualFee=Math.round(Number(fee[1])*(fee[2]?10000:1)*(fee[3]==='学期'?2:1));
    assert.ok(annualFee>=1000&&annualFee<500000,id);
    return {annualFee,feeBasis:(fee[0].startsWith('学杂')?'学杂费':'学费')+(fee[3]==='学期'?'，按两学期折算':'，按年')};
  }
  return {annualFee:null,feeBasis:remarks.includes('公办')?'按公办标准，具体金额待核':'未列明金额'};
}

function extract({sha256,rows}){
  assert.equal(sha256,verifiedHash);
  const records=rows.map(({page,batch,cells:c})=>{
    const n=Number(c[0]), text=c.at(-1), schoolId=idFromName(c[1]);
    const [,total,beds]=text.match(/学校总计划(\d+)，总宿位(\d+)个/)||[];
    assert.ok(total && beds,c[1]);
    const [quota,migrant,outside]=batch===3?c.slice(9,12):c.slice(8,10);
    const fee=tuition(batch,n,text);
    const englishMinimum=Number(text.match(/英语单科成绩限制：(\d+)分/)?.[1])||null;
    assert.ok(integer(quota)!=null || quota==='不少于50');
    return {schoolId,batch,guideRow:n,pdfPage:page,guidePage:page-5,programName:c[1],ownership:c[2],designation:c[3],
      campusDistrict:c[4],address:c[5],householdScope:asDistrict(c[7]),migrantScope:asDistrict(batch===3?c[8]:c[7]),
      quota:integer(quota),minimumQuota:quota.startsWith('不少于')?Number(quota.slice(3)):null,
      migrantPlan:migrant,outsidePlan:outside||null,schoolPlan:Number(total),beds:Number(beds),
      ...fee,...(englishMinimum?{englishMinimum}:{}),
      ...(/港澳台班/.test(c[1])?{requiresSpecialStatus:true}:{})};
  });
  assert.equal(new Set(records.map(x=>x.schoolId)).size,257);
  for (const [batch,count,total,migrant,outside] of [[3,169,29855,7316,6863],[4,88,31488,2217,0]]) {
    const items=records.filter(x=>x.batch===batch);
    // Guangzhou Foreign Language School is explicitly "at least"; the printed
    // totals sum only fixed numeric cells, not its two open-ended cells.
    const sum=key=>items.reduce((a,r)=>a+(integer(r[key])||0),0);
    assert.deepEqual([items.length,sum('quota'),sum('migrantPlan'),sum('outsidePlan')],[count,total,migrant,outside]);
  }
  return {year:2026,sourceId,sha256,parserVersion:'plan-guide-1',records};
}

export function applyPlanEvidence(evidence,guideHash,schools,admissions) {
  assert.equal(evidence.sha256,guideHash,'报考指南变化，需重新核验计划及收费');
  assert.equal(evidence.sha256,verifiedHash);
  const index=new Map(schools.map(s=>[s.id,s]));
  const selected=admissions.filter(r=>r.year===evidence.year);
  assert.equal(evidence.records.length,257);
  assert.equal(new Set(selected.map(r=>r.schoolId)).size,257);
  for(const item of evidence.records){
    const s=index.get(item.schoolId);
    const matches=selected.filter(r=>r.schoolId===item.schoolId&&r.batch===item.batch);
    assert.ok(s && matches.length && item.schoolId===idFromName(item.programName),'未匹配招生计划：'+item.programName);
    Object.assign(s,{ownership:item.ownership,boarding:item.beds>0,annualFee:item.annualFee,
      annualFeeSourceId:item.annualFee!=null?sourceId:null,schoolDesignation:item.designation,
      campusDistrict:item.campusDistrict,district:item.campusDistrict,campusDistrictSourceId:sourceId,
      planGuide:{...item,year:evidence.year,sourceId}});
    if(!s.sourceIds.includes(sourceId))s.sourceIds.push(sourceId);
    for(const r of matches){
      r.migrantScope=item.migrantScope;
      r.scope=item.householdScope;
      // The same plan is shared across the candidate lines; do not sum per line.
      r.planSourceId=sourceId;
      r.planRow=item.guideRow;
      r.quota=item.quota;
      if(item.minimumQuota!=null)r.minimumQuota=item.minimumQuota;
      r.ownership=item.ownership;
      if (item.batch===3 && item.outsidePlan!=='不限') {
        const district=item.migrantScope==='老三区'?item.campusDistrict:item.migrantScope;
        if(r.localDistrict)assert.equal(r.localDistrict,district,item.programName);
        r.localDistrict=district;
      }
    }
  }
}
if(import.meta.main){
  const raw=JSON.parse(await readFile(new URL('../../tmp/zhongkao-official/verified-guide-tables.json',import.meta.url),'utf8'));
  const evidence=extract(raw);
  const [schools,admissions,manifest,sources]=await Promise.all(['schools','admissions','manifest','sources'].map(load));
  applyPlanEvidence(evidence,sources.find(r=>r.id===sourceId).sha256,schools,admissions);
  manifest.counts.planGuide2026=evidence.records.length;
  manifest.limitations[2]='2026年计划与总宿位来自报考指南，不是实际录取人数或个人宿位承诺。部分费用为学期价格折算，其他费用另核。高考表现不参与预测。';
  const digest=hashBytes(JSON.stringify({schools,admissions,sources}));
  if(manifest.admissionReviewSha256!==digest){
    manifest.admissionReviewSha256=digest;
    manifest.generatedAt=new Date().toISOString();
    manifest.version=manifest.generatedAt.slice(0,10).replaceAll('-','')+'-'+digest.slice(0,8);
  }
  console.log('计划',evidence.records.length,'年费有数值',schools.filter(x=>Number.isFinite(x.annualFee)).length,'有宿位',schools.filter(s=>s.boarding).length);
  console.log('非公费非公办未核金额',evidence.records.filter(r=>r.ownership!=='公办'&&!r.programName.includes('公费班')&&r.annualFee==null).map(r=>r.programName));
  for(const [name,data]of Object.entries({'plan-guide-2026':evidence,schools,admissions,manifest}))await write(name,data);
}
