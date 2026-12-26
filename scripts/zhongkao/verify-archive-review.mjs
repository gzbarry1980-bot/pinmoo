// Offline verifier: run the reviewed template alone, not scripts from
// member content. Only resolve known local evidence; never load a remote URL.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../guangzhou-zhongkao/research/member-update-20261206/',import.meta.url));
const audit=path.join(root,'本地核验');
const page=fs.readFileSync(path.join(audit,'先看这里.html'),'utf8');
const tpl=fs.readFileSync(new URL('./archive-review-template.html',import.meta.url),'utf8');
const payload=page.match(/id="catalog">([^<]*)<\/script>/)[1];
assert.equal(page.replace(payload,'__CATALOG__').replaceAll('\r',''),tpl.replaceAll('\r',''));
assert.match(tpl,/default-src 'none'/);
const data=JSON.parse(payload);
const roots=[root,'E:/中考资料',path.resolve(root,'../member-schools-20261014/captured')].map(s=>fs.realpathSync(s));
const local=new Set(),external=new Set();
const urls=new Set();
for(const group of Object.values(data))for(const record of group)for(const [label,url] of record[5]){
 assert.ok(label&&url);
 if(urls.has(url))continue;urls.add(url);
 if(url.startsWith('https://')){
   const site=new URL(url);
   assert.ok(!site.hash&&!site.username&&!site.password);
   assert.ok(['gzzk.gz.gov.cn','jyj.gz.gov.cn','khs1y.xetslk.com','app0vjwwvpz3722.h5.xet.pomoho.com'].includes(site.host));
   assert.ok([...site.searchParams].every(([k,v])=>k==='product_id'&&/^p_[a-z0-9]{24}$/.test(v)));
   external.add(url);continue;
 }
 assert.ok(!/[:?\\#]/.test(url)&&!url.startsWith('/'));
 const p=fs.realpathSync(path.resolve(audit,decodeURIComponent(url)));
 assert.ok(roots.some(r=>p.startsWith(r+path.sep)));
 assert.ok(!/\.(exe|zip|rar|js|html|cmd|bat|ps1)$/i.test(p));
 assert.ok(fs.statSync(p).size>0);
 local.add(p);
}
class Component{
 constructor(tag){this.tag=tag;this.dataset={};this.children=[];this.value='';this.classList={toggle(){}}}
 setAttribute(k,v){this[k]=v;}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=items;this.value='';}
 add(v){this.children.push(v);}
}
class Option extends Component{constructor(label,v){super('option');this.value=v;this.textContent=label;}}
const elems=new Map();
const get=selector=>{
 if(!elems.has(selector))elems.set(selector,new Component(selector));
 return elems.get(selector);
};
get('#catalog').textContent=payload;
const document={getElementById:id=>get('#'+id),querySelector:get,querySelectorAll:s=>{assert.equal(s,'nav button');return get('nav').children},createElement:tag=>new Component(tag)};
const script=tpl.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
vm.runInNewContext(script,{document,Option,JSON},{timeout:10000,contextCodeGeneration:{strings:false,wasm:false}});
let pages=0,rows=0;
for(const button of get('nav').children){
 button.onclick();
 const key=button.dataset.name;
 assert.equal(button['aria-pressed'],'true');
 assert.ok(get('#help').textContent);
 assert.ok(get('#prev').disabled);
 const items=data[key];
 const cards=get('#cards');
 let offset=0;
 for(;;){
   pages++;
   assert.ok(cards.children.length<=12&&cards.children.length);
   for(const entry of cards.children){
     assert.equal(entry.children[1].textContent,items[offset++][1]);
     rows++;
   }
   if(get('#next').disabled)break;
   get('#next').onclick();
 }
 assert.equal(offset,items.length);
 if(items.length>12){get('#prev').onclick();assert.ok(!get('#next').disabled);}
 get('#search').value='no-such-thing-test-84762';get('#search').oninput();
 assert.equal(cards.children[0].className,'empty');
 get('#reset').onclick();
 assert.equal(get('#search').value,'');
 const sample=items[0];get('#group').value=sample[0];get('#group').onchange();
 get('#search').value=sample[1];get('#search').oninput();
 assert.equal(cards.children[0].children[1].textContent,sample[1]);
}
assert.equal(rows,Object.values(data).reduce((n,t)=>n+t.length,0));
console.log({sections:Object.keys(data).length,pages,rows,localFiles:local.size,sourceLinksSyntaxOnly:external.size});
