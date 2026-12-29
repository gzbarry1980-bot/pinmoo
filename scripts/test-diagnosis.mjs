import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tools } from '../src/diagnosis/v1/catalog.js';
import { evaluate, rulesFor } from '../src/diagnosis/v1/engine.js';
import { profiles, unknown, version } from '../src/diagnosis/v1/model.js';

const profile = {industry:'服装鞋包',platform:'天猫',stage:'稳定经营'};
const run = (slug,input,changes={})=>evaluate(slug,{...profile,...changes},input,version);
const refund = (input,changes)=>run('refund-risk',{sales:1000,refunds:320,scope:'cohort',status:'success',...input},changes);
const ads = input=>run('advertising-efficiency',{spend:100,total:2000,revenue:1000,window:'same',returns:800,margin:40,cost:'full',...input});
const has = (result,id)=>result.findings.some(f=>f.id===id);
const metric = (result,k)=>Object.fromEntries(result.measures)[k];
const answers = (tool,option)=>Object.fromEntries(tool.questions.map(q=>[q.id,q.options?q.options.at(option).value:q.unit==='%'?40:1000]));
const first = slug=>answers(tools.find(t=>t.slug===slug),0);

test('v1 contract, scoped conditions and rule identifiers',()=>{
  assert.equal(version,'1.0.0');
  assert.equal(tools.length,5);
  for (const tool of tools) {
    const ids = new Set(tool.questions.map(q=>q.id));
    assert.equal(ids.size,tool.questions.length);
    const rules = rulesFor(tool);
    assert.equal(new Set(rules.map(r=>r.id)).size,rules.length);
    for(const r of rules) {
      assert.equal(r.review,'pending');
      assert.equal(r.version,version);
      assert.ok(r.fields.length && r.fields.every(f=>ids.has(f)));
      assert.ok(r.minCoverage>0&&r.minCoverage<=1&&r.weight>0);
      for(const key of ['updated','severity','basis','condition','dimension','finding','cause','proof','action','owner','metric','deadline','exception']) assert.ok(r[key],r.id+' '+key);
      for(const key of Object.keys(profiles)) assert.ok(r.scope[key]==='*'||r.scope[key].every(v=>profiles[key].includes(v)));
    }
  }
});

for (const tool of tools) {
  test(tool.slug+' | unknown, repeat, extremes and conditional question counts',()=>{
    const none = Object.fromEntries(tool.questions.map(q=>[q.id,unknown]));
    const empty = run(tool.slug,none);
    assert.deepEqual(empty,run(tool.slug,{}));
    assert.equal(empty.known,0);
    assert.equal(empty.status,'资料不足');
    assert.equal(empty.confidence,'无法判断');
    assert.equal(empty.findings.length,0);
    assert.equal(empty.measures.length,0);
    assert.ok(empty.dimensions.every(d=>d.severity===null));
    const normal = first(tool.slug);
    const partial = run(tool.slug,{...normal,[tool.questions[0].id]:unknown});
    assert.notEqual(partial.status,'已答项较稳健');
    for(const industry of profiles.industry) for(const platform of profiles.platform) for(const stage of profiles.stage) {
      const p = {industry,platform,stage};
      for(const data of [normal,answers(tool,-1),{...normal,sales:0,spend:0,refunds:0,site:'no',test:'no'}]) {
        const r = run(tool.slug,data,p);
        assert.ok(r.total>=8&&r.total<=12,tool.slug+' '+r.total);
        assert.equal(r.known,r.total);
        assert.equal(new Set(r.actions).size,3);
        assert.ok(r.actions.every(a=>typeof a==='string'&&a.length));
        assert.ok(r.findings.every((f,i)=>f.facts.length&&f.action&&f.proof&&f.owner&&f.metric&&(!i||r.findings[i-1].priority>=f.priority)));
        assert.deepEqual(r,run(tool.slug,data,p));
        assert.doesNotMatch(JSON.stringify(r),/NaN|undefined|Infinity/);
      }
    }
  });
}
test('invalid inputs fail closed, old version cannot silently run as new version',()=>{
  assert.throws(()=>evaluate('geo',profile,{},'0.9.0'),/版本/);
  assert.throws(()=>run('invalid',{}),RangeError);
  assert.throws(()=>run('store-health',{},{platform:'invalid'}),RangeError);
  assert.throws(()=>refund({scope:'invalid'}),RangeError);
  assert.throws(()=>ads({margin:100.01}),RangeError);
  for(const sales of [NaN,Infinity,-1,0.001,1e-8,'100',null,1e12]) assert.throws(()=>refund({sales}),RangeError);
  assert.equal(metric(refund({sales:999999999999,refunds:0.01}),'同批金额退款率'),'低于 0.01%');
});
test('health | zero in setup versus open, sales target versus net, recommendation routes',()=>{
  const setup = run('store-health',{sales:0,launch:'pre',attain:'behind',refund:'up'},{stage:'筹备起步'});
  assert.ok(!has(setup,'H01')&&has(setup,'H03'));
  assert.equal(setup.next,'store-health');
  assert.equal(run('store-health',{sales:0,launch:'open'}).status,'优先排查');
  const r=run('store-health',{attain:'ahead',net:'down',refund:'up'});
  assert.equal(r.findings[0].id,'H02');
  assert.equal(r.next,'refund-risk');
  assert.equal(run('store-health',{paid:'fall'}).next,'advertising-efficiency');
  assert.equal(run('store-health',{review:'none'}).next,'team-capability');
});
test('profile-specific checks only apply to matching industry, channel and stage',()=>{
  const fit={reason:'fit',concentration:'top'};
  assert.ok(has(refund(fit),'R09'));
  assert.ok(!has(refund(fit,{industry:'食品茶饮'}),'R09'));
  const live={reason:'live',timing:'after'};
  assert.ok(has(refund(live,{platform:'抖音'}),'R10'));
  assert.ok(!has(refund(live),'R10'));
  const growth = {paid:'fall',traffic:'part'};
  assert.ok(has(run('store-health',growth,{stage:'增长拓展'}),'H04'));
  assert.ok(!has(run('store-health',growth),'H04'));
});
test('refund | cohort, occurrence, application, cross-period, overpayment',()=>{
  const r = refund({scope:'event',refunds:1250,trend:'rise'});
  assert.equal(metric(r,'发生期退款支付比'),'125%');
  assert.equal(r.findings[0].id,'R01');
  assert.match(r.limits.join(''),/历史订单/);
  assert.equal(r.plan.length,7);
  assert.equal(metric(refund({}),'同批金额退款率'),'32%');
  assert.ok(has(refund({refunds:1000}),'R08'));
  assert.ok(!has(refund({scope:'event',refunds:1000}),'R08'));
  for(const input of [{refunds:1250},{scope:'mixed'},{sales:0},{status:'request'},{status:'both'},{scope:unknown}]) {
    assert.equal(refund(input).measures[0][1],'暂不可算');
  }
});
test('refund | zero is a measurement only if confirmed, discard stale hidden fields',()=>{
  const no = {refunds:0,zeroSource:'empty',reason:'quality',kind:'only'};
  const r = refund(no);
  assert.equal(r.measures[0][1],'暂不可算');
  assert.ok(!has(r,'R06')&&!has(r,'R07'));
  assert.equal(refund({...no,zeroSource:'checked'}).measures[0][1],'0%');
  assert.deepEqual(refund({timing:'before',kind:'only'}),refund({timing:'before'}));
});
test('refund | retained amount and risk use cost evidence, no industry threshold',()=>{
  const high=refund({refunds:970.22,retained:'no'});
  assert.equal(metric(high,'同批扣退留存金额'),'29.78 元');
  assert.equal(high.findings[0].id,'retained');
  assert.equal(high.status,'优先排查');
  assert.ok(!has(refund({refunds:970.22,retained:'yes'}),'retained'));
  assert.ok(!has(refund({scope:'event',retained:'no'}),'retained'));
  assert.equal(metric(refund({scope:'event'}),'同批扣退留存金额'),undefined);
  assert.equal(metric(refund({status:'request'}),'同批扣退留存金额'),undefined);
});
test('advertising | high ROI, negative contribution, zero revenue, boundary cents',()=>{
  const r = ads({});
  assert.deepEqual(r.measures.map(x=>x[1]),['10 倍','5%','2 倍','-20 元']);
  assert.ok(has(r,'A03'));
  assert.equal(ads({spend:0.01,returns:0,revenue:0.05,margin:10}).measures[3][1],'0 元');
  assert.ok(has(ads({revenue:0,returns:0}),'A07'));
  assert.ok(has(ads({total:0}),'A04'));
  assert.equal(ads({total:0}).measures[1][1],'暂不可算');
  for(const input of [{window:'mixed'},{window:'overlap'},{returns:1200},{returns:unknown},{total:900}]) {
    const result = ads(input);
    assert.equal(metric(result,'扣退后 ROI'),'暂不可算');
    assert.ok(!has(result,'A03'));
  }
  for(const input of [{margin:unknown},{cost:'loss'}]) assert.equal(ads(input).measures[3][1],'暂不可算');
});
test('advertising | zero spend never reports ROI or makes stale plan findings',()=>{
  const a=ads({spend:0,plan:'weak',lift:'flat',returns:9999});
  assert.equal(a.measures[0][1],'暂不可算');
  assert.equal(a.measures[1][1],'0%');
  assert.ok(a.dimensions.some(d=>d.id==='baseline'));
  assert.ok(!a.dimensions.some(d=>['new','plan','lift','window','returns','revenue'].includes(d.id)));
  assert.deepEqual(a.findings.map(f=>f.id),['A01']);
});
test('team and GEO | combined evidence, no website and no recorded tests',()=>{
  const t=run('team-capability',{review:'no',owner:'no',paid:'no'},{stage:'筹备起步'});
  assert.equal(t.findings[0].id,'T01');
  assert.ok(!has(t,'paid'));
  const g=run('geo',{facts:'no',name:'no',site:'no',test:'no',crawl:'no',accuracy:'no'});
  assert.equal(g.findings[0].id,'G01');
  assert.ok(!g.dimensions.some(d=>['pages','crawl','accuracy'].includes(d.id)));
  assert.ok(!g.measures.some(([k,v])=>/率|%/.test(k+v)));
});
