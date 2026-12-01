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
globalThis.requestAnimationFrame = fn => setTimeout(() => fn(performance.now()), 16);

const { renderSite } = await import('../src/static-main.js');
const html = renderSite('/china-ecommerce-consulting/');
assert.match(html, /Preparing to enter China/);
assert.match(html, /Already selling on Tmall/);
assert.match(html, /href="\/en\/cases\/womenswear-refund-optimization\/"/);
assert.match(html, /href="\/en\/contact\/\?service=China%20e-commerce%20consulting"/);
assert.match(html, /The brand confirms product facts/);
assert.doesNotMatch(renderSite('/services/ecommerce-diagnosis/'), /Choose a starting point/);
console.log('China entry paths, case, contact and responsibilities verified.');
