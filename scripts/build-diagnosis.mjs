import { cp, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SITE } from '../src/data/site.js';
import { routeMeta } from '../src/data/seo.js';
import { tools } from '../src/diagnosis/v1/catalog.js';
import { version, profiles, profileLabels } from '../src/diagnosis/v1/model.js';
import { root, safe, resources, consult } from '../src/diagnosis/layout.js';
import { icon } from '../src/diagnosis/icons.js';

const here = fileURLToPath(new URL('../',import.meta.url));
const site = { origin:SITE.primaryDomain, phone:SITE.phone };
export const diagnosisUrls = [root,...tools.map(t=>root+t.slug+'/')].map(path=>site.origin+path);
function header(t) {
  return `<header><div class="wrap bar">
    <a class="brand" href="${root}"><img src="${root}assets/logo-pinmoo-clean.png" alt="品沐咨询"></a>
    <nav><a href="${site.origin}/">品沐官网</a><a href="${root}" aria-current="page">诊断中心</a><a href="${root}#method">诊断方法</a><a href="${root}#faq">常见问题</a></nav>
    <button type="button" class="consult" data-contact data-event="wechat_open">${icon('MessageCircle',17)}咨询顾问</button>
    </div></header>`;
}
function card(t,i) {
  return `<a class="tool tone-${i}" href="${root+t.slug}/" data-event="start" data-tool="${t.slug}">
    <div class="between"><span class="symbol">${icon(t.icon,27)}</span><small>${icon('Clock3',14)}约 ${t.time} 分钟</small></div>
    <h3>${t.title}</h3><p>${t.intro}</p>
    <span class="launch">开始自测 ${icon('ArrowRight',17)}</span></a>`;
}
function home() {
  return `<main>
    <section class="intro"><div class="wrap splash">
      <div class="intro-copy"><div class="eyebrow"><i></i> PINMOO AI <span>/</span> 免费自测</div>
      <h1>电商经营诊断中心</h1>
      <p>找出影响店铺增长的关键问题，明确下一步先做什么。</p>
      <div class="benefits">${['无需注册','答案仅在本机计算','免费查看结果'].map(x=>'<span>'+icon('CircleCheck',17)+x+'</span>').join('')}</div></div>
      <img src="${root}overview.webp" alt="" width="1200" height="675" fetchpriority="high"></div></section>
    <section class="wrap chooser"><div class="between"><h2>选择诊断工具</h2><a href="#method" class="method-link">${icon('CircleHelp',16)}如何选择？</a></div>
    <div class="tool-grid">${tools.map(card).join('')}</div></section>
    <section class="wrap support"><div class="support-inner"><span class="support-icon">${icon('UserRoundCheck',28)}</span><div><h3>想结合店铺数据深入分析？</h3><p>与品沐顾问沟通，梳理商品、渠道与团队的具体问题。</p></div>
    <button class="primary" type="button" data-contact data-event="wechat_open">联系经营顾问 ${icon('ArrowRight',16)}</button></div></section>
    <section class="wrap info" id="method"><h2>诊断方法</h2><div class="method-list">${tools.map(t=>`<details><summary>${t.title}${icon('ChevronDown',18)}</summary><p>适合${t.audience}。${t.method}</p><a href="${root+t.slug}/#guide" class="text-link">查看判断依据 ${icon('ArrowRight',15)}</a></details>`).join('')}</div></section>
    <section class="wrap info" id="faq"><h2>常见问题</h2><div>${[
      ['需要提供店铺账号或报表吗？','自测无需登录。金额可以留空，选择暂时没有数据。刷新或关闭页面后，答案和结果会清空。'],
      ['几个问题同时出现，先测哪一项？','先做经营健康度自测。如果已经发现退款或投放费用挤压净销售，直接进入对应专项。'],
      ['结果如何解读？','自测按已提供的信息筛选需要核实的风险。缺少数据时会列出补充方向。结果不代表行业排名或正式顾问结论。']
    ].map(([q,a])=>`<details><summary>${q}${icon('ChevronDown',18)}</summary><p>${a}</p></details>`).join('')}</div></section></main>`;
}
function form(t,i) {
  return `<main class="wrap work tone-${i}">
    <div class="crumb"><a href="${root}">${icon('ArrowLeft',16)}诊断中心</a><span>/</span>${t.title}</div>
    <div id="stage">
      <section class="sheet"><div class="sheet-head"><span class="symbol">${icon(t.icon,25)}</span><div><small>经营背景</small><h1>${t.title}</h1></div></div>
      <form id="profile" autocomplete="off">${Object.entries(profiles).map(([key,options])=>`<label>${profileLabels[key]}<select name="${key}" required><option value="">请选择${profileLabels[key]}</option>${options.map(v=>'<option>'+v+'</option>').join('')}</select></label>`).join('')}
      <button type="submit" class="primary">开始答题 ${icon('ArrowRight',18)}</button></form>
      <p class="privacy">${icon('LockKeyhole',15)}答案仅在本页计算，刷新后清空</p>
      <noscript>请启用 JavaScript 进行本机计算。</noscript></section>
    </div><section id="guide" class="guide"><h2>这项诊断怎么看</h2>
      <p>适合${t.audience}。常见情形是${t.scenario}</p>
      <p>${t.method}${t.interpretation}</p>
      <p><b>诊断维度</b>　${t.questions.map(q=>q.label).join('、')}</p>
      <p><b>常见误区</b>　${t.mistake}</p>
      <details><summary>${t.faq[0]}${icon('ChevronDown',18)}</summary><p>${t.faq[1]}</p></details>
      ${resources(t,site)}${consult(site)}</section></main>`;
}

export async function buildDiagnosis(output, publish=false) {
  await mkdir(output,{recursive:true});
  await cp(here+'src/diagnosis',output,{recursive:true});
  await cp(here+'src/components/copy-text.js',output+'copy-text.js');
  for(const item of [SITE.logo.slice(1),'assets/wechat-qr-mufeng.jpg','favicon.svg']) {
    await cp(here+'public/'+item,output+item);
  }
  for (const t of [null,...tools]) {
  const folder = output + (t ? t.slug+'/' : '');
  const name = t?.title || '电商经营诊断中心';
  await mkdir(folder,{recursive:true});
  const body = t ? form(t, tools.indexOf(t)) : home();
  for (const [,path] of body.matchAll(/href="https:\/\/pinmooconsulting.com(\/[^"]+)"/g)) {
    if (!routeMeta.some(r=>r.path===path)) throw Error('官网路径未收录 '+path);
  }
  await writeFile(folder+'index.html',`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">${publish ? '<link rel="canonical" href="'+site.origin+root+(t?t.slug+'/':'')+'">' : '<meta name="robots" content="noindex,nofollow">'}
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>${name} | 品沐咨询 PINMOO</title><meta name="description" content="${safe(t?.intro||'免费自测电商经营风险，了解优先改善的环节。')}">
<link rel="icon" href="${root}favicon.svg"><link rel="stylesheet" href="${root}style.css">
<script type="module" src="${root}app.js"></script></head>
<body data-slug="${t?.slug||'center'}" data-phone="${site.phone}" data-origin="${site.origin}">${header(t)}${body}
<footer class="wrap"><span>${SITE.company}</span><a href="${SITE.icpUrl}" target="_blank" rel="noreferrer">${SITE.icpNumber}</a><span>Pinmoo AI v${version} · 经营自测</span></footer>
<dialog id="contact" aria-labelledby="contact-title"><button class="close" aria-label="关闭" title="关闭" type="button">${icon('X')}</button><h2 id="contact-title">联系品沐顾问</h2>
<p>微信扫一扫或长按识别二维码</p><img src="${root}assets/wechat-qr-mufeng.jpg" alt="品沐咨询顾问微信二维码" width="222" height="284">
<p>微信与手机同号　${site.phone}</p><div class="contacts"><button type="button" data-copy="phone" class="primary">${icon('Copy',16)}复制微信号</button><a href="tel:${site.phone}" data-event="phone">${icon('Phone',16)}拨打电话</a></div>
<a class="text-link" href="${site.origin}/contact/" data-event="contact_open" target="_blank" rel="noreferrer">前往官网了解咨询方式 ${icon('ArrowUpRight',16)}</a><div role="status"></div></dialog><div id="notice" role="status"></div>
</body></html>`);
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const output = here + '.qa/diagnosis-preview/diagnosis/';
  await buildDiagnosis(output);
  console.log('本地预览页面',diagnosisUrls.length,output);
}
