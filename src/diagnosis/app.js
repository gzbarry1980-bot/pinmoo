import { copyText } from './copy-text.js';
import { icon } from './icons.js';
import { safe, root, resources, consult } from './layout.js';
import { tools } from './v1/catalog.js';
import { applicable, evaluate, validAnswer } from './v1/engine.js';
import { unknown } from './v1/model.js';

const site = document.body.dataset;
const tool = tools.find(t=>t.slug===site.slug);
const stage = document.querySelector('#stage');
const guide = document.querySelector('#guide');
const dialog = document.querySelector('#contact');
const offers = {
  'store-health':["经营体检","店铺经营排查表","判断支付变化主要来自访客、转化还是客单价","选两个等长周期，单独标记大促和缺货日。","把变化最大的指标拆到渠道和商品，找出主要差额。","只调整一个环节，下周同时核对支付和退款。"],
  'refund-risk':["退款排查","商品退款归因表","区分历史订单退款和本期商品问题","按退款成功时间取数，再回查原支付日期。","按商品汇总退款金额，把发货前取消和签收后退货分开。","选金额最高的一类原因，核对页面承诺与售后反馈。"],
  'advertising-efficiency':["投放复盘","推广计划盈亏核对表","核对哪些计划在扣除退款和成本后还有贡献","统一归因窗口，把拉新计划和老客计划分开记录。","逐个计划核对退款及可变成本，缺失成本不要填零。","先定测试上限与停投条件，再比较同口径的净贡献。"],
  'team-capability':["团队分工","团队任务验收表","明确跨岗位任务由谁交付、谁验收","从最近一次周会选一项未完成任务，写明预期交付物。","把依赖的前序任务、负责人和最晚交接时间列清。","由验收人按事先约定的标准回填结果和下一步。"],
  'geo':["品牌核验","品牌信息与引用核查表","找出品牌介绍中缺失或相互矛盾的公开依据","选一个客户常问的问题，记录品牌全称与产品名称。","对照官网和公开资料，逐句标出可核验的原文与链接。","保留复测日期和完整原答，未测项不要记作未提及。"],
};
const contactHint = dialog.querySelector('p');
const defaultHint = contactHint.textContent;
const original = stage?.innerHTML;
let profile = {}, input = {}, index = 0, timer;
let completed = false, editing = false, draftSummary;
let revision;
const counts = new Map();
const events = ['view','start','begin','complete','result','story','article','service','summary_copy','share_open','wechat_open','wechat_copy','phone','contact_open'];

function count(event, slug=site.slug) {
  if (navigator.globalPrivacyControl || navigator.doNotTrack==='1' || window.doNotTrack==='1') return;
  if (!events.includes(event) || !['center', ...tools.map(t=>t.slug)].includes(slug)) return;
  const key = slug+'/'+event;
  counts.set(key,(counts.get(key)||0)+1);
}
export function stats() { return Object.fromEntries(counts); }
count('view');

function notify(text) {
  const el = dialog.open ? dialog.querySelector('[role=status]') : document.querySelector('#notice');
  el.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(()=>el.textContent='',2600);
}

document.addEventListener('click',async event=>{
  const btn = event.target.closest('button,a');
  if (!btn) return;
  if (btn.dataset.event) count(btn.dataset.event,btn.dataset.tool);
  if (btn.hasAttribute('data-contact')) {
    document.querySelector('#notice').textContent='';
    contactHint.textContent = btn.dataset.claim || defaultHint;
    dialog.showModal();
  }
  if (btn.classList.contains('close')) dialog.close();
  if (btn.hasAttribute('data-share')) {
    const summary = document.querySelector('#summary');
    if (!summary.value.trim()) return notify('请先填写咨询摘要');
    try {
      count('share_open');
      await navigator.share({text:summary.value});
    } catch(error) {
      if (error.name!=='AbortError') notify('暂时无法分享，可复制摘要后自行发送');
    }
  }
  if (btn.dataset.copy) {
    const summary = btn.dataset.copy==='summary';
    const field = document.querySelector('#summary');
    if (summary&&!field.value.trim()) return notify('请先填写咨询摘要');
    const ok = await copyText(summary ? field.value : site.phone);
    if (ok) count(summary?'summary_copy':'wechat_copy');
    else if(summary) field.select();
    notify(ok ? (summary?'咨询摘要已复制':'微信号已复制') : '请手动选择并复制');
  }
});
dialog.addEventListener('close',()=>dialog.querySelector('[role=status]').textContent='');
window.addEventListener('pagehide',()=>{
  if(dialog.open) dialog.close();
  counts.clear();
  if (!stage) return;
  input = {}; profile = {}; index = 0;
  revision = undefined;
  completed = false; editing = false; draftSummary = undefined;
  stage.innerHTML = original;
  guide.hidden = false;
});
window.addEventListener('pageshow',event=>{if(event.persisted) count('view');});

function show(html) {
  stage.innerHTML = html;
  const title = stage.querySelector('h1');
  title.tabIndex = -1;
  title.focus({preventScroll:true});
  window.scrollTo(0,0);
}
// Keep answers and the original report in memory only, never in browser history.
function revise(button) {
  history.pushState({editingReport:true}, '');
  revision = {button, report:stage.querySelector('.report'), y:scrollY, profile, input:{...input}};
  editing = true;
  if (button.hasAttribute('data-background')) background();
  else { index=Number(button.dataset.index); question(); }
}
window.addEventListener('popstate',()=>{
  if (!revision) return;
  const saved = revision;
  revision = undefined;
  if (saved.commit) return result();
  profile = saved.profile;
  input = saved.input;
  editing = false;
  guide.hidden = true;
  stage.replaceChildren(saved.report);
  saved.button.focus({preventScroll:true});
  window.scrollTo(0,saved.y);
});
function background() {
  guide.hidden = false;
  show(original);
  for (const [key,value] of Object.entries(profile)) stage.querySelector('[name='+key+']').value = value;
  if (completed) {
    const submit = stage.querySelector('#profile button');
    submit.textContent = '更新经营背景';
    submit.insertAdjacentHTML('afterend','<button type="button" class="secondary" data-cancel>返回结果</button>');
    stage.querySelector('[data-cancel]').onclick=()=>history.back();
  }
}
function question() {
  guide.hidden = true;
  const {questions} = applicable(tool,profile,input);
  const q = questions[index];
  const current = input[q.id];
  const last = index === questions.length-1;
  const option = (value,text)=>`<label class="option"><input type="radio" name="answer" value="${value}" ${current===value?'checked':''}><span>${safe(text)}</span></label>`;
  show(`<section class="sheet">
    <div class="between"><strong>${tool.title}</strong><small>第 ${index+1} / ${questions.length} 题</small></div>
    <progress value="${index+1}" max="${questions.length}" aria-label="答题进度"></progress>
    <form id="question" autocomplete="off"><h1 id="ask">${q.ask}</h1>
    ${q.hint?'<p>'+q.hint+'</p>':''}
    <div class="options" role="group" aria-labelledby="ask">
      ${q.options?q.options.map(o=>option(o.value,o.text)).join(''):`<label class="numeric"><input aria-label="${q.label}" name="numeric" inputmode="decimal" maxlength="16" placeholder="请输入${q.label}" value="${current==null||current===unknown?'':current}"><span>${q.unit}</span></label>`}
      ${option(unknown,'不清楚 / 暂时没有数据')}
    </div><p class="error" role="alert"></p>
    <div class="between navrow"><button type="button" class="secondary" data-prev>${icon('ArrowLeft',16)}${editing?'返回结果':'上一步'}</button>
    <button class="primary" type="submit">${editing?'保存修改':last?'查看诊断结果':'下一题'} ${icon('ArrowRight',17)}</button></div></form>
    </section><p class="privacy">${icon('ShieldCheck',16)}仅在本页计算，离开后清空</p>`);
  const form = stage.querySelector('form');
  form.oninput = event=>{
    form.querySelector('.error').textContent='';
    if (q.options) return;
    if (event.target.name==='numeric') form.querySelector('input[type=radio]').checked = false;
    else form.elements.numeric.value = '';
  };
  stage.querySelector('[data-prev]').onclick=()=>{
    if (revision) return history.back();
    if(index===0) background();
    else { index--; question(); }
  };
}
function finding(f,i) {
  return `<details class="finding" ${i===0?'open':''}><summary><span><small>${String(i+1).padStart(2,'0')}　${f.dimension}</small>${safe(f.finding)}</span>${icon('ChevronDown')}</summary>
    <dl>${[['填报依据',f.facts.join('；')],['可能原因',f.cause],['例外情况',f.exception],['核实资料',f.proof],['建议行动',f.action],['责任与时间',f.owner+' · '+f.deadline],['复测指标',f.metric]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+safe(v)+'</dd></div>').join('')}</dl>
    <small>规则 ${f.id} · ${safe(f.basis)}</small></details>`;
}
function result() {
  const r = evaluate(tool.slug,profile,input);
  if (!completed) count('complete');
  completed = true; editing = false;
  count('result');
  const rec = tools.find(t=>t.slug===r.next) || tool;
  const pct = Math.round(r.known/r.total*100);
  const [keyword, sheet, benefit, ...steps] = offers[tool.slug];
  const actions = r.actions.map((action,i)=>{
    const f = r.findings.find(item=>item.action===action);
    const detail = f ? `${f.owner} · ${f.deadline}｜核对：${f.proof}｜跟踪：${f.metric}` : steps[i];
    return '<li><strong>'+safe(action)+'</strong><p>'+safe(detail)+'</p></li>';
  }).join('');
  const summary = [
    '【'+tool.title+'】',
    '行业：'+profile.industry+'｜平台：'+profile.platform+'｜阶段：'+profile.stage,
    '',
    '【我的填写】已提供 '+r.known+'/'+r.total+' 项',
    ...r.dimensions.filter(d=>!r.missing.includes(d.label)).map((d,i)=>(i+1)+'. '+d.label+'：'+d.value),
    ...(r.missing.length?['暂未提供：'+r.missing.join('、')]:[]),
    ...(r.measures.length?['','【根据填写内容测算】',...r.measures.map(([k,v])=>k+'：'+v)]:[]),
    '',
    '【自测初判】'+r.status,
    ...r.limits,
    ...r.findings.slice(0,2).map(f=>'建议核实：'+f.finding),
    '希望咨询：'+rec.service[0]
  ].join('\n');
  const mark = r.peak>=2?'warn':r.peak||r.limits.length||r.missing.length?'partial':'';
  show(`<article class="report">
    <div class="between report-top"><h1>${tool.title}结果</h1><button type="button" class="secondary" data-edit>修改答案</button></div>
    <p>${Object.values(profile).map(safe).join(' · ')} <button type="button" class="profile-edit" data-background>修改背景</button></p>
    <section class="report-summary ${mark}"><div class="between"><div><small>${tool.section} · 自测判断</small><h2>${r.status}</h2><p>判断可信程度 · ${r.confidence}</p></div>
    <div class="coverage"><small>资料完整度</small><b>${pct}%</b><progress max="${r.total}" value="${r.known}" aria-label="资料完整度"></progress><small>已知 ${r.known} / ${r.total} 项</small></div></div>
    <p class="decision">${safe(r.findings[0]?.finding || (r.limits.length||r.missing.length?'资料仍有缺口，建议先核实关键输入。':'当前答案未触发风险规则，建议保留基线并定期复核。'))}</p>
    ${r.limits.length?'<p class="limits">'+safe(r.limits.join('；'))+'。</p>':''}
    ${tool.disclaimer?'<p>'+tool.disclaimer+'</p>':''}
    ${r.measures.length?'<div class="measures">'+r.measures.map(([k,v])=>'<div><small>'+k+'</small><b>'+safe(v)+'</b></div>').join('')+'</div>':''}
    </section>
    <h2>建议先做这三件事</h2><ol class="action-list">${actions}</ol>
    <section class="claim"><div><strong>《${sheet}》</strong>
    <p>${benefit}。添加顾问微信，发送「${keyword}」领取空表。</p></div>
    <button type="button" class="consult" data-contact data-event="wechat_open" data-claim="扫码添加顾问，发送「${keyword}」领取《${sheet}》。无需提供店铺数据。">${icon('MessageCircle',17)}加微信领表</button></section>
    <p class="context">${tool.context?.(profile,r.context)||r.context.period+'。建议查阅'+r.context.channel+'，结合'+r.context.category+'核对。'}</p>
    ${r.findings.length?'<h2>问题与核实依据</h2>'+r.findings.slice(0,3).map(finding).join(''):''}
    ${r.findings.length>3?'<details><summary>其余 '+(r.findings.length-3)+' 项提示'+icon('ChevronDown')+'</summary>'+r.findings.slice(3).map((f,i)=>finding(f,i+3)).join('')+'</details>':''}
    ${r.plan.length?'<h2>7 天排查清单</h2><ol>'+r.plan.map(a=>'<li>'+safe(a)+'</li>').join('')+'</ol>':''}
    <h2 id="answers" tabindex="-1">各维度自评</h2>
    <div class="dimensions">${r.dimensions.map((d,i)=>`<button type="button" data-index="${i}" title="修改${d.label}"><span>${d.label}<small>${safe(d.value)}</small></span><em class="level-${d.severity}">${d.severity==null?'待补充':d.severity>=2?'需核查':d.severity?'待完善':'已记录'}</em>${icon('ChevronRight',16)}</button>`).join('')}</div>
    ${r.missing.length?'<p>建议补充　'+r.missing.join('、')+'</p>':''}
    <p class="fine">品沐自定义参考判断 · 规则 v${r.version}。完整度仅统计适用题中已知的答案。未验证原始数据，结果不代表官方认证或行业排名。</p>
    <section class="referral"><h2>进一步了解 · ${rec.service[0]}</h2>
    ${rec!==tool?`<a class="text-link" href="${root+rec.slug}/">继续做${rec.title}${icon('ArrowRight',16)}</a>`:''}
    ${resources(rec,site)}
    <div class="between"><label for="summary"><strong>咨询摘要</strong></label><button type="button" data-copy="summary" class="secondary">${icon('Copy',16)}复制摘要</button></div>
    ${draftSummary!==undefined?'<p class="limits">已保留手写摘要，可能与最新答案不一致。<button type="button" class="profile-edit" data-refresh>用最新答卷替换摘要</button></p>':''}
    <textarea id="summary" rows="12" autocomplete="off">${safe(draftSummary??summary)}</textarea>
    <small>摘要包含自填经营数据，发送前可删改。仅在您主动发送后，顾问才能收到。</small>
    ${typeof navigator.share==='function'?'<button type="button" data-share class="secondary share">'+icon('Send',16)+'分享咨询需求</button>':''}
    ${consult(site)}</section>
    <div class="between navrow"><a href="${root}">${icon('ArrowLeft',16)}其他诊断</a><a href="${root+tool.slug}/">${icon('RotateCcw',16)}重新自测</a></div>
  </article>`);
  const field = stage.querySelector('#summary');
  field.oninput = ()=>{draftSummary=field.value===summary?undefined:field.value;};
  stage.querySelector('[data-refresh]')?.addEventListener('click',e=>{
    draftSummary=undefined;
    field.value=summary;
    e.target.parentElement.remove();
    field.focus();
  });
  stage.querySelector('[data-edit]').onclick = ()=>{
    const title = stage.querySelector('#answers');
    title.focus({preventScroll:true});
    title.scrollIntoView();
  };
  stage.querySelectorAll('[data-background],[data-index]').forEach(btn=>btn.onclick=()=>revise(btn));
}

function resume() {
  const active = applicable(tool,profile,input).questions;
  for (const id of Object.keys(input)) if (!active.some(item=>item.id===id)) delete input[id];
  index = editing ? active.findIndex(item=>input[item.id]===undefined) : index+1;
  if (index>=0 && index<active.length) return question();
  if (!revision) return result();
  revision.commit = true;
  history.back();
}

stage?.addEventListener('submit',event=>{
  event.preventDefault();
  const form = event.target;
  if (form!==stage.querySelector('form') || revision?.commit) return;
  if (form.id==='profile') {
    const values = Object.fromEntries(new FormData(form));
    if (!Object.keys(profile).length) count('begin');
    profile=values;index=-1;editing=completed;resume();
    return;
  }
  const q = applicable(tool,profile,input).questions[index];
  const value = new FormData(form);
  let answer = value.get('answer');
  if (!q.options && answer!==unknown) {
    const raw = value.get('numeric').trim();
    answer = /^\d+(\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
  }
  if (!validAnswer(q,answer)) {
    form.querySelector('.error').textContent=q.options?'请选择一项。':'请输入 0 至 '+q.max+' 的数值，最多两位小数，或选择暂时没有数据。';
    return;
  }
  input[q.id]=answer;
  resume();
});
