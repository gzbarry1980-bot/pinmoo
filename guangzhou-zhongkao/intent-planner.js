import {latestAdmissionYear,defaultForecastYear} from './policy-context.js';
import { canBackUp, eligibleRecords, qualificationIssue } from './engine.js?v=20261025-flow-r2';
import { isOrdinaryProgram, preferenceIssue } from './wish-plan.js';
import { matchesSchool, cityTuition } from './school-service.js?v=20261025-flow-r2';
import { readWorkspace } from './workspace-store.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storageKey='zk-intent-schools-v1';

// Explain exclusions with the same records used for generation. Never gate a wish by score.
export function intentIssues(dataset,profile) {
  const year=latestAdmissionYear(dataset.manifest);
  const rows=dataset.admissions.filter(r=>r.year===year&&[3,4].includes(r.batch));
  const admitted=eligibleRecords(rows,profile);
  const issues=new Map();
  for(const school of dataset.schools){
    const possible=rows.filter(row=>row.schoolId===school.id);
    const eligible=admitted.filter(row=>row.schoolId===school.id&&isOrdinaryProgram(row));
    const preferences={...school,annualFeeMax:school.planGuide?.annualFeeMax??school.annualFee??cityTuition(school)};
    const reasons=eligible.map(r=>qualificationIssue(profile,r,school,[r])||preferenceIssue(r,preferences,profile));
    let issue='';
    if(!possible.length)issue=year+' 年暂无第三、四批记录';
    else if(!possible.some(isOrdinaryProgram))issue='单列项目，请查学校简章';
    else if(!eligible.length)issue=qualificationIssue(profile,possible[0],school,possible.filter(r=>r.batch===possible[0].batch))||
      (profile.candidateType==='随迁子女'?'当前学籍区没有对应随迁记录':'当前升学区没有对应录取记录');
    else if(reasons.every(Boolean))issue=reasons[0];
    issues.set(school.id,issue);
  }
  return issues;
}

// Automatic choices must never stand in front of a school the family chose.
export function lastPreferredBatch(records=[]) {
  return Math.max(3,...records.map(s=>s.batch).filter(n=>n===3||n===4));
}

// Every candidate order uses the same seed and scenario count through simulate.
export function buildIntentDraft({ selections, records, emptyPlan, simulate, strategy='balanced', supplements=[] }) {
  const draft=emptyPlan.map(s=>({...s}));
  const preferred=new Map(selections.map((s,i)=>[s.id,{...s,rank:i}]));
  const main=selections.find(s=>s.priority) || selections[0];
  const orderedChoices=main?[main,...selections.filter(s=>s!==main)]:[];
  const choices=orderedChoices.map(choice=>records.filter(r=>r.schoolId===choice.id && [3,4].includes(r.batch)).sort((a,b)=>a.batch-b.batch));
  const capacity=new Map([3,4].map(batch=>[batch,draft.filter(s=>s.batch===batch&&!s.schoolId).length]));
  // A dual-batch school must not block a later single-batch choice. At most 12
  // choices; try a different legal batch before reporting an overfilled batch.
  const selected=[];
  const fit=i=>{
    if(i===choices.length)return true;
    // When the wish can only fit batch 4, keep flexible alternatives behind it.
    const options=selected[0]?.batch===4?[...choices[i]].reverse():choices[i];
    for(const record of options){
      if(!capacity.get(record.batch))continue;
      capacity.set(record.batch,capacity.get(record.batch)-1);selected.push(record);
      if(fit(i+1))return true;
      selected.pop();capacity.set(record.batch,capacity.get(record.batch)+1);
    }
    return false;
  };
  if(!fit(0)){
    const missing=orderedChoices.filter((_,i)=>!choices[i].length);
    return {rejected:(missing.length?missing:orderedChoices).map(s=>s.id)};
  }
  for (const record of selected){
    const slot=draft.find(s=>s.batch===record.batch&&!s.schoolId);
    Object.assign(slot,{schoolId:record.schoolId,schoolName:record.schoolName});
  }
  const mainBatch=selected.find(r=>r.schoolId===main?.id)?.batch;
  const wish=draft.find(s=>s.batch===mainBatch&&s.schoolId===main?.id);
  for(const batch of [3,4]){
    const slots=draft.filter(s=>s.batch===batch&&s.schoolId);
    const ordered=slots.map(s=>({schoolId:s.schoolId,schoolName:s.schoolName})).sort((a,b)=>Number(!!preferred.get(b.schoolId)?.priority)-Number(!!preferred.get(a.schoolId)?.priority));
    slots.forEach((s,i)=>Object.assign(s,ordered[i]));
  }
  const used=new Set(draft.filter(s=>s.schoolId).map(s=>s.schoolId));
  // Every selected campus outranks an automatically supplied one. Later
  // batch choices can otherwise be silently displaced by a batch 3 "backup".
  const lastChosenBatch=lastPreferredBatch(selected);
  // Wait for the user's campuses to be placed before screening supplements:
  // a school that works at position 1 may have zero qualifying trials at 3.
  const options=typeof supplements==='function'?supplements(selected.slice(),lastChosenBatch):supplements;
  let keptEarlierSlots=typeof supplements==='function'&&lastChosenBatch===4&&draft.some(s=>s.batch===3&&!s.schoolId);
  for(const extra of options){
    if(!extra.schoolId||used.has(extra.schoolId)||![3,4].includes(extra.batch))continue;
    if(extra.batch<lastChosenBatch){keptEarlierSlots=true;continue;}
    const slot=draft.find(s=>s.batch===extra.batch&&!s.schoolId);
    if(slot){Object.assign(slot,{schoolId:extra.schoolId,schoolName:extra.schoolName});used.add(extra.schoolId);}
  }
  const utility=slot=>{const p=preferred.get(slot.schoolId);return p?(p.priority?5:2)+(selections.length-p.rank)/selections.length:0.5;};
  const cache=new Map();
  const evaluate=slots=>{
    const key=slots.map(s=>s.schoolId||'').join('|');if(cache.has(key))return cache.get(key);
    const result=simulate(slots);
    const share=o=>Number.isInteger(o.count)&&result.iterations?100*o.count/result.iterations:o.probability;
    let value=0,heart=0,chosen=0,none=0;
    for(const dest of result.outcomes||[]){
      if(!dest.slot){none+=share(dest);continue;}
      const weight=share(dest);
      value+=weight*utility(dest.slot);
      if(dest.slot.schoolId===main?.id)heart+=weight;
      if(preferred.has(dest.slot.schoolId))chosen+=weight;
    }
    const penalty=strategy==='safe'?4:1.5;
    const metric=value-penalty*none;
    const output={result,metric,heart,chosen,none};cache.set(key,output);return output;
  };
  const before=evaluate(draft);
  let best=before;
  if(strategy!=='priority'){
    // Bounded pairwise search compares complete plans, including earlier-batch stopping.
    for(let pass=0;pass<3;pass++){
      let swap=null,score=best;
      for(const batch of [3,4]){
        const slots=draft.map((s,i)=>s.batch===batch&&s.schoolId?i:-1).filter(i=>i>=0);
        for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
          const a=slots[i],b=slots[j];
          if([draft[a],draft[b]].some(s=>s.schoolId===main?.id||preferred.get(s.schoolId)?.priority))continue;
          if(preferred.has(draft[a].schoolId)&&!preferred.has(draft[b].schoolId))continue;
          const candidate=draft.map(s=>({...s}));
          const fields=['schoolId','schoolName'];for(const f of fields)[candidate[a][f],candidate[b][f]]=[candidate[b][f],candidate[a][f]];
          const test=evaluate(candidate);
          if(test.heart+1e-8<best.heart||test.chosen+1e-8<best.chosen||test.none>best.none+1e-8)continue;
          if(test.metric>score.metric+0.01){score=test;swap=candidate;}
        }
      }
      if(!swap)break;draft.splice(0,draft.length,...swap);best=score;
    }
  }
  const skipped=[];
  // Never remove a school explicitly chosen by a family, including a long shot.
  // Remove only an auto-fill with no independent qualifying draw (not a school
  // merely pre-empted by an earlier admission). Re-evaluate after compaction.
  for(let pass=0;pass<12;pass++){
    const dead=draft.find(s=>{
      if(!s.schoolId||s.batch<3||preferred.has(s.schoolId))return false;
      const row=best.result.slotResults?.find(r=>r.key===s.key);
      return row && (row.viableCount===0 || row.state==='ineligible' || row.state==='no-data');
    });
    if(!dead)break;
    skipped.push({...dead});
    const rest=draft.filter(s=>s.batch===dead.batch&&s.position>=dead.position);
    rest.forEach((s,i)=>Object.assign(s,{schoolId:rest[i+1]?.schoolId||'',schoolName:rest[i+1]?.schoolName||''}));
    best=evaluate(draft);
  }
  // Stamp after reordering and compacting; this belongs to the school, not the slot.
  for(const s of draft)if(s.batch>=3&&preferred.has(s.schoolId))s.chosenByFamily=true;
  const reasons=draft.filter(s=>s.schoolId&&s.batch!==2).map(slot=>{
    const row=best.result.slotResults?.find(r=>r.key===slot.key);
    const record=records.find(r=>r.schoolId===slot.schoolId&&r.batch===slot.batch);
    const p=preferred.get(slot.schoolId);
    return {batch:slot.batch,position:slot.position,schoolId:slot.schoolId,schoolName:slot.schoolName,
      text:[p?(p.priority?'优先想去的学校':'你选择的意向学校'):'经你允许补充的学校',
        strategy==='priority'?'保留同批次内的意向顺序':'结合整份方案的模拟去向比较顺序',
        record?.lastVolunteerNo===1?'历史末位志愿为1，需特别留意梯度和志愿位置':null,
        slot.batch<mainBatch?'该批先录，若在这里录取，将不再投心愿校':null,
        row?.tier==='保底'&&(!canBackUp(row)||slot.batch<mainBatch||slot.batch===mainBatch&&slot.position<=wish.position)
          ?'单校机会较高，不计为心愿校之后的独立保底':row?.tier?`该志愿位置的机会参考：${row.tier}`:null].filter(Boolean).join('；')};
  });
  return {draft,wishSchoolId:main?.id||'',keptEarlierSlots,skipped,before:before.result,result:best.result,reasons,rejected:[],added:draft.filter(s=>s.schoolId&&s.batch!==2&&!preferred.has(s.schoolId))};
}

export function installIntentPlanner({dataset,getProfile,generate}){
  if(document.getElementById('intentPlanning'))return;
  const container=document.createElement('details');container.id='intentPlanning';container.className='workflow-disclosure';
  container.innerHTML=`<summary>选学校</summary><div class="intent-panel"><h2>先选愿意就读的学校</h2><p>先选学校，再由系统排序。</p><div class="toolbar"><button type="button" class="button-secondary" id="intentFavorites">从收藏带入</button><button type="button" class="button-secondary" id="intentCompare">从对比带入</button></div><label>搜索学校<input type="search" id="intentSearch" placeholder="校名，如培正、广雅"></label><div id="intentSearchResults" class="intent-search-results"></div><h3>已选学校 <small id="intentCount"></small></h3><div id="intentSelected"></div><label>排序偏好<select id="intentStrategy"><option value="priority">优先意向</option><option value="balanced" selected>兼顾风险</option><option value="safe">更稳妥</option></select></label><label class="intent-supplement" id="intentConfirmation" hidden><input type="checkbox" id="intentConfirm">已和孩子确认，其他手选学校也愿意就读</label><label class="intent-supplement"><input type="checkbox" id="intentSupplement">允许系统补充学校</label><details class="intent-help"><summary>排序说明</summary><p>勾选“优先想去”，并按喜好上下移动；电脑也可拖动。最多12所。</p><p>默认只排列已选学校。未选保底时会指出缺口；系统补充的学校也需确认是否愿意就读。</p><p>优先意向保留喜好顺序；兼顾风险比较整份方案的去向；更稳妥更重视减少未录取风险。</p></details><button type="button" class="button-primary" id="generateIntent">生成排序</button><p id="intentStatus" role="status"></p></div>`;
  document.getElementById('volunteerForm').before(container);
  let selections=[];try{const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(saved))selections=saved.filter(s=>dataset.schools.some(x=>x.id===s.id)).slice(0,12).map(s=>({id:s.id,priority:!!s.priority}));}catch{}
  const schools=dataset.schools.filter(s=>dataset.admissions.some(r=>r.schoolId===s.id&&r.year===latestAdmissionYear(dataset.manifest)&&[3,4].includes(r.batch)));
  const school=id=>dataset.schools.find(s=>s.id===id);
  // The mobile step bar temporarily hosts the same action button, not a duplicate.
  const q=s=>container.querySelector(s)||(s==='#generateIntent'?document.getElementById('generateIntent'):null);
  const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(selections));}catch{}};
  let issues=new Map(),lastIds='';
  const render=()=>{
    const newIds=selections.map(s=>s.id).sort().join('|');
    if(lastIds!==newIds){q('#intentConfirm').checked=false;lastIds=newIds;}
    q('#intentConfirmation').hidden=selections.length<2;
    issues=intentIssues(dataset,getProfile());
    const unsupported=selections.filter(s=>issues.get(s.id));
    const status=q('#intentStatus');
    status.textContent=unsupported.length?'有 '+unsupported.length+' 所与你目前的条件冲突，请核对条件或移除对应学校。':'';
    q('#intentCount').textContent=`${selections.length}/12所`;q('#intentSelected').innerHTML=selections.length?selections.map((s,i)=>`<div class="intent-selected-row" draggable="true" data-intent-id="${s.id}"><span>${i+1}</span><strong>${esc(school(s.id).name)}${issues.get(s.id)?`<small class="intent-issue">${esc(issues.get(s.id))}</small>`:''}</strong><label><input type="checkbox" data-priority="${s.id}" ${s.priority?'checked':''}>优先想去</label><div class="toolbar"><button type="button" data-move="-1" data-id="${s.id}" aria-label="上移${esc(school(s.id).name)}" ${i===0?'disabled':''}>↑</button><button type="button" data-move="1" data-id="${s.id}" aria-label="下移${esc(school(s.id).name)}" ${i===selections.length-1?'disabled':''}>↓</button><button type="button" data-remove="${s.id}">移除</button></div></div>`).join(''):'<p class="notice">尚未选择学校，先搜索或从收藏带入。</p>';save();search();};
  const add=id=>{if(selections.some(s=>s.id===id))return;if(selections.length>=12){q('#intentStatus').textContent='最多12所，请先移除一所。';return;}selections.push({id,priority:false});render();};
  function search(){
    const query=q('#intentSearch').value.trim();
    const choices=schools.filter(s=>matchesSchool(s,query)).sort((a,b)=>Number(!!issues.get(a.id))-Number(!!issues.get(b.id)));
    q('#intentSearchResults').innerHTML=query?choices.slice(0,12).map(s=>{
      const issue=issues.get(s.id),selected=selections.some(x=>x.id===s.id);
      return `<button type="button" class="button-secondary" data-add="${s.id}" ${selected||issue?'disabled':''}>${esc(s.name)} ${issue?`<small class="intent-issue">${esc(issue)}</small>`:selected?'已选':'＋'}</button>`;
    }).join('')||'<p>没有找到该学校最新年度第三、第四批记录。</p>':'';
  }
  document.getElementById('profileForm')?.addEventListener('change',render);
  container.addEventListener('toggle',()=>{if(container.open)render();});
  container.addEventListener('refresh-choices',render);
  q('#intentSearch').addEventListener('input',search);
  container.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.add)add(b.dataset.add);if(b.dataset.remove){selections=selections.filter(s=>s.id!==b.dataset.remove);render();}if(b.dataset.move){const i=selections.findIndex(s=>s.id===b.dataset.id),j=i+Number(b.dataset.move);if(j>=0&&j<selections.length){[selections[i],selections[j]]=[selections[j],selections[i]];render();}}});
  container.addEventListener('change',e=>{if(e.target.dataset.priority){selections.find(s=>s.id===e.target.dataset.priority).priority=e.target.checked;save();}});
  let dragged=null;container.addEventListener('dragstart',e=>{dragged=e.target.closest('[data-intent-id]')?.dataset.intentId;if(dragged)e.dataTransfer.setData('text/plain',dragged);});container.addEventListener('dragover',e=>{if(e.target.closest('[data-intent-id]'))e.preventDefault();});container.addEventListener('drop',e=>{const id=e.target.closest('[data-intent-id]')?.dataset.intentId;if(!id||!dragged||id===dragged)return;e.preventDefault();const from=selections.findIndex(s=>s.id===dragged),to=selections.findIndex(s=>s.id===id);selections.splice(to,0,selections.splice(from,1)[0]);render();dragged=null;});
  const importList=key=>{
    try{
      const ids=readWorkspace()[key]||[];
      const available=ids.filter(id=>schools.some(s=>s.id===id));
      for(const id of available)if(!selections.some(s=>s.id===id)&&selections.length<12)selections.push({id,priority:false});
      render();
      const skipped=ids.filter(id=>!selections.some(s=>s.id===id)).length;
      q('#intentStatus').textContent=[ids.length?'已按最新统招记录带入，请检查选择。':'暂无学校，请先在学校库收藏或加入对比。',
        skipped?skipped+' 所暂无相应记录或已超出 12 所上限，未带入。':'',q('#intentStatus').textContent].join('');
    }catch{q('#intentStatus').textContent='暂时无法读取本机学校列表。';}
  };
  q('#intentFavorites').onclick=()=>importList('favorites');q('#intentCompare').onclick=()=>importList('compare');
  q('#generateIntent').onclick=async()=>{
    render();
    if(selections.some(s=>issues.get(s.id))){
      q('#intentSelected').querySelector('.intent-issue')?.scrollIntoView({block:'center'});
      return;
    }
    if(!selections.length){q('#intentStatus').textContent='请至少选择一所学校。';return;}const b=q('#generateIntent'),previous=b.textContent;let generated=false;b.disabled=true;b.textContent='正在比较排序…';q('#intentStatus').textContent='';try{await new Promise(r=>setTimeout(r,30));generated=await generate({selections:[...selections],strategy:q('#intentStrategy').value,allowSupplement:q('#intentSupplement').checked,confirmSelections:q('#intentConfirm').checked,status:q('#intentStatus')});}catch(error){q('#intentStatus').textContent=error.message;}finally{b.disabled=false;b.textContent=generated?'重新生成':previous;}};
  render();const entry=new URLSearchParams(location.search);if(entry.get('importSchools')==='compare')importList('compare');if(entry.get('start')==='intent'){container.open=true;requestAnimationFrame(()=>container.scrollIntoView({block:'start'}));}
}
