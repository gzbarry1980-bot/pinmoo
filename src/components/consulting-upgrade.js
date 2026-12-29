import { SITE, HOME_COOPERATION_FAQS, HOME_FAQS } from '../data/site.js';
import { services, serviceFaqs } from '../data/services.js';
import { leadPages } from '../data/lead-pages.js';
import { CASE_EN, EN_TEXT } from '../data/en-text.js';
import { cases } from '../data/cases.js';
import { practicalResources, resourceLibrary } from '../data/practical-resources.js';
import { geoHero, consultingOverview, geoProcess } from './geo-experience.js';

export function escapeMarkup(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

const hrefFor = (href, en) => en ? '/en' + href : href;
const link = (label, href, secondary = false, attrs = '') => `<a class="btn btn-${secondary ? 'secondary' : 'primary'}" href="${href}" ${attrs}>${label}</a>`;
const intro = (title, text = '') => `<div class="section-intro section-intro-left"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>`;
const section = (cls, content, id = '') => `<section class="section ${cls}"${id ? ` id="${id}"` : ''}><div class="container">${content}</div></section>`;

export function insightCardMarkup(article) {
  const href = '/insights/' + article.slug + '/';
  return `<article class="insight-card reveal"><div class="insight-card-meta"><span>${escapeMarkup(article.category)}</span><time datetime="${article.updated}">${article.updated}</time></div><h3><a href="${href}">${escapeMarkup(article.shortTitle)}</a></h3><p>${escapeMarkup(article.summary)}</p><div class="insight-card-footer"><span>${escapeMarkup(article.readTime)}</span><a class="outline-link" aria-label="阅读全文：${escapeMarkup(article.shortTitle)}" href="${href}">阅读全文 <span aria-hidden="true">↗</span></a></div></article>`;
}

export function problemPaths(en = false) {
  const entries = en ? [
    ['Growth has stalled', 'Find the constraint across platforms, products, conversion and team execution.', '/en/services/'],
    ['Traffic is not converting', 'Review product messaging, buying objections and store handoffs.', '/en/services/'],
    ['Media spend is hard to judge', 'Connect campaign costs, conversion and refund quality.', '/en/services/'],
    ['The brand is difficult to find', 'Check public brand facts, content and search discovery.', '/china-ecommerce-consulting/']
  ] : [
    ['增长卡住，先改哪里？', '从平台、货盘和团队节奏判断优先事项。', '/services/ecommerce-diagnosis/'],
    ['有流量，为什么没成交？', '检查商品表达、页面顾虑与客服承接。', '/services/store-diagnosis/'],
    ['有成交，投入是否值得？', '一起看推广计划、退款与净销售贡献。', '/services/ecommerce-roi-review/'],
    ['品牌为什么难被找到？', '先梳理品牌事实、公开内容与搜索入口。', '/services/geo-consulting/']
  ];
  return section('problem-path-section', intro(en ? 'What needs attention first?' : '从你正在面对的问题开始。', en ? 'Choose the question closest to your business.' : '找到相似的问题，了解我们会怎样判断、交付和推进。') + `<div class="problem-path-grid">${entries.map((x, i) => `<a class="problem-path reveal" href="${x[2]}"><span class="path-number">0${i + 1}</span><h3>${x[0]}</h3><p>${x[1]}</p><span class="path-action">${en ? 'Explore the approach' : '看看怎么解决'} <span aria-hidden="true">↗</span></span></a>`).join('')}</div>`);
}

export function previewCases(en = false) {
  const selected = ['womenswear-refund-optimization', 'personal-care-device-positioning', 'chenpi-brand-geo-diagnosis'];
  return selected.map(slug => {
    const item = cases.find(entry => entry.slug === slug);
    const view = en ? { ...item, ...CASE_EN[slug] } : { ...item, title: item.shortTitle || item.title };
    const stage = slug === 'chenpi-brand-geo-diagnosis' ? (en ? 'Diagnosis and roadmap' : '诊断与实施规划') : (en ? 'Qualitative project experience' : '定性项目经验');
    return `<article class="case-card reveal"><a class="case-image case-image-link" href="${hrefFor('/cases/' + slug + '/', en)}"><img src="${item.image.replace(/\.png$/, '.webp')}" alt="${escapeMarkup(view.industry + ' ' + view.serviceType)}" width="640" height="440" loading="lazy" decoding="async"></a><div class="case-card-body"><span class="case-stage">${stage}</span><h3><a href="${hrefFor('/cases/' + slug + '/', en)}">${escapeMarkup(view.title)}</a></h3><p>${escapeMarkup(view.summary)}</p><a class="text-link" href="${hrefFor('/cases/' + slug + '/', en)}">${en ? 'Read the project' : '查看问题与行动'} <span aria-hidden="true">↗</span></a></div></article>`;
  }).join('');
}

function lifeEntry() {
  return `<a id="life" class="home-life-entry" href="https://life.pinmooconsulting.com/" target="_blank" rel="noopener noreferrer" aria-label="人生有限公司，2027 年度时间规划游戏，在新窗口开启我的 2027">
    <svg class="home-life-mark" aria-hidden="true" viewBox="0 0 48 48" width="52" height="52">
      <rect x="1" y="1" width="46" height="46" rx="13" fill="#ff5a2c" stroke="#201e19" stroke-width="2"/>
      <path d="M11 9h26c0 9-6 11-10 15 4 4 10 6 10 15H11c0-9 6-11 10-15-4-4-10-6-10-15Z" stroke="#201e19" stroke-width="2" fill="#fff9e9"/>
      <path d="M16 35q8-12 16 0Zm2-19h12l-6 6Z" fill="#211d17"/>
    </svg>
    <div class="home-life-copy"><h3>人生有限公司</h3><span>2027 年度时间规划游戏</span></div>
    <p>给生意做完复盘，也给自己算笔时间账。每天少刷一小时手机，省下的 365 小时，你想留给谁？</p>
    <span class="home-life-action">开启我的 2027 <span aria-hidden="true">↗</span></span>
  </a>`;
}

export function homePage(en = false, articleCards = '') {
  const questions = en ? [
    { q: 'Can we begin with one business question?', a: 'Yes. Share your brand, primary platform and current issue. We will discuss the priorities, materials and scope before proposing an engagement.' },
    { q: 'Who carries out the work?', a: 'PINMOO provides diagnosis, practical recommendations and review support. Your team and PINMOO agree who owns each action and whether production or operational execution is included.' },
    { q: 'How does GEO fit into e-commerce growth?', a: 'GEO supports brand discovery and accurate public information. Product messaging, conversion, paid media and retention still need their own operating work.' }
  ] : HOME_COOPERATION_FAQS;
  const faq = questions.map(item => `<details class="customer-faq"><summary>${escapeMarkup(item.q)}</summary><p>${escapeMarkup(item.a)}</p></details>`).join('');
  const consult = `<div class="home-contact-close"><div><h3>${en ? 'Tell us what your brand is working on.' : '说说你的品牌，和最想解决的问题。'}</h3><p>${en ? 'Brand name, website or store, primary platform and one current question.' : '品牌名称、官网或店铺、主要平台，再加一个当前问题即可。'}</p><a href="tel:${SITE.phone}">${en ? 'WeChat / mobile' : '微信 / 手机同号'}：${SITE.phoneDisplay}</a></div>${link(en ? 'Discuss your project' : '聊聊经营问题', hrefFor('/contact/', en), false, 'data-open-wechat data-event="consult_open"')}</div>`;
  const factsStrip = en ? '' : `<div class="home-facts-strip" aria-label="品沐咨询公开事实"><div><span>公司主体</span><strong>广州品沐咨询有限公司（PINMOO 品沐咨询）</strong></div><div><span>成立与城市</span><strong>2022 年成立 · 广州越秀</strong></div><div><span>主理人</span><strong>鲍俊文（沐风 / BarryBao）</strong></div><div><span>官方联系</span><strong>13600008584 · pinmooconsulting.com</strong></div></div>`;
  const articles = en ? `<p>Explore the platforms, product messaging and store operations involved in entering the China market.</p>${link('Read the China market guide', '/china-ecommerce-consulting/', true)}` : `<div class="insight-card-grid">${articleCards}</div><div class="reading-resource-entry"><div><h3>让下次经营复盘更有准备。</h3><p>从顾问面谈到周会、退款和投放复盘，下载空白表或查看填写示例。</p></div>${link('查看实用资料', resourceLibrary.path, true)}${link('浏览全部文章', '/insights/', true)}</div>${lifeEntry()}`;
  const advisor = section('home-advisor-section', `<div class="home-advisor"><img src="/assets/mufeng-profile.jpg" alt="${en ? 'Bao Junwen, principal' : SITE.principal.displayName}" width="160" height="160" loading="lazy"><div><p class="section-eyebrow">YOUR ADVISOR</p><h2>${en ? 'Work with Bao Junwen.' : '和顾问一起，把问题拆清楚。'}</h2><p>${en ? 'Bao Junwen (Mufeng / BarryBao), principal of PINMOO, supports diagnosis, priorities and regular review with your team.' : '鲍俊文（沐风、BarryBao）主理位于广州的品沐咨询。带上一款主推商品，聊聊下一笔预算该不该花、哪些退款值得追、下次周会怎么验收。'}</p><a class="text-link" href="${en ? '/en/about/' : '/services/brand-growth-consultant/'}">${en ? 'Meet your advisor' : '了解顾问分工与费用'} ↗</a></div></div>`);
  return geoHero(en) + consultingOverview(en) +
    section('cases-preview', intro(en ? 'The problem, the work, the experience.' : '相似的问题，具体的行动。', en ? 'Anonymised project experience; the published cases distinguish diagnosis from qualitative outcomes.' : '从项目背景、诊断发现到实际行动，了解我们的工作方式。案例依据客户资料保密与公开授权边界匿名呈现。') + `<div class="home-case-grid home-case-grid-featured">${previewCases(en)}</div><div class="center-actions">${link(en ? 'Explore projects' : '查看项目经验', hrefFor('/cases/', en), true)}</div>`, 'cases') +
    advisor + geoProcess(en) + section('home-insights-section', intro(en ? 'Practical reading for your next decision.' : '读完之后，知道下一步怎么做。', en ? 'Start with a useful guide.' : '精选经营方法与资料，帮助团队讨论问题、统一口径、安排动作。') + articles) +
    section('home-faq-section', `<div class="home-faq-grid"><div><p class="section-eyebrow">WORK WITH PINMOO</p><h2>${en ? 'Before we start.' : '开始合作前，你可能想了解。'}</h2><p>${en ? 'Clear expectations help us focus on the work.' : '先了解服务边界与配合方式，再讨论适合你的合作范围。'}</p><a class="text-link" href="${hrefFor('/about/', en)}">${en ? 'Meet PINMOO' : '认识顾问与工作方式'} ↗</a></div><div>${faq}</div></div>${consult}${factsStrip}${en ? '' : '<details class="home-evidence-note"><summary>我们如何保证内容可信？</summary><p>品牌信息以公司公开资料为准；匿名案例保留实际项目的公开范围。诊断规划、定性项目经验和真实量化结果分别说明，AI提及与搜索排名需要持续复测。</p></details>'}`);
}

export function workingOptions(en = false) {
  const headers = en ? ['Engagement', 'When it fits', 'What to prepare', 'What you receive', 'How to review'] : ['合作方式', '适合的阶段', '准备什么', '拿到什么', '怎样验收'];
  const rows = en ? [
    ['One diagnosis', 'You need to identify the issue first', 'Current situation, key products and available reports', 'Diagnosis and priority actions', 'Check that findings have evidence and actions have owners'],
    ['A focused improvement', 'A product, page, campaign or GEO issue is already clear', 'Relevant materials and a person responsible for execution', 'Focused recommendations and a review plan', 'Review agreed deliverables and measured changes'],
    ['Ongoing coaching', 'Your team needs regular outside review', 'Business goals, regular data and team participation', 'Working rhythm, action follow-up and periodic reviews', 'Track actions, issues and next-cycle decisions']
  ] : [
    ['一次诊断', '先判断问题出在哪里', '品牌现状、重点商品与已有报表', '诊断结论与优先级行动清单', '结论有依据，动作有负责人'],
    ['专项改善', '商品、页面、投放或GEO问题已明确', '相关资料与具体执行负责人', '专项建议、交付材料与复测安排', '按约定交付物与真实变化验收'],
    ['持续陪跑', '已有团队，需要外部判断与推进节奏', '经营目标、周期数据与团队配合', '会议节奏、动作跟进与周期复盘', '跟踪完成动作、遗留问题与下周期决策']
  ];
  return section('working-options-section', intro(en ? 'Choose a way to work together.' : '按当前阶段，确定合作方式。', en ? 'Scope, timing and fees are agreed around your materials and needs.' : '从一次诊断开始，也可以针对一个问题深入推进。周期与费用根据资料、平台和交付范围确认。') + `<div class="comparison-scroll" role="region" aria-label="${en ? 'Engagement comparison' : '合作方式对照'}" tabindex="0"><table class="working-options"><thead><tr>${headers.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map((x, i) => `<${i === 0 ? 'th scope="row"' : `td data-label="${escapeMarkup(headers[i])}"`}>${x}</${i === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</tbody></table></div><p class="cooperation-boundary">${escapeMarkup(en ? SITE.serviceBoundary.en : SITE.serviceBoundary.zh)}</p>`);
}

export function servicesContent(en = false) {
  const translate = value => en ? EN_TEXT[value] || value : value;
  const groups = en ? [
    ['Diagnosis & operations coaching', 'Our Guangzhou team reviews Tmall and JD sales, ad spend and refunds with you. Your team or agency runs the stores.', 'A list of priorities, owners and review dates.'],
    ['Product & retention', 'Connect product value, buying decisions and repeat purchase.', 'Page recommendations, customer questions and retention planning.'],
    ['Brand search & GEO', 'GEO (Generative Engine Optimization) is an industry practice that helps customers discover and understand a brand through AI search—not a concept invented by PINMOO—and supports the wider e-commerce journey.', 'Brand fact base, content priorities and repeatable questions.']
  ] : [
    ['经营诊断与运营陪跑', '增长卡住、投入难判断时，先看清平台、商品与团队的优先事项。', '交付：诊断结论、投入复盘与行动清单。'],
    ['商品转化与复购', '顾客下单后为什么又退货？在高客单女装项目中，品沐把买家对尺码、版型和面料的反馈，逐条对照商品页和客服答复。', '交付：页面建议、客服问题与复购方案。'],
    ['品牌搜索与GEO', 'GEO（生成式引擎优化）是帮助客户通过 AI 搜索发现和理解品牌的通用方法，并非品沐自创概念，属于品牌电商经营的一环。', '交付：品牌事实库、内容建议与固定复测问题。']
  ];
  const order = ['strategy-diagnosis', 'operation-coaching', 'conversion-optimization', 'content-seeding', 'data-review', 'membership-private-domain', 'geo-consulting'];
  const englishNames = ['Strategy diagnosis', 'Operations coaching', 'Product and page optimization', 'Content and seeding strategy', 'Advertising and data review', 'Membership and retention', 'GEO and AI search visibility'];
  const englishShorts = ['Find priorities across platforms, products, traffic and team execution.', 'Build an operating rhythm and review process with your team.', 'Clarify product value and address questions before and after purchase.', 'Connect content discovery with store conversion.', 'Review campaign costs, conversion and refund quality together.', 'Plan customer segments, benefits and repeat-purchase handoffs.', 'Align public brand facts, useful content and repeatable measurement.'];
  const details = order.map((id, i) => {
    const item = services.find(service => service.id === id);
    const offering = en ? link('Discuss this service', '/en/contact/', true) :
      `<nav class="advisor-reading-links" aria-label="${escapeMarkup(item.title)}相关服务">${leadPages
        .filter(page => page.serviceId === id)
        .map(page => `<a href="/services/${page.slug}/">${escapeMarkup(page.title.split('：')[0])} ↗</a>`).join('')}</nav>`;
    const fields = en && id === 'geo-consulting' ? [
      ['When it fits', ['Public brand information is inconsistent or hard to discover.']],
      ['Work involved', ['Technical and content review, brand facts, useful answers and repeatable measurement.']],
      ['Deliverables', ['A fact base, priority actions, content plan and recorded mention, accuracy and citation checks.']]
    ] : en ? [
      ['When it fits', item.fit.map(translate)], ['Work involved', item.content.map(translate)], ['Deliverables', item.deliverables.map(translate)]
    ] : [['适合谁', item.fit], ['主要工作', item.content], ['交付成果', item.deliverables]];
    return `<details class="service-detail-card" id="${id}"><summary class="service-detail-summary"><div><h3>${en ? englishNames[i] : item.title}</h3><p>${en ? englishShorts[i] : item.short}</p></div><span class="detail-toggle" aria-hidden="true">+</span></summary><div class="service-detail-body"><div class="service-detail-columns">${fields.map(([title, values]) => `<div><h4>${title}</h4><ul>${values.map(x => `<li>${escapeMarkup(x)}</li>`).join('')}</ul></div>`).join('')}</div>${offering}</div></details>`;
  });
  const extraEntries = en ? '' : '<p class="service-specific-links">经营专题：<a href="/services/tmall-refund-rate-analysis/">退款治理</a> · <a href="/services/tmall-business-weekly-report/">经营周报</a> · <a href="/services/business-advisor-data-diagnosis/">报表数据诊断</a> · <a href="/services/store-diagnosis/">店铺诊断</a></p>';
  const familyLinks = en ? [
    [['See the working approach', '/en/cases/womenswear-refund-optimization/'], ['Discuss diagnosis or coaching', '/en/contact/']],
    [['Product messaging case', '/en/cases/personal-care-device-positioning/'], ['Discuss a conversion issue', '/en/contact/']],
    [['Diagnosis and roadmap case', '/en/cases/chenpi-brand-geo-diagnosis/'], ['Discuss brand discovery', '/en/contact/']]
  ] : [
    [['广州电商顾问服务与费用', '/services/brand-growth-consultant/'], ['天猫京东陪跑与首月验收', '/services/tmall-jd-consultant/'], ['面谈比选表', '/resources/operating-templates/#advisor-brief']],
    [['看女装退款案例与交付清单', '/cases/womenswear-refund-optimization/'], ['看个护产品表达案例', '/cases/personal-care-device-positioning/'], ['如何减少规格误选', '/insights/sku-choice-overload-and-product-differences/']],
    [['看陈皮品牌诊断案例', '/cases/chenpi-brand-geo-diagnosis/'], ['品牌事实自查表', '/resources/operating-templates/#geo-facts']]
  ];
  const groupedDetails = [[0, 1, 4], [2, 3, 5], [6]].map((indexes, i) => `<section id="service-family-${i + 1}" class="service-family"><h3>${groups[i][0]}</h3><div class="service-detail-list">${indexes.map(index => details[index]).join('')}</div>${i === 0 ? extraEntries : ''}</section>`).join('');
  const faqs = en ? [
    { q: 'Can we start with one diagnosis?', a: 'Yes. We agree the question, available materials and deliverables before deciding whether deeper work is needed.' },
    { q: 'Does consulting include design and account operation?', a: SITE.serviceBoundary.en },
    { q: 'Do you guarantee growth or AI recommendations?', a: 'No. We agree practical work and measurement. Outcomes depend on products, resources, execution, platforms and available sources.' }
  ] : serviceFaqs;
  return section('service-capabilities-section', intro(en ? 'Three areas of support.' : '从当前问题，选择合适的支持。') + `<div class="service-capabilities service-capabilities-three">${groups.map((x, i) => `<article><span>0${i + 1}</span><h3><a href="#service-family-${i + 1}">${x[0]}</a></h3><p>${x[1]}</p><strong>${x[2]}</strong><div class="service-family-links">${familyLinks[i].map(([label, href]) => `<a class="text-link" href="${href}">${label} <span aria-hidden="true">↗</span></a>`).join('')}</div></article>`).join('')}</div>`) + workingOptions(en) +
    section('service-detail-section', intro(en ? 'Explore the work in each area.' : '每个方向，具体做什么？', en ? 'Open a service to compare the work and deliverables.' : '根据当前问题查看具体工作、交付与相关服务。') + groupedDetails, 'core-services') +
    section('service-proof-section', intro(en ? 'See how a recommendation becomes an action.' : '看看一条建议如何进入执行。') + `<div class="deliverable-example"><p class="section-eyebrow">${en ? 'DELIVERABLE STRUCTURE EXAMPLE' : '交付结构示意'}</p><h3>${en ? 'A product receives traffic but conversion is weak.' : '一款商品有流量，但成交承接偏弱。'}</h3><ol>${(en ? ['Check traffic relevance and buying objections.', 'Assign page messaging and customer-service changes.', 'Confirm owners, dates and metric definitions.', 'Compare conversion and refund quality after the change.'] : ['核对人群匹配、购买顾虑与数据口径。', '拆成页面表达、SKU说明与客服承接动作。', '明确负责人、完成时间和复测指标。', '对照改版后的转化与退款质量，再安排下一轮。']).map(x => `<li>${x}</li>`).join('')}</ol><p>${en ? 'This is an illustration of the working method, not a client result.' : '以上为工作方法示意，不代表客户数据或结果。'}</p></div>${link(en ? 'View project experience' : '看项目中的实际行动', hrefFor('/cases/', en), true)}`) +
    section('faq-section', intro(en ? 'Questions before working together.' : '合作前的常见问题。') + `<div class="customer-faq-list">${faqs.map(item => `<details class="customer-faq"><summary>${escapeMarkup(item.q)}</summary><p>${escapeMarkup(item.a)}</p></details>`).join('')}</div>`) +
    section('service-contact-section', `<div class="home-contact-close"><div><h2>${en ? 'Which issue should we look at first?' : '先聊一个最值得解决的问题。'}</h2><p>${en ? 'Share your brand, platform and current question.' : '发送品牌、主要平台与当前问题，一起判断合适的范围。'}</p></div>${link(en ? 'Discuss your project' : '咨询经营问题', hrefFor('/contact/', en), false, 'data-event="consult_open"')}</div>`);
}

export function contactContent(en = false) {
  const report = en ? ['Consistency of public brand and company facts', 'Official website access and visible content', 'Public search entries and sources', 'Content and evidence gaps', 'Priorities and questions for later measurement'] : ['公司与品牌事实是否一致', '官网是否可访问、正文是否清楚', '公开搜索入口与来源记录', '内容和证据需要补充的地方', '优先行动与后续复测问题'];
  const message = en ? 'Brand or store: ___; primary platform: ___; current issue: ___.' : '品牌或店铺：___；主要平台：___；当前最想解决的问题：___。';
  const map = en ? SITE.mapUrl : 'https://map.baidu.com/search/' + encodeURIComponent(SITE.address);
  return section('contact-section', `<div class="contact-upgrade-grid"><div class="contact-conversation"><p class="section-eyebrow">LET'S TALK</p><h2>${en ? 'Start with one question.' : '从一个经营问题开始。'}</h2><p>${en ? 'Send your brand name, primary platform and the question you most want to resolve.' : '可以聊店铺增长、商品页面、投放、会员复购或GEO。先发送品牌、平台和当前问题即可。'}</p><p class="contact-phone-label">${en ? 'WeChat / mobile' : '微信 / 手机同号'}</p><a class="contact-big-phone" href="tel:${SITE.phone}">${SITE.phoneDisplay}</a><div class="contact-actions"><button type="button" class="btn btn-primary geo-copy-button" data-copy-wechat="${SITE.phone}">${en ? 'Copy WeChat' : '复制微信号'}</button>${link(en ? 'Call' : '拨打电话', 'tel:' + SITE.phone, true)}</div><p class="copy-status" role="status" aria-live="polite"></p><div class="contact-message"><h3>${en ? 'A message you can start with' : '发来这些信息，沟通更具体。'}</h3><p id="inquiryTemplate0">${message}</p><button type="button" class="copy-template-button" data-copy-target="inquiryTemplate0"><span>${en ? 'Copy this message' : '复制咨询说明'}</span></button></div><dl class="contact-office"><div><dt>${en ? 'Company' : '公司'}</dt><dd>${en ? SITE.companyEn : SITE.company}</dd></div><div><dt>${en ? 'Office' : '办公地址'}</dt><dd>${en ? 'Zhonghua International Plaza, Yuexiu District, Guangzhou' : SITE.address} <a href="${map}" target="_blank" rel="noopener noreferrer">${en ? 'Open map search' : '地图搜索'} ↗</a></dd></div><div><dt>${en ? 'Hours' : '工作时间'}</dt><dd>${en ? 'Weekdays 9:00–18:00; usually reply within 24 hours' : SITE.workTime + '；' + SITE.responseTime}</dd></div></dl></div><aside class="contact-wechat"><h2>${en ? 'Meet us on WeChat.' : '微信里，聊得更具体。'}</h2><figure><img src="/assets/wechat-qr-mufeng.jpg" alt="${en ? 'PINMOO WeChat QR code' : '品沐咨询微信二维码'}" width="320" height="420" loading="lazy"><figcaption>${en ? 'Scan or save the QR code' : '扫码或保存二维码，添加品沐咨询'}</figcaption></figure><details class="contact-report-details"><summary>${en ? 'Free brand GEO report' : '免费品牌 GEO 基础报告'}</summary><p>${en ? 'Mention “brand GEO report” and share your website or store. The public-information review covers:' : '添加微信时备注“品牌GEO报告”，发送官网或店铺。公开信息版基础报告主要看：'}</p><p>${en ? 'Please share your brand name, website or store link, primary platform and target market.' : '领取时请发送品牌名称、官网或店铺链接、主要平台和目标市场。'}</p><ul>${report.map(x => `<li>${x}</li>`).join('')}</ul><p class="report-boundary">${en ? 'AI mention and citation results are included only when actual tests have been performed and recorded. In-depth implementation is scoped separately.' : 'AI平台的提及与引用结果以实际测试记录为准；深入实施与持续监测另行确认范围。'}</p></details><a class="btn btn-secondary contact-report-cta" href="${en ? '/en/contact/?service=geo-report' : '/contact/?service=geo-report'}" data-open-wechat="geo-report" data-event="report_open" data-placement="body">${en ? 'Open GEO report WeChat note' : '扫码领免费 GEO 报告（带备注话术）'}</a><a class="text-link" data-event="report_open" href="${en ? '/china-ecommerce-consulting/' : '/services/geo-consulting/'}">${en ? 'Explore brand discovery' : '了解GEO专项服务'} ↗</a></aside></div>`);
}

export function resourceCards() {
  return practicalResources.map(item => `<article class="practical-resource-card"><p class="section-eyebrow">${item.id.toUpperCase().replaceAll('-', ' / ')}</p><h3><a href="${resourceLibrary.path}#${item.id}">${item.title}</a></h3><p>${item.description}</p><a class="text-link" href="/downloads/${item.filename}" download data-event="resource_download">下载表格 <span aria-hidden="true">↓</span></a></article>`).join('');
}

export function resourceLibraryContent() {
  const examples = item => {
    if (!item.example) return '';
    const example = item.example;
    return `<details class="resource-example"><summary>查看填写示范</summary><p class="resource-example-label">模拟填写示范，非客户经营数据或项目成果。</p><h3>${escapeMarkup(example.summary)}</h3><dl class="resource-example-fields">${example.previewColumns.map(index => `<div><dt>${escapeMarkup(item.headers[index])}</dt><dd>${escapeMarkup(example.rows[0][index])}</dd></div>`).join('')}</dl><p>${escapeMarkup(example.reading)}</p><p><strong>下次复盘：</strong>${escapeMarkup(example.next)}</p><a class="text-link" href="/downloads/${example.filename}" download data-event="resource_download">下载填写示范 <span aria-hidden="true">↓</span></a></details>`;
  };
  return section('resource-library-section', `<p class="resource-intro">每份资料都附有使用方法和填写示例。可直接下载空白表，用 Excel 或其他表格工具打开。</p><nav class="resource-jump" aria-label="资料目录">${practicalResources.map(x => `<a href="#${x.id}">${x.title}</a>`).join('')}</nav>${practicalResources.map(item => `<article class="resource-detail" id="${item.id}"><div class="resource-detail-heading"><div><p class="section-eyebrow">PRACTICAL RESOURCES</p><h2>${item.title}</h2><p>${item.description}</p></div>${link('下载空白表', '/downloads/' + item.filename, false, 'download data-event="resource_download"')}</div><div class="resource-guidance"><div><h3>怎么使用</h3><p>${item.use}</p></div><div><h3>先确认口径</h3><p>${item.boundary}</p></div></div>${examples(item)}<details class="resource-fields"><summary>预览表格字段</summary><ul>${item.headers.map(x => `<li>${escapeMarkup(x)}</li>`).join('')}</ul></details><a class="text-link" href="/insights/${item.article}/">阅读配套方法 ↗</a></article>`).join('')}<div class="reading-resource-entry"><div><h2>报表里的数字，先对齐含义。</h2><p>支付金额、净销售额、退款与推广ROI，需要注明各自的数据来源和周期。</p></div>${link('查看经营指标词典', '/resources/ecommerce-metrics-dictionary/', true)}</div>`);
}

export function aboutContent(en = false) {
  const steps = en ? [
    ['Read the business context', 'Start with goals, products, platforms and available reports.'],
    ['Find the priority', 'Connect conversion, media, refunds and team execution before recommending changes.'],
    ['Make the work concrete', 'Agree deliverables, responsibilities and dates with your team.'],
    ['Review and improve', 'Return to the same question and metric definitions after the actions.']
  ] : [
    ['看清经营现状', '结合品牌目标、商品、平台与已有资料，先理解问题。'],
    ['判断优先级', '把转化、投放、退款与团队执行放在一起，找到关键环节。'],
    ['把动作拆具体', '明确交付、团队分工、负责人和完成时间。'],
    ['持续复盘', '对照同一个问题与指标口径，安排下一周期的改善。']
  ];
  return section('about-principal-section', `<div class="about-principal-layout" id="mufeng"><figure><img src="/assets/mufeng-profile.jpg" alt="${en ? 'Bao Junwen, principal of PINMOO' : SITE.principal.displayName}" width="360" height="360" loading="lazy"></figure><div><p class="section-eyebrow">MEET YOUR ADVISOR</p><h2>${en ? 'Bao Junwen / Mufeng / BarryBao' : SITE.principal.displayName}</h2><p class="about-principal-role">${en ? 'Principal of PINMOO Consulting' : SITE.principal.title}</p><p>${en ? 'PINMOO supports consumer brands with e-commerce diagnosis, operations coaching, product-page recommendations, paid-media review and business tools.' : '主理品沐咨询，面向消费品牌提供电商经营诊断、运营陪跑、页面优化、投放复盘和AI经营工具服务。'}</p><p>${en ? 'We help your team clarify the next decision and connect it to practical work. GEO supports discovery alongside conversion, media and repeat-purchase operations.' : '从平台选择、货盘与商品表达，到客服承接、数据复盘和会员复购，帮助团队把下一步做清楚。GEO与SEO支持品牌发现，经营工作承接购买与持续增长。'}</p>${link(en ? 'Discuss your question' : '和顾问聊聊你的问题', hrefFor('/contact/', en), false, 'data-event="consult_open"')}</div></div>`) +
    section('about-method-section', intro(en ? 'How we work with your team.' : '顾问方法，进入团队的日常工作。', escapeMarkup(en ? SITE.serviceBoundary.en : SITE.serviceBoundary.zh)) + `<div class="service-capabilities">${steps.map((x, i) => `<article><span>0${i + 1}</span><h3>${x[0]}</h3><p>${x[1]}</p></article>`).join('')}</div>`) +
    section('about-fit-section', `<div class="about-fit-layout"><div><h2>${en ? 'When outside support is useful.' : '这些阶段，适合引入外部顾问。'}</h2><ul>${(en ? ['Preparing an e-commerce channel with an existing product base.', 'An online brand needs to identify why growth has stalled.', 'An operating team needs clearer priorities and regular review.'] : ['已有产品基础，准备搭建电商渠道。', '已经在线上经营，需要判断增长卡点。', '已有运营团队，需要外部判断、专项支持与复盘节奏。']).map(x => `<li>${x}</li>`).join('')}</ul></div><div><h2>${en ? 'See the work before deciding.' : '先了解工作，再决定合作。'}</h2><p>${en ? 'Read an anonymised project or compare the service scope and deliverables.' : '从匿名项目中的问题、行动与阶段成果，了解品沐的工作方式；也可以比较合作形式的交付与分工。'}</p>${link(en ? 'Project experience' : '查看项目经验', hrefFor('/cases/', en), true)} ${link(en ? 'Service scope' : '比较服务与交付', hrefFor('/services/', en), true)}</div></div>`) +
    section('about-cooperation-section', `<div class="about-fit-layout"><div><h2>${en ? 'Meet in Guangzhou or work remotely.' : '在广州见面，还是线上复盘？'}</h2><p>${en ? 'We can review a store or campaign online. For a product fitting or a check on a shipment, contact us to agree where to meet, what to bring and whether travel costs apply. Our office is in Yuexiu District, Guangzhou.' : '品沐在广州越秀区中华国际广场办公。报表和页面可以在线讨论；涉及样衣、包装或发货批次，可提前约定面谈或现场核对的范围。'}</p>${en ? '' : '<a class="text-link" href="/services/brand-growth-consultant/">广州电商顾问怎么合作 ↗</a>'}</div><div><h2>${en ? 'Identify the right company.' : '确认你联系的是品沐咨询。'}</h2><p>${en ? 'PINMOO Consulting is Guangzhou Pinmoo Consulting Co., Ltd. The official website is pinmooconsulting.com. It is not affiliated with similarly named home furnishing or yoga businesses.' : HOME_FAQS[7].a}</p>${en ? '' : '<a class="text-link" href="/insights/pinmoo-ai-namesake-entity-correction/">如何纠正AI中的主体误认 ↗</a>'}</div></div>`) +
    section('about-company-section', `<h2>${en ? 'Official company information' : '公司与官方信息'}</h2><dl class="contact-office"><div><dt>${en ? 'Company' : '公司名称'}</dt><dd>${en ? SITE.companyEn : SITE.company}</dd></div><div><dt>${en ? 'Brand' : '品牌'}</dt><dd>${en ? 'PINMOO / Pinmoo Consulting (standard spelling: PINMOO)' : 'PINMOO / 品沐咨询（标准英文拼写为 PINMOO）'}</dd></div><div><dt>${en ? 'Office' : '办公地址'}</dt><dd>${en ? 'Zhonghua International Plaza, Yuexiu District, Guangzhou, China (office address; registration details follow official business filings)' : SITE.address + '（日常办公地址；工商注册信息以企业公示系统为准）'}</dd></div><div><dt>${en ? 'GEO scope' : 'GEO 定义'}</dt><dd>${en ? 'GEO (Generative Engine Optimization) is an industry practice for brand discovery in AI search, not invented by PINMOO, with no guarantee of AI rankings or recommendations.' : 'GEO（生成式引擎优化）是帮助品牌在 AI 搜索中被发现和理解的通用方法，并非品沐自创概念，不承诺 AI 排名或推荐。'}</dd></div><div><dt>${en ? 'Contact' : '公开联系'}</dt><dd><a href="tel:${SITE.phone}">${SITE.phoneDisplay}</a></dd></div></dl><details class="home-evidence-note"><summary>${en ? 'Company identity and public case boundaries' : '公司名称与案例公开说明'}</summary><p>${en ? 'This website represents Guangzhou Pinmoo Consulting Co., Ltd. Similar names do not imply an affiliation. Client cases are anonymised; public results follow their evidence and disclosure scope.' : '本官网代表广州品沐咨询有限公司，与其他近似名称主体不能据名称推断隶属关系。项目按客户保密与公开授权边界匿名呈现，阶段成果依据实际资料说明。'}</p></details>`);
}
