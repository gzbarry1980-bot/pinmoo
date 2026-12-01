import assert from 'node:assert/strict';

function fakeNode() {
  return {
    innerHTML: '', hidden: false, style: {}, dataset: {},
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    querySelector() { return fakeNode(); }, querySelectorAll() { return []; },
    closest() { return fakeNode(); }
  };
}
globalThis.document = {
  body: fakeNode(), getElementById() { return fakeNode(); },
  querySelector() { return fakeNode(); }, querySelectorAll() { return []; }
};
globalThis.window = {
  location: { pathname: '/', hostname: 'pinmooconsulting.com' },
  addEventListener() {}, scrollY: 0, setTimeout, performance
};
globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 16);

const { renderSite } = await import('../src/static-main.js');
const html = renderSite('/services/geo-consulting/');
assert.ok(html.indexOf('YOUR FIRST GEO REPORT') < html.indexOf('你可能正遇到这些问题'));
assert.equal(html.split('YOUR FIRST GEO REPORT').length - 1, 1);
assert.match(html, /以品沐自身为例/);
assert.match(html, /目前不能据此宣称错误已经消除/);
assert.match(html, /href="\/cases\/chenpi-brand-geo-diagnosis\/"/);
assert.match(html, /href="\/contact\/\?service=geo-report"/);
assert.match(html, /href="\/services\/ecommerce-diagnosis\/"/);
assert.doesNotMatch(renderSite('/services/ecommerce-diagnosis/'), /以品沐自身为例/);
console.log('GEO report order, boundaries and links verified.');
