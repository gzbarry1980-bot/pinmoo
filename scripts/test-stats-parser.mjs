import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  classifyDevice,
  classifySource,
  classifyUserAgent,
  parseEventLine,
  parseNginxLine
} from '../server/pinmoo-stats/parser.mjs';
import { StatsStore } from '../server/pinmoo-stats/store.mjs';
import { createStatsServer } from '../server/pinmoo-stats/server.mjs';

test('parser classifies human visits, AI crawlers and search bots cleanly', () => {
  const human = parseNginxLine(
    '1.196.173.246 - - [07/Dec/2026:21:33:08 +0800] "GET /services/douyin-xiaohongshu-growth/ HTTP/1.1" 200 8425 "https://www.baidu.com/link?url=abc" "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.50"',
    { isLegacyShared: false }
  );
  assert.equal(human.path, '/services/douyin-xiaohongshu-growth/');
  assert.equal(human.isBot, 0);
  assert.equal(human.source, '百度搜索');
  assert.equal(human.device, '移动端');
  assert.ok(human.visitorHash && human.visitorHash.length === 16);

  const bot = parseNginxLine(
    '20.15.133.1 - - [07/Dec/2026:21:34:00 +0800] "GET /llms.txt HTTP/1.1" 200 1200 "-" "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0"',
    { isLegacyShared: true, primaryRoutes: new Set(['/', '/llms.txt']) }
  );
  assert.equal(bot.isBot, 1);
  assert.equal(bot.botName, 'OAI-SearchBot');
  assert.equal(bot.botCategory, 'AI 搜索');
  assert.equal(bot.visitorHash, null);

  // Shared legacy log drops assets, 301s, zhongkao routes and unknown paths
  const droppedAsset = parseNginxLine(
    '1.2.3.4 - - [07/Dec/2026:21:33:08 +0800] "GET /src/styles.css HTTP/1.1" 200 123 "-" "Mozilla/5.0"',
    { isLegacyShared: true, primaryRoutes: new Set(['/']) }
  );
  assert.equal(droppedAsset, null);

  const droppedRedirect = parseNginxLine(
    '1.2.3.4 - - [07/Dec/2026:21:33:08 +0800] "GET /services/ HTTP/1.1" 301 162 "-" "Mozilla/5.0"',
    { isLegacyShared: false }
  );
  assert.equal(droppedRedirect, null);

  const droppedZhongkao = parseNginxLine(
    '1.2.3.4 - - [07/Dec/2026:21:33:08 +0800] "GET /guangzhou-zhongkao/admissions/ HTTP/1.1" 200 500 "-" "Mozilla/5.0"',
    { isLegacyShared: false }
  );
  assert.equal(droppedZhongkao, null);

  assert.equal(classifySource('-', 'MicroMessenger/8.0'), '微信内打开');
  assert.equal(classifySource('https://chatgpt.com/', 'Mozilla/5.0'), 'AI 搜索入口');
  assert.equal(classifyDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), '桌面端');
  assert.equal(classifyUserAgent('PerplexityBot/1.0').botName, 'PerplexityBot');
  assert.equal(parseEventLine('{"time":"2026-12-07T12:00:00Z","event":"consult_open","page":"home","placement":"hero"}').event, 'consult_open');
});

test('SQLite store syncs gzip and live logs idempotently across rotation without double-counting', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pinmoo-stats-'));
  const nginxDir = path.join(tmp, 'nginx');
  const eventsDir = path.join(tmp, 'events');
  const distDir = path.join(tmp, 'dist');
  fs.mkdirSync(nginxDir);
  fs.mkdirSync(eventsDir);
  fs.mkdirSync(distDir);

  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), '<urlset><url><loc>https://pinmooconsulting.com/</loc></url><url><loc>https://pinmooconsulting.com/services/</loc></url></urlset>');
  fs.writeFileSync(path.join(distDir, 'knowledge-index.json'), JSON.stringify({ articles: [], services: [], cases: [], topicClusters: [] }));

  const now = new Date();
  const fmt = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${pad(d.getDate())}/${months[d.getMonth()]}/${d.getFullYear()}:${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} +0800`;
  };
  const t1 = fmt(new Date(now.getTime() - 3600 * 1000));
  const t2 = fmt(new Date(now.getTime() - 1800 * 1000));

  const legacyLine = `10.0.0.1 - - [${t1}] "GET /services/ HTTP/1.1" 200 1000 "https://www.zhihu.com/question/1" "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"\n`;
  const primaryLine = `10.0.0.2 - - [${t2}] "GET / HTTP/1.1" 200 2000 "-" "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) MicroMessenger/8.0"\n`;
  fs.writeFileSync(path.join(nginxDir, 'access.log.1'), legacyLine);
  fs.writeFileSync(path.join(nginxDir, 'pinmoo-primary-access.log'), primaryLine);
  fs.writeFileSync(path.join(eventsDir, 'events.log'), JSON.stringify({ time: now.toISOString(), event: 'wechat_copy', page: 'home', placement: 'hero' }) + '\n');

  const store = new StatsStore({ dbPath: path.join(tmp, 'stats.db'), nginxLogDir: nginxDir, eventsLogDir: eventsDir, distDir, salt: 'test-salt' });
  const r1 = await store.sync();
  assert.equal(r1.insertedHits, 2);
  assert.equal(r1.insertedEvents, 1);

  // Rotate primary file to .gz while appending new bot lines to the live file
  fs.writeFileSync(path.join(nginxDir, 'pinmoo-primary-access.log-20261208.gz'), zlib.gzipSync(Buffer.from(primaryLine)));
  const botLines = [
    `10.0.0.3 - - [${t2}] "GET /robots.txt HTTP/1.1" 200 100 "-" "GPTBot/1.0"`,
    `10.0.0.4 - - [${t2}] "GET /cases/womenswear-refund-optimization/ HTTP/1.1" 200 1200 "-" "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0"`,
    `10.0.0.5 - - [${t2}] "GET / HTTP/1.1" 200 2000 "-" "Baiduspider/2.0"`,
    `10.0.0.6 - - [${t2}] "GET /llms.txt HTTP/1.1" 200 500 "-" "OAI-SearchBot/1.0"`
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(nginxDir, 'pinmoo-primary-access.log'), botLines);

  const r2 = await store.sync();
  assert.equal(r2.insertedHits, 4);

  const summary = store.getSummary(7);
  assert.equal(summary.kpis.humanPv, 2);
  assert.equal(summary.kpis.botHits, 4);
  assert.equal(summary.kpis.conversions, 1);
  assert.equal(summary.kpis.aiLiveHits, 1);
  assert.equal(summary.kpis.baiduHits, 1);
  assert.equal(summary.aiLivePages[0].path, '/cases/womenswear-refund-optimization/');
  assert.equal(summary.aiEntrySummary.find((x) => x.path === '/llms.txt').hits, 1);
  assert.ok(summary.crawlers.some((c) => c.name === 'GPTBot'));
  store.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('HTTP server gates API behind auth cookie and sets noindex headers', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pinmoo-http-'));
  const server = createStatsServer({
    dbPath: path.join(tmp, 'stats.db'),
    nginxLogDir: tmp,
    eventsLogDir: tmp,
    distDir: tmp,
    username: 'admin',
    password: 'StrongTestPassword!123',
    secret: 'test-secret-key-abcdef',
    cookieSecure: false
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const loginPage = await fetch(`${base}/stats/`);
  assert.equal(loginPage.status, 200);
  assert.match(loginPage.headers.get('x-robots-tag') || '', /noindex/);
  assert.match(await loginPage.text(), /loginForm/);

  const unauthApi = await fetch(`${base}/stats/api/summary`);
  assert.equal(unauthApi.status, 401);

  const badLogin = await fetch(`${base}/stats/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong' })
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await fetch(`${base}/stats/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'StrongTestPassword!123' })
  });
  assert.equal(goodLogin.status, 200);
  const cookie = goodLogin.headers.get('set-cookie').split(';')[0];

  const authedApi = await fetch(`${base}/stats/api/summary?days=7`, { headers: { Cookie: cookie } });
  assert.equal(authedApi.status, 200);
  const json = await authedApi.json();
  assert.equal(json.days, 7);

  await new Promise((resolve) => server.close(resolve));
  server.closeStore();
  fs.rmSync(tmp, { recursive: true, force: true });
});
