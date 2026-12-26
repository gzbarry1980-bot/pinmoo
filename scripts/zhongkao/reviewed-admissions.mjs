import {readFile, stat, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {originals} from './fetch-legacy-tables.mjs';
import {assertDataset, fetchBytes, gradientIndex, hashBytes, idFromName, inferDistrict, normalizeSchoolName} from './data-lib.mjs';

// Rows and checksums are for the original public tables, not a secondary compilation.
const tables = {
  '2021-3-0': [78,216,'b1c29ba1c27afa8a448a8e9776b4bdd97431335fc99b1865887c24d4a39f31f9'],
  '2021-3-1': [9,9,'95690725100f5ba2c1bcad59db577b88892792c51c4acba81fffb9d037792403'],
  '2021-4-0': [26,52,'d6bd776e212be330df2bf130cb7f5dcf0e0bef8f7fde1d088865ee41674fd3db'],
  '2021-4-1': [19,19,'82ea624cbffe407c5e7faa20b541855c953344f3a0bb1469384a11040c8a4348'],
  '2022-3-0': [83,230,'b68ed98b373a33899e7b36be3db211951829964442329ef60a6748b12957a732'],
  '2022-3-1': [11,11,'a469d3b854cadcdda943a685baf3679498ed16427fbe619bb3b0b5261846d92b']
};
const textHash = 'ccfd86fbb7790e4c1d88f2190a453dad0c39597152a432e10a43e10ad8c37183';
export const archiveNote = '2021年第三、第四批及2022年第三批按招考办公布的原图逐行核对。校区、招生项目和历史校名分别保留，缺项不按零分处理。';
const districtGroups = {
  2021: [[18,'荔湾'],[26,'越秀'],[32,'海珠'],[39,'天河'],[46,'白云'],[51,'黄埔'],[59,'番禺'],[63,'花都'],[68,'南沙'],[75,'增城'],[78,'从化']],
  2022: [[20,'荔湾'],[28,'越秀'],[35,'海珠'],[42,'天河'],[49,'白云'],[54,'黄埔'],[62,'番禺'],[67,'花都'],[72,'南沙'],[75,'从化'],[83,'增城']]
};

export async function readReviewedTables({year, batch, source, html, local = false}) {
  const match = originals.find(([y,b]) => y === year && b === batch);
  if (!match) return null;
  const original = (await readFile(new URL('./reviewed-legacy-admissions.txt',import.meta.url),'utf8')).replaceAll('\r','');
  assert.equal(hashBytes(original),textHash,'原图校对稿有变更，需再次逐格核对');
  const records = [], assets = [];
  for (const [table,part] of match.slice(2).entries()) {
    const code = [year,batch,table].join('-');
    const [rowCount, recordCount, sha256] = tables[code];
    const url = new URL('/img/0/'+part+'.png',source.url).href;
    let bytes, fetchedAt;
    if (local) {
      const file = new URL('../../tmp/zhongkao-official/'+code+'.png',import.meta.url);
      bytes = await readFile(file);
      fetchedAt = (await stat(file)).mtime.toISOString();
    } else {
      assert.ok(html?.includes(part+'.png'), '官方表格地址已变更：'+url);
      bytes = (await fetchBytes(url)).bytes;
      fetchedAt = new Date().toISOString();
    }
    assert.equal(hashBytes(bytes),sha256,'官方原图已经变化，暂停更新：'+url);
    const lines = original.split('\n').filter(line => line.startsWith(code+' '));
    assert.equal(lines.length,rowCount);
    const before = records.length;
    for (const [index,line] of lines.entries()) {
      const [,n,originalSchoolName,scope,...groups] = line.split(' ');
      const schoolName = normalizeSchoolName(originalSchoolName);
      assert.equal(Number(n),index+1,code+' 序号');
      assert.ok(table === 1 ? groups.length === 1 : [2,3].includes(groups.length));
      const international = schoolName.includes('中外合作');
      const district = batch === 3 && table === 0 && (groups.length === 3 || schoolName === '广州市花都区新华中学')
        ? districtGroups[year].find(([limit]) => Number(n) <= limit)[1]+'区' : null;
      for (const [group,values] of groups.entries()) {
        if (values === '--') { assert.equal(group,2); continue; }
        const cells = values.split(',').map(Number);
        assert.ok(cells.length === 5 && cells.every(x=>Number.isInteger(x)&&x>0),line);
        const [cutoffScore,cutoffTieRank,lastVolunteerNo,lastCandidateScore,lastCandidateTieRank] = cells;
        assert.ok(cutoffScore >= 300 && lastCandidateScore >= cutoffScore && lastCandidateScore <= 810 && lastVolunteerNo <= 6,line);
        records.push({year,batch,category:international?'中外合作办学项目':batch===3?'示范性高中统招':'普通高中及综合高中',
          schoolId:idFromName(schoolName),schoolName,ownership:table===1&&!international?'民办':'公办',scope,
          district:district||inferDistrict(schoolName,scope),candidateType:['户籍生','随迁子女','外区生'][group],
          sourceSchoolId:null,sourceSchoolName:null,quota:null,admittedCount:null,cutoffScore,cutoffTieRank,
          lastVolunteerNo,lastCandidateScore,lastCandidateTieRank,sourceId:source.id,originalSchoolName,sourceTable:table,sourceRow:Number(n),
          ...(district?{localDistrict:district}:{}),...(groups[2]==='--'?{outsideNoAdmission:true}:{}),
          ...(table===1?{unifiedThreshold:true}:{})});
      }
    }
    assert.equal(records.length-before,recordCount);
    assets.push({table,url,sha256,fetchedAt,rowCount,recordCount});
  }
  assert.equal(new Set(records.map(x=>x.schoolId+'|'+x.candidateType)).size,records.length);
  Object.assign(source,{title:year+'年广州中考第'+batch+'批录取分数', parserVersion:'reviewed-image-1.0', transcriptionSha256:textHash,assets});
  return records;
}

// Never infer a provincial or municipal school's catchment from its street address.
// A city-wide district school may have separate lines, even on the very same campus.
export function annotateAdmissions(admissions,schools,lines) {
  const lookup = new Map(schools.map(x=>[x.id,x]));
  const key = r => [r.year,r.batch,r.schoolId].join('|');
  const withOutside = new Set(admissions.filter(x=>x.candidateType==='外区生').map(key));
  const oldNames = new Map([['广州市第一一三中学','天河区'],['广州市天河外国语学校','天河区'],['广州市第七中学（桂花校区）','越秀区']]);
  for (const row of admissions) {
    const school=lookup.get(row.schoolId);
    assert.ok(school, '缺少学校：'+row.schoolName);
    const affiliation = school.administrativeAffiliation?.match(/^(.+区)属$/)?.[1];
    if (row.schoolName.includes('中外合作')) {
      row.category='中外合作办学项目';
      row.ownership='中外合作';
      school.ownership='中外合作';
    }
    if (row.ownership==='民办'||row.category==='中外合作办学项目') row.unifiedThreshold=true;
    if (withOutside.has(key(row)) || (affiliation && row.scope==='全市' && !row.unifiedThreshold)) {
      row.localDistrict ||= affiliation || oldNames.get(row.schoolName) || school.campusDistrict;
      assert.ok(row.localDistrict?.endsWith('区'),'外区资料缺属地：'+row.schoolName);
    }
    row.gradientIndex=gradientIndex(row.cutoffScore,lines[row.year]);
  }
}

if (import.meta.main) {
  const file = name => new URL('../../guangzhou-zhongkao/data/'+name+'.json',import.meta.url);
  const get = async name => JSON.parse(await readFile(file(name),'utf8'));
  const [manifest,schools,admissions,sources,lines,bands] = await Promise.all(['manifest','schools','admissions','sources','control-lines','score-bands'].map(get));
  const allocations=(await Promise.all(manifest.years.map(year=>get('allocations-'+year)))).flat();
  const lookup=new Map(schools.map(x=>[x.id,x]));
  const initial=admissions.length;
  for (const [year,batch] of originals) {
    const source=sources.find(x=>x.id==='official-'+year+'-batch-'+batch);
    const rows=await readReviewedTables({year,batch,source,local:true});
    const prior=admissions.filter(x=>x.year===year&&x.batch===batch);
    if (prior.length) {
      assert.equal(prior.length,rows.length,'已有部分数据，停止覆盖');
      for (const [i,row] of rows.entries()) for (const field of ['schoolId','sourceRow','candidateType','cutoffScore','cutoffTieRank','lastVolunteerNo','lastCandidateScore','lastCandidateTieRank'])
        assert.equal(prior[i][field],row[field],'已核表与当前数据不符 '+field);
      continue;
    }
    for (const row of rows) {
      if (!lookup.has(row.schoolId)) {
        const school={id:row.schoolId,name:row.schoolName,district:row.localDistrict||'未核准',ownership:row.ownership,
          category:'历史招生名称',admissionScopes:[],boarding:null,annualFee:null,annualFeeSourceId:null,sourceIds:[],
          campusDistrict:null,campusAddress:null,campusDistrictSourceId:null};
        lookup.set(school.id,school);
        schools.push(school);
      }
      const school=lookup.get(row.schoolId);
      if (!school.admissionScopes.includes(row.scope)) school.admissionScopes.push(row.scope);
      if (!school.sourceIds.includes(row.sourceId)) school.sourceIds.push(row.sourceId);
    }
    admissions.push(...rows);
    manifest.coverage[year]['batch'+batch]=rows.length;
  }
  assert.equal(admissions.length-initial,initial===1728?537:0,'不是已核实的空表基线');
  annotateAdmissions(admissions,schools,lines);
  assertDataset({admissions,schools,lines,bands,allocations});
  const digest=hashBytes(JSON.stringify({schools,admissions,sources}));
  if(manifest.admissionReviewSha256!==digest){
    manifest.admissionReviewSha256=digest;
    manifest.generatedAt=new Date().toISOString();
    manifest.version=manifest.generatedAt.slice(0,10).replaceAll('-','')+'-'+digest.slice(0,8);
    Object.assign(manifest.counts,{schools:schools.length,admissions:admissions.length});
    manifest.limitations[0]=archiveNote;
    for(const [name,value] of Object.entries({schools,admissions,sources,manifest})) await writeFile(file(name),JSON.stringify(value,null,2)+'\n');
  }
  console.log(manifest.version,manifest.counts,manifest.coverage);
}
