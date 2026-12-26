import {matchesSchool,schoolURL} from '../../school-service.js';
import {previousProgramNames} from '../../program-history.js';

const e=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const source=(href,text)=>'<a href="'+e(href)+'" rel="noreferrer" target="_blank">'+e(text)+'</a>';
export async function fetchSupplement(){
  const response=await fetch(new URL('../../data/supplement-history.json',import.meta.url),{cache:'no-cache'});
  if(!response.ok)throw new Error('补录资料暂时无法读取');
  const pkg=await response.json();
  if(pkg.schema!==1||!pkg.records?.length||!pkg.origins)throw new Error('请更新补录资料');
  return pkg;
}
export function querySupplement(pkg,{q='',year='',kind='',score=''}={}){
  const value=String(score).trim();
  if(value&&!validScore(value))return [];
  return pkg.records.filter(t=>(!year||t.year===Number(year))&&(!kind||kind===t.kind)
    &&(!value||t.floor<=Number(value))
    &&(!q||matchesSchool({name:t.name},q)||(/^市艺$|^美术中学$/.test(q.trim())&&/广州市(美术|艺术)中学/.test(t.name))))
    .sort((a,b)=>b.year-a.year||a.seq-b.seq);
}
export const validScore=x=>/^\d{1,3}$/.test(String(x))&&Number(x)>=0&&Number(x)<=810;
export function schoolSupplement(pkg,data,school){
  const earlier=new Set(previousProgramNames(school.name));
  const ids=new Set([school.id,...data.schools.filter(s=>earlier.has(s.name)).map(s=>s.id)]);
  return pkg.records.filter(t=>t.schoolId&&ids.has(t.schoolId)).sort((a,b)=>b.year-a.year||a.seq-b.seq);
}
export function compareScore(row,score){
  if(!validScore(score))return '';
  const v=Number(score);
  if(v<row.floor)return '比当年控制线低 '+(row.floor-v)+' 分';
  if(row.cutoff==null)return '当年没有补录到考生，无法对照录取分';
  const gap=v-row.cutoff;
  if(!gap)return '与当年最低分相同，还要核对志愿顺序和同分序号';
  return '比当年补录最低分'+(gap>0?'高 ':'低 ')+Math.abs(gap)+' 分'+(gap>0?'，不代表一定录到':'');
}
export function supplementCard(t,pkg,{score='',detail=false}={}){
  const ref=pkg.origins[t.year],empty=t.cutoff===null;
  const title=t.schoolId&&!detail?'<a href="'+schoolURL(t.schoolId)+'">'+e(t.name)+'</a>':e(t.name);
  const special=t.hints.map(h=>'<span>'+e(h)+'</span>').join('');
  const sub=t.publishedType?' · 结果表性质标为'+e(t.publishedType):'';
  const line=compareScore(t,score);
  return '<article class="supply-item"><div class="supply-meta">'+t.year+' 年 · '+e(t.scope)+' · '+e(t.kind)+sub+'</div>'+
    '<h3>'+title+'</h3><dl class="supply-numbers">'+
    '<div><dt>补录计划</dt><dd>'+t.seats+' 个</dd></div><div><dt>最低控制线</dt><dd>'+t.floor+' 分</dd></div>'+
    '<div><dt>实际补录最低分</dt><dd>'+(empty?'未补录到考生':t.cutoff+' 分')+'</dd></div></dl>'+
    (line?'<p class="supply-gap">'+e(line)+'</p>':'')+
    (special?'<p class="supply-hints">'+special+'</p>':'')+
    '<details><summary>'+(empty?'看官方原表':'末位志愿与官方原表')+'</summary>'+
    (empty?'':'<p>最低分同分序号 '+t.tie+'。最后一名录在第 '+t.order+' 志愿，'+t.last+' 分，同分序号 '+t.rank+'。</p>')+
    '<p>'+source(ref.plan.page,'计划通知 · 序号 '+t.planNo)+'　'+source(ref.result.url,'补录结果 · 序号 '+t.sourceNo)+'</p>'+
    (t.seq!==t.sourceNo||t.sourceNo!==t.planNo?'<small>两张表序号可能不同，请按校名、项目和范围核对。</small>':'')+
    '</details></article>';
}
export function mountSupplement(host,data,school){
  const box=document.createElement('details');
  box.className='method-details supply-school';box.id='schoolSupplement';
  box.innerHTML='<summary>这所学校往年有补录吗？</summary><div class="supply-body"></div>';
  const body=box.querySelector('.supply-body');
  const lookup='<a class="compact-link" href="/schools/supplement/">查所有学校的补录记录 →</a>';
  let ready=false;
  box.addEventListener('toggle',async()=>{
    if(!box.open||ready)return;
    ready=true;
    body.innerHTML='<p role="status">正在查往年补录记录…</p>';
    try{
      const pkg=await fetchSupplement(),rows=schoolSupplement(pkg,data,school);
      body.innerHTML='<p>'+(rows.length?'补录是统一录取后的独立机会，不是常规志愿的保底。':'在 2021—2026 年表内未匹配到本校区这个项目。可用原校名或项目名继续查。')+'</p>'+
        '<div class="supply-list">'+rows.map(t=>supplementCard(t,pkg,{detail:true})).join('')+'</div>'+lookup;
    }catch{ready=false;body.innerHTML='<p role="status">暂时读不到补录数据，请收起后重试。</p>'+lookup;}
  });
  host.append(box);
}
