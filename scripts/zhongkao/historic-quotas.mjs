import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {idFromName,normalizeSchoolName,gradientIndex,hashBytes} from './data-lib.mjs';
import {schoolNames} from './quota-plans.mjs';
const dir=new URL('../../guangzhou-zhongkao/data/',import.meta.url);
const temp=new URL('../../tmp/zhongkao-official/',import.meta.url);
const get=async (name,path=dir)=>JSON.parse(await fs.readFile(new URL(name+'.json',path),'utf8'));
const write=async(name,data)=>fs.writeFile(new URL(name+'.json',dir),JSON.stringify(data,null,2)+'\n');
const extra={
  '华附':'华南师范大学附属中学','省实':'广东实验中学','广雅本部':'广东广雅中学（本部校区）','执信':'广州市执信中学','六中':'广州市第六中学',
  '市一中':'广州市第一中学','七中':'广州市第七中学','省实越秀学校':'广东实验中学越秀学校','五中':'广州市第五中学','南武':'广州市南武中学',
  '九十七金碧':'广州市第九十七中学（金碧校区）','海珠外国语':'广州市海珠外国语实验中学','一一三中':'广州市第一一三中学',
  '天河外国语':'广州市天河外国语学校','培英':'广州市培英中学','六十五中':'广州市第六十五中学','石鸉':'广州市番禺区石碁中学',
  '二师附中':'广东第二师范学院番禺附属中学','邝维煜':'广州市花都区邝维煜纪念中学','执信本部':'广州市执信中学（执信路校区）',
  '天外':'广州市天河外国语学校','培英白云新城':'广州市培英中学（白云新城校区）','北师大广州实验':'北京师范大学广州实验学校',
  '华师附属南沙':'华南师范大学附属南沙中学','七中桂花':'广州市第七中学（桂花校区）'
};
const reviewed={
  2021:[12,489,81,21845,4467,3440],2022:[14,487,85,23513,4940,4105],2023:[14,491,87,24215,5153,4716],
  2024:[18,497,93,26031,5866,5132],2025:[19,500,100,27794,6379,5496],2026:[21,503,109,31858,7280,6531]
};
// Scope renames to the edition and junior code. Codes are not stable IDs
// across all editions. Preserve the printed name as well as the result name.
const namesByCode={
  2021:{'010301':'广州市第一中学（初中校区）','010302':'广州市第四中学（初中津园）','010303':'广州市南海中学（初中部）',
    '010343':'广州市真光中学（初中部岭南校区）','010346':'广州市第四中学（初中逸园）','011333':'广州市番禺区沙湾象达中学'},
  2022:{'011882':'广州市增城区荔湖城外国语学校','011113':'广州大同中学（第116中学校区）'},
  2023:{'011815':'广州增城外国语实验中学'},
  2025:{'010632':'华南师范大学附属中学（五山校区）','011478':'广州市花都区花广新晖学校'}
};
const sum=values=>values.reduce((n,v)=>n+Number(v),0);
const key=r=>r.schoolId+'|'+r.sourceSchoolId;
const scores=['cutoffScore','cutoffTieRank','lastCandidateScore','lastVolunteerNo','lastCandidateTieRank'];
function printedJunior(raw){
  return normalizeSchoolName(raw.replace('东中学!','东漖中学').replace('蟯','滘').replace('石鸉','石碁')
    .replace('祈福新?','祈福新邨').replace('新雅街清?','新雅街清埗').replace('（第中学116校区）','（第116中学校区）'));
}
function physicalResultName(year,page,seq,name){
  if(year!==2023)return name;
  if(name==='广州市南武中学（岭南画派纪念')return name+'校区）';
  if(name.endsWith('校区')&&name.includes('（'))return name+'）';
  // The PDF prints the same truncated prefix on the two separate blocks.
  // 31 previously identified admission rows plus the campus-specific
  // feeder matrix distinguish the second block from the 41 in the first.
  if(name==='广州市花都区邝维煜纪念中学' && page*100+seq>=19421 && page*100+seq<=19611)return name+'（雅正校区）';
  return name;
}


function compileMatrix(year,raw){
  const aliases={...schoolNames,...extra,...(year<=2022?{协和:'广州市协和中学'}:{}),
    ...(year===2021?{空港实验:'广州市白云区广州空港实验中学（原71中）'}:{})};
  const groups=[],schools=[];
  const [split]=reviewed[year];
  for(const {page,tables} of raw.pages){
    const [head,...rows]=tables[0];
    const ids=head.slice(6).map(label=>{
      assert.ok(aliases[label],year+' 表头 '+label);
      return idFromName(aliases[label]);
    });
    assert.equal(new Set(ids).size,ids.length);
    for(const row of rows){
      assert.ok(row.slice(3).every(x=>/^\d+$/.test(x)),JSON.stringify(row));
      const values=row.slice(6).map(Number);
      assert.equal(values.length,ids.length);
      assert.equal(sum(values.slice(0,split)),Number(row[4]),year+' 省市 '+row[2]);
      assert.equal(sum(values.slice(split)),Number(row[5]),year+' 区属 '+row[2]);
      if(!row[0]){
        groups.push({code:row[1],name:row[2],candidates:+row[3],values,ids});
        continue;
      }
      const district=groups.at(-1);
      assert.deepEqual(ids,district.ids);
      assert.ok(row[1].startsWith(district.code));
      const sourceSchoolName=namesByCode[year]?.[row[1]]||printedJunior(row[2]);
      const seats=Object.fromEntries(values.flatMap((value,i)=>value?[[ids[i],value]]:[]));
      schools.push({sourceSchoolId:idFromName(sourceSchoolName),sourceSchoolName,sourceCode:row[1],district:district.name,
        pdfPage:page,guideRow:+row[0],candidates:+row[3],provincialAndCity:+row[4],districtSeats:+row[5],seats,
        ...(sourceSchoolName===row[2]?{}:{printedName:row[2]})});
    }
  }
  assert.equal(groups.length,11);
  for(const district of groups){
    const local=schools.filter(s=>s.district===district.name);
    assert.equal(sum(local.map(s=>s.candidates)),district.candidates);
    district.ids.forEach((id,i)=>assert.equal(sum(local.map(s=>s.seats[id]||0)),district.values[i]));
  }
  return {year,sourceId:raw.source.id,sha256:raw.source.sha256,parserVersion:'historic-quota-1',schools};
}
function decompose(matrix){
  const {year,schools}=matrix;
  const [,juniorCount,highCount,seatCount,pairs]=reviewed[year];
  assert.equal(schools.length,juniorCount);
  assert.equal(new Set(schools.map(j=>j.sourceCode)).size,juniorCount);
  assert.equal(new Set(schools.map(j=>j.sourceSchoolId)).size,juniorCount);
  const index=new Map(),totals=new Set();
  for(const junior of schools){
    assert.equal(idFromName(junior.sourceSchoolName),junior.sourceSchoolId);
    assert.equal(sum(Object.values(junior.seats)),junior.provincialAndCity+junior.districtSeats);
    for(const [id,quota] of Object.entries(junior.seats)){
      assert.ok(Number.isInteger(quota)&&quota>0);
      totals.add(id);
      index.set(id+'|'+junior.sourceSchoolId,{quota,planPage:junior.pdfPage,planSourceId:matrix.sourceId});
    }
  }
  assert.equal(totals.size,highCount);
  assert.equal(index.size,pairs);
  assert.equal(sum([...index.values()].map(p=>p.quota)),seatCount);
  return index;
}

const pinnedSources={
  "2021": [
    "1638dce15d354f9d98b057f619d9bb38e12ac4160b582815637bf9d125a2480d",
    "9729f41ebbe23a06d06dc06b0b317056fe2f22a0580147e2c4b5bdc553f2d23b"
  ],
  "2022": [
    "7ae1d8bb0e7999fb1e935b09c3864d592c077df580502d4ce115afbb7075a537",
    "ce617cd2a995c2931ff8203d14ddc0749beded7a4c19848a579fefed9c018d49"
  ],
  "2023": [
    "8bf0ddde025bb3bd25601c375013f609b3b42fffce9c0b7aa470fbb0430d4237",
    "c6a421ae0cedc3ade835eb43fd43e4c2be74d18e622a1ea6bfc1c682183a56d2"
  ],
  "2024": [
    "19bf6e38836d31d5e5e07b7db243222b370ec9816acc84a6a405868aaf8e85c8",
    "bedc49a64e1a68865ee9426ec255a95725933c1980e2d38c08edd60470b29ea7"
  ],
  "2025": [
    "f6c58b4d789a4cc83fbc893468272515f8ab01b5abfe5af272463273cf64412f",
    "c388a08a837462cdecfbe4bb20c484262788bac3e199d7d361704f25b818034a"
  ],
  "2026": [
    "eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5",
    "17ee1ab1d31a6729b95798b6e6e58ab080aebd28b17532724f3d550e8f67c946"
  ]
};

export const reviewedQuotaDigest='e8da1920816c122ab2093689d5bc5dc89235565bff9ea78f1e2e48920e48ec05';
export function quotaDigest(pairs) {
  return hashBytes(JSON.stringify([...pairs].sort((a,b)=>a.matrix.year-b.matrix.year).map(({matrix,outcome})=>[
    matrix.year,hashBytes(JSON.stringify(matrix)),hashBytes(JSON.stringify(outcome.records))
  ])));
}
function compileResults(year,raw,matrix,source){
  assert.equal(raw.issues.length,0);
  assert.equal(raw.source.sha256,source.sha256);
  assert.deepEqual([matrix.sha256,source.sha256],pinnedSources[year]);
  const index=decompose(matrix);
  const records=raw.rows.map(([page,seq,high,feed,...cells])=>{
    const schoolName=normalizeSchoolName(physicalResultName(year,page,seq,high));
    const sourceSchoolName=normalizeSchoolName(feed);
    const row={year,batch:2,schoolId:idFromName(schoolName),schoolName,sourceSchoolId:idFromName(sourceSchoolName),
      sourceSchoolName,candidateType:'户籍生',...Object.fromEntries(scores.map((name,i)=>[name,cells[i]])),
      status:cells[0]==null?'no_admitted_candidate':'admitted',admittedCount:null,sourceId:source.id,sourcePage:page};
    return {...row,...index.get(key(row))};
  });
  const unmatched=records.filter(r=>!r.quota);
  if(unmatched.length){
    const pairSet=new Set(records.map(key));
    const missed=matrix.schools.filter(j=>Object.keys(j.seats).some(id=>!pairSet.has(id+'|'+j.sourceSchoolId)));
    console.error(year,'未对齐',unmatched.length,[...new Set(unmatched.map(r=>r.schoolName))].slice(0,9),
      [...new Set(unmatched.map(r=>r.sourceSchoolName))].slice(0,9),missed.map(j=>j.sourceSchoolName).slice(0,9));
    throw Error('请逐页核对');
  }
  const [,,,seats,total,admitted]=reviewed[year];
  return {schemaVersion:1,year,generatedAt:source.fetchedAt,parserVersion:'physical-quota-1',sourceId:source.id,sourceUrl:source.url,
    counts:{records:total,admitted,noAdmittedCandidate:total-admitted,seats,juniors:matrix.schools.length},
    notes:['按市招考办报考指南和第二批次录取表逐行对应。名额是计划，不是实际录取人数；空白不表示零分。'],
    records,sourceSha256:source.sha256,planSourceId:matrix.sourceId,planSourceSha256:matrix.sha256};
}

export function quotaEvidenceGuard(matrix,outcome,source,previous=[],schools=null){
  const {year}=matrix;
  assert.deepEqual([matrix.sha256,source.sha256],pinnedSources[year]);
  assert.equal(outcome.sourceId,source.id);
  assert.equal(outcome.sourceUrl,source.url);
  assert.equal(outcome.sourceSha256,source.sha256);
  assert.equal(outcome.planSourceId,matrix.sourceId);
  assert.equal(outcome.planSourceSha256,matrix.sha256);
  assert.equal(outcome.year,year);
  const matrixPairs=decompose(matrix),all=new Map(),admitted=[];
  const [,,highs,seats,total,scored]=reviewed[year];
  const known=schools&&new Set(schools.map(s=>s.id));
  for(const row of outcome.records){
    const id=key(row);
    assert.ok(!all.has(id),year+' 重复 '+id);
    assert.ok(!known||known.has(row.schoolId),year+' 未匹配高中 '+row.schoolName);
    assert.equal(row.year,year);
    assert.equal(row.batch,2);
    assert.equal(row.schoolId,idFromName(row.schoolName));
    assert.equal(row.sourceSchoolId,idFromName(row.sourceSchoolName));
    assert.equal(row.admittedCount,null);
    assert.equal(row.sourceId,source.id);
    assert.ok(Number.isInteger(row.sourcePage)&&row.sourcePage>0);
    assert.deepEqual({quota:row.quota,planPage:row.planPage,planSourceId:row.planSourceId},matrixPairs.get(id));
    if(row.status==='admitted'){
      assert.ok(scores.every(name=>Number.isInteger(row[name])&&row[name]>0));
      assert.ok(row.cutoffScore<=810 && row.lastCandidateScore<=810 && row.lastVolunteerNo<=3);
      admitted.push(row);
    }else{
      assert.equal(row.status,'no_admitted_candidate');
      assert.ok(scores.every(name=>row[name]===null));
    }
    all.set(id,row);
  }
  assert.equal(all.size,total);
  assert.equal(admitted.length,scored);
  assert.equal(new Set(outcome.records.map(r=>r.schoolId)).size,highs);
  assert.equal(outcome.counts.seats,seats);
  assert.equal(outcome.counts.records,total);
  assert.equal(outcome.counts.admitted,scored);
  assert.equal(outcome.counts.noAdmittedCandidate,total-scored);
  assert.equal(outcome.counts.juniors,matrix.schools.length);
  for(const old of previous){
    const match=all.get(key(old));
    assert.ok(match,year+' 原库记录未匹配：'+old.sourceSchoolName+'→'+old.schoolName);
    assert.deepEqual(scores.map(name=>match[name]),scores.map(name=>old[name]),year+' 原库数值不符 '+JSON.stringify([match,old]));
  }
  return admitted;
}


export function asAllocation(row,lines){
  assert.equal(row.status,'admitted');
  const {status,...fields}=row;
  return {...fields,category:'名额分配',ownership:'公办',scope:'送生初中',district:'未标明',gradientIndex:gradientIndex(row.cutoffScore,lines[row.year])};
}

export function mergeJuniors(juniors,matrix){
  const map=new Map(juniors.map(j=>[j.id,j]));
  const {year}=matrix;
  for(const j of matrix.schools){
    if(!map.has(j.sourceSchoolId)){
      const school={id:j.sourceSchoolId,name:j.sourceSchoolName,district:j.district};
      juniors.push(school);
      map.set(school.id,school);
    }
    const school=map.get(j.sourceSchoolId);
    assert.equal(school.name,j.sourceSchoolName);
    school.quotaHistory??={};
    school.quotaHistory[year]={code:j.sourceCode,district:j.district,total:sum(Object.values(j.seats)),pdfPage:j.pdfPage,
      ...(j.printedName?{printedName:j.printedName}:{})};
    school.district=j.district;
  }
}
export function updateYearCounts(manifest,output){
  const {year,counts}=output;
  manifest.coverage[year].batch2=counts.admitted;
  manifest.counts['allocationOutcomes'+year]=counts.records;
  manifest.counts['quotaSeats'+year]=counts.seats;
  manifest.counts['quotaJuniors'+year]=counts.juniors;
}
if(import.meta.main){
  const [sources,juniors,schools,lines,manifest]=await Promise.all(['sources','source-schools','schools','control-lines','manifest'].map(n=>get(n)));
  const toWrite=new Map(),audit=[];
  for(const year of Object.keys(reviewed).map(Number)){
    const raw=await get('allocation-result-'+year,temp);
    const source=sources.find(s=>s.id===raw.source.id);
    const guide=year===2026?null:await get('quota-matrix-'+year,temp);
    const matrix=guide?compileMatrix(year,guide):await get('quota-plans-2026');
    const original=await get('allocations-'+year);
    const outcome=compileResults(year,raw,matrix,source);
    const admitted=quotaEvidenceGuard(matrix,outcome,source,original,schools);
    if(year===2026){
      const current=await get('allocation-outcomes-2026');
      quotaEvidenceGuard(matrix,current,source,outcome.records,schools);
    }
    const rows=admitted.map(row=>asAllocation(row,lines));
    console.log(year,original.length,'→',rows.length,'分数组合；计划',outcome.counts.seats,'；未录取组合',outcome.counts.noAdmittedCandidate);
    if(guide){
      const oldSource=sources.find(s=>s.id===guide.source.id);
      if(oldSource)assert.equal(oldSource.sha256,guide.source.sha256);
      else sources.push(guide.source);
      toWrite.set('quota-plans-'+year,matrix);
    }
    mergeJuniors(juniors,matrix);
    updateYearCounts(manifest,outcome);
    toWrite.set('allocation-outcomes-'+year,outcome);
    toWrite.set('allocations-'+year,rows);
    audit.push({matrix,outcome});
  }
  const digest=quotaDigest(audit);
  assert.equal(digest,reviewedQuotaDigest,'名额分配证据发生变更，请先复核');
  manifest.counts.allocations=sum(Object.values(manifest.coverage).map(c=>c.batch2));
  manifest.counts.sourceSchools=juniors.length;
  manifest.counts.sources=sources.length;
  if(manifest.quotaHistorySha256!==digest){
    manifest.generatedAt=new Date().toISOString();
    manifest.version=manifest.generatedAt.slice(0,10).replaceAll('-','')+'-'+hashBytes(JSON.stringify([manifest.version,digest])).slice(0,8);
    manifest.quotaHistorySha256=digest;
  }
  if(process.argv.includes('--write')){
    toWrite.set('source-schools',juniors.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')));
    toWrite.set('sources',sources);
    toWrite.set('manifest',manifest);
    for(const [name,data] of toWrite)await write(name,data);
  }
  console.log({digest,juniors:juniors.length,allocations:manifest.counts.allocations});
}
