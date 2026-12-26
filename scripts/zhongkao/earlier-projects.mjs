// Earlier school/campus labels remain as printed: do not map a school-wide
// 2021 programme into a campus or a boys/girls programme opened later.
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {hashBytes} from './data-lib.mjs';
const tmp=new URL('../../tmp/zhongkao-official/',import.meta.url);
const data=new URL('../../guangzhou-zhongkao/data/',import.meta.url);
const get=async(name,dir=data)=>JSON.parse(await fs.readFile(new URL(name+'.json',dir),'utf8'));
const sums={2021:[96,425,2763,0,0],2022:[102,464,3016,0,0],2023:[105,495,3158,0,0],2024:[97,360,3400,142,416],2025:[101,369,3509,141,417]};
const urls={
  2024:'https://gzzk.gz.gov.cn/gkmlpt/content/9/9480/post_9480989.html',
  2025:'https://gzzk.gz.gov.cn/gkmlpt/content/10/10194/post_10194167.html'
};
const norm=s=>s.normalize('NFKC').replace(/\s/g,'');
const fix=s=>s.replace('石鸉中学','石碁中学').replace('(原中)81','(原81中)').replaceAll('(','（').replaceAll(')','）');
function cut(rule,line){
  const n=['一','二','三','四','五','六'].findIndex(k=>rule==='普通高中第'+k+'梯度投档控制线');
  if(n!==-1)return line.gradients[n];
  if(rule==='优秀体育后备人才录取最低控制线')return Math.ceil(.8*line.publicMinimum);
  assert.equal(rule,'普通高中录取最低控制线');
  return line.publicMinimum;
}
export function assertEarlierPlans(history,sourceList,lines,first){
  const m=history.records;
  assert.equal(history.schema,'talent-guide-v1');
  assert.equal(history.version,hashBytes(JSON.stringify([history.sources,m])).slice(0,16));
  assert.deepEqual([...new Set(m.map(r=>r.year))],Object.keys(sums).map(Number));
  for(const [y,expected] of Object.entries(sums)){
    const year=+y,entries=m.filter(r=>r.year===year);
    const refs=history.sources[y];
    for(const kind of ['notice','guide']){
      const ref=sourceList.find(r=>r.id===refs[kind].id);
      assert.ok(ref&&ref.year===year&&ref.url===refs[kind].url&&ref.sha256===refs[kind].sha256);
      assert.match(ref.url,/^https:\/\/gzzk\.gz\.gov\.cn\//);
    }
    assert.equal(refs.notice.id,lines[y].sourceId);
    assert.equal(refs.guide.id,'official-'+year+'-school-directory-pdf');
    assert.equal(refs.reserveURL,urls[year]);
    assert.match(refs.first.url,/^https:\/\/gzzk\.gz\.gov\.cn\/zkzz\/zkxx\/lnfs\/content\/post_\d+\.html$/);
    assert.match(refs.first.sha256,/^[a-f0-9]{64}$/);
    const ids=new Set(entries.map(r=>r.sequence));
    assert.equal(new Set(entries.map(r=>r.schoolName)).size,ids.size);
    for(const id of ids){
      const group=entries.filter(r=>r.sequence===id);
      assert.equal(new Set(group.map(r=>r.schoolName)).size,1);
      assert.equal(new Set(group.map(r=>r.name)).size,group.length);
      assert.equal(group.reduce((a,b)=>a+b.plan,0),group[0].total,group[0].schoolName);
    }
    const projects=new Set();
    for(const r of entries){
      assert.ok(r.pdfPage>0 && Number.isInteger(r.plan)&&r.plan>0);
      assert.equal(r.control,cut(r.requirement,lines[y]));
      assert.ok(Number.isInteger(r.control));
      if(r.reserveLimit!=null){
        assert.ok(r.reserveLimit>0&&r.reserveLimit<=r.plan&&r.year>=2024);
        assert.equal(r.reserveControl,cut(r.reserveRequirement,lines[y]));
      }else assert.equal(r.reserveControl,undefined);
      projects.add(norm(r.schoolName+'（'+r.name+'）'));
    }
    const results=first.talentHistory.filter(r=>r.year===year);
    for(const r of results)assert.ok(projects.delete(norm(r.fullProjectName)),r.fullProjectName);
    if(year>=2024){
      assert.equal(projects.size,year===2025?2:0);
      assert.ok([...projects].every(n=>n.includes('全国青少年足球人才培养改革试点项目')));
    }
    assert.deepEqual([ids.size,entries.length,entries.reduce((a,r)=>a+r.plan,0),entries.filter(r=>r.reserveLimit).length,entries.reduce((a,r)=>a+(r.reserveLimit||0),0)],expected);
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const sourceList=await get('sources'),lines=await get('control-lines'),first=await get('first-batch-2026');
 const sources={},records=[];
 for(const y of Object.keys(sums)){
   const year=Number(y),cells=await get('talent-guide-cells-'+y,tmp);
   const lookup=id=>{
     const {url,sha256}=sourceList.find(s=>s.id===id);
     return {id,url,sha256};
   };
   const {url,sha256,fetchedAt}=await get('first-'+y,tmp);
   const meta=sources[y]={guide:lookup('official-'+y+'-school-directory-pdf'),notice:lookup(lines[y].sourceId),first:{url,sha256,fetchedAt},reserveURL:urls[y]};
   assert.equal(cells.sha256,meta.guide.sha256);
   const raw=await fs.readFile(new URL('first-'+y+'.html',tmp));
   assert.equal(hashBytes(raw),sha256);
   if(year<2024)assert.match(raw.toString().replace(/<[^>]+>|\s/g,''),/经审核具备体育、艺术特长生资格/);
   let school,project,footer;
   for(const t of cells.tables)for(const [seq,schoolName,ownership,name,plan,requirement,total]of t.rows){
     if(!name){
       if(!seq&&!schoolName&&!plan)continue;
       assert.ok([seq,schoolName].includes('特长生计划合计'));
       assert.equal(Number(total),sums[y][2]);
       footer=Number(plan);continue;
     }
     if(seq)school={year,sequence:+seq,schoolName:fix(schoolName),ownership,total:Number(total)};
     if(plan){
       const q=plan.match(/^(\d+)(?:\(其中体育后备人才不超过(\d+)\))?$/);
       assert.ok(q,plan);
       project={...school,pdfPage:t.page,name:fix(name),plan:Number(q[1]),requirement,control:cut(requirement,lines[y])};
       if(q[2])project.reserveLimit=Number(q[2]);
       records.push(project);
     }else{
       assert.ok(project.reserveLimit && norm(project.name)+'[优秀体育后备人才]'===name);
       project.reserveRequirement=requirement;
       project.reserveControl=cut(requirement,lines[y]);
     }
   }
   assert.equal(footer,sums[y][2]);
 }
 const payload={schema:'talent-guide-v1',version:hashBytes(JSON.stringify([sources,records])).slice(0,16),sources,records};
 assertEarlierPlans(payload,sourceList,lines,first);
 console.log(payload.version,records.length);
 if(process.argv.includes('--write'))await fs.writeFile(new URL('talent-plan-history.json',data),JSON.stringify(payload)+'\n');
}
