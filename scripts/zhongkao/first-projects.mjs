// Official PDF layout: regular projects pp.37-53, separate football pilot p.54,
// autonomous admissions pp.55-57. A merged cell can cover two eligibility routes.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {htmlRows,normalizeSchoolName} from './data-lib.mjs';
const directory=new URL('../../tmp/zhongkao-official/',import.meta.url);
const data=new URL('../../guangzhou-zhongkao/data/',import.meta.url);
const read=async (name,dir=data)=>JSON.parse(await fs.readFile(new URL(name+'.json',dir),'utf8'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const sum=(items,k)=>items.reduce((n,x)=>n+(x[k]??0),0);
const number=s=>{assert.match(s,/^\d+$/);return Number(s);};
const scope=s=>['全市','老三区'].includes(s)||s.endsWith('区')?s:s+'区';
const cap=s=>s==='不限'?null:number(s);
const scores=s=>s==='--'||!s?null:(assert.match(s,/^\d+(\.\d{1,4})?$/),assert.ok(Number(s)<=100),Number(s));
const pinned='eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5';
const parseVersion='2.0.0';
export function verifyFirstPlans(f){
  const entries=f.specialTalent.filter(t=>t.pathway==='普通高中特长生');
  const regular=entries.filter(t=>!t.footballPilot);
  const football=entries.filter(t=>t.footballPilot);
  assert.equal(regular.length,103);
  assert.equal(football.length,8);
  assert.equal(sum(regular,'totalPlan'),3646);
  assert.equal(sum(regular,'migrantPlanCap'),1029);
  assert.equal(sum(regular,'otherDistrictCap'),813);
  assert.equal(sum(football,'totalPlan'),116);
  assert.equal(sum(f.autonomous,'plan'),2931);
  assert.equal(sum(f.autonomous,'migrantPlanCap'),832);
  assert.equal(f.autonomous.find(r=>r.schoolName==='广州天省实验学校').migrantPlanCap,null);
  const projects=entries.flatMap(t=>t.projects);
  assert.equal(projects.length,375);
  assert.equal(projects.filter(p=>p.reserveLimit!=null).length,134);
  assert.equal(new Set(projects.map(p=>p.resultName)).size,375);
  for(const row of entries){
    assert.equal(sum(row.projects,'plan'),row.totalPlan,row.schoolName);
    assert.ok(row.migrantScope && row.scope);
    for(const p of row.projects){
      assert.ok(p.plan>0 && (p.reserveLimit??0)<=p.plan);
      assert.ok(p.control!=null || row.footballPilot && p.requirement==='无');
      assert.equal(p.reserveLimit!=null,p.reserveControl!=null);
      const found=f.talentResults.filter(r=>r.fullProjectName===p.resultName && r.schoolId===row.schoolId);
      assert.equal(found.length,1,p.resultName);
      assert.equal(found[0].professionalTestScore!=null,p.requirement==='无');
    }
  }
  for(const [year,n] of [[2024,360],[2025,367],[2026,375]]){
    const select=f.talentHistory.filter(x=>x.year===year);
    assert.equal(select.length,n);
    assert.equal(new Set(select.map(x=>x.fullProjectName)).size,n);
    assert.ok(select.every(x=>x.schoolId && f.sources.some(s=>s.id===x.sourceId&&s.sha256?.length===64)));
  }
}

export async function reconcileFirstPlans(f){
  const cells=await read('talent-cells',directory);
  assert.equal(cells.sha256,pinned);
  assert.equal(f.sources.find(z=>z.id==='official-2026-guide').sha256,pinned);
  const schools=await read('schools');
  const lines=(await read('control-lines'))[2026];
  const cut=s=>{
    const idx=['一','二','三','四','五','六'].findIndex(n=>s==='普通高中第'+n+'梯度投档控制线');
    if(idx>=0)return lines.gradients[idx];
    if(s==='公办普通高中录取最低控制线')return lines.publicMinimum;
    if(s==='民办普通高中录取最低控制线')return lines.privateMinimum;
    if(s==='优秀体育后备人才录取最低控制线')return Math.ceil(.8*lines.publicMinimum);
    assert.equal(s,'无');return null;
  };
  const schoolId=name=>schools.find(t=>t.name===normalizeSchoolName(name))?.id??null;
  const plans=f.specialTalent.filter(t=>t.pathway==='普通高中特长生');
  let index=0, row, project;
  const totals=[];
  for(const {page,rows} of cells.tables){
    for(const r of rows){
      if(!r[8]){totals.push([page,r[1],number(r[9])]);continue;}
      if(r[0]){
        const pilot=page===54;
        row=plans[index++];
        project=null;
        assert.equal(row.schoolName,r[1]);
        assert.equal(page,row.sourcePage);
        assert.equal(row.ownership,r[2]);
        const baseName=row.schoolName.replace(/（足球人才培养改革试点）$/,'');
        Object.assign(row,{district:r[4],scope:scope(r[6]),migrantScope:scope(r[7]),footballPilot:pilot,
          campusId:schoolId(baseName),sequence:number(r[0]),projects:[],totalPlan:number(pilot?r[9]:r[11]),
          migrantPlanCap:cap(r[pilot?11:12]),otherDistrictCap:cap(r[pilot?12:13])});
      }
      if(r[9]){
        const m=r[9].match(/^(\d+)(?:（其中后备不超(\d+)）)?$/);
        assert.ok(m,r[9]);
        project={name:r[8],plan:number(m[1]),reserveLimit:m[2]?number(m[2]):null,requirement:r[10],control:cut(r[10]),reserveControl:null,
          resultName:row.schoolName+'（'+r[8]+'）'};
        row.projects.push(project);
      }else{
        assert.equal(r[8],project.name+'[优秀体育后备人才]');
        assert.ok(project.reserveLimit>0 && project.reserveControl==null);
        project.reserveControl=cut(r[10]);
        project.reserveRequirement=r[10];
      }
    }
  }
  assert.deepEqual(totals,[[53,'特长生计划合计',3646],[54,'单列计划合计',116]]);
  for(const school of plans){
    const p=school.projects;
    school.projectSummary=p.map(k=>k.name).join('、');
    school.projectPlanNumbers=p.map(k=>k.plan);
    school.cutoffRequirements=[...new Set(p.flatMap(k=>[k.requirement,k.reserveRequirement]).filter(Boolean))];
    const vals=p.flatMap(k=>[k.control,k.reserveControl]).filter(Number.isFinite);
    const min=Math.min(...vals),max=Math.max(...vals);
    school.scoreReference=vals.length?{minimum:min,maximum:max,display:(min===max?min:min+'—'+max)+'分',basis:'按同一项目与资格分别核对文化分要求'}:{minimum:null,maximum:null,display:'以专业测试为主',basis:'领军龙试点单列'};
  }

  assert.equal(cells.autonomous.length,57);
  assert.deepEqual(cells.autonomous.at(-1).slice(6,8),['2931','832']);
  for(const [page,seq,name,ownership,district,area,plan,max,cutoff,grade] of cells.autonomous.slice(0,-1)){
    const item=f.autonomous[number(seq)-1];
    assert.equal(item.schoolName,name);
    assert.equal(item.schoolId,schoolId(name));
    Object.assign(item,{sourcePage:page,ownership,district,scope:scope(area),plan:number(plan),migrantPlanCap:cap(max),cutoff,control:cut(cutoff),referenceGrade:grade});
  }
  const history=[];
  for(const year of [2026,2025,2024]){
    const raw=await fs.readFile(new URL('first-'+year+'.html',directory));
    const meta=await read('first-'+year,directory);
    assert.equal(hash(raw),meta.sha256);
    assert.equal(meta.year,year);
    assert.match(meta.url,/^https:\/\/gzzk\.gz\.gov\.cn\//);
    const sourceId='official-'+year+'-first-batch-result';
    f.sources=f.sources.filter(s=>s.id!==sourceId);
    f.sources.push({...meta,id:sourceId,title:year+'年第一批录取结果（特长项目）',parserVersion:parseVersion});
    const rows=htmlRows(raw.toString());
    const headers=rows.flatMap((r,i)=>r[0]==='序号'&&r[4]?.endsWith('末位考生合成成绩')&&r[4].indexOf('户籍')===-1?[i]:[]);
    const regular=headers.find(i=>rows[i].length===5);
    const pilot=headers.find(i=>rows[i].length===6);
    assert.equal(regular,0);
    for(const start of (year===2026?[regular,pilot]:[regular])){
      assert.ok(start!=null);
      let n=0;
      for(const r of rows.slice(start+1)){
        if(!/^\d+$/.test(r[0]))break;
        assert.equal(number(r[0]),++n);
        const fullProjectName=r[1];
        const known=plans.find(t=>t.projects.some(p=>p.resultName===fullProjectName))
          ?? (year<2026?plans.filter(t=>fullProjectName.startsWith(t.schoolName+'（')).sort((a,b)=>b.schoolName.length-a.schoolName.length)[0]:null);
        const original=schools.filter(s=>fullProjectName.startsWith(s.name+'（')).sort((a,b)=>b.name.length-a.name.length)[0];
        const id=known?.schoolId??original?.id;
        assert.ok(id,fullProjectName);
        const item={year,sequence:n,schoolId:id,campusId:known?known.campusId:original.id,schoolName:known?.schoolName??original.name,
          fullProjectName,resultType:start===regular?'普通高中特长生':'足球人才培养改革试点',
          ownership:r[2],scope:r[3],compositeScore:scores(r[4]),professionalTestScore:scores(r[5]),sourceId};
        if(year===2026){
          const previous=f.talentResults.find(v=>v.fullProjectName===fullProjectName);
          for(const k of ['schoolId','compositeScore','professionalTestScore'])assert.equal(item[k],previous?.[k],fullProjectName+k);
        }
        history.push(item);
      }
      assert.equal(n,start===regular?(year===2024?360:367):8);
    }
  }

  f.talentHistory=history;
  f.talentResults=history.filter(x=>x.year===2026);
  f.counts.talentHistory=history.length;
  f.counts.talentPlan=3646;
  f.counts.footballPlan=116;
  f.schemaVersion='2.0.0';
  f.parserVersion=parseVersion;
  f.version='2026-'+hash(JSON.stringify([parseVersion,f.specialTalent,f.talentHistory,f.autonomous])).slice(0,12);
  verifyFirstPlans(f);
  return f;
}
