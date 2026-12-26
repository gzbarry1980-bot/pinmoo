import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {hashBytes,htmlRows} from './data-lib.mjs';

const tmp=new URL('../../tmp/zhongkao-official/',import.meta.url);
const data=new URL('../../guangzhou-zhongkao/data/',import.meta.url);
const load=async(name,dir=data)=>JSON.parse(await fs.readFile(new URL(name+'.json',dir),'utf8'));
const counts={2021:[7,642,160],2022:[8,764,330],2023:[8,802,600],2024:[9,1135,600],2025:[9,1184,600],2026:[12,1222,720]};
const images={2021:['f3c4d3540fe2edf2c60bb1d2353ce4f2b75dc8a7b27e36fe2c1f3ccb6433754f','d535682f072f7e74c0e280c38ba3eaa11efd01aa91b54c4742dde75dedc7955d','268f9ed222e52047e3b1392aa71a8a2526d120a5d94d230238f9cac9a39273fe'],2022:['a4cf6113de599ab5df9fff5295eaf588abe97edd210eae515ae3c52d0a9c9bcc','f45bca575d9b2a9f3ba83aa44eb6b66d3ebde2f4690fc76ab141cd5d437942b9']};
const norm=name=>name.normalize('NFKC').replace(/\s/g,'');
const nameKey=name=>norm(name).replace('(港澳子弟班)','').replace('(统一计划)','').replace('(校本部)','');
const hk='港澳子弟班';
const format=name=>name.replaceAll('(','（').replaceAll(')','）');
const onlyUrl=u=>assert.match(u,/^https:\/\/gzzk\.gz\.gov\.cn\/[a-zA-Z0-9./_-]+$/);
function floor(rule,lines){
  const tier=rule.match(/第([一三四])梯度/);
  if(tier)return lines.gradients['一二三四'.indexOf(tier[1])];
  assert.match(rule,/^(公办)?普通高中录取最低控制线$/);
  return lines.publicMinimum;
}
const num=(val,max=9999)=>{assert.match(val,/^[1-9][0-9]*$/);assert.ok(Number(val)<=max);return +val};
const score=(s,n)=>({score:num(s,810),rank:num(n)});
function parseValues(t,values){
  if(t.category===hk){
    assert.equal(values.length,t.year===2021?2:5);
    return {minimum:score(...values),...(values.length>2?{lastPosition:num(values[2],2),last:score(...values.slice(3))}:{})};
  }
  const result={metric:t.year===2021?'最低分':'末位分'};
  if(values.length===3){
    assert.equal(t.category,'外语类');
    return {...result,combined:score(...values),english:num(values[2],150)};
  }
  assert.equal(values.length,6);
  const thresholds=values.map(v=>v==='-'?'':v);
  assert.equal(!!thresholds[4],t.category==='外语类');
  assert.equal(!!thresholds[5],t.category==='艺术类');
  return {...result,local:score(...values),migrant:score(...values.slice(2)),...(thresholds[4]?{english:num(thresholds[4],150)}:{professional:thresholds[5]})};
}
export function verifyFirstOther(pkg,schools,sources,control){
  const {records,evidence}=pkg;
  assert.equal(hashBytes(JSON.stringify([records,evidence])).slice(0,16),pkg.version);
  assert.equal(records.length,53);assert.equal(Object.keys(evidence).length,6);
  for(const [year,expected]of Object.entries(counts)){
    const all=records.filter(t=>t.year===+year),meta=evidence[year];
    const guide=sources.find(s=>s.id==='official-'+year+'-school-directory-pdf');
    const notice=sources.find(s=>s.id===control[year].sourceId);
    assert.ok(guide&&notice);
    assert.equal(meta.guide,guide.url);assert.equal(meta.guideSha,guide.sha256);
    assert.equal(meta.notice,notice.url);
    onlyUrl(meta.url);assert.match(meta.sha256,/^[a-f0-9]{64}$/);
    if(images[year]){
      assert.deepEqual(meta.images.map(a=>a.sha256),images[year]);
      meta.images.forEach(a=>onlyUrl(a.url));
    }
    const total=isHK=>all.filter(t=>(t.category===hk)===isHK).reduce((sum,t)=>sum+t.seats,0);
    assert.deepEqual([all.length,total(false),total(true)],expected);
    assert.equal(new Set(all.map(t=>t.name)).size,all.length);
    for(const t of all){
      assert.equal(t.control,floor(t.rule,control[year]));
      assert.ok(t.seats>0&&t.page>0&&t.number>0);
      const campus=schools.find(s=>norm(s.name)===nameKey(t.name));
      if(!campus)assert.match(t.name,/^广州市(艺术|美术)中学/);
      assert.equal(t.schoolId,campus?.id??null);
      if(t.category==='外语类')assert.equal(t.english,100);
      if(t.category==='艺术类')assert.match(t.professional,/^(合格|60|120|180)$/);
      if(t.category===hk)assert.equal(t.lastPosition!=null,t.year>2021);
      if(t.year<2023)assert.ok(meta.images[t.image]);
      for(const level of ['minimum','last','local','migrant','combined']){
        if(!t[level])continue;
        assert.ok(t[level].score>=t.control&&t[level].score<=810 && t[level].rank>=1,year+t.name);
      }
    }
  }
}
async function build(){
  const plans=await load('first-other-plans',tmp);
  const early=(await fs.readFile(new URL('reviewed-first-other.txt',import.meta.url),'utf8')).trim().split(/\r?\n/).map(s=>s.split(/\s+/));
  const [schools,sources,control]=await Promise.all(['schools','sources','control-lines'].map(k=>load(k)));
  const records=[],evidence={};
  for(const year of Object.keys(counts).map(Number)){
    const doc=await load('first-'+year,tmp),html=await fs.readFile(new URL('first-'+year+'.html',tmp));
    assert.equal(hashBytes(html),doc.sha256);
    const guide=sources.find(s=>s.id==='official-'+year+'-school-directory-pdf');
    const notice=sources.find(s=>s.id===control[year].sourceId);
    const meta=evidence[year]={...doc,guide:guide.url,guideSha:guide.sha256,notice:notice.url};
    delete meta.imageUrl;delete meta.imageSha256;
    let rows;
    if(year<2023){
      meta.images=await load('first-other-'+year,tmp);
      for(const img of meta.images){
        assert.ok(html.includes(img.url));
        assert.equal(hashBytes(await fs.readFile(new URL(img.file,tmp))),img.sha256);
        delete img.file;
      }
      rows=early.filter(t=>+t[0]===year).map(([,file,name,...values])=>({name,values,image:+file}));
    }else{
      const tables=htmlRows(html.toString());
      const begin=tables.findIndex(r=>norm(r[1]||'')==='广州外国语学校(统一计划)');
      const hkIndex=tables.findIndex((r,i)=>i>begin&&r[1]?.includes('港澳子弟班'));
      assert.ok(begin>0&&hkIndex>begin);
      assert.match(tables[begin-1].join(''),/户籍生末位考生分数/);
      assert.match(tables[hkIndex-1].join(''),/末位考生志愿序号/);
      rows=tables.slice(begin,hkIndex+3).filter(r=>/^\d+$/.test(r[0])).map(r=>({name:norm(r[1]),scope:r[3],values:r.slice(4)}));
    }
    const current=plans.filter(t=>t.year===year);
    assert.equal(rows.length,current.length);
    for(const row of rows){
      const label=year===2021?row.name.replace('(美术)','(美术类)'):row.name;
      const t=current.find(p=>nameKey(p.name)===nameKey(label));
      assert.ok(t,year+row.name);
      if(row.scope)assert.equal(row.scope,t.scope);
      const campus=schools.find(s=>norm(s.name)===nameKey(t.name));
      records.push({...t,name:format(t.name),publishedName:format(row.name),schoolId:campus?.id??null,
         control:floor(t.rule,control[year]),...parseValues(t,row.values),...(row.image!=null?{image:row.image}:{})});
    }
  }
  const pkg={parserVersion:'1.0.0',version:hashBytes(JSON.stringify([records,evidence])).slice(0,16),evidence,records};
  verifyFirstOther(pkg,schools,sources,control);
  await fs.writeFile(new URL('first-other-history.json',data),JSON.stringify(pkg,null,2)+'\n');
  console.log('Checked',records.length,'other first-batch programmes',pkg.version);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await build();
