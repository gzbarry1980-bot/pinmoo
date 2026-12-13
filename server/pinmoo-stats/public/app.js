const VIEW = document.body.dataset.view;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function emptyBox(message) {
  return el('p', 'empty-state', message);
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString('zh-CN');
}

function renderLogin() {
  const form = document.getElementById('loginForm');
  const errBox = document.getElementById('loginError');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.textContent = '';
    const data = new FormData(form);
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const res = await fetch('/stats/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: String(data.get('username') || ''),
          password: String(data.get('password') || '')
        })
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        errBox.textContent = body.error || '登录失败，请检查账号和密码。';
        return;
      }
      location.reload();
    } catch {
      errBox.textContent = '网络请求失败，请稍后重试。';
    } finally {
      btn.disabled = false;
    }
  });
}

function renderTrendChart(container, daily) {
  container.replaceChildren();
  if (!daily || !daily.length) {
    container.appendChild(emptyBox('当前区间暂无趋势数据。'));
    return;
  }
  const ns = 'http://www.w3.org/2000/svg';
  const w = 780;
  const h = 220;
  const padL = 42;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(4, ...daily.map((d) => Math.max(d.humanPv, d.botHits)));
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('class', 'chart-svg');

  // Grid lines
  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH * i) / 4;
    const val = Math.round(maxVal * (1 - i / 4));
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', padL);
    line.setAttribute('x2', w - padR);
    line.setAttribute('y1', y);
    line.setAttribute('y2', y);
    line.setAttribute('stroke', '#edf0f5');
    svg.appendChild(line);

    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('x', padL - 6);
    lbl.setAttribute('y', y + 4);
    lbl.setAttribute('text-anchor', 'end');
    lbl.setAttribute('font-size', '11');
    lbl.setAttribute('fill', '#6b7482');
    lbl.textContent = String(val);
    svg.appendChild(lbl);
  }

  const slot = plotW / daily.length;
  const barW = Math.max(4, Math.min(24, slot * 0.48));
  const uvPoints = [];
  const labelEvery = daily.length > 15 ? 3 : daily.length > 8 ? 2 : 1;

  daily.forEach((d, i) => {
    const cx = padL + slot * i + slot / 2;
    const pvH = (d.humanPv / maxVal) * plotH;
    const pvY = padT + plotH - pvH;

    // Bot thin backdrop bar
    const botH = (d.botHits / maxVal) * plotH;
    const botRect = document.createElementNS(ns, 'rect');
    botRect.setAttribute('x', cx - barW * 0.62);
    botRect.setAttribute('y', padT + plotH - botH);
    botRect.setAttribute('width', Math.max(2, barW * 0.35));
    botRect.setAttribute('height', Math.max(0, botH));
    botRect.setAttribute('rx', '2');
    botRect.setAttribute('fill', '#cbd5e1');
    svg.appendChild(botRect);

    // Human PV bar
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', cx - barW / 2);
    rect.setAttribute('y', pvY);
    rect.setAttribute('width', barW);
    rect.setAttribute('height', Math.max(0, pvH));
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', '#c6352f');
    const title = document.createElementNS(ns, 'title');
    title.textContent = `${d.day}\n真人 PV：${d.humanPv}｜UV 估算：${d.humanUv}｜爬虫：${d.botHits}｜转化动作：${d.conversions}`;
    rect.appendChild(title);
    svg.appendChild(rect);

    const uvY = padT + plotH - (d.humanUv / maxVal) * plotH;
    uvPoints.push(`${cx.toFixed(1)},${uvY.toFixed(1)}`);

    if (i % labelEvery === 0 || i === daily.length - 1) {
      const xl = document.createElementNS(ns, 'text');
      xl.setAttribute('x', cx);
      xl.setAttribute('y', h - 10);
      xl.setAttribute('text-anchor', 'middle');
      xl.setAttribute('font-size', '11');
      xl.setAttribute('fill', '#5c6573');
      xl.textContent = d.shortDay;
      svg.appendChild(xl);
    }
  });

  if (uvPoints.length > 1) {
    const poly = document.createElementNS(ns, 'polyline');
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', '#171d26');
    poly.setAttribute('stroke-width', '2');
    poly.setAttribute('points', uvPoints.join(' '));
    svg.appendChild(poly);
  }

  container.appendChild(svg);
}

function renderBars(container, items, labelKey, valueKey, secondaryKey, emptyMsg) {
  container.replaceChildren();
  if (!items || !items.length) {
    container.appendChild(emptyBox(emptyMsg));
    return;
  }
  const maxVal = Math.max(1, ...items.map((x) => x[valueKey] || 0));
  for (const item of items) {
    const row = el('div', 'bar-row');
    const meta = el('div', 'bar-meta');
    meta.appendChild(el('strong', '', item[labelKey]));
    const sub = secondaryKey ? `${fmtNum(item[valueKey])}（UV ${fmtNum(item[secondaryKey])}）` : fmtNum(item[valueKey]);
    meta.appendChild(el('span', '', sub));
    row.appendChild(meta);

    const track = el('div', 'bar-track');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${Math.max(4, Math.round(((item[valueKey] || 0) / maxVal) * 100))}%`;
    track.appendChild(fill);
    row.appendChild(track);
    container.appendChild(row);
  }
}

function buildTable(headers, rows) {
  const table = el('table', 'data-table');
  const thead = document.createElement('thead');
  const htr = document.createElement('tr');
  headers.forEach((h) => {
    htr.appendChild(el('th', h.num ? 'num' : '', h.label));
  });
  thead.appendChild(htr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const r of rows) {
    const tr = document.createElement('tr');
    r.forEach((cell, idx) => {
      const td = el('td', headers[idx].num ? 'num' : '');
      if (cell instanceof Node) td.appendChild(cell);
      else td.textContent = String(cell ?? '');
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  return table;
}

function makePageCell(title, pagePath) {
  const box = el('div');
  if (pagePath) {
    const a = el('a', 'page-title-link', title || pagePath);
    a.href = pagePath;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    box.appendChild(a);
    if (title && title !== pagePath) box.appendChild(el('span', 'page-subpath', pagePath));
  } else {
    box.appendChild(el('span', 'page-title-link', title));
  }
  return box;
}

function renderSummary(data) {
  document.getElementById('kpiPv').textContent = fmtNum(data.kpis.humanPv);
  document.getElementById('kpiPvSub').textContent = `覆盖 ${fmtNum(data.kpis.activePages)} 个受访页面（不含爬虫）`;
  document.getElementById('kpiUv').textContent = fmtNum(data.kpis.humanUv);
  document.getElementById('kpiConv').textContent = fmtNum(data.kpis.conversions);
  document.getElementById('kpiConvSub').textContent = `事件记录浏览器 PV：${fmtNum(data.kpis.eventPageViews)}`;
  document.getElementById('kpiBots').textContent = fmtNum(data.kpis.botHits);
  const aiLiveEl = document.getElementById('kpiAiLive');
  if (aiLiveEl) aiLiveEl.textContent = fmtNum(data.kpis.aiLiveHits);
  const aiLiveSub = document.getElementById('kpiAiLiveSub');
  if (aiLiveSub) {
    const botParts = (data.aiLiveBots || []).map((b) => `${b.name} ${fmtNum(b.hits)}`);
    aiLiveSub.textContent = botParts.length ? botParts.join(' · ') : 'ChatGPT-User / Perplexity-User 暂无';
  }
  const baiduEl = document.getElementById('kpiBaidu');
  if (baiduEl) baiduEl.textContent = `${fmtNum(data.kpis.baiduHits)} / ${fmtNum(data.kpis.searchHumanPv)}`;
  const baiduSub = document.getElementById('kpiBaiduSub');
  if (baiduSub) baiduSub.textContent = `Baiduspider ${fmtNum(data.kpis.baiduHits)} · 搜索/AI 来访 ${fmtNum(data.kpis.searchHumanPv)}`;
  document.getElementById('syncTimeText').textContent = `最近同步：${data.generatedAtText}`;

  const cov = data.coverage || {};
  document.getElementById('coverageText').textContent = `统计区间 ${data.range.startDay} 至 ${data.range.endDay}（上海时间）`;

  const notice = document.getElementById('noticeBanner');
  const parts = [];
  if (cov.primaryNginxFrom) parts.push(`主站专属日志自 ${cov.primaryNginxFrom} 起完整采集`);
  if (cov.legacyNginxFrom) parts.push(`此前（${cov.legacyNginxFrom} 起）已按官方站点地图白名单回填历史日志`);
  if (cov.eventsFrom) parts.push(`行为事件日志覆盖 ${cov.eventsFrom} 至 ${cov.eventsTo}`);
  parts.push('注：UV 为按日匿名哈希去重估算，部分记录可能包含内部验收访问。');
  notice.textContent = parts.join('；');

  renderTrendChart(document.getElementById('trendChart'), data.daily);

  // Events breakdown
  const evWrap = document.getElementById('eventsTableWrap');
  evWrap.replaceChildren();
  evWrap.appendChild(buildTable(
    [{ label: '交互行为' }, { label: '触发次数', num: true }],
    data.conversionBreakdown.map((item) => [item.label, fmtNum(item.count)])
  ));

  // Sources
  renderBars(document.getElementById('sourcesWrap'), data.sources, 'source', 'pv', 'uv', '当前区间暂无来源记录。');

  // Top pages (Nginx human)
  const tpWrap = document.getElementById('topPagesWrap');
  tpWrap.replaceChildren();
  if (!data.topPages.length) {
    tpWrap.appendChild(emptyBox('当前区间暂无页面访问记录。'));
  } else {
    tpWrap.appendChild(buildTable(
      [{ label: '页面' }, { label: 'PV', num: true }, { label: 'UV', num: true }],
      data.topPages.map((p) => [makePageCell(p.title, p.path), fmtNum(p.pv), fmtNum(p.uv)])
    ));
  }

  // Top event pages
  const epWrap = document.getElementById('topEventPagesWrap');
  epWrap.replaceChildren();
  if (!data.topEventPages.length) {
    epWrap.appendChild(emptyBox('当前区间暂无行为事件记录。'));
  } else {
    epWrap.appendChild(buildTable(
      [{ label: '页面' }, { label: '浏览事件', num: true }, { label: '咨询/转化', num: true }],
      data.topEventPages.map((p) => [makePageCell(p.title, p.path), fmtNum(p.eventPv), fmtNum(p.conversions)])
    ));
  }

  // Crawlers
  const crWrap = document.getElementById('crawlersWrap');
  crWrap.replaceChildren();
  if (!data.crawlers.length) {
    crWrap.appendChild(emptyBox('当前区间暂未观测到 AI 或搜索引擎爬虫抓取。'));
  } else {
    crWrap.appendChild(buildTable(
      [{ label: '爬虫名称' }, { label: '类型' }, { label: '抓取数', num: true }, { label: '最近抓取', num: true }],
      data.crawlers.map((c) => {
        const tag = el('span', c.category.startsWith('AI') ? 'tag tag-ai' : 'tag', c.category);
        return [c.name, tag, fmtNum(c.hits), c.lastSeenText];
      })
    ));
  }

  // Crawler top pages
  const cpWrap = document.getElementById('crawlerPagesWrap');
  cpWrap.replaceChildren();
  if (!data.crawlerTopPages.length) {
    cpWrap.appendChild(emptyBox('暂无爬虫抓取页面记录。'));
  } else {
    cpWrap.appendChild(buildTable(
      [{ label: '被抓取页面 / GEO 入口' }, { label: '抓取次数', num: true }],
      data.crawlerTopPages.map((p) => [makePageCell(p.title, p.path), fmtNum(p.hits)])
    ));
  }

  // AI live reads (ChatGPT-User / Perplexity-User)
  const aiLiveWrap = document.getElementById('aiLivePagesWrap');
  if (aiLiveWrap) {
    aiLiveWrap.replaceChildren();
    if (!data.aiLivePages?.length) {
      aiLiveWrap.appendChild(emptyBox('当前区间暂未观测到 AI 用户实时查阅页面。'));
    } else {
      aiLiveWrap.appendChild(buildTable(
        [{ label: '实时查阅页面' }, { label: '次数', num: true }, { label: '最近触发', num: true }],
        data.aiLivePages.map((p) => [makePageCell(p.title, p.path), fmtNum(p.hits), p.lastSeenText])
      ));
    }
  }

  // AI machine-readable entrypoints
  const aiEntriesWrap = document.getElementById('aiEntriesWrap');
  if (aiEntriesWrap) {
    aiEntriesWrap.replaceChildren();
    if (!data.aiEntrySummary?.length) {
      aiEntriesWrap.appendChild(emptyBox('暂无 AI 机器入口记录。'));
    } else {
      aiEntriesWrap.appendChild(buildTable(
        [{ label: 'AI 入口文件' }, { label: '抓取数', num: true }, { label: '最近抓取', num: true }],
        data.aiEntrySummary.map((p) => [makePageCell(p.title, p.path), fmtNum(p.hits), p.lastSeenText])
      ));
    }
  }

  // Devices
  renderBars(document.getElementById('devicesWrap'), data.devices, 'device', 'pv', 'uv', '暂无设备统计。');

  // Recent human visits
  const recWrap = document.getElementById('recentWrap');
  recWrap.replaceChildren();
  if (!data.recentVisits.length) {
    recWrap.appendChild(emptyBox('暂无真人来访记录。'));
  } else {
    recWrap.appendChild(buildTable(
      [{ label: '时间' }, { label: '受访页面' }, { label: '来源' }, { label: '设备' }],
      data.recentVisits.map((v) => [v.timeText, makePageCell(v.title, v.path), v.source, v.device])
    ));
  }
}

function renderDashboard() {
  let currentDays = 7;
  const tabs = [...document.querySelectorAll('.range-tab')];
  const refreshBtn = document.getElementById('refreshBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  const load = async (days, forceSync = false) => {
    currentDays = days;
    tabs.forEach((t) => t.classList.toggle('active', Number(t.dataset.days) === days));
    if (forceSync) refreshBtn.disabled = true;
    try {
      const res = forceSync
        ? await fetch(`/stats/api/refresh?days=${days}`, { method: 'POST' })
        : await fetch(`/stats/api/summary?days=${days}`);
      if (res.status === 401) {
        location.reload();
        return;
      }
      const payload = await res.json();
      renderSummary(forceSync ? payload.summary : payload);
    } finally {
      refreshBtn.disabled = false;
    }
  };

  tabs.forEach((t) => t.addEventListener('click', () => load(Number(t.dataset.days))));
  refreshBtn?.addEventListener('click', () => load(currentDays, true));
  logoutBtn?.addEventListener('click', async () => {
    await fetch('/stats/logout', { method: 'POST' });
    location.reload();
  });

  load(7, false);
}

if (VIEW === 'login') renderLogin();
else if (VIEW === 'dashboard') renderDashboard();
