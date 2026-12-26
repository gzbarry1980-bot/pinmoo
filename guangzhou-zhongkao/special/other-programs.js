// A reference-only path. Never convert specialty results to ordinary cutoffs.
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const hk='港澳子弟班';
const link=(name,url)=>'<a href="'+esc(url)+'" target="_blank" rel="noreferrer">'+esc(name)+'</a>';
export async function firstOtherData(){
  const res=await fetch(new URL('../data/first-other-history.json',import.meta.url),{cache:'no-cache'});
  if(!res.ok)throw new Error('第一批专项数据暂时无法读取');
  return res.json();
}
function pair(a){return a.score+' 分（同分序号 '+a.rank+'）';}
export function specialValue(t){
  if(t.category===hk)return '最低 '+pair(t.minimum)+(t.last?'；末位第 '+t.lastPosition+' 志愿，'+pair(t.last):'；本表未列末位志愿');
  if(t.combined)return '统一口径 · '+t.metric+' '+pair(t.combined);
  return '户籍生'+t.metric+' '+pair(t.local)+'；符合条件的随迁子女'+t.metric+' '+pair(t.migrant);
}
export function specialRequirement(t){
  if(t.category===hk)return '限港澳台居民考生，另核当年资格';
  if(t.category==='艺术类')return t.professional==='合格'?'专业测试须合格':'专业测试最低 '+t.professional+' 分';
  return '英语单科至少 '+t.english+' 分';
}
const limits=t=>'计划 '+t.seats+' 人'+(Number.isInteger(t.migrantCeiling)?'（其中随迁最多 '+t.migrantCeiling+' 人）':t.migrantCeiling==='不限'?'（随迁上限：不限）':'');
const foot=(t,m)=>{
  const meta=m.evidence[t.year];
  return '<small>'+[link('指南 PDF '+t.page+' 页',meta.guide+'#page='+t.page),link('控制线',meta.notice),link('录取原表',meta.url),
    meta.images?.[t.image]?link('官方原图',meta.images[t.image].url):null].filter(Boolean).join(' · ')+'</small>';
};
function readout(t,m,individual){
  return '<article class="extra-path"><strong>'+esc(individual?t.year+' · '+t.category:t.name)+'</strong>'+
    '<span>'+esc(t.scope)+' · '+esc(limits(t))+'</span>'+
    '<div>控制线 '+t.control+' 分 · '+esc(specialRequirement(t))+'</div>'+
    '<div>'+esc(specialValue(t))+'</div>'+foot(t,m)+
    (!individual&&t.schoolId?'<a href="../schools/detail/?id='+encodeURIComponent(t.schoolId)+'#special">查看该校各批次 →</a>':'')+'</article>';
}
export function schoolSpecialty(pkg,id){
  if(!id||!pkg)return '';
  const list=pkg.records.filter(r=>r.schoolId===id).sort((a,b)=>b.year-a.year);
  if(!list.length)return '';
  const t=list[0];
  const summary=t.year+' 年第一批 · '+t.category+' · '+specialRequirement(t);
  return '<details class="extra-special"><summary>'+esc(summary)+'</summary>'+
    '<p>只看'+t.category+'，不作为第三、第四批普通班的要求。按当年学校名称和校区列出记录。</p>'+
    '<div class="extra-history">'+list.map(r=>readout(r,pkg,true)).join('')+'</div></details>';
}

export function otherRows(pkg,year,category){
  return pkg.records.filter(r=>r.year===Number(year)&&r.category===category).sort((a,b)=>a.number-b.number);
}

export function installFirstOther(){
  const panel=document.querySelector('#otherPrograms');
  if(!panel)return;
  const year=panel.querySelector('#otherYear'),category=panel.querySelector('#otherCategory');
  const params=new URLSearchParams(location.search);
  if(Array.from(category.options).some(t=>t.value===params.get('pathway')))category.value=params.get('pathway');
  if(Array.from(year.options).some(t=>t.value===params.get('year')))year.value=params.get('year');
  const holder=panel.querySelector('#otherRows'),status=panel.querySelector('#otherCount');
  let payload,loading=false;
  async function refresh(){
    if(!panel.open||loading)return;
    if(!payload){
      status.textContent='正在读取官方资料…';
      loading=true;
      try{payload=await firstOtherData();}
      catch{status.textContent='专项资料暂时无法读取，请稍后重新展开。';return;}
      finally{loading=false;}
    }
    const rows=otherRows(payload,year.value,category.value);
    status.textContent=year.value+' 年 · '+rows.length+' 个项目 · '+(category.value===hk?'限港澳台居民考生':category.value==='艺术类'?'须先参加专业测试，这不是艺术特长生计划':'看英语单科成绩和中考总分');
    holder.innerHTML=rows.map(r=>readout(r,payload,false)).join('');
  }
  for(const n of [year,category])n.addEventListener('change',()=>{
    const u=new URL(location.href);
    u.searchParams.set('pathway',category.value);
    u.searchParams.set('year',year.value);
    u.hash='otherPrograms';history.replaceState(history.state,'',u);
    refresh();
  });
  panel.addEventListener('toggle',refresh);
  const show=()=>{
    if(location.hash!=='#otherPrograms')return;
    panel.open=true;panel.scrollIntoView({block:'start'});
  };
  window.addEventListener('hashchange',show);
  show();
  if(panel.open)refresh();
}
// Suggest reference-only paths even if the ordinary school list has no matching ID.
// This does not create a third/fourth-batch school or widen any admissions scope.
export function specialtyLookup(pkg,query){
  const text=s=>s.normalize('NFKC').replace(/广州市|广东省|[\s()·]/g,'');
  const key=text(query||'');
  if(key.length<2||!pkg)return [];
  const alias={'美术中学':'艺术中学','市艺':'艺术中学','广艺中':'艺术中学','广外':'广州外国语学校','广实外':'实验外语学校','广外外校':'实验外语学校','港澳':'港澳子弟班','华侨':'广东华侨中学','广外实校':'实验外语学校','播音':'播音主持'};
  const needle=alias[key]||key;
  const matches=pkg.records.filter(t=>text(t.name).includes(needle)||text(t.category).includes(needle)||text(t.publishedName).includes(needle));
  if(!matches.length)return [];
  const year=Math.max(...matches.map(t=>t.year));
  return matches.filter(t=>t.year===year);
}
export function specialtyHint(pkg,query){
  const rows=specialtyLookup(pkg,query);
  if(!rows.length)return '';
  const first=rows[0],names=[...new Set(rows.map(t=>t.category))];
  const title=rows.length===1?first.name:rows.length+' 个相关项目';
  const url='/special/?pathway='+encodeURIComponent(first.category)+'&year='+first.year+'#otherPrograms';
  const oldName=/^(广州市)?美术中学$/.test((query||'').trim())&&first.year>=2024;
  const rename=oldName?'<a href="https://jyj.gz.gov.cn/yw/jyxtdt/content/post_9877646.html" target="_blank" rel="noreferrer">广州市美术中学已更名为广州市艺术中学 ↗</a> · ':'';
  return rename+'<span>第一批'+esc(names.join('、'))+'资料 · '+esc(title)+'</span> <a class="button-secondary" href="'+esc(url)+'">查 '+first.year+' 年条件与实录 →</a>';
}
