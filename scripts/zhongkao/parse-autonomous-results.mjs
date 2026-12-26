import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {htmlRows, normalizeSchoolName} from './data-lib.mjs';

const parserVersion = '2.0.0';
const data = new URL('../../guangzhou-zhongkao/data/', import.meta.url);
const dir = new URL('../../tmp/zhongkao-official/', import.meta.url);
const read = async (file, root=data) => JSON.parse(await fs.readFile(new URL(file,root),'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const byYear = {2022:36, 2023:38, 2024:50, 2025:56, 2026:56};
const schools = await read('schools.json');
const names = new Map(schools.map(s=>[normalizeSchoolName(s.name),s]));
assert.equal(names.size, schools.length,'先核对同名校区');
const file = new URL('autonomous-results.json',data);
if (!process.argv.includes('--offline')) await import('./fetch-autonomous-evidence.mjs');
const records=[],sources=[];

function score(value,max,integer=false){
  assert.match(value, /^\d+(?:\.\d+)?$/);
  const n=Number(value);
  assert.ok(n>=0 && n<=max && (!integer || Number.isInteger(n)), '单元格异常：'+value);
  return n;
}

function components(group){
  if(group.every(cell=>cell==='--')) return null;
  const [a,b,c]=group;
  return {assessment:score(a,100),exam:score(b,810,true),tieRank:score(c,99999,true)};
}

async function rowsFor(year,html){
  if(year===2022){
    const transcription=await fs.readFile(new URL('reviewed-first-2022.txt',import.meta.url),'utf8');
    return transcription.trim().split(/\r?\n/).map((line,i)=>{
      const [name,scope,...values]=line.split(/\s+/);
      return [i===35?'1':String(i+1),name,i===35?'民办':'公办',scope,...values];
    });
  }
  const rows=htmlRows(html);
  const label=year<2025?'户籍生':'户籍生自主招生末位考生合成成绩';
  const start=rows.findIndex(r=>r[0]==='序号' && r[4]===label && r[5]==='非'+label);
  assert.ok(start>=0,year+'自招表头缺失');
  const end=rows.findIndex((r,i)=>i>start&&r[0].startsWith('说明'));
  assert.ok(end>start);
  if(year<2025){
    const headings=rows[start+1];
    assert.equal(headings.length,6);
    for (const offset of [0,3]) {
      assert.match(headings[offset],/综合能力考核/);
      assert.match(headings[offset+1],/学业水平考试/);
      assert.match(headings[offset+2],/同分序号/);
    }
  }
  return rows.slice(start+1,end).filter(r=>/^\d+$/.test(r[0]));
}

for (const year of [2026,2025,2024,2023,2022,2021]){
  const meta=await read('first-'+year+'.json',dir);
  const bytes=await fs.readFile(new URL('first-'+year+'.html',dir));
  assert.equal(sha(bytes),meta.sha256);
  assert.equal(meta.year,year);
  assert.match(meta.url,/^https:\/\/gzzk\.gz\.gov\.cn\//);
  const html=bytes.toString('utf8');
  const source={...meta,parserVersion,id:'official-'+year+'-first-batch-result',title:year+'年普通高中第一批次录取结果（自主招生）'};
  sources.push(source);
  if(year===2021){
    assert.ok(html.replace(/<[^>]*>|\s/g,'').includes('获得自主招生预录取资格的考生'));
    source.note='该公告说明预录取条件，未提供逐校末位成绩。';
    continue;
  }
  if(year===2022){
    assert.equal(meta.imageSha256,'9d9b99313a9589250601b83d1940a96937c37bcef1c2f73dce3a95b6ba996f53');
    assert.equal(sha(await fs.readFile(new URL('first-2022.png',dir))),meta.imageSha256);
  }
  const rows=await rowsFor(year,html);
  assert.equal(rows.length,byYear[year],year+'自招表行数变化，拒绝覆盖');
  const seen=new Set();
  for (const [seq,name,ownership,scope,...fields] of rows){
    assert.ok(['公办','民办'].includes(ownership));
    const unified=ownership==='民办';
    const composite=year>=2025;
    assert.equal(fields.length,(unified?1:2)*(composite?1:3),year+' '+name);
    const sourceSchoolName=normalizeSchoolName(name.replace(/[（(]自主招生[）)]$/,''));
    const known=names.get(sourceSchoolName);
    assert.ok(known,'须复核学校，不跨校区合并：'+name);
    assert.ok(!seen.has(known.id),'重复学校：'+name);
    seen.add(known.id);
    const record={year,sequence:Number(seq),schoolId:known.id,schoolName:known.name,sourceSchoolName,
      ownership,scope,sourceId:source.id,sourceUrl:source.url,matchNote:null,
      scoreType:composite?'composite':'components'};
    if(composite){
      if(fields[0].endsWith('▲')){
        assert.equal(year,2026);
        assert.equal(sourceSchoolName,'广东广雅中学（荔湾校区）');
        assert.equal(fields[0],'90.6148▲');
        assert.ok(html.replace(/<[^>]*>|\s/g,'').includes('录取的末位考生初中学业水平考试成绩同分序号为14'));
        record.householdTieRank=14;
        fields[0]=fields[0].slice(0,-1);
      }
      const num=v=>!v||v==='--'?null:score(v,100);
      record.householdCompositeScore=num(fields[0]); // legacy field also carries the private unified score
      record.nonHouseholdCompositeScore=num(fields[1]);
      if(unified) record.unifiedCompositeScore=num(fields[0]);
    }else if(unified) record.unified=components(fields);
    else {
      record.household=components(fields.slice(0,3));
      record.nonHousehold=components(fields.slice(3,6));
    }
    records.push(record);
  }
}

const output={
  schemaVersion:'2.0.0',generatedAt:new Date().toISOString(),parserVersion,
  years:Object.keys(byYear).map(Number),
  scoreModel:{years:[2025,2026],maximum:100,middleSchoolStudyScoreWeight:0.7,schoolAssessmentWeight:0.3,
    note:'2025、2026年合成成绩不等于中考分数。先满足当年控制线、参考科目和学校资格。'},
  notes:['2022—2024年按末位考生的校考、中考和同分序号分别记录，不推算合成分。','空缺表示该口径没有录取记录。民办为统一口径。','同名匹配，不把原学校数据分配给后设校区。'],
  counts:{byYear,records:records.length,matchedSchoolRecords:records.length,unmatchedHistoricalNames:0},
  sources,records
};
if(process.argv.includes('--compare')){
  const previous=(await read('autonomous-results.json')).records.filter(r=>r.year>=2025);
  assert.equal(previous.length,112);
  const relinked=[];
  for(const prev of previous){
    const next=records.find(r=>r.year===prev.year && r.sourceSchoolName===prev.sourceSchoolName);
    for(const key of ['ownership','scope','sequence','householdCompositeScore','nonHouseholdCompositeScore']) assert.equal(next[key],prev[key],prev.schoolName+key);
    if (next.schoolId!==prev.schoolId) relinked.push([next.schoolName,prev.schoolId,next.schoolId]);
  }
  console.log('112 组分数逐项一致；校名关联变化',relinked);
}
console.log(output.counts);
if(!process.argv.includes('--dry-run')) await fs.writeFile(file,JSON.stringify(output,null,2)+'\n');
