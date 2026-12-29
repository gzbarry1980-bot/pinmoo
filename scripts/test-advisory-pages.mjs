import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { SITE } from '../src/data/site.js';
import { leadPages } from '../src/data/lead-pages.js';
import { resourceLibrary, resourceForId } from '../src/data/practical-resources.js';
import { routeMeta } from '../src/data/seo.js';
import { getInsightBySlug } from '../src/data/insights.js';

const files = path => readFile(new URL('../dist' + path, import.meta.url), 'utf8');
const pages = leadPages.filter(p => p.guide);
const origin = SITE.primaryDomain;
const url = p => '/services/' + p.slug + '/';
const readPage = async path => {
  const html = await files(path + 'index.html');
  const graph = JSON.parse(html.match(/data-seo-jsonld>(.*?)<\/script>/s)[1])['@graph'];
  return { html, graph, body: html.slice(html.indexOf('<body')) };
};

test('local advisor is reachable from entry pages and every advertised service is linked', async () => {
  assert.deepEqual(pages.map(p => p.slug).sort(), ['brand-growth-consultant', 'tmall-jd-consultant', 'tmall-refund-rate-analysis']);
  for (const path of ['/', '/about/', '/services/', '/insights/', '/insights/topic/decision/']) {
    const { body } = await readPage(path);
    assert.ok(body.split('<template')[0].includes('href="/services/brand-growth-consultant/"'), path);
  }
  const services = await readPage('/services/');
  const items = services.graph.find(item => item['@type'] === 'ItemList').itemListElement;
  assert.equal(items.length, leadPages.length);
  for (const { url } of items) assert.ok(services.body.includes('href="' + new URL(url).pathname + '"'), url);
  assert.ok((await readPage('/about/')).body.includes('id="mufeng"'));
});

test('the visible product services link to the same womenswear case as the refund guide', async () => {
  const path = '/cases/womenswear-refund-optimization/';
  const { body } = await readPage('/services/');
  const card = body.split('</article>').find(block => block.includes('href="#service-family-2"'));
  assert.ok(card?.includes('href="' + path + '">') && card.includes('女装退款'), 'missing visible case link');
  assert.ok((await readPage('/services/tmall-refund-rate-analysis/')).body.includes('href="' + path + '"'));
  assert.ok((await readPage(path)).body.includes('高客单女装'));
});

test('advisory scope, public answers and identity files agree with visible HTML', async () => {
  const sitemap = await files('/sitemap.xml');
  for (const page of pages) {
    const path = url(page);
    const { body, graph } = await readPage(path);
    assert.ok(body.includes('<h1>' + page.title + '</h1>'));
    const service = graph.find(x => x['@type'] === 'Service');
    const website = graph.find(x => x['@type'] === 'WebPage');
    assert.equal(service.url, origin + path);
    assert.equal(service.name, page.title);
    assert.equal(service.provider['@id'], origin + '/#organization');
    assert.ok(service.areaServed.includes(SITE.addressLocality));
    assert.equal(website.mainEntity['@id'], service['@id']);
    assert.equal(website.abstract, page.directAnswer);
    assert.deepEqual(website.relatedLink, page.guide.reading.map(([, href]) => origin + href));
    for (const [label, href] of page.guide.reading) {
      assert.ok(routeMeta.some(route => route.path === href), href);
      assert.ok(body.includes('href="' + href + '">' + label), label);
    }
    assert.equal(website.dateModified, page.updated);
    assert.deepEqual(service.serviceOutput.map(item => item.name), page.deliverables);
    for (const text of [...page.deliverables, SITE.address, SITE.phoneDisplay, SITE.company, SITE.principal.name, page.directAnswer]) {
      assert.ok(body.includes(text), path + ': ' + text);
    }
    const faq = graph.find(x => x['@type'] === 'FAQPage');
    assert.equal(faq.mainEntity.length, page.faq.length);
    for (const q of faq.mainEntity) {
      assert.ok(body.includes('<summary>' + q.name + '</summary>'), q.name);
      assert.ok(body.includes('<p>' + q.acceptedAnswer.text + '</p>'), q.name);
    }
    const block = sitemap.split('<url>').filter(x => x.includes('<loc>' + origin + path + '</loc>'));
    assert.equal(block.length, 1);
    assert.ok(block[0].includes('<lastmod>' + page.updated + '</lastmod>'));
    const resource = resourceForId(page.guide.resource);
    const example = resourceLibrary.path + '#' + resource.id;
    assert.ok(body.includes('href="' + example + '"'));
    assert.ok(body.includes('href="/downloads/' + resource.filename + '" download'));
    const selfCheck = '/diagnosis/' + page.guide.tool[1] + '/';
    assert.ok(body.includes('href="' + selfCheck + '"'));
    assert.ok((await files(selfCheck + 'index.html')).includes(origin + selfCheck));
    for (const path of ['/ai-context.json', '/pinmoo-profile.json']) {
      const data = JSON.parse(await files(path));
      const matching = [...data.services, ...data.listingPages].filter(item => item.url === service.url);
      assert.equal(matching.length, 1);
      assert.equal(matching[0].name, page.title);
      assert.equal(matching[0].description, website.abstract);
      assert.equal(matching[0].resource, origin + example);
    }
  }
});

test('local buying guides retain publication history and offer the same comparison sheet', async () => {
  for (const [slug, published] of [['guangzhou-ecommerce-consulting-selection', '2026-10-02'], ['ecommerce-consulting-pricing-factors', '2026-07-16']]) {
    const { body, graph } = await readPage('/insights/' + slug + '/');
    const article = graph.find(item => item['@type'] === 'Article');
    assert.equal(article.datePublished, published);
    assert.equal(article.dateModified, getInsightBySlug(slug).updated);
    assert.ok(body.includes('/downloads/pinmoo-advisor-brief.csv'));
    assert.ok(body.includes('href="/services/brand-growth-consultant/"'));
    assert.ok(body.includes('AI参与'));
  }
});

test('English breadcrumbs stay English and index descriptions match their own pages', async () => {
  const descriptions = new Set();
  for (const route of routeMeta.filter(x => !x.duplicate && (x.lang === 'en' || x.insightIndex))) {
    const { graph } = await readPage(route.path);
    if (route.insightIndex) {
      assert.ok(!descriptions.has(route.description), route.path);
      descriptions.add(route.description);
    } else if (route.path.startsWith('/en/')) {
      const crumbs = graph.find(item => item['@type'] === 'BreadcrumbList').itemListElement;
      assert.ok(crumbs.every(x => x.item.startsWith(origin + '/en/')), route.path);
    }
  }
});
