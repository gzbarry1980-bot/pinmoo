import {matchesSchool} from '../school-service.js';
import {matchesTalent} from '../talent-projects.js';
const at=(name)=>document.getElementById(name);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>s.normalize('NFKC').replace(/\s/g,'');
export function archiveCatalog(data,earlier){
 const table=new Map(data.talentHistory.map(r=>[r.year+'|'+norm(r.fullProjectName),r]));
 const current=data.specialTalent.flatMap(s=>(s.projects||[]).map(p=>({
   ...p,year:2026,pdfPage:s.sourcePage,schoolName:s.schoolName,ownership:s.ownership
 })));
 const records=[...current,...earlier.records].map(r=>{
   const key=norm(r.resultName||r.schoolName+'（'+r.name+'）');
   return {...r,result:table.get(r.year+'|'+key)};
 });
 return records.sort((a,b)=>b.year-a.year);
}
export function historyMatches(catalog,year,school='',project=''){
 const q=school.trim();
 return catalog.filter(r=>(!year||r.year===Number(year))&&(!q||matchesSchool({name:r.schoolName},q))&&
    (!project||matchesTalent(r,project)||project==='足球'&&r.name.includes('足球')));
}
function resultLabel(r){
 if(r.year<2024)return '当年不采用现行合成分';
 if(!r.result)return '未查到同项成绩';
 if(Number.isFinite(r.result.professionalTestScore))return '专业测试 '+r.result.professionalTestScore.toFixed(2);
 return Number.isFinite(r.result.compositeScore)?'末位合成 '+r.result.compositeScore.toFixed(4):'项目未录取';
}
export function historyCard(r,refs){
 const link=(url,title)=>/^https:\/\/gzzk\.gz\.gov\.cn\//.test(url)?'<a rel="noreferrer" target="_blank" href="'+esc(url)+'">'+title+'</a>':'';
 return '<article><header><b>'+r.year+' · '+esc(r.schoolName)+'</b><span>'+esc(r.name)+'</span></header>'+
   '<p>计划 '+r.plan+' 人 · '+(r.control==null?'按专业成绩排序':'文化门槛 '+r.control+' 分')+'</p><strong>'+resultLabel(r)+'</strong>'+
   (r.reserveLimit?'<small>含优秀体育后备人才不超过 '+r.reserveLimit+' 人，其文化门槛为 '+r.reserveControl+' 分。</small>':'')+
   '<footer>'+link(refs.guide.url+'#page='+r.pdfPage,'指南第 '+r.pdfPage+' 页')+link(refs.first.url,'当年录取说明')+
   (r.control!=null?link(refs.notice.url,'控制线'):'')+'</footer></article>';
}

export function setupProjectArchive(data){
 const ui=at('projectArchive');
 let index,refs,loading,show=12;
 const school=at('archiveSchool'),project=at('archiveProject'),year=at('archiveYear'),list=at('archiveRows'),summary=at('archiveSummary'),more=at('archiveNext');
 const load=async()=>{
   const res=await fetch('../data/talent-plan-history.json',{cache:'no-cache'});
   if(!res.ok)throw new Error('读取历史表失败');
   const old=await res.json();
   if(old.schema!=='talent-guide-v1'||!old.records?.length)throw new Error('历史表格式不符');
   const get=id=>data.sources.find(t=>t.id===id);
   refs={...old.sources,2026:{guide:get('official-2026-guide'),first:get('official-2026-first-batch-result'),notice:{url:'https://gzzk.gz.gov.cn/zkzz/zkxx/lnfs/content/post_10908375.html'}}};
   index=archiveCatalog(data,old);
   const chosen=project.value;
   const names=new Set([...at('talentProject').options].map(o=>o.value).filter(Boolean));
   for(const r of index)if(!r.name.includes('足球人才培养改革试点'))names.add(r.name);
   project.replaceChildren(new Option('所有项目',''),...[...names].map(t=>new Option(t,t)));
   project.value=chosen;
 };
 const update=async(reset=true)=>{
   if(!ui.open)return;
   if(reset)show=12;
   if(!index){
     summary.textContent='正在读取往年指南…';
     try{await (loading??=load());}
     catch{loading=null;summary.textContent='往年资料暂时无法读取，收起再打开可重试。2026 查询不受影响。';return;}
   }
   const selected=historyMatches(index,year.value,school.value,project.value);
   const rows=selected.slice(0,show);
   more.hidden=rows.length>=selected.length;
   const split=/^(男子|女子)(足球|篮球|排球)$/.test(project.value)&&(!year.value||Number(year.value)<2024);
   summary.textContent=(selected.length?'共 '+selected.length+' 条计划，显示 '+rows.length+' 条。':'未查到相符计划，可试试学校简称。')+
     (split?' 早期项目可能不分男女，请改查“'+project.value.slice(2)+'”。':'');
   list.innerHTML=rows.map(r=>historyCard(r,refs[r.year])).join('');
 };
 ui.addEventListener('toggle',()=>update());
 for(const control of [year,project,school])control.addEventListener('input',()=>update());
 more.onclick=()=>{show+=12;update(false);};
 at('archiveReset').onclick=()=>{year.value=school.value=project.value='';update();};
 const choose=(label,keyword)=>{
   school.value=label.replace(/（足球人才培养改革试点）$/,'');
   if(keyword && !Array.from(project.options).some(o=>o.value===keyword))project.add(new Option(keyword,keyword));
   project.value=keyword;year.value='';
   ui.open=true;update();
 };
 document.addEventListener('click',event=>{
   const button=event.target.closest('[data-past-talent]');
   if(!button)return;
   choose(button.dataset.pastTalent,at('talentProject').value);
   ui.scrollIntoView({block:'start'});
   school.focus({preventScroll:true});
 });
 const initial=new URLSearchParams(location.search).get('pastSchool');
 if(initial && data.specialTalent.some(r=>r.schoolName===initial)&&!ui.hidden){
   choose(initial,'');ui.scrollIntoView({block:'start'});
 }
}
