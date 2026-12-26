import {matchesSchool,schoolURL} from '../school-service.js?v=20261018-policy';
import {bucketFor} from '../feeder-records.js';
import {controlDetail} from './control-guide.js';
import {historicalPair} from './history.js';

const $=id=>document.getElementById(id);
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
const anchor=(href,text)=>{
  const link=el('a',text); link.href=href;link.target='_blank';link.rel='noreferrer';return link;
};
function pdf(sources,id,page,label){
  const src=sources.find(x=>x.id===id);
  if(!src||!page)return null;
  const link=anchor(src.url+'#page='+page,label);
  link.setAttribute('aria-label',id.match(/\d{4}/)?.[0]+' 年'+label+'，PDF 第 '+page+' 页');
  return link;
}
export function installPairLookup({manifest,sources,schools,getJSON}){
  const input=$('quotaTargetSearch'),select=$('quotaTarget'),notice=$('pairNotice'),box=$('pairHistory');
  const preset=new URLSearchParams(location.search).get('school');
  let chosen=schools.some(s=>s.id===preset)?preset:'',context=null,revision=0;
  const packs=new Map();
  function highlight(){
    const rows=$('quotaResults').querySelectorAll('tr[data-school]');
    for(const row of rows){
      const focus=row.dataset.school===chosen;
      row.style.backgroundColor=focus?'#fff4db':'';
      row.toggleAttribute('data-target-school',focus);
      if(focus)row.setAttribute('data-target-school','true');
    }
  }
  function options(){
    const list=context.controls.map(s=>({id:s.schoolId,name:s.schoolName}));
    const previous=schools.find(s=>s.id===chosen);
    if(previous&&!list.some(s=>s.id===previous.id))list.push({...previous,legacy:true});
    const candidates=list.filter(s=>matchesSchool(s,input.value));
    const text=!candidates.length?'本年度没有匹配校区':input.value.trim()?'匹配 '+candidates.length+' 所，请选择':'请选择目标高中';
    select.replaceChildren(new Option(text,''),...candidates.map(s=>new Option(s.name+(s.legacy?'（当年未列同名校区）':''),s.id)));
    if(!candidates.some(s=>s.id===chosen))chosen='';
    if(!chosen&&candidates.length===1&&input.value.trim())chosen=candidates[0].id;
    select.value=chosen;
    select.disabled=!candidates.length;
  }
  async function show(){
    const token=++revision;
    notice.replaceChildren();box.replaceChildren();highlight();
    if(!context||!chosen)return;
    const {junior,controls,year,rows}=context;
    const high=schools.find(s=>s.id===chosen);
    const control=controls.find(t=>t.schoolId===chosen);
    const current=rows.find(t=>t.schoolId===chosen);
    const line=el('p');
    const school=el('a',high.name);school.href=schoolURL(chosen)+'#quotaEvidence';
    line.append(school,' · '+year+' 年');
    notice.append(line);
    if(control){
      const min=el('p','名额分配控制线 '+control.effectiveMinimum+' 分。');
      const source=sources.find(s=>s.id===control.sourceId);
      if(source)min.append(' ',anchor(source.url,'查官方原表'));
      notice.append(min);
      const detail=controlDetail(control);if(detail)notice.append(detail);
    }else notice.append(el('p','该年度没有同名校区的控制线，请查当年的学校名称。'));
    if(!junior){
      notice.append(el('p','选择上方的考生所在初中，查看是否分到名额。'));return;
    }
    if(control)notice.append(el('p',junior.name+(current?'分到 '+current.quota+' 个名额，'+(current.cutoffScore==null?'当年无人录取。':'最低录取 '+current.cutoffScore+' 分，末位第 '+current.lastVolunteerNo+' 志愿。'):'当年未分到该校名额。')));
    const message=el('p','正在核对历年名额…');
    box.append(message);
    try{
      const key=bucketFor(junior.id);
      if(!packs.has(key))packs.set(key,getJSON('/data/pair-history-'+key+'.json?v='+encodeURIComponent(manifest.version))
        .catch(err=>{packs.delete(key);throw err;}));
      const data=await packs.get(key);
      if(token!==revision)return;
      if(!Object.hasOwn(data.schools,chosen)){message.textContent='没有这所学校的历年控制线，不能判断是否分到名额。';return;}
      const entries=historicalPair(data,manifest.version,manifest.years,junior,chosen);
      const recent=entries.find(t=>t.year===year);
      if((recent.quota??0)!==(current?.quota??0)||(recent.cutoff??null)!==(current?.cutoffScore??null)||
          recent.min!==(control?.effectiveMinimum??null))throw new Error('两份年度表暂不一致，请查阅原件。');
      const list=el('ul');list.className='pair-list';
      for(const t of entries){
        const line=el('li');
        if(t.year===year)line.setAttribute('aria-current','true');
        const links=el('span');
        const plan=pdf(sources,'official-'+t.year+'-school-directory-pdf',t.planPage,'计划');
        const result=pdf(sources,'official-'+t.year+'-batch-2-pdf',t.sourcePage,'录取');
        if(plan)links.append(plan);
        if(result)links.append(' ',result);
        const seats=t.quota!=null?'计划 '+t.quota+' 名':'';
        const score=t.min?'控制线 '+t.min:'';
        line.append(el('strong',String(t.year)),el('span',[seats,score].filter(Boolean).join(' · ')||'—'),el('b',t.label),links);
        list.append(line);
      }
      const note=el('p','只比较同一初中和同一高中校区。改名、拆分可能使往年记录不同；计划名额不是录取人数。');
      note.className='note';
      box.replaceChildren(list,note);
    }catch(error){if(token===revision)message.textContent=error.message;}
  }
  input.addEventListener('input',()=>{if(context){chosen='';options();show();}});
  select.addEventListener('change',()=>{chosen=select.value;show();});
  return state=>{
    revision++;context=state;$('pairLookup').hidden=!state;
    notice.replaceChildren();box.replaceChildren();
    if(!state)return;
    options();show();
  };
}
