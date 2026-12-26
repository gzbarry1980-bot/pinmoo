import {showRegistrationTip} from '../registration-tips.js';
import {defaultForecastYear} from '../policy-context.js';
import {installPairLookup} from './lookup.js';
import {transferIssue,transferProfile,quotaDraftFor,reviewKey,districtReview,quotaSelectionIssue} from './transfer.js';
import {readWorkspace,updateWorkspace,savePlan,LEGACY_KEY} from '../workspace-store.js';
import {escapeHTML as e,notify} from '../site-shell.js';
import {schoolURL,matchesSchool} from '../school-service.js?v=20261018-policy';
const $=id=>document.getElementById(id);let manifest,sources,sourceFiles=[],schoolList=[],loadedYear=0,quotaControls=[],allRows=[],rows=[],request=0;
const slots=[1,2,3];
let updatePair=()=>{};
let districtAck='',draftContext='';
const selectionsNow=()=>slots.map(i=>$('quotaSlot'+i)?.value||'');
function context(){
  const ws=readWorkspace(), active=ws.plans.find(p=>p.id===ws.activePlanId);
  const profile=active?.profile||ws.profile||{}, junior=sources?.find(s=>s.id===$('quotaSource').value);
  const year=Number($('quotaYear').value),key=reviewKey(ws,year,junior?.id||'');
  const review=manifest && loadedYear===year && districtReview(profile,junior,year,manifest);
  const accepted=!!review && districtAck===key;
  return {active,profile,junior,review,accepted,key,effective:accepted?review.corrected:profile};
}
function showDistrictReview(){
  const {profile,junior,review,accepted}=context();
  const box=$('quotaReview');
  box.hidden=!review || !rows.some(r=>Number.isFinite(r.cutoffScore));
  if(box.hidden)return;
  box.classList.toggle('is-accepted',accepted);
  $('quotaReviewTitle').textContent=accepted?'草稿学籍区：'+review.area:'请核对学籍区：'+junior.name+'在'+review.area;
  const next=review.corrected;
  $('quotaReviewDesc').textContent=(accepted?'保存到方案时才生效。':'方案里是'+review.from+'。若这是孩子就读的初中，请确认学籍区。')+
    '户籍区不变，第三、四批'+(next.crossDistrict?'按已选跨区设置在':'升学区为')+next.admissionDistrict+'。'+
    (profile.admissionDistrict&&profile.admissionDistrict!==next.admissionDistrict?'原志愿保留，需复核报考范围。':'');
  $('quotaUseDistrict').textContent=accepted?'撤销学籍区调整':'确认学籍在'+review.area;
}
function allowSlots(trusted) {
  $('quotaSlots').hidden=!trusted;
  $('saveQuota').disabled=!trusted;
  $('saveQuotaDraft').disabled=!trusted;
  for(const i of slots)if($('quotaSlot'+i))$('quotaSlot'+i).disabled=!trusted;
}
function checkParticipation(){
  const {junior,effective:profile,key}=context(),year=Number($('quotaYear').value);
  const issue=loadedYear!==year?'资料尚未就绪，暂不能填报。':
    transferIssue(profile,junior,year,manifest) || (!rows.some(r=>r.cutoffScore!=null)?'该年没有可核实的录取分数，仅供查询。':'');
  draftContext=key;
  showDistrictReview();
  const check=$('quotaConfirmed');
  check.disabled=Boolean(issue);
  if(issue)check.checked=false;
  const status=$('quotaSaveStatus');
  status.textContent=(issue&&!$('quotaReview').hidden?'确认学籍区后，才能勾选下方资格。':issue) || (check.checked?'最多填 3 所，按想去的顺序从第一志愿开始。':'未确认资格时，只查看资料。');
  if(issue && loadedYear===year && junior && $('quotaReview').hidden){
    const link=document.createElement('a');
    link.href='/verify/?resume=1&quotaEdit=1#profile';link.textContent=' 核对考生条件 →';status.append(link);
  }
  showRegistrationTip(status,{mode:'forecast',targetYear:defaultForecastYear(manifest),candidateType:'户籍生',...profile,quotaEligible:check.checked},'quota');
  allowSlots(check.checked);
}
const blankPlan=()=>[2,3,4].flatMap(batch=>Array.from({length:batch===2?3:6},(_,i)=>({key:`b${batch}-${i+1}`,batch,position:i+1,schoolId:'',schoolName:''})));
const getJSON=async url=>{const response=await fetch(url,{cache:'no-cache'});if(!response.ok)throw new Error('资料加载失败，请刷新重试');return response.json();};
function schoolOptions(selected=''){const rejected=context().profile.rejectedSchoolIds||[];return '<option value="">暂不填写</option>'+rows.filter(r=>!rejected.includes(r.schoolId)).map(r=>`<option value="${e(r.schoolId)}" ${r.cutoffScore==null?'disabled':''} ${r.schoolId===selected&&r.cutoffScore!=null?'selected':''}>${e(r.schoolName)} · ${r.cutoffScore==null?'当年无人录取，无分数可参考':`${r.cutoffScore}分`}</option>`).join('');}
function renderSources(){const current=$('quotaSource').value;const filtered=sources.filter(s=>s.quotaHistory?.[$('quotaYear').value] && (matchesSchool(s,$('quotaSourceSearch').value)||Boolean(s.quotaHistory[$('quotaYear').value].printedName?.includes($('quotaSourceSearch').value.trim()))));$('quotaSource').innerHTML='<option value="">请选择所在初中</option>'+filtered.map(s=>`<option value="${e(s.id)}">${e(s.name)}</option>`).join('');if(filtered.some(s=>s.id===current))$('quotaSource').value=current;else{$('quotaSource').value='';$('quotaConfirmed').checked=false;renderRows();}}
function remember(){
  const {key,accepted}=context();
  if(draftContext && key!==draftContext){
    $('quotaDraftStatus').textContent='当前方案已在另一页修改，请刷新核对后再保存。';
    allowSlots(false);$('quotaConfirmed').disabled=true;
    return false;
  }
  try{
    updateWorkspace(s=>{
      const active=s.plans.find(p=>p.id===s.activePlanId);
      s.quotaDraft={forPlan:active?.id??null,forSavedAt:active?.savedAt??null,year:Number($('quotaYear').value),
        sourceSchoolId:$('quotaSource').value,selections:selectionsNow(),confirmed:$('quotaConfirmed').checked,
        districtAck:accepted?key:''};
    });
    return true;
  }catch{
    $('quotaDraftStatus').textContent='本机未能保存，请检查浏览器存储。';return false;
  }
}
function saveReviewDraft(){
  const {effective,junior,key}=context();
  const status=$('quotaDraftStatus');
  if(draftContext!==key||loadedYear!==Number($('quotaYear').value))return status.textContent='方案或参考年份已变，请刷新核对。';
  const issue=transferIssue(effective,junior,loadedYear,manifest)||(!$('quotaConfirmed').checked?'请先确认资格。':'')||
    quotaSelectionIssue(effective,selectionsNow(),rows);
  if(issue){status.textContent=issue;return false;}
  if(!remember())return false;
  status.textContent='已在此浏览器保存第二批草稿（'+selectionsNow().filter(Boolean).length+' 个志愿）。选择“继续第三四批”才会带入当前方案。';
  return true;
}
function renderRows(selections=[]){
 updatePair(null);
 rows=[...new Map(allRows.filter(r=>r.sourceSchoolId===$('quotaSource').value).map(r=>[r.schoolId,r])).values()].sort((a,b)=>b.cutoffScore-a.cutoffScore);
 const year=Number($('quotaYear').value);
 if(loadedYear!==year){
   $('quotaCoverage').textContent=year+' 年 · 正在核对所选初中和名额…';
   $('quotaResults').textContent='正在加载该年度资料…';
   $('quotaSlots').replaceChildren();
   $('quotaReview').hidden=true;
   $('quotaSaveStatus').textContent='正在核对年度及分配信息…';
   $('quotaConfirmed').disabled=true;
   allowSlots(false);
   return;
 }
 const guide=sourceFiles.find(s=>s.id==='official-'+year+'-school-directory-pdf');
 const resultSource=sourceFiles.find(s=>s.id==='official-'+year+'-batch-2-pdf');
 $('quotaCoverage').textContent=year+' 年 · 收录 '+manifest.counts['quotaJuniors'+year]+' 所初中，计划 '+manifest.counts['quotaSeats'+year]+' 个名额。';
 $('quotaResults').innerHTML=!$('quotaSource').value?'<p>请选择考生所在初中。</p>':!rows.length?'<p>该初中在此年度暂无已收录记录；不代表没有名额。请查看官方分配计划。</p>':`<div class="quota-table-scroll"><table class="data-table"><thead><tr><th>高中/校区</th><th>计划名额</th><th>最低录取分</th><th>末位志愿</th><th>同分序号</th></tr></thead><tbody>${rows.map(r=>`<tr><td><a href="${schoolURL(r.schoolId)}">${e(r.schoolName)}</a></td><td>${r.quota??'未收录'}</td><td>${resultSource?'<a target="_blank" rel="noreferrer" href="'+e(resultSource.url)+'#page='+r.sourcePage+'" title="核对录取表 PDF 第 '+r.sourcePage+' 页">'+(r.cutoffScore??'当年无人录取')+'</a>':(r.cutoffScore??'当年无人录取')}</td><td>${r.lastVolunteerNo??'—'}</td><td>${r.cutoffTieRank??'—'}</td></tr>`).join('')}</tbody></table></div><p class="note">点击分数可核对当年录取原表。无人录取不等于 0 分，这类记录不用于测算。计划数不是实录人数。<br>户籍生 · 名额分配口径 · <a href="https://gzzk.gz.gov.cn/zkzz/zkxx/lnfs/index.html" target="_blank" rel="noreferrer">官方历年录取数据</a></p>`;
 const junior=sources.find(s=>s.id===$('quotaSource').value);
 const plan=junior?.quotaHistory?.[year];
 if(plan){
   const empty=rows.filter(r=>r.cutoffScore==null).length;
   $('quotaCoverage').textContent=year+' 年 · '+junior.name+'分得 '+plan.total+' 个名额，涉及 '+rows.length+' 个高中或校区。'+(empty?empty+' 个当年无人录取。':'');
   if(plan.total===0)$('quotaResults').innerHTML='<p>官方计划中该初中当年为 0 个名额。新一年的分配请向初中核实。</p>';
   if(plan.total!==rows.reduce((n,r)=>n+r.quota,0)){$('quotaCoverage').textContent=year+' 年 · 数据待复核';$('quotaResults').textContent='分配计划与结果不一致，请刷新核对。';rows=[];loadedYear=0;}
   if(guide){
     const link=document.createElement('a');
     link.href=guide.url+'#page='+plan.pdfPage;
     link.textContent=' 核对报考指南（PDF 第 '+plan.pdfPage+' 页）';link.target='_blank';link.rel='noreferrer';
     $('quotaCoverage').append(link);
   }
 }
 const table=$('quotaResults').querySelector('table');
 if(table&&loadedYear===year){
  const heading=document.createElement('th');heading.textContent='最低控制线';table.tHead.rows[0].cells[2].before(heading);
  [...table.tBodies[0].rows].forEach((tr,i)=>{tr.dataset.school=rows[i].schoolId;const cell=document.createElement('td'),control=quotaControls.find(r=>r.schoolId===rows[i].schoolId);if(control){
    const anchor=document.createElement('a');anchor.href=sourceFiles.find(s=>s.id===control.sourceId)?.url||guide.url;
    anchor.target='_blank';anchor.rel='noreferrer';anchor.textContent=String(control.effectiveMinimum);
    anchor.title='官方控制值 '+control.publishedMinimum+' 分'+(control.effectiveMinimum>control.publishedMinimum?'，执行全市最低控制线':'');
    cell.append(anchor);
  }else cell.textContent='未收录';tr.cells[2].before(cell);});
  const note=document.createElement('p');note.className='note';note.textContent='控制线是投档门槛；最低录取分是从这所初中实际录到的分数。';$('quotaResults').prepend(note);
 }
 if(loadedYear===year)updatePair({year,junior,controls:quotaControls,rows});
 $('quotaSlots').innerHTML=slots.map(i=>`<label>第${i}志愿<select id="quotaSlot${i}" ${$('quotaConfirmed').checked?'':'disabled'}>${schoolOptions(selections[i-1])}</select></label>`).join('');
 slots.forEach(i=>$('quotaSlot'+i).addEventListener('change',()=>{
   $('quotaDraftStatus').textContent='';
   if(remember())$('quotaDraftStatus').textContent=quotaSelectionIssue(context().effective,selectionsNow(),rows)||'已自动保存本机草稿。';
 }));
 checkParticipation();
}
async function loadYear(selections=[]){
  const token=++request,year=Number($('quotaYear').value);
  const sourceBefore=$('quotaSource').value;
  loadedYear=0;allRows=[];rows=[];renderSources();renderRows();
  $('quotaResults').textContent='正在加载该年度资料…';
  try{
    const version=encodeURIComponent(manifest.version);
    const [result,controls]=await Promise.all(['allocation-outcomes-','quota-controls-'].map(prefix=>getJSON('/data/'+prefix+year+'.json?v='+version)));
    if(token!==request)return;
    if(controls.year!==year||controls.records.length!==manifest.counts['quotaControls'+year]||year!==result.year||result.records.length!==manifest.counts['allocationOutcomes'+year])throw new Error('年度记录不完整，请刷新或核对官方资料。');
    quotaControls=controls.records;loadedYear=year;allRows=result.records;renderRows(sourceBefore===$('quotaSource').value?selections:[]);
  }catch(error){if(token===request){allRows=[];rows=[];loadedYear=0;$('quotaCoverage').textContent=year+' 年 · 资料未就绪';$('quotaResults').textContent=error.message;checkParticipation();}}
}
function clearParticipation(){
 updateWorkspace(s=>{if(s.profile)s.profile={...s.profile,quotaEligible:false,sourceSchoolId:''};const active=s.plans.find(p=>p.id===s.activePlanId);if(active){active.profile={...active.profile,quotaEligible:false,sourceSchoolId:''};active.plan=active.plan.map(row=>row.batch===2?{key:row.key,batch:2,position:row.position,schoolId:'',schoolName:''}:row);delete active.result;localStorage.setItem(LEGACY_KEY,JSON.stringify(active));}if(s.quotaDraft)s.quotaDraft.confirmed=false;});
 sessionStorage.removeItem('zk-analysis-cache');
}
function resetReview(){districtAck='';draftContext='';$('quotaDraftStatus').textContent='';}
$('quotaUseDistrict').addEventListener('click',()=>{
  const {key,review,accepted}=context();
  if(!review||key!==draftContext)return notify('考生信息已变化，请刷新核对。');
  districtAck=accepted?'':key;
  $('quotaConfirmed').checked=false;
  $('quotaDraftStatus').textContent='';
  renderRows();remember();
  if(!$('quotaConfirmed').disabled)$('quotaConfirmed').focus();
});
$('quotaPickAgain').addEventListener('click',()=>{
  const field=$('quotaSourceSearch');field.focus();field.select();
  field.scrollIntoView({block:'center'});
});
$('saveQuotaDraft').addEventListener('click',saveReviewDraft);
$('quotaSourceSearch').addEventListener('input',()=>{
  const was=$('quotaSource').value;
  renderSources();
  if(was!==$('quotaSource').value){resetReview();renderRows();}
});
function restoreForSource(){
  resetReview();
  const draft=quotaDraftFor(readWorkspace(),manifest);
  const isSame=draft.sourceSchoolId===$('quotaSource').value && draft.year===loadedYear;
  if(isSame)districtAck=draft.districtAck||'';
  $('quotaConfirmed').checked=Boolean(isSame&&draft.confirmed);
  renderRows(isSame?draft.selections||[]:[]);
}
$('quotaSource').addEventListener('change',restoreForSource);
$('quotaYear').addEventListener('change',async()=>{
  resetReview();
  $('quotaConfirmed').checked=false;
  const selected=$('quotaYear').value;
  await loadYear();
  // Browsing a historical year must not overwrite a saved application.
  if(selected===$('quotaYear').value && loadedYear===Number(selected))restoreForSource();
});
$('quotaConfirmed').addEventListener('change',()=>{
  if(context().key!==draftContext){
    $('quotaConfirmed').checked=false;
    $('quotaConfirmed').disabled=true;
    allowSlots(false);
    $('quotaDraftStatus').textContent='方案已在另一页修改，请刷新核对后再操作。';
    return;
  }
  $('quotaDraftStatus').textContent='';
  const confirmed=$('quotaConfirmed').checked;
  if(!confirmed){
    showRegistrationTip($('quotaSaveStatus'),null,'quota');
    const {profile}=context();
    try{
      const sameSource=profile.quotaEligible && profile.sourceSchoolId===$('quotaSource').value;
      if(sameSource)clearParticipation();
      renderRows();
      $('quotaSaveStatus').textContent=sameSource?'已取消当前方案的第二批，第三、四批不变。':'已取消本次选择。之前保存的方案未改动。';
    }catch(error){notify(error.message);return;}
  }else checkParticipation();
  remember();
});
$('saveQuota').addEventListener('click',()=>{
 if(saveReviewDraft()!==true)return;
 if(window.ZhongkaoAccess&&!window.ZhongkaoAccess.guard())return;
 const {active,effective:base,junior}=context();
 const selected=selectionsNow();
 const profile=transferProfile(base,junior,loadedYear,manifest);
 const plan=structuredClone(active?.plan||blankPlan());
 for(const i of slots){const slot=plan.find(r=>r.batch===2&&r.position===i),record=rows.find(r=>r.schoolId===selected[i-1]);plan[plan.indexOf(slot)]={key:slot.key,batch:2,position:i,schoolId:record?.schoolId||'',schoolName:record?.schoolName||''};}
 try{savePlan(profile,plan,{name:active?.name||'名额分配与普通高中方案'});localStorage.setItem(LEGACY_KEY,JSON.stringify({profile,plan}));sessionStorage.removeItem('zk-analysis-cache');location.assign('/verify/?resume=1&fromQuota=1#profile');}catch(error){notify('保存失败：'+error.message);}
});
try{
 manifest=await getJSON('/data/manifest.json');
 [sources,sourceFiles,schoolList]=await Promise.all(['source-schools','sources','schools'].map(key=>getJSON('/data/'+key+'.json?v='+encodeURIComponent(manifest.version))));
 if(sources.length!==manifest.counts.sourceSchools||schoolList.length!==manifest.counts.schools||sourceFiles.length!==manifest.counts.sources)throw new Error('资料版本不一致，请刷新后再试。');
 updatePair=installPairLookup({manifest,sources:sourceFiles,schools:schoolList,getJSON});
 const draft=quotaDraftFor(readWorkspace(),manifest);
 $('quotaYear').innerHTML=[...manifest.years].reverse().map(y=>`<option value="${y}">${y}年（历史资料）</option>`).join('');if(manifest.years.includes(draft?.year))$('quotaYear').value=draft.year;
 districtAck=draft.districtAck||'';
 renderSources();$('quotaSource').value=draft.sourceSchoolId||'';$('quotaConfirmed').checked=Boolean(draft.confirmed);
 await loadYear(draft.selections||[]);
 if($('quotaConfirmed').checked&&selectionsNow().some(Boolean))$('quotaDraftStatus').textContent=quotaSelectionIssue(context().effective,selectionsNow(),rows)||'已恢复本机第二批志愿。';
}catch(error){$('quotaCoverage').textContent=error.message;}
