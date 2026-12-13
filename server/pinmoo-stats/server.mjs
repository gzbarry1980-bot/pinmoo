import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { StatsStore } from './store.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(HERE, 'public');
const COOKIE_NAME = 'pinmoo_stats_session';
const SESSION_TTL_SEC = 14 * 86400;

function securityHeaders(extra = {}) {
  return {
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    ...extra
  };
}

function sha256Equal(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signSession(username, secret, expSec) {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: expSec })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token, expectedUser, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (parsed.u !== expectedUser) return null;
    if (!Number.isFinite(parsed.exp) || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    }
  }
  return out;
}

function readBody(req, maxBytes = 8192) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function renderLoginHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>品沐咨询｜官网流量看板登录</title>
  <link rel="stylesheet" href="/stats/styles.css" />
</head>
<body data-view="login">
  <main class="login-shell">
    <section class="login-card" aria-labelledby="loginTitle">
      <div class="brand-badge">PINMOO · 官网数据看板</div>
      <h1 id="loginTitle">品沐官网流量与爬虫统计</h1>
      <p class="login-sub">查看独立访客估算、来源渠道、页面转化动作，以及 AI / 搜索引擎爬虫抓取动态。</p>
      <form id="loginForm" class="login-form" method="post" action="/stats/login">
        <label class="field">
          <span>管理员账号</span>
          <input type="text" name="username" autocomplete="username" required />
        </label>
        <label class="field">
          <span>登录密码</span>
          <input type="password" name="password" autocomplete="current-password" required />
        </label>
        <p id="loginError" class="form-error" role="status" aria-live="polite"></p>
        <button type="submit" class="btn-primary">登录看板</button>
      </form>
      <p class="login-note">仅统计服务端官方路径日志与无 Cookie 行为事件，不在 SQLite 中保存访客明文 IP。</p>
    </section>
  </main>
  <script type="module" src="/stats/app.js"></script>
</body>
</html>`;
}

function renderDashboardHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>品沐咨询｜官网流量与 AI 爬虫看板</title>
  <link rel="stylesheet" href="/stats/styles.css" />
</head>
<body data-view="dashboard">
  <header class="topbar">
    <div class="topbar-inner">
      <div class="topbar-title">
        <span class="brand-dot" aria-hidden="true"></span>
        <div>
          <strong>PINMOO 品沐咨询 · 官网流量看板</strong>
          <small id="coverageText">正在同步服务端统计数据…</small>
        </div>
      </div>
      <div class="topbar-actions">
        <div class="range-tabs" role="tablist" aria-label="统计时间窗口">
          <button type="button" class="range-tab" data-days="1">今天</button>
          <button type="button" class="range-tab active" data-days="7">近 7 天</button>
          <button type="button" class="range-tab" data-days="14">近 14 天</button>
          <button type="button" class="range-tab" data-days="30">近 30 天</button>
        </div>
        <button type="button" id="refreshBtn" class="btn-secondary">刷新数据</button>
        <button type="button" id="logoutBtn" class="btn-ghost">退出</button>
      </div>
    </div>
  </header>

  <main class="container" id="dashboardRoot">
    <section class="notice-banner" id="noticeBanner"></section>

    <section class="kpi-grid" aria-label="核心概览指标">
      <article class="kpi-card">
        <span>真人页面浏览（PV）</span>
        <strong id="kpiPv">-</strong>
        <small id="kpiPvSub">服务端日志统计</small>
      </article>
      <article class="kpi-card">
        <span>独立访客估算（UV）</span>
        <strong id="kpiUv">-</strong>
        <small>按日匿名哈希去重（不含爬虫）</small>
      </article>
      <article class="kpi-card">
        <span>转化意向动作</span>
        <strong id="kpiConv">-</strong>
        <small id="kpiConvSub">微信弹窗 / 复制微信 / 拨号 / 报告 / 下载</small>
      </article>
      <article class="kpi-card">
        <span>AI 与搜索爬虫抓取</span>
        <strong id="kpiBots">-</strong>
        <small id="kpiBotsSub">GEO &amp; SEO 重点监测</small>
      </article>
      <article class="kpi-card">
        <span>AI 用户实时查阅</span>
        <strong id="kpiAiLive">-</strong>
        <small id="kpiAiLiveSub">ChatGPT-User / Perplexity-User</small>
      </article>
      <article class="kpi-card">
        <span>百度抓取 / 搜索来访</span>
        <strong id="kpiBaidu">-</strong>
        <small id="kpiBaiduSub">Baiduspider / 搜索与 AI 入口真人</small>
      </article>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>每日流量与爬虫趋势</h2>
          <p id="trendLegend">红柱为真人浏览（PV），深线为独立访客（UV），虚标灰值为爬虫抓取</p>
        </div>
        <span class="panel-meta" id="syncTimeText">-</span>
      </div>
      <div id="trendChart" class="chart-wrap"></div>
    </section>

    <section class="two-col">
      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>转化意向与事件统计</h2>
            <p>来自官网无 Cookie 行为日志（覆盖近 30 天完整记录）</p>
          </div>
        </div>
        <div id="eventsTableWrap"></div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>访客来源渠道</h2>
            <p>按来路域名及微信环境归类（微信内打开常无 Referer）</p>
          </div>
        </div>
        <div id="sourcesWrap"></div>
      </article>
    </section>

    <section class="two-col">
      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>热门受访页面（真人浏览）</h2>
            <p>服务端 Nginx 访问日志统计（含今日专属与近 14 天白名单）</p>
          </div>
        </div>
        <div id="topPagesWrap"></div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>高热浏览与转化页面（事件口径）</h2>
            <p>近 30 天各页面的行为事件分布与咨询点击</p>
          </div>
        </div>
        <div id="topEventPagesWrap"></div>
      </article>
    </section>

    <section class="two-col">
      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>AI 与搜索引擎爬虫动态</h2>
            <p>识别 OpenAI / Perplexity / Claude / DeepSeek / Google / 百度等抓取</p>
          </div>
        </div>
        <div id="crawlersWrap"></div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>被爬虫抓取最多的页面</h2>
            <p>观察官网文章与 GEO 机器入口被收录频次</p>
          </div>
        </div>
        <div id="crawlerPagesWrap"></div>
      </article>
    </section>

    <section class="two-col">
      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>AI 用户实时查阅页面</h2>
            <p>ChatGPT-User / Perplexity-User 实时打开的页面分布</p>
          </div>
        </div>
        <div id="aiLivePagesWrap"></div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>AI 机器入口抓取监测</h2>
            <p>llms.txt、llms-full.txt、ai-context.json 与知识索引抓取状态</p>
          </div>
        </div>
        <div id="aiEntriesWrap"></div>
      </article>
    </section>

    <section class="two-col">
      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>终端设备占比</h2>
            <p>桌面端 vs 移动端（真人访问）</p>
          </div>
        </div>
        <div id="devicesWrap"></div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h2>最近真人来访记录</h2>
            <p>仅记录访问时间、页面、来源渠道与设备，不存访客 IP</p>
          </div>
        </div>
        <div id="recentWrap"></div>
      </article>
    </section>
  </main>
  <script type="module" src="/stats/app.js"></script>
</body>
</html>`;
}

export function createStatsServer(options = {}) {
  const dbPath = options.dbPath || process.env.STATS_DB || '/var/lib/pinmoo-stats/stats.db';
  const nginxLogDir = options.nginxLogDir || process.env.NGINX_LOG_DIR || '/var/log/nginx';
  const eventsLogDir = options.eventsLogDir || process.env.EVENTS_LOG_DIR || '/var/log/pinmoo-events';
  const distDir = options.distDir || process.env.DIST_DIR || '/var/www/pinmoo-current';
  const username = options.username || process.env.STATS_USER || 'pinmoo';
  const password = options.password || process.env.STATS_PASS || '';
  const secret = options.secret || process.env.SESSION_SECRET || '';
  const cookieSecure = options.cookieSecure ?? (process.env.COOKIE_SECURE !== '0');
  const salt = options.salt || (secret ? secret.slice(0, 16) : 'pinmoo-salt');

  if (!password || !secret) {
    throw new Error('STATS_PASS and SESSION_SECRET must be set.');
  }

  const store = new StatsStore({ dbPath, nginxLogDir, eventsLogDir, distDir, salt });
  const failedLogins = new Map();
  let syncingPromise = null;

  const runSync = async () => {
    if (!syncingPromise) {
      syncingPromise = store.sync().finally(() => {
        syncingPromise = null;
      });
    }
    return syncingPromise;
  };

  function checkRateLimit(ip) {
    const now = Date.now();
    for (const [k, v] of failedLogins) {
      if (v.resetAt < now) failedLogins.delete(k);
    }
    const rec = failedLogins.get(ip);
    return !rec || rec.count < 10;
  }

  function recordFailure(ip) {
    const now = Date.now();
    const rec = failedLogins.get(ip);
    if (!rec || rec.resetAt < now) {
      failedLogins.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      rec.count += 1;
    }
  }

  const cssBytes = fs.readFileSync(path.join(PUBLIC_DIR, 'styles.css'));
  const jsBytes = fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'));

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/stats/', 'http://127.0.0.1');
      const pathname = url.pathname;
      const method = (req.method || 'GET').toUpperCase();

      if (pathname === '/stats' && method === 'GET') {
        res.writeHead(302, securityHeaders({ Location: '/stats/' }));
        res.end();
        return;
      }

      if (pathname === '/stats/health' && method === 'GET') {
        res.writeHead(200, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (pathname === '/stats/styles.css' && method === 'GET') {
        res.writeHead(200, securityHeaders({ 'Content-Type': 'text/css; charset=utf-8' }));
        res.end(cssBytes);
        return;
      }

      if (pathname === '/stats/app.js' && method === 'GET') {
        res.writeHead(200, securityHeaders({ 'Content-Type': 'text/javascript; charset=utf-8' }));
        res.end(jsBytes);
        return;
      }

      const cookies = parseCookies(req);
      const session = verifySession(cookies[COOKIE_NAME], username, secret);

      if (pathname === '/stats/login' && method === 'POST') {
        const ip = req.headers['x-forwarded-for']?.toString().split(',')[0].trim() || req.socket.remoteAddress || 'local';
        if (!checkRateLimit(ip)) {
          res.writeHead(429, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
          res.end(JSON.stringify({ error: '尝试次数过多，请 15 分钟后再试。' }));
          return;
        }
        const raw = await readBody(req);
        let u = '';
        let p = '';
        if ((req.headers['content-type'] || '').includes('application/json')) {
          const parsed = JSON.parse(raw || '{}');
          u = String(parsed.username || '').trim();
          p = String(parsed.password || '');
        } else {
          const form = new URLSearchParams(raw);
          u = String(form.get('username') || '').trim();
          p = String(form.get('password') || '');
        }
        const okUser = sha256Equal(u, username);
        const okPass = sha256Equal(p, password);
        if (!okUser || !okPass) {
          recordFailure(ip);
          res.writeHead(401, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
          res.end(JSON.stringify({ error: '账号或密码不正确。' }));
          return;
        }
        failedLogins.delete(ip);
        const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
        const token = signSession(username, secret, exp);
        const cookieAttr = `${COOKIE_NAME}=${token}; HttpOnly; Path=/stats/; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}${cookieSecure ? '; Secure' : ''}`;
        res.writeHead(200, securityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': cookieAttr
        }));
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (pathname === '/stats/logout' && method === 'POST') {
        res.writeHead(200, securityHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': `${COOKIE_NAME}=; HttpOnly; Path=/stats/; SameSite=Lax; Max-Age=0${cookieSecure ? '; Secure' : ''}`
        }));
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (pathname === '/stats/' && method === 'GET') {
        res.writeHead(200, securityHeaders({ 'Content-Type': 'text/html; charset=utf-8' }));
        res.end(session ? renderDashboardHtml() : renderLoginHtml());
        return;
      }

      if (pathname === '/stats/api/summary' && method === 'GET') {
        if (!session) {
          res.writeHead(401, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
          res.end(JSON.stringify({ error: '请先登录。' }));
          return;
        }
        await runSync();
        const days = Number(url.searchParams.get('days') || '7');
        const summary = store.getSummary(days);
        res.writeHead(200, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
        res.end(JSON.stringify(summary));
        return;
      }

      if (pathname === '/stats/api/refresh' && method === 'POST') {
        if (!session) {
          res.writeHead(401, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
          res.end(JSON.stringify({ error: '请先登录。' }));
          return;
        }
        const syncResult = await runSync();
        const days = Number(url.searchParams.get('days') || '7');
        const summary = store.getSummary(days);
        res.writeHead(200, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
        res.end(JSON.stringify({ sync: syncResult, summary }));
        return;
      }

      res.writeHead(404, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
      res.writeHead(500, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8' }));
      res.end(JSON.stringify({ error: err?.message || 'Internal error' }));
    }
  });

  server.syncNow = runSync;
  server.closeStore = () => store.close();
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || '8810');
  const server = createStatsServer();
  await server.syncNow().catch((err) => {
    console.error('Initial sync warning:', err.message);
  });
  const timer = setInterval(() => {
    server.syncNow().catch((err) => console.error('Periodic sync error:', err.message));
  }, 5 * 60 * 1000);
  timer.unref();

  server.listen(port, host, () => {
    console.log(`Pinmoo stats server listening on http://${host}:${port}/stats/`);
  });

  const shutdown = () => {
    clearInterval(timer);
    server.close(() => {
      server.closeStore();
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
