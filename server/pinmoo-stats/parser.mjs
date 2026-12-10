import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MONTHS = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12'
};

const ASSET_OR_INTERNAL_RE = /^(?:\/(?:assets|src|downloads)\/|\/(?:_events|stats)(?:\/|$)|\/api\/)|(?:\.(?:css|js|mjs|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|map|xlsx|csv|pdf|zip))$/i;

const MACHINE_ROUTES = new Set([
  '/llms.txt',
  '/llms-full.txt',
  '/ai-context.json',
  '/pinmoo-profile.json',
  '/knowledge-index.json',
  '/sitemap.xml',
  '/robots.txt',
  '/site-build.json'
]);

const BOT_RULES = [
  ['OAI-SearchBot', 'AI 搜索'],
  ['ChatGPT-User', 'AI 搜索'],
  ['GPTBot', 'AI 爬虫'],
  ['PerplexityBot', 'AI 搜索'],
  ['Perplexity-User', 'AI 搜索'],
  ['ClaudeBot', 'AI 爬虫'],
  ['Claude-Web', 'AI 爬虫'],
  ['anthropic-ai', 'AI 爬虫'],
  ['Google-Extended', 'AI 爬虫'],
  ['Bytespider', 'AI 爬虫'],
  ['Applebot-Extended', 'AI 爬虫'],
  ['CCBot', 'AI 爬虫'],
  ['Meta-ExternalAgent', 'AI 爬虫'],
  ['Amazonbot', 'AI 爬虫'],
  ['DeepSeek', 'AI 爬虫'],
  ['Googlebot', '搜索引擎'],
  ['Baiduspider', '搜索引擎'],
  ['Bingbot', '搜索引擎'],
  ['Sogou', '搜索引擎'],
  ['360Spider', '搜索引擎'],
  ['YisouSpider', '搜索引擎'],
  ['DuckDuckBot', '搜索引擎'],
  ['YandexBot', '搜索引擎'],
  ['Applebot', '搜索引擎'],
  ['HeadlessChrome', '自动化检测'],
  ['Playwright', '自动化检测'],
  ['Puppeteer', '自动化检测'],
  ['Lighthouse', '自动化检测'],
  ['curl/', '脚本请求'],
  ['Wget/', '脚本请求'],
  ['python-requests', '脚本请求'],
  ['python-httpx', '脚本请求'],
  ['Go-http-client', '脚本请求']
];

const STATIC_TITLES = {
  '/': '首页（中文）',
  '/en/': 'English Overview',
  '/services/': '服务介绍',
  '/en/services/': 'Services (EN)',
  '/cases/': '案例展示',
  '/en/cases/': 'Case Studies (EN)',
  '/insights/': '经营洞察列表',
  '/about/': '关于品沐',
  '/en/about/': 'About PINMOO (EN)',
  '/contact/': '联系我们',
  '/en/contact/': 'Contact (EN)',
  '/china-ecommerce-consulting/': 'China E-commerce Guide',
  '/resources/operating-templates/': '电商经营实用资料与模板',
  '/resources/ecommerce-metrics-dictionary/': '电商经营指标口径词典',
  '/llms.txt': 'AI 摘要入口 (llms.txt)',
  '/llms-full.txt': 'AI 完整上下文 (llms-full.txt)',
  '/ai-context.json': 'AI 引用上下文 JSON',
  '/pinmoo-profile.json': '品牌结构化档案 JSON',
  '/knowledge-index.json': '经营知识索引 JSON',
  '/sitemap.xml': '站点地图 (sitemap.xml)',
  '/robots.txt': '爬虫协议 (robots.txt)'
};

const shanghaiDayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const shanghaiTimeFmt = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
});

export function toShanghaiDay(isoOrDate) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  return shanghaiDayFmt.format(d);
}

export function formatShanghaiShort(iso) {
  try {
    return shanghaiTimeFmt.format(new Date(iso));
  } catch {
    return String(iso || '');
  }
}

export function parseNginxTime(raw) {
  const m = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})\s+([+-]\d{4})$/.exec(raw || '');
  if (!m) return null;
  const mon = MONTHS[m[2]];
  if (!mon) return null;
  const tz = `${m[7].slice(0, 3)}:${m[7].slice(3)}`;
  const iso = `${m[3]}-${mon}-${m[1]}T${m[4]}:${m[5]}:${m[6]}${tz}`;
  const date = new Date(iso);
  if (!Number.isFinite(date.valueOf())) return null;
  return { iso: date.toISOString(), day: toShanghaiDay(date) };
}

export function normalizePagePath(rawUrl) {
  if (!rawUrl || !rawUrl.startsWith('/')) return null;
  const qIdx = rawUrl.indexOf('?');
  let clean = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // keep raw clean path
  }
  clean = clean.replace(/\/{2,}/g, '/');
  if (clean !== '/' && !clean.endsWith('/') && !/\.[a-z0-9]{1,8}$/i.test(clean)) {
    clean += '/';
  }
  return clean;
}

export function isAssetOrInternalPath(pathname) {
  if (!pathname) return true;
  if (ASSET_OR_INTERNAL_RE.test(pathname)) return true;
  if (pathname.includes('/zhongkao') || pathname.includes('/guangzhou-zhongkao')) return true;
  return false;
}

export function loadPrimaryMetadata(distDir) {
  const routes = new Set(MACHINE_ROUTES);
  const titles = new Map(Object.entries(STATIC_TITLES));
  const pageIdToRoute = new Map([
    ['home', '/'],
    ['en', '/en/'],
    ['services', '/services/'],
    ['en-services', '/en/services/'],
    ['cases', '/cases/'],
    ['en-cases', '/en/cases/'],
    ['insights', '/insights/'],
    ['about', '/about/'],
    ['en-about', '/en/about/'],
    ['contact', '/contact/'],
    ['en-contact', '/en/contact/'],
    ['china-ecommerce-consulting', '/china-ecommerce-consulting/'],
    ['resources-operating-templates', '/resources/operating-templates/'],
    ['resources-ecommerce-metrics-dictionary', '/resources/ecommerce-metrics-dictionary/']
  ]);

  if (!distDir) return { routes, titles, pageIdToRoute };

  try {
    const sitemap = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
    for (const match of sitemap.matchAll(/<loc>https:\/\/pinmooconsulting\.com([^<]*)<\/loc>/g)) {
      const p = normalizePagePath(match[1] || '/');
      if (p && !isAssetOrInternalPath(p)) routes.add(p);
    }
  } catch {}

  try {
    const knowledge = JSON.parse(fs.readFileSync(path.join(distDir, 'knowledge-index.json'), 'utf8'));
    for (const art of knowledge.articles || []) {
      const urlPath = normalizePagePath(new URL(art.canonicalUrl).pathname);
      if (urlPath) {
        routes.add(urlPath);
        titles.set(urlPath, art.title || urlPath);
        const slug = urlPath.replace(/^\/insights\//, '').replace(/\/$/, '');
        if (slug) pageIdToRoute.set('insights-' + slug, urlPath);
      }
    }
    for (const srv of knowledge.services || []) {
      if (srv.url) {
        const p = normalizePagePath(new URL(srv.url).pathname);
        if (p) {
          routes.add(p);
          if (srv.title) titles.set(p, '服务 · ' + srv.title);
          const slug = p.replace(/^\/services\//, '').replace(/\/$/, '');
          if (slug) pageIdToRoute.set('services-' + slug, p);
        }
      }
    }
    for (const cs of knowledge.cases || []) {
      if (cs.url) {
        const p = normalizePagePath(new URL(cs.url).pathname);
        if (p) {
          routes.add(p);
          if (cs.title) titles.set(p, '案例 · ' + cs.title);
          const slug = p.replace(/^\/cases\//, '').replace(/\/$/, '');
          if (slug) pageIdToRoute.set('cases-' + slug, p);
        }
      }
    }
    for (const cluster of knowledge.topicClusters || []) {
      if (cluster.id && cluster.title) {
        const p = `/insights/topic/${cluster.id}/`;
        routes.add(p);
        titles.set(p, `专题 · ${cluster.title}`);
        pageIdToRoute.set(`insights-topic-${cluster.id}`, p);
      }
    }
  } catch {}

  return { routes, titles, pageIdToRoute };
}

export function classifyUserAgent(uaRaw) {
  const ua = String(uaRaw || '').trim();
  if (!ua || ua === '-') return { isBot: true, botName: '空 UA / 探针', botCategory: '脚本请求' };
  const lower = ua.toLowerCase();
  for (const [name, category] of BOT_RULES) {
    if (lower.includes(name.toLowerCase())) {
      return { isBot: true, botName: name, botCategory: category };
    }
  }
  if (/(?:bot|spider|crawler|slurp|scraper|httpclient|okhttp|java\/)/i.test(ua) && !/MicroMessenger|Chrome|Safari|Firefox|Edg/i.test(ua)) {
    return { isBot: true, botName: '其他爬虫', botCategory: '脚本请求' };
  }
  return { isBot: false, botName: null, botCategory: null };
}

export function classifySource(refererRaw, uaRaw) {
  const ref = String(refererRaw || '').trim();
  const ua = String(uaRaw || '');
  if (!ref || ref === '-') {
    if (/MicroMessenger/i.test(ua)) return '微信内打开';
    return '直接访问 / 书签';
  }
  let host = '';
  try {
    host = new URL(ref).hostname.toLowerCase();
  } catch {
    return '直接访问 / 书签';
  }
  if (host === 'pinmooconsulting.com' || host === 'www.pinmooconsulting.com') return '站内跳转';
  if (/(?:^|\.)(chatgpt\.com|chat\.openai\.com|perplexity\.ai|kimi\.moonshot\.cn|kimi\.com|doubao\.com|deepseek\.com|yuanbao\.tencent\.com|yiyan\.baidu\.com|tongyi\.aliyun\.com|copilot\.microsoft\.com|claude\.ai)$/.test(host)) {
    return 'AI 搜索入口';
  }
  if (/(?:^|\.)baidu\.com$/.test(host)) return '百度搜索';
  if (/(?:^|\.)google\./.test(host)) return 'Google 搜索';
  if (/(?:^|\.)bing\.com$/.test(host)) return '必应搜索';
  if (/(?:^|\.)(so\.com|sogou\.com|sm\.cn|quark\.cn)$/.test(host)) return '其他搜索引擎';
  if (/(?:^|\.)zhihu\.com$/.test(host)) return '知乎';
  if (/(?:^|\.)(weixin\.qq\.com|qq\.com)$/.test(host)) return '微信 / QQ';
  if (/(?:^|\.)(xiaohongshu\.com|xhslink\.com)$/.test(host)) return '小红书';
  if (/(?:^|\.)douyin\.com$/.test(host)) return '抖音';
  if (/(?:^|\.)github\.com$/.test(host)) return 'GitHub';
  return '其他外部来源';
}

export function classifyDevice(uaRaw) {
  const ua = String(uaRaw || '');
  if (/Mobile|Android|iPhone|iPad|iPod|HarmonyOS|MicroMessenger|Windows Phone/i.test(ua)) {
    return '移动端';
  }
  return '桌面端';
}

export function hashVisitor(ip, ua, day, salt) {
  return crypto
    .createHash('sha256')
    .update(`${salt}|${day}|${ip}|${ua}`)
    .digest('hex')
    .slice(0, 16);
}

const NGINX_COMBINED_RE = /^(\S+)\s+\S+\s+\S+\s+\[([^\]]+)\]\s+"([A-Z]+)\s+([^\s"]+)\s+HTTP\/[^"]+"\s+(\d{3})\s+(\d+|-)\s+"([^"]*)"\s+"([^"]*)"/;

export function parseNginxLine(line, { isLegacyShared = false, primaryRoutes = null, salt = 'pinmoo-salt' } = {}) {
  const m = NGINX_COMBINED_RE.exec(line);
  if (!m) return null;
  const [, ip, rawTime, method, rawUrl, statusStr, , referer, ua] = m;
  if (method !== 'GET' && method !== 'HEAD') return null;
  const status = Number(statusStr);
  if (status !== 200 && status !== 304) return null;

  const pagePath = normalizePagePath(rawUrl);
  if (!pagePath || isAssetOrInternalPath(pagePath)) return null;

  const uaInfo = classifyUserAgent(ua);
  const isMachineFile = MACHINE_ROUTES.has(pagePath);

  // Legacy shared access.log carries other vhosts too, so constrain strictly to known pinmooconsulting.com URLs
  if (isLegacyShared) {
    if (primaryRoutes && !primaryRoutes.has(pagePath)) return null;
    if (pagePath === '/' && !uaInfo.isBot && !referer.includes('pinmooconsulting.com') && referer !== '-') {
      // keep external / hits matching domain only if referer isn't explicitly another local service
      if (/pinmoo\.top|zhongkao\.pinmoo/.test(referer)) return null;
    }
  }

  // Human users rarely request sitemap.xml / robots.txt / llms.txt directly as a pageview
  if (!uaInfo.isBot && isMachineFile) return null;

  const parsedTime = parseNginxTime(rawTime);
  if (!parsedTime) return null;

  return {
    ts: parsedTime.iso,
    day: parsedTime.day,
    path: pagePath,
    visitorHash: uaInfo.isBot ? null : hashVisitor(ip, ua, parsedTime.day, salt),
    isBot: uaInfo.isBot ? 1 : 0,
    botName: uaInfo.botName,
    botCategory: uaInfo.botCategory,
    source: uaInfo.isBot ? '爬虫抓取' : classifySource(referer, ua),
    device: uaInfo.isBot ? '爬虫' : classifyDevice(ua)
  };
}

export function parseEventLine(line) {
  if (!line || !line.trim()) return null;
  let row;
  try {
    row = JSON.parse(line);
  } catch {
    return null;
  }
  if (!row || typeof row.time !== 'string' || typeof row.event !== 'string' || typeof row.page !== 'string' || typeof row.placement !== 'string') {
    return null;
  }
  const date = new Date(row.time);
  if (!Number.isFinite(date.valueOf())) return null;
  return {
    ts: date.toISOString(),
    day: toShanghaiDay(date),
    event: row.event,
    page: row.page,
    placement: row.placement
  };
}
