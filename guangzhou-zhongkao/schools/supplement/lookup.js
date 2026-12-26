import {disclaimer} from '../../site-shell.js?v=20261025-flow-r2';
import {fetchSupplement,querySupplement,validScore,supplementCard} from './history.js';
const form=document.getElementById('supplementFilters');
const info=document.getElementById('supplementStatus');
const results=document.getElementById('supplementRows');
const more=document.getElementById('supplementMore');
document.getElementById('disclaimer').textContent=disclaimer;
form.addEventListener('submit',e=>e.preventDefault());
async function start(){
  const pkg=await fetchSupplement();
  const initial=new URLSearchParams(location.search);
  for(const key of ['q','kind','year']){
    const input=form.elements[key];
    const value=initial.get(key)?.slice(0,80);
    if(value&&(key==='q'||[...input.options].some(t=>t.value===value)))input.value=value;
  }
  // A tab-local, one-return snapshot keeps the score out of the URL and referrer.
  const cacheKey='zk-supplement-return-v1';
  const pageKey=()=>location.pathname+location.search;
  let returning=null;
  try{
    const saved=JSON.parse(sessionStorage.getItem(cacheKey)||'null');
    sessionStorage.removeItem(cacheKey);
    const ref=document.referrer?new URL(document.referrer):null;
    const back=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
    if(saved?.page===pageKey()&&Date.now()-saved.at<1800000&&
       (back||ref?.origin===location.origin&&ref.pathname==='/schools/detail/')){
      returning=saved;
      form.elements.score.value=validScore(saved.score)?saved.score:'';
    }
  }catch{}
  let filtered=[],score='',shown=0;
  function next(amount=12){
    const slice=filtered.slice(shown,shown+amount);
    results.insertAdjacentHTML('beforeend',slice.map(t=>supplementCard(t,pkg,{score})).join(''));
    shown+=slice.length;
    info.textContent=shown?'找到 '+filtered.length+' 条记录 · 已显示 '+shown+' 条':'当年没有匹配的记录，请试试其他年份、校名或放宽条件。';
    more.hidden=shown>=filtered.length;
    if(!more.hidden)more.textContent='再看 '+Math.min(filtered.length-shown,12)+' 条';
  }
  function render(){
    const f=Object.fromEntries(new FormData(form));
    const params=new URLSearchParams();
    for(const k of ['q','kind','year'])if(f[k])params.set(k,f[k]);
    if(initial.get('zk_inmini')==='1')params.set('zk_inmini','1');
    history.replaceState(history.state,'',location.pathname+(params.size?'?'+params:''));
    shown=0;results.replaceChildren();
    score=f.score.trim();
    if(form.elements.score.validity.badInput||(score&&!validScore(score))){
      info.textContent='请输入 0—810 的整数，或留空查看全部。';more.hidden=true;return;
    }
    filtered=querySupplement(pkg,f);
    const limit=Number.isInteger(returning?.shown)?Math.max(12,Math.min(filtered.length,returning.shown)):12;
    next(limit);
    returning=null;
  }
  form.addEventListener('input',render);
  form.addEventListener('reset',event=>{
    event.preventDefault();
    for(const key of ['q','kind','year','score'])form.elements[key].value='';
    render();form.elements.q.focus({preventScroll:true});
  });
  window.addEventListener('pagehide',()=>{
    try{sessionStorage.setItem(cacheKey,JSON.stringify({page:pageKey(),score,shown,at:Date.now()}));}catch{}
  });
  more.onclick=()=>{
    const previous=shown;next();
    const first=results.children[previous];
    if(first){first.tabIndex=-1;first.focus({preventScroll:true});first.scrollIntoView({block:'nearest'});}
  };
  render();
}
start().catch(()=>{
  info.innerHTML='补录资料暂时无法读取。 <button class="button-secondary" type="button">重试</button>';
  info.querySelector('button').onclick=()=>location.reload();
});
