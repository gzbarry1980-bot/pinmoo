const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function matchesTalent(project,keyword=''){
  if(!keyword)return true;
  const name=project.name.replace(/（足球人才培养改革试点.*$/,'');
  return name.includes(keyword) || (keyword==='后备'&&project.reserveLimit!=null);
}
export function currentProjects(row,keyword='',search=''){
  let list=(row.projects||[]).filter(p=>matchesTalent(p,keyword));
  if(search && !row.schoolName.includes(search)&&(row.projects||[]).some(p=>matchesTalent(p,search)))list=list.filter(p=>matchesTalent(p,search));
  return list;
}

const indexes=new WeakMap();
function index(data) {
  if(!indexes.has(data)){
    const map=new Map();
    for(const r of data.talentHistory??data.talentResults??[]){
      if(!map.has(r.fullProjectName))map.set(r.fullProjectName,new Map());
      map.get(r.fullProjectName).set(r.year??2026,r);
    }
    indexes.set(data,map);
  }
  return indexes.get(data);
}
function cell(r){
  if(!r)return '未列';
  if(Number.isFinite(r.professionalTestScore))return '专业 '+r.professionalTestScore.toFixed(2);
  return Number.isFinite(r.compositeScore)?r.compositeScore.toFixed(4):'未录取';
}
export function projectDetails(row,data,list=row.projects??[],focus=false){
  if(!list.length)return '<p>未匹配项目，请查看当年官方计划。</p>';
  const table=index(data);
  function render(p){
    const map=table.get(p.resultName);
    const name=p.name.replace(/（足球人才培养改革试点“(.+?)”学校）$/,' · $1');
    const line=p.control==null?'按专业测试成绩排序':'文化分要求 '+p.control+' 分';
    return '<div class="sport-row"><div><strong>'+esc(name)+'</strong><span>计划 '+p.plan+' 人</span></div>'+
      '<p>'+line+(p.reserveLimit?'；其中优秀体育后备人才不超 '+p.reserveLimit+' 人，文化分要求 '+p.reserveControl+' 分。':'')+'</p>'+
      '<dl>'+[2026,2025,2024].map(y=>'<div><dt>'+y+'</dt><dd>'+cell(map?.get(y))+'</dd></div>').join('')+'</dl></div>';
  }
  const pilot=list.some(x=>x.requirement==='无');
  const one=focus || list.length===1;
  const explanation=pilot?'此项目列专业测试成绩，不与普通足球合成成绩比较。':'末位合成成绩满分 100，不是中考分数。';
  const links=[2026,2025,2024].map(year=>{
    const s=data.sources.find(x=>x.id==='official-'+year+'-first-batch-result');
    return s?.url?.startsWith('https://gzzk.gz.gov.cn/')?'<a target="_blank" rel="noreferrer" href="'+esc(s.url)+'">'+year+' 原表 ↗</a>':'';
  }).join(' ');
  const body='<p>'+explanation+'</p>'+list.map(render).join('')+
    '<small>“未列”指当年未找到同校同名项目；“未录取”指官方表为双横线。须通过该校对应项目测试。</small>'+
    '<div class="sport-links">'+links+'</div>';
  return '<div class="sport-block">'+(one?body:'<details><summary>查看 '+list.length+' 个项目的计划、门槛和往年成绩</summary>'+body+'</details>')+'</div>';
}
