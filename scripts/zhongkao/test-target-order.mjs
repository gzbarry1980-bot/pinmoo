import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {matchesSchool} from '../../guangzhou-zhongkao/school-service.js';
import {orderHistory,orderMessage,targetBenchmarks} from '../../guangzhou-zhongkao/target-order.js';
import {specialMatch,scopeMatches} from '../../guangzhou-zhongkao/special/filters.js';
import {currentProjects} from '../../guangzhou-zhongkao/talent-projects.js';

const d=f=>JSON.parse(fs.readFileSync(new URL('../../guangzhou-zhongkao/data/'+f+'.json',import.meta.url)));
const dataset={manifest:d('manifest'),bands:d('score-bands'),lines:d('control-lines'),admissions:d('admissions'),schools:d('schools')};
const first=d('first-batch-2026');
const p={candidateType:'户籍生',admissionDistrict:'越秀区'};
const school=dataset.admissions.find(r=>r.schoolName==='广州市培正中学'&&r.batch===3&&r.candidateType==='户籍生'&&r.year===2026);

test('学校的参考目标独立于个人估分、偏差和波动测试；单年不反推',()=>{
  const fixed=targetBenchmarks(p,school,dataset);
  const personal=targetBenchmarks({...p,score:699,scoreLow:684,scoreHigh:714,estimateBias:-10},school,dataset);
  assert.deepEqual(fixed,personal);
  assert.equal(fixed.referenceYear,2026);
  assert.equal(fixed.years,6);
  assert.ok(fixed.reachScore<=fixed.matchScore&&fixed.matchScore<=fixed.safeScore);
  assert.equal(targetBenchmarks(p,school,{...dataset,admissions:[school]}).reachScore,undefined);
});
test('目标分用原始情景计数，不把显示四舍五入后的35%当作实际达标',()=>{
  const simulate=(f,slots,d,s,n,real)=>{
    assert.equal(real,false);
    assert.equal(n,10000);
    assert.equal(slots[0].position,1);
    assert.equal(f.scoreLow,f.scoreHigh);
    return {slotResults:[{state:'forecast',yearsWithData:4,validTrials:9000,viableCount:f.score>=705?7000:f.score>=694?5400:f.score>=690?3150:3149}]};
  };
  const t=targetBenchmarks(p,school,dataset,simulate);
  assert.deepEqual([t.reachScore,t.matchScore,t.safeScore],[690,694,705]);
});

test('目标校按年换算位次、区分同梯度和跨梯度，不能把末位一概视为只收第一志愿',()=>{
  const low=orderHistory(p,school,dataset,699), high=orderHistory(p,school,dataset,720);
  assert.deepEqual([low.years,low.first,low.second],[6,6,0]);
  assert.equal(low.checks.find(r=>r.row.year===2024).mappedScore,689);
  assert.equal(low.checks[0].second.state,'fail');
  assert.match(orderMessage(low),/错过/);
  assert.deepEqual([high.first,high.second],[6,6]);
  assert.match(high.checks[0].second.reason,/高梯度/);
  assert.equal(orderHistory(p,school,dataset,712).checks[0].second.state,'pass');
  assert.equal(orderHistory(p,school,dataset,711).checks[0].second.state,'fail');
});

test('同分、资料缺失、跨口径、往年资格不能算作已确定可投',()=>{
  const tie=orderHistory({...p,tieRank:1},school,dataset,690);
  assert.equal(tie.checks[0].first.state,'uncertain');
  assert.equal(tie.uncertainYears,1);
  const missing=orderHistory(p,school,{...dataset,bands:dataset.bands.filter(r=>r.year!==2024)},699);
  assert.equal(missing.years,5);
  assert.equal(orderHistory(p,school,dataset,null).years,0);
  assert.equal(orderHistory({...p,admissionDistrict:'天河区'},school,dataset,699).years,0);
  assert.equal(orderHistory({...p,referenceGrade:'D'},school,dataset,699).years,3);
});

test('同名校区和数字别名精确匹配，六中不混十六中',()=>{
  for(const [name,query,result] of [
    ['广州市第十六中学','16中本部',true],['广州市第十六中学','六中',false],
    ['广州市第十六中学（水荫校区）','１６中水荫',true],['广州市第十六中学（水荫校区）','十六中本部',false],
    ['广州市第九十七中学（金碧校区）','97中金碧',true],['广州市第一一三中学','113中',true],
    ['广东广雅中学（荔湾校区）','广雅荔湾',true],['广东广雅中学（花都校区）','广雅荔湾',false],
    ['广州大学附属中学','广附',true],['广州市第七中学（麓湖校区）','7中麓湖',true]
  ])assert.equal(matchesSchool({name},query),result,name+':'+query);
});

test('第一批自招老三区各区独立，特长只按明列的老三区范围、随迁上限筛选',()=>{
  const mode='autonomous';
  const target=first.autonomous.find(r=>r.schoolName.includes('第十六中学'));
  assert.equal(specialMatch(target,{mode,area:'荔湾区'}),false);
  assert.equal(specialMatch(target,{mode,area:'越秀区',search:'16中'}),true);
  assert.equal(scopeMatches('talent','老三区','海珠区'),true);
  assert.equal(scopeMatches('autonomous','越秀区','海珠区'),false);
  const zero=first.specialTalent.find(r=>r.migrantPlanCap===0);
  assert.ok(!specialMatch(zero,{mode:'talent',candidateType:'migrant'}));
  const split=first.specialTalent.find(r=>r.scope==='全市'&&r.migrantScope==='老三区');
  assert.ok(specialMatch(split,{mode:'talent',candidateType:'household',area:'番禺区'}));
  assert.ok(!specialMatch(split,{mode:'talent',candidateType:'migrant',area:'番禺区'}));
});
test('男子/女子同时开设时不能跨项目满足搜索条件',()=>{
  const row={schoolName:'示例',scope:'全市',projects:[{name:'男子足球'},{name:'女子足球'}]};
  assert.deepEqual(currentProjects(row,'男子足球','女子足球'),[]);
  assert.ok(!specialMatch(row,{mode:'talent',project:'男子足球',search:'女子足球'}));
  assert.ok(specialMatch(row,{mode:'talent',project:'足球',search:'女子足球'}));
});
