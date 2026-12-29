import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { tools } from '../src/diagnosis/v1/catalog.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE) : 'playwright');
const base = process.env.QA_ORIGIN || 'http://127.0.0.1:5196';
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Only run against local previews');
const output = '.qa/diagnosis-shots';
await mkdir(output,{recursive:true});
const browser = await chromium.launch({channel:'chrome',headless:true});
const errors = [];
try {
  const ctx = await browser.newContext({permissions:['clipboard-read','clipboard-write'],reducedMotion:'reduce'});
  const page = await ctx.newPage();
  const stats = p=>p.evaluate(async()=>(await import('/diagnosis/app.js')).stats());
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('request',req=>{
    const url = new URL(req.url());
    if (url.origin!==base || req.method()!=='GET' || url.search || !url.pathname.startsWith('/diagnosis/')) errors.push(req.url());
  });
  page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
  async function shot(name,width) {
    const over = await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.equal(over,0,name+' '+width);
    await page.screenshot({path:output+'/'+name+'-'+width+'.png'});
  }
  async function background() {
    for (const [key,value] of Object.entries({industry:'服装鞋包',platform:'天猫',stage:'稳定经营'})) await page.selectOption('[name='+key+']',value);
    await page.click('#profile button');
  }
  async function answer(unknown=false) {
    const numeric = page.locator('[name=numeric]');
    if (unknown) await page.check('[value=unknown]');
    else if (await numeric.count()) {
      const label = await numeric.getAttribute('aria-label');
      await numeric.fill(label.includes('退款')?'1250':label.includes('毛利')?'40':'1000');
    } else await page.locator('.option input').first().check();
    await page.click('#question [type=submit]');
  }
  for (const width of [390,1440,360,768,1920]) {
    await page.setViewportSize({width,height:width<700?844:960});
    await page.goto(base+'/diagnosis/');
    assert.equal(await page.locator('.tool').count(),tools.length);
    assert.ok(await page.locator('.splash img').evaluate(img=>img.complete&&img.naturalWidth>0));
    await shot('home',width);
    for (const tool of tools) {
      await page.click('.tool[data-tool="'+tool.slug+'"]');
      await page.waitForSelector('#profile');
      await shot(tool.slug+'-start',width);
      await background();
      await shot(tool.slug+'-question',width);
      await page.click('#question [type=submit]');
      assert.ok(await page.innerText('.error'));
      await answer();
      await page.click('[data-prev]');
      await page.waitForSelector('input:checked, [name=numeric]');
      let n=0;
      while (await page.locator('#question').count() && n++<13) await answer(width===360);
      await page.waitForSelector('.report');
      await shot(tool.slug+'-result',width);
      assert.equal(await page.locator('.action-list li p').count(),3);
      assert.doesNotMatch(await page.innerText('.action-list'),/undefined|null/);
      const sheet = await page.innerText('.claim strong');
      await page.click('[data-claim]');
      assert.ok((await page.innerText('dialog p')).includes(sheet));
      await page.keyboard.press('Escape');
      const summary = await page.inputValue('#summary');
      assert.match(summary,/服装鞋包.*天猫.*稳定经营/);
      for (const row of await page.locator('[data-index] > span').all()) {
        const [label,value] = await row.evaluate(el=>[el.firstChild.textContent,el.querySelector('small').textContent]);
        assert.ok(summary.includes(value==='暂未提供'?label:label+'：'+value),label);
      }
      if (width===360) assert.match(summary,/暂未提供：/);
      assert.equal(await page.locator('.report>ol:first-of-type li').count(),3);
      if (width===360) assert.match(await page.innerText('.report-summary'),/资料不足/);
      if (tool.slug==='refund-risk' && width!==360) {
        assert.match(await page.innerText('.report-summary'),/超过/);
        assert.equal(await page.locator('ol:last-of-type li').count(),7);
      }
      if (width===390) {
        await page.fill('#summary','测试摘要仅本机');
        await page.click('[data-copy=summary]');
        await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('已复制'));
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'测试摘要仅本机');
        await page.click('.referral [data-contact]');
        assert.ok(!(await page.innerText('dialog p')).includes(sheet));
        await page.waitForSelector('dialog[open]');
        assert.ok(await page.locator('dialog img').evaluate(e=>e.naturalWidth>0));
        await page.click('dialog [data-copy=phone]');
        await page.waitForFunction(()=>document.querySelector('dialog [role=status]').textContent.includes('已复制'));
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'13600008584');
        await shot('consult',width);
        await page.keyboard.press('Escape');
        await page.click('[data-edit]');
        assert.ok(await page.evaluate(()=>document.activeElement.id==='answers'));
        const item = page.locator('[data-index="1"]');
        const before = await item.innerText();
        await item.click();
        await page.goBack();
        await item.waitFor();
        assert.ok(await item.evaluate(el=>el===document.activeElement && el.getBoundingClientRect().top<innerHeight));
        await item.click();
        await page.check('[value=unknown]');
        await page.click('[data-prev]');
        assert.equal(await item.innerText(),before);
        await page.click('[data-background]');
        await page.click('[data-cancel]');
        await item.waitFor();
        await page.click('[data-index="0"]');
        await answer(true);
        if (await page.locator('#question').count()) await answer(true);
        await page.waitForSelector('.report');
        assert.equal(await page.inputValue('#summary'),'测试摘要仅本机');
        await page.click('[data-refresh]');
        assert.match(await page.inputValue('#summary'),/暂未提供：/);
        const events = await stats(page);
        assert.equal(events[tool.slug+'/complete'],1);
        assert.equal(events[tool.slug+'/result'],2);
        assert.equal(events[tool.slug+'/begin'],1);
        assert.equal(events[tool.slug+'/wechat_copy'],1);
        assert.equal(events[tool.slug+'/summary_copy'],1);
        assert.ok(Object.keys(events).every(key=>new RegExp('^'+tool.slug+'/[a-z_]+$').test(key)));
        await page.click('[data-background]');
        await page.selectOption('[name=platform]','京东');
        await page.click('#profile button');
        assert.match(await page.innerText('.report'),/京东/);
        assert.match(await page.inputValue('#summary'),/平台：京东/);
        assert.equal((await stats(page))[tool.slug+'/complete'],1);
        await page.click('[data-index="0"]');
        assert.ok(await page.isChecked('[value=unknown]'));
      }
      assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
      await page.click('.crumb a');
      await page.waitForSelector('.tool');
    }
    console.log(width,'OK',tools.length);
  }
  await page.goto(base+'/diagnosis/advertising-efficiency/');
  await background();
  await page.fill('[name=numeric]','-5');
  await page.click('#question [type=submit]');
  assert.match(await page.innerText('.error'),/请输入/);
  await page.fill('[name=numeric]','0');
  await page.locator('#question [type=submit]').evaluate(button=>{button.click();button.click();});
  assert.match(await page.innerText('#ask'),/店铺的支付总额/);
  await answer();
  assert.match(await page.innerText('#ask'),/毛利率/);
  const twin = await ctx.newPage();
  await twin.goto(page.url());
  assert.equal(await twin.locator('#profile').count(),1);
  assert.equal(await twin.inputValue('[name=platform]'),'');
  await twin.close();
  for(let i=0;i<8&&await page.locator('#question').count();i++) await answer();
  assert.match(await page.innerText('.report-summary'),/未投放/);
  await page.click('[data-index="0"]');
  await answer();
  assert.match(await page.innerText('#ask'),/广告归因/);
  for (let i=0;i<8&&await page.locator('#question').count();i++) await answer();
  assert.doesNotMatch(await page.innerText('.dimensions'),/试投计划/);
  await page.fill('#summary','本地修改');
  await page.reload();
  assert.equal(await page.inputValue('[name=platform]'),'');
  assert.equal(await page.locator('#summary').count(),0);
  await page.goto(base+'/diagnosis/refund-risk/');
  await background();
  for(const value of ['cohort','success','1000','970.22','money','no','rise','after','return','top','fit']) {
    if (/^\d/.test(value)) await page.fill('[name=numeric]',value);
    else await page.check('[value="'+value+'"]');
    await page.click('#question [type=submit]');
  }
  assert.match(await page.innerText('.report-summary'),/29.78 元/);
  assert.match(await page.innerText('.report'),/尺码/);
  await shot('refund-case',1920);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:output+'/refund-case-390.png',fullPage:true});
  await page.click('.crumb a');
  await page.goBack();
  assert.equal(await page.inputValue('[name=platform]'),'');
  assert.equal(await page.locator('#summary').count(),0);
  // Capture the requested text locally without handing anything to an OS share target.
  await page.addInitScript(()=>{
    window.shared=[];
    Object.defineProperty(navigator,'share',{value:async payload=>window.shared.push(payload)});
  });
  await page.goto(base+'/diagnosis/team-capability/');
  await background();
  for(let i=0;i<12&&await page.locator('#question').count();i++) await answer(true);
  await page.fill('#summary','仅此句可分享');
  assert.deepEqual(await page.evaluate(()=>window.shared),[]);
  await page.click('[data-share]');
  assert.deepEqual(await page.evaluate(()=>window.shared),[{text:'仅此句可分享'}]);
  assert.equal((await stats(page))['team-capability/share_open'],1);
  for (const [key,value] of [['globalPrivacyControl',true],['doNotTrack','1']]) {
    const priv = await ctx.newPage();
    await priv.addInitScript(([k,v])=>Object.defineProperty(navigator,k,{value:v}),[key,value]);
    await priv.goto(base+'/diagnosis/');
    await priv.click('.consult');
    assert.deepEqual(await stats(priv),{});
    await priv.close();
  }
  assert.deepEqual(await ctx.cookies(),[]);
  assert.deepEqual(errors,[]);
  for(const path of ['/api/state','/backend/pimu_task_loop.db','/.env','/ai-diagnosis/app.js']) {
    const res = await ctx.request.get(base+path);
    assert.equal(res.status(),404,path);
  }
  console.log('PASS privacy, repeated submit, branch change, isolation, restricted routes');
} finally { await browser.close(); }
