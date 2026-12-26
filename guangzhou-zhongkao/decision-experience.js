import {wishSlot,wishPlacement,scoreSummary} from './wish-plan.js';
import {scenarioShare} from './engine.js?v=20261025-flow-r2';
// Parent-facing summaries use the existing model; no separate admission rules.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function officialLineGuide(dataset,record=null){
 const sources=new Map(dataset.sources.map(s=>[s.id,s.url]));
 const link=(id,name)=>{
   const url=sources.get(id);
   return /^https:\/\/gzzk\.gz\.gov\.cn\//.test(url||'') ? '<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(name)+' ↗</a>' : '';
 };
 const entries=Object.entries(dataset.lines).filter(([,v])=>v?.gradients?.length).sort(([a],[b])=>b-a);
 const list=entries.map(([year,v])=>{
   const low=v.privateMinimum<v.publicMinimum?'公办 '+v.publicMinimum+' · 民办 '+v.privateMinimum:'公民办 '+v.publicMinimum;
   const middle=[];
   for(let n=v.publicMinimum-40;n>v.privateMinimum&&middle.length<10;n-=40)middle.push(n);
   const links=[link(v.sourceId,'控制线'),link('official-'+year+'-score-bands','分数段')];
   if(record)links.push(link('official-'+year+'-batch-'+record.batch,'第'+record.batch+'批分数'));
   return '<li><b>'+esc(year)+' 年</b> · '+v.gradients.map(esc).join(' / ')+'<small>最低控制线：'+esc(low)+' 分'+(middle.length?'；公办线以下另分 '+middle.join('、')+' 分一档':'')+'</small><div>'+links.filter(Boolean).join('　')+'</div></li>';
 }).join('');
 return list?'<details class="order-evidence"><summary>查历年梯度线与官方原表</summary><p class="note">每年从第一梯度起列出。进入更高梯度会优先投档，但要先符合学校报考条件。</p><ul>'+list+'</ul></details>':'';
}

export function primaryOutcome(analysis){
 if(analysis.mode==='replay')return analysis.admitted?.schoolName||'尚未形成确定结果';
 if(analysis.dataInsufficient||!analysis.usableYears?.length)return '资料不足，暂不能判断';
 return analysis.outcomes?.[0]?.slot?.schoolName||'未被当前所填志愿录取';
}
export function confirmAdjustment(beforePlan,nextPlan,beforeScore,nextScore,beforeAnalysis,nextAnalysis,change=null){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='adjustment-preview';dialog.setAttribute('aria-label','确认建议调整');
  const changes=nextPlan.filter(r=>r.schoolId!==beforePlan.find(old=>old.key===r.key)?.schoolId);
  const comparison=change?'<p>同一组 '+change.total.toLocaleString('zh-CN')+' 次模拟中：'+
    (change.hasWish?'<br>心愿校：'+change.wishFrom+' → '+change.wishTo+' 次':'')+
    (change.hasOther?'<br>认可学校'+(change.hasWish?'（含心愿）':'')+'：'+change.from+' → '+change.to+' 次':'')+
    '<br>所填均未录取：'+change.noneFrom+' → '+change.noneTo+' 次</p>':'';
  dialog.innerHTML=`<h2>先看调整，再决定采用</h2><p>合理度 ${beforeScore} → ${nextScore}分 · 共调整${changes.length}个位置</p>${comparison}<p>主要情景：${esc(primaryOutcome(beforeAnalysis))} → ${esc(primaryOutcome(nextAnalysis))}</p><ol>${changes.map(r=>`<li>第${r.batch}批第${r.position}志愿<br><span>${esc(beforePlan.find(old=>old.key===r.key)?.schoolName||'未填')} → <strong>${esc(r.schoolName||'清空')}</strong></span></li>`).join('')}</ol><p class="note">使用当前条件与同一模型重新模拟，仅供参考；请确认这些学校都愿意就读。</p><div class="toolbar"><button class="button-secondary" type="button" data-cancel>保留原方案</button><button class="button-primary" type="button" data-adopt>采用并重新评估</button></div>`;
  const finish=value=>{dialog.close();dialog.remove();resolve(value);};
  dialog.querySelector('[data-cancel]').onclick=()=>finish(false);dialog.querySelector('[data-adopt]').onclick=()=>finish(true);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-cancel]').focus();
 });
}
export function latestRuleNote(row){
 const c=row?.historicalEvidence?.lastCheck;
 if(!c||row.state!=='forecast')return '';
 const result=c.state==='pass'?'达到投档条件':c.state==='fail'?'未达到投档条件':'结果待定';
 const head=c.year+' 年，按 '+c.point+' 分放第 '+row.position+' 志愿：'+result+'（'+c.reason+'）。';
 if(c.disagrees)return head+'多年度模拟中，该位置达到投档条件的比例'+(row.chance>=50?'不低于':'低于')+'一半。两种判断不同，不宜只押这一所。';
 return head;
}
export function decisionRisks(profile,analysis,score){
 const risks=[];
 for(const row of [...(analysis.slotResults||[])].sort((a,b)=>Number(b.state==='ineligible')-Number(a.state==='ineligible')))if(['ineligible','no-data'].includes(row.state))risks.push(`第${row.batch}批第${row.position}志愿 · ${row.schoolName}：${row.reason}`);
 if(profile.referenceGrade==='unknown'&&(profile.quotaEligible||Number(profile.targetYear)<=2023))risks.push('参考科目等级未确认：当前结果以符合报考要求为前提。');
 const conflicts=analysis.slotResults?.filter(r=>r.state==='forecast'&&r.historicalEvidence?.lastCheck?.disagrees)||[];
 const check=conflicts.find(r=>r.schoolId===profile.wishSchoolId)||conflicts.find(r=>r.chance>=50);
 if(check)risks.push('第'+check.batch+'批第'+check.position+'志愿 · '+check.schoolName+'：'+latestRuleNote(check));
 risks.push(...(score.suggestions||[]));
 if(analysis.policyContext?.structuralChange)risks.push('2027起科目分值调整：当前仍参考2026及以前成绩分布，机会尚未经新政策录取结果校准。');
 if(analysis.mode==='forecast'&&(analysis.dataInsufficient||!analysis.usableYears?.length))risks.unshift('没有可用的完整历史情景，不能把缺资料理解为一定落选。');
 if(analysis.slotResults?.some(r=>r.confidence==='低'))risks.push('部分学校资料较少或变化较大，采用前请查看历史依据。');
 return [...new Set(risks)];
}
export function renderPlanPreview(profile,plan){
 const form=document.getElementById('volunteerForm');if(!form)return;
 let box=document.getElementById('publicPlanPreview');
 if(!box){box=document.createElement('aside');box.id='publicPlanPreview';box.className='decision-card';form.querySelector('.panel-heading').after(box);}
 const selected=plan.filter(r=>r.schoolId);box.hidden=!selected.length;
 box.innerHTML=`<strong>草案已生成 · ${selected.length}个志愿</strong><p>${esc(wishPlacement(profile,plan)||'先核对学校，再确认评估。')} 以下展示前3个位置。</p><ol>${selected.slice(0,3).map(r=>`<li>第${r.batch}批第${r.position}志愿 · <a href="/schools/detail/?id=${encodeURIComponent(r.schoolId)}">${esc(r.schoolName)}</a></li>`).join('')}</ol><small>${scoreSummary(profile)} · ${esc(profile.admissionDistrict)} · 学校与顺序可继续修改</small>`;
}
export function renderDecisionSummary(profile,plan,analysis,score,dataset,simulate){
 const section=document.getElementById('analysis');if(!section)return;
 let box=document.getElementById('decisionSummary');
 if(!box){box=document.createElement('section');box.id='decisionSummary';box.className='decision-card';box.setAttribute('aria-label','简版分析');section.querySelector('.panel-heading').after(box);}
 const risks=decisionRisks(profile,analysis,score),selected=plan.filter(r=>r.schoolId),first=wishSlot(profile,plan)||selected[0];
 const row=analysis.slotResults?.find(r=>r.key===first?.key);
 const evidence=row?.historicalEvidence;
 const example=row?.reason|| (evidence?.firstChoiceOnlyRate>=50?'这所学校近年多次在第一志愿录满；分数达线，也要结合梯度与所填位置判断。':'录取要同时看分数梯度、志愿位置和当年的招生条件，不能只比较最低分。');
 const lack=analysis.mode==='forecast'&&(analysis.dataInsufficient||!analysis.usableYears?.length);
 const critical=(analysis.slotResults||[]).filter(r=>['ineligible','no-data'].includes(r.state));
 box.innerHTML=`<span class="note">简版分析 · ${esc(profile.targetYear)}年 · ${scoreSummary(profile)}</span><h3 data-summary-heading>${lack?'资料不足，需要补充核查':esc(score.label)}</h3>${profile.wishSchoolId?`<p>${esc(wishPlacement(profile,plan))}</p>`:""}<ul class="decision-risks">${risks.slice(0,2).map(t=>`<li>${esc(t)}</li>`).join('')||'<li>未发现明显结构问题；仍需核对当年报考资格、费用与住宿。</li>'}</ul>${critical.length>2?`<details><summary>查看全部资格与资料问题（${critical.length}项）</summary><ul>${critical.map(r=>`<li>第${r.batch}批第${r.position}志愿 · ${esc(r.schoolName)}：${esc(r.reason)}</li>`).join('')}</ul></details>`:''}<details><summary>看一条完整解释</summary><p>${first?`第${first.batch}批第${first.position}志愿 · ${esc(first.schoolName)}：`:''}${esc(example)}</p></details><div class="toolbar"><button type="button" class="button-secondary" data-decision-back>返回调整志愿</button><button type="button" class="button-primary" data-decision-unlock>解锁完整分析</button></div><small>${analysis.mode==='replay'?'查看逐志愿历史条件和顺序，复盘不打预测分。':'完整分析包含方案合理度、可能去向、逐校依据与调整建议。'}仅供参考。</small>`;
 box.querySelector('[data-decision-back]').onclick=()=>{document.dispatchEvent(new CustomEvent('zk-workflow-navigate',{detail:{step:'plan'}}));window.ZhongkaoNavigation?.scrollTo('#volunteerForm');};
 if(risks.length>1){const details=document.createElement('details');details.className='method-details';details.innerHTML='<summary>其他依据与待确认信息</summary><ul>'+risks.slice(1).map(t=>`<li>${esc(t)}</li>`).join('')+'</ul>';box.querySelector('.toolbar').before(details);}
 const unlock=box.querySelector('[data-decision-unlock]');unlock.onclick=()=>window.ZhongkaoAccess?.showPaywall();
 const sync=()=>{const entitled=Boolean(window.ZhongkaoAccess?.isEntitled());unlock.hidden=entitled;box.querySelector('small').hidden=entitled;box.querySelector('[data-summary-heading]').textContent=entitled?'当前最值得关注':lack?'资料不足，需要补充核查':score.label;const rows=box.querySelectorAll('.decision-risks li');rows.forEach((li,i)=>li.hidden=entitled&&i>0);if(entitled)section.querySelector('.score-overview')?.after(box);else section.querySelector('.panel-heading').after(box);};box.flowSync=sync;sync();
 if(!box.dataset.accessSubscribed){box.dataset.accessSubscribed='true';window.ZhongkaoAccess?.onChange(()=>box.flowSync?.());}
 let scenarios=document.getElementById('scoreScenarios');
 if(!scenarios){scenarios=document.createElement('details');scenarios.id='scoreScenarios';scenarios.className='workflow-disclosure';scenarios.dataset.gate='chance';const more=section.querySelector('#analysisMore');if(more)more.prepend(scenarios);else section.append(scenarios);}
 scenarios.hidden=analysis.mode!=='forecast';scenarios.innerHTML='<summary>发挥变化，会去哪些学校？</summary><p class="note">固定同一份志愿，分别按估分下限、正常发挥和上限模拟。</p><button class="button-secondary" type="button">比较三种发挥</button><div class="scenario-results" role="status"></div>';
 scenarios.querySelector('button').onclick=async(event)=>{
  if(window.ZhongkaoAccess&&!window.ZhongkaoAccess.guard())return;
  const button=event.currentTarget;button.disabled=true;button.textContent='正在比较…';
  try{
   await new Promise(resolve=>requestAnimationFrame(resolve));
   const rows=[['发挥不理想',profile.scoreLow],['正常发挥',profile.score],['发挥较好',profile.scoreHigh]].map(([label,value])=>{
    const fixed={...profile,score:Number(value),scoreLow:Number(value),scoreHigh:Number(value)};
    const result=simulate(fixed,plan,dataset,analysis.seed||20260722,10000);
    return `<article><strong>${esc(label)} · ${value}分</strong><p>主要情景：${esc(primaryOutcome(result))}</p><small>${result.usableYears?.length?`当前志愿未录取的模拟比例：${scenarioShare(result.noneProbability)}`:'历史资料不足，暂不显示比例'}</small></article>`;
   });
   scenarios.querySelector('.scenario-results').innerHTML=rows.join('')+'<p class="note">历史情景模拟，非真实录取概率；开启额外波动时，每种发挥还会叠加该设置。</p>';
  }catch{scenarios.querySelector('.scenario-results').textContent='暂时无法比较，请重试。';}
  finally{button.disabled=false;button.textContent='重新比较';}
 };
}
