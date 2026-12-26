import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {publicSimulatorEntry} from './public-simulator.mjs';
import {visitQuestions} from '../../guangzhou-zhongkao/campus-questions.js';
import {validateRoomFees} from './room-fees.mjs';
import {capacityNote,campusView,displayContact,roomCost} from '../../guangzhou-zhongkao/campus-capacity.js';

const root=fileURLToPath(new URL('../../guangzhou-zhongkao/',import.meta.url));
const get=name=>JSON.parse(fs.readFileSync(path.join(root,'data',name+'.json'),'utf8'));
const schools=get('schools'),official=get('campus-capacity');
const data={capacity:{official},sources:get('sources')};
const find=name=>schools.find(s=>s.name===name);
test('六年住宿与总计划有原表来源；2026 年逐个核对每份招生项目',()=>{
  const campuses=Object.values(official.campuses);
  assert.equal(campuses.length,330);
  assert.equal(campuses.flatMap(c=>c.history).length,1121);
  for(const row of campuses){
    assert.deepEqual(row.history.map(r=>r.year),[...new Set(row.history.map(r=>r.year))].sort());
    for(const h of row.history){
      assert.ok(Number.isInteger(h.page)&&h.page>0);
      assert.ok(Number.isInteger(h.beds)&&h.beds>=0&&Number.isInteger(h.total)&&h.total>0);
      assert.ok(data.sources.some(s=>s.id===official.sourceIds[h.year]&&s.url.includes('gzzk.gz.gov.cn')));
    }
  }
  const current=schools.filter(s=>s.planGuide?.year===2026);
  assert.equal(current.length,257);
  for(const s of current){
    const latest=official.campuses[s.id].history.at(-1);
    assert.deepEqual([latest.year,latest.total,latest.beds],[2026,s.planGuide.schoolPlan,s.planGuide.beds]);
  }
});
test('只显示可核准的学校座机；对分机、手机、号码拼接做边界检查',()=>{
  const campuses=Object.values(official.campuses),phones=campuses.flatMap(c=>c.phones||[]);
  assert.equal(campuses.filter(c=>c.phones?.length).length,246);
  assert.equal(phones.length,329);
  for(const p of phones)assert.match(displayContact(p),/href="tel:0\d+"/);
  for(const unsafe of ['020-12345678','123','13800000000','020-88888888 转 <b>','020-88888888 转 1 转 2'])assert.equal(displayContact(unsafe),'');
  assert.match(displayContact('020-88888888 转 21'),/接通后转 21/);
});
test('大岗 340→0，培正 702/520，圆玄 500；不把床位当作个人住宿率',()=>{
  const p=find('广州市培正中学');
  assert.match(capacityNote(p),/少 182 个/);
  assert.doesNotMatch(campusView(data,p).details,/本机历史参考|待核/);
  assert.match(campusView(data,find('广州市南沙大岗中学')).change,/340 个 → 2026 年 0 个/);
  assert.equal(find('广州市花都区圆玄中学').planGuide.beds,500);
  assert.doesNotMatch(capacityNote({planGuide:{year:2026}}),/0 个宿位/);
});
test('住宿费按同校区同批次显示，不重复加收，不混用学年与学期或不同房型',()=>{
  const roomFees=get('room-fees-2026'),guide=get('plan-guide-2026');
  validateRoomFees(guide,roomFees);
  const all={capacity:{official,roomFees},sources:data.sources};
  const cost=name=>roomCost(all,find(name));
  assert.equal(schools.filter(s=>roomCost(all,s)).length,113);
  assert.equal(schools.filter(s=>roomCost(all,s)?.subtotal).length,69);
  assert.match(cost('广州市博萃德学校').label,/博雅普高班 12,500 元\/学期/);
  assert.match(cost('广州市博萃德学校').subtotal,/145,000/);
  assert.equal(cost('广州天省实验学校').subtotal,'');
  assert.match(cost('广州天省实验学校').label,/已含/);
  assert.match(cost('广州市明贤实验高级中学有限公司（公费班）').subtotal,/7,880–10,880/);
  assert.match(cost('广州市明贤实验高级中学有限公司').subtotal,/58,000–61,000/);
  assert.equal(cost('广州市新侨学校').subtotal,'');
  const annual=cost('广州市财经商贸职业学校（综合高中）（会计事务）');
  assert.match(annual.label,/950 元\/学年/);
  assert.match(annual.subtotal,/4,250/);
  const school=find('广州天省实验学校');
  assert.equal(roomCost(all,{...school,planGuide:{...school.planGuide,batch:4}}),null);
  const wrong=structuredClone(roomFees);
  wrong.records[school.id].batch=4;
  assert.throws(()=>validateRoomFees(guide,wrong));
});
test('按校区提问；无宿位只问通勤，单列项目先问身份或英语，过往资料不能当现行结论',()=>{
  const a={...data,admissions:get('admissions')};
  const dagang=find('广州市南沙大岗中学');
  const pz=find('广州市培正中学');
  const profile={candidateType:'户籍生',admissionDistrict:'越秀区',boardingPreference:'需要住宿'};
  const da=visitQuestions(a,dagang,profile);
  assert.ok(da.some(q=>q.key==='travel'&&q.text.includes('0 个宿位')));
  assert.ok(!da.some(q=>q.key==='rooms'));
  const p=visitQuestions({...a,capacity:{...a.capacity,topics:{[pz.id]:[3,4,6,8,'1']}}},pz,profile);
  assert.ok(p.some(q=>q.key==='rooms'&&q.text.includes('182')));
  assert.equal(new Set(p.map(q=>q.key)).size,p.length);
  assert.equal(p.length,5);
  assert.ok(p.some(q=>q.key==='contact'));
  assert.equal(visitQuestions(a,schools.find(s=>s.planGuide?.requiresSpecialStatus),profile)[0].key,'identity');
  assert.equal(visitQuestions(a,schools.find(s=>s.planGuide?.englishMinimum),profile)[0].key,'english');
  assert.deepEqual(visitQuestions(a,schools.find(s=>!s.planGuide),profile),[]);
});
test('构建只可复制公开资料，不含会员来源、私有目录和本地核验',async()=>{
  for(const name of ['research','research/member-update-20261206/本地核验','data/member-resources.json','resource-library.js','../AGENTS.md'])
    assert.equal(await publicSimulatorEntry(root,path.join(root,name)),false,name);
  for(const name of ['data/campus-capacity.json','data/manifest.json','schools/detail/index.html'])
    assert.ok(await publicSimulatorEntry(root,path.join(root,name)));
});
