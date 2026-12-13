import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import {
  formatShanghaiShort,
  loadPrimaryMetadata,
  parseEventLine,
  parseNginxLine,
  toShanghaiDay
} from './parser.mjs';

const EVENT_LABELS = {
  page_view: '页面浏览',
  consult_open: '打开微信咨询',
  wechat_copy: '复制微信号',
  phone_click: '点击拨打电话',
  report_open: '点击 GEO 报告',
  resource_download: '下载表格资料'
};

function getStreamId(filePath, isGz) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const chunk = Buffer.alloc(4096);
    const bytesRead = fs.readSync(fd, chunk, 0, chunk.length, 0);
    if (bytesRead === 0) return null;
    const raw = chunk.subarray(0, bytesRead);
    const head = isGz ? zlib.gunzipSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH }) : raw;
    const firstLine = head.toString('utf8').split(/\r?\n/)[0] || '';
    if (!firstLine) return null;
    return crypto.createHash('sha256').update(firstLine).digest('hex').slice(0, 24);
  } catch {
    // Fallback to streaming unzip first line if partial block cannot sync-flush cleanly
    return new Promise((resolve) => {
      const inp = fs.createReadStream(filePath);
      const stream = isGz ? inp.pipe(zlib.createGunzip()) : inp;
      const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
      let done = false;
      rl.once('line', (line) => {
        done = true;
        rl.close();
        stream.destroy();
        inp.destroy();
        resolve(line ? crypto.createHash('sha256').update(line).digest('hex').slice(0, 24) : null);
      });
      const finishEmpty = () => {
        if (!done) {
          done = true;
          resolve(null);
        }
      };
      rl.once('close', finishEmpty);
      stream.once('error', finishEmpty);
      inp.once('error', finishEmpty);
    });
  } finally {
    fs.closeSync(fd);
  }
}

async function readStreamLinesFromOffset(filePath, isGz, startLine, onLine) {
  const inp = fs.createReadStream(filePath);
  const stream = isGz ? inp.pipe(zlib.createGunzip()) : inp;
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let lineNo = 0;
  try {
    for await (const line of rl) {
      lineNo++;
      if (lineNo <= startLine) continue;
      if (line) await onLine(line, lineNo);
    }
  } finally {
    rl.close();
    stream.destroy();
    inp.destroy();
  }
  return lineNo;
}

export class StatsStore {
  constructor({ dbPath, nginxLogDir, eventsLogDir, distDir, salt }) {
    this.dbPath = dbPath;
    this.nginxLogDir = nginxLogDir;
    this.eventsLogDir = eventsLogDir;
    this.distDir = distDir;
    this.salt = salt || 'pinmoo-stats-default-salt';
    fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
    this.meta = loadPrimaryMetadata(distDir);
  }

  initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS import_state (
        stream_id TEXT PRIMARY KEY,
        source_kind TEXT NOT NULL,
        last_path TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        mtime_ms INTEGER NOT NULL,
        lines_done INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS page_hits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stream_id TEXT NOT NULL,
        line_no INTEGER NOT NULL,
        source_kind TEXT NOT NULL,
        ts TEXT NOT NULL,
        day TEXT NOT NULL,
        path TEXT NOT NULL,
        visitor_hash TEXT,
        is_bot INTEGER NOT NULL,
        bot_name TEXT,
        bot_category TEXT,
        source TEXT NOT NULL,
        device TEXT NOT NULL,
        UNIQUE(stream_id, line_no)
      );
      CREATE INDEX IF NOT EXISTS idx_page_hits_day_bot ON page_hits(day, is_bot);
      CREATE INDEX IF NOT EXISTS idx_page_hits_ts ON page_hits(ts);
      CREATE INDEX IF NOT EXISTS idx_page_hits_path ON page_hits(path);
      CREATE TABLE IF NOT EXISTS event_hits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stream_id TEXT NOT NULL,
        line_no INTEGER NOT NULL,
        ts TEXT NOT NULL,
        day TEXT NOT NULL,
        event TEXT NOT NULL,
        page TEXT NOT NULL,
        placement TEXT NOT NULL,
        UNIQUE(stream_id, line_no)
      );
      CREATE INDEX IF NOT EXISTS idx_event_hits_day_event ON event_hits(day, event);
    `);
  }

  close() {
    this.db.close();
  }

  reloadMetadata() {
    this.meta = loadPrimaryMetadata(this.distDir);
  }

  listMatchingFiles(dir, prefix) {
    if (!dir || !fs.existsSync(dir)) return [];
    return fs.readdirSync(dir)
      .filter((name) => name === prefix || name.startsWith(prefix + '.') || name.startsWith(prefix + '-'))
      .map((name) => path.join(dir, name))
      .filter((p) => {
        try { return fs.statSync(p).isFile(); } catch { return false; }
      })
      .sort((a, b) => {
        // Import rotated archives oldest-first, active log last
        const aBase = path.basename(a) === prefix ? 1 : 0;
        const bBase = path.basename(b) === prefix ? 1 : 0;
        if (aBase !== bBase) return aBase - bBase;
        return a.localeCompare(b);
      });
  }

  async sync() {
    this.reloadMetadata();
    const getState = this.db.prepare('SELECT stream_id, file_size, mtime_ms, lines_done FROM import_state WHERE stream_id = ?');
    const upsertState = this.db.prepare(`
      INSERT INTO import_state (stream_id, source_kind, last_path, file_size, mtime_ms, lines_done, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(stream_id) DO UPDATE SET
        last_path = excluded.last_path,
        file_size = excluded.file_size,
        mtime_ms = excluded.mtime_ms,
        lines_done = excluded.lines_done,
        updated_at = excluded.updated_at
    `);
    const insertHit = this.db.prepare(`
      INSERT OR IGNORE INTO page_hits (stream_id, line_no, source_kind, ts, day, path, visitor_hash, is_bot, bot_name, bot_category, source, device)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertEvent = this.db.prepare(`
      INSERT OR IGNORE INTO event_hits (stream_id, line_no, ts, day, event, page, placement)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    let insertedHits = 0;
    let insertedEvents = 0;

    // 1. Primary dedicated Nginx logs first so we know the exact handoff timestamp
    const primaryFiles = this.listMatchingFiles(this.nginxLogDir, 'pinmoo-primary-access.log');
    for (const filePath of primaryFiles) {
      insertedHits += await this.importNginxFile(filePath, 'primary', null, { getState, upsertState, insertHit });
    }

    const minPrimaryTs = this.db.prepare("SELECT MIN(ts) AS min_ts FROM page_hits WHERE source_kind = 'primary'").get()?.min_ts || null;

    // 2. Legacy shared Nginx logs (only before dedicated log starts, filtered to known primary routes)
    const legacyFiles = this.listMatchingFiles(this.nginxLogDir, 'access.log');
    for (const filePath of legacyFiles) {
      insertedHits += await this.importNginxFile(filePath, 'legacy', minPrimaryTs, { getState, upsertState, insertHit });
    }

    // 3. Pinmoo events logs
    const eventFiles = this.listMatchingFiles(this.eventsLogDir, 'events.log');
    for (const filePath of eventFiles) {
      insertedEvents += await this.importEventFile(filePath, { getState, upsertState, insertEvent });
    }

    // Prune records older than 90 days to bound SQLite storage cleanly
    const cutoff90 = toShanghaiDay(new Date(Date.now() - 90 * 86400 * 1000));
    this.db.prepare('DELETE FROM page_hits WHERE day < ?').run(cutoff90);
    this.db.prepare('DELETE FROM event_hits WHERE day < ?').run(cutoff90);

    return { insertedHits, insertedEvents, syncedAt: new Date().toISOString() };
  }

  async importNginxFile(filePath, sourceKind, cutoffTs, { getState, upsertState, insertHit }) {
    const stat = fs.statSync(filePath);
    if (stat.size === 0) return 0;
    const isGz = filePath.endsWith('.gz');
    const rawId = await getStreamId(filePath, isGz);
    if (!rawId) return 0;
    const streamId = `${sourceKind}:${rawId}`;

    const prev = getState.get(streamId);
    if (prev && prev.file_size === stat.size && Math.round(prev.mtime_ms) === Math.round(stat.mtimeMs)) {
      return 0;
    }
    const startLine = prev ? prev.lines_done : 0;
    const batch = [];
    const totalLines = await readStreamLinesFromOffset(filePath, isGz, startLine, (line, lineNo) => {
      const parsed = parseNginxLine(line, {
        isLegacyShared: sourceKind === 'legacy',
        primaryRoutes: this.meta.routes,
        salt: this.salt
      });
      if (!parsed) return;
      if (cutoffTs && parsed.ts >= cutoffTs) return;
      batch.push({ lineNo, parsed });
    });

    if (batch.length) {
      this.db.exec('BEGIN');
      try {
        for (const { lineNo, parsed } of batch) {
          insertHit.run(
            streamId,
            lineNo,
            sourceKind,
            parsed.ts,
            parsed.day,
            parsed.path,
            parsed.visitorHash,
            parsed.isBot,
            parsed.botName,
            parsed.botCategory,
            parsed.source,
            parsed.device
          );
        }
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }
    upsertState.run(streamId, sourceKind, filePath, stat.size, Math.round(stat.mtimeMs), totalLines, new Date().toISOString());
    return batch.length;
  }

  async importEventFile(filePath, { getState, upsertState, insertEvent }) {
    const stat = fs.statSync(filePath);
    if (stat.size === 0) return 0;
    const isGz = filePath.endsWith('.gz');
    const rawId = await getStreamId(filePath, isGz);
    if (!rawId) return 0;
    const streamId = `events:${rawId}`;

    const prev = getState.get(streamId);
    if (prev && prev.file_size === stat.size && Math.round(prev.mtime_ms) === Math.round(stat.mtimeMs)) {
      return 0;
    }
    const startLine = prev ? prev.lines_done : 0;
    const batch = [];
    const totalLines = await readStreamLinesFromOffset(filePath, isGz, startLine, (line, lineNo) => {
      const parsed = parseEventLine(line);
      if (parsed) batch.push({ lineNo, parsed });
    });

    if (batch.length) {
      this.db.exec('BEGIN');
      try {
        for (const { lineNo, parsed } of batch) {
          insertEvent.run(streamId, lineNo, parsed.ts, parsed.day, parsed.event, parsed.page, parsed.placement);
        }
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }
    upsertState.run(streamId, 'events', filePath, stat.size, Math.round(stat.mtimeMs), totalLines, new Date().toISOString());
    return batch.length;
  }

  pageLabel(urlPath) {
    return this.meta.titles.get(urlPath) || urlPath;
  }

  resolveEventTarget(pageId) {
    const route = this.meta.pageIdToRoute.get(pageId);
    if (route) {
      return { path: route, title: this.pageLabel(route) };
    }
    return { path: null, title: pageId };
  }

  getSummary(days = 7) {
    const allowedDays = [1, 7, 14, 30].includes(Number(days)) ? Number(days) : 7;
    const endDay = toShanghaiDay(new Date());
    const startDay = toShanghaiDay(new Date(Date.now() - (allowedDays - 1) * 86400 * 1000));

    // Build full list of calendar days in range
    const dateLabels = [];
    for (let i = allowedDays - 1; i >= 0; i--) {
      dateLabels.push(toShanghaiDay(new Date(Date.now() - i * 86400 * 1000)));
    }

    const humanAgg = this.db.prepare(`
      SELECT
        COUNT(*) AS pv,
        COUNT(DISTINCT visitor_hash) AS uv,
        COUNT(DISTINCT path) AS pages
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 0
    `).get(startDay, endDay);

    const botAgg = this.db.prepare(`
      SELECT COUNT(*) AS hits
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1
    `).get(startDay, endDay);

    const aiLiveAgg = this.db.prepare(`
      SELECT COUNT(*) AS hits
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1 AND bot_name IN ('ChatGPT-User', 'Perplexity-User')
    `).get(startDay, endDay);

    const baiduAgg = this.db.prepare(`
      SELECT COUNT(*) AS hits
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1 AND bot_name = 'Baiduspider'
    `).get(startDay, endDay);

    const searchHumanAgg = this.db.prepare(`
      SELECT COUNT(*) AS pv
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 0
        AND source IN ('百度搜索', 'Google 搜索', '必应搜索', '其他搜索引擎', 'AI 搜索入口')
    `).get(startDay, endDay);

    const aiLiveBots = this.db.prepare(`
      SELECT bot_name AS name, COUNT(*) AS hits, MAX(ts) AS last_seen
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1 AND bot_name IN ('ChatGPT-User', 'Perplexity-User')
      GROUP BY bot_name
      ORDER BY hits DESC
    `).all(startDay, endDay).map((r) => ({
      ...r,
      lastSeenText: formatShanghaiShort(r.last_seen)
    }));

    const aiLivePages = this.db.prepare(`
      SELECT path, COUNT(*) AS hits, MAX(ts) AS last_seen
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1 AND bot_name IN ('ChatGPT-User', 'Perplexity-User')
      GROUP BY path
      ORDER BY hits DESC, last_seen DESC
      LIMIT 10
    `).all(startDay, endDay).map((r) => ({
      ...r,
      title: this.pageLabel(r.path),
      lastSeenText: formatShanghaiShort(r.last_seen)
    }));

    const machineEntryPaths = ['/llms.txt', '/llms-full.txt', '/ai-context.json', '/pinmoo-profile.json', '/knowledge-index.json'];
    const machineEntryRows = this.db.prepare(`
      SELECT path, COUNT(*) AS hits, MAX(ts) AS last_seen
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1
        AND path IN ('/llms.txt', '/llms-full.txt', '/ai-context.json', '/pinmoo-profile.json', '/knowledge-index.json')
      GROUP BY path
    `).all(startDay, endDay);
    const machineEntryMap = new Map(machineEntryRows.map((r) => [r.path, r]));
    const aiEntrySummary = machineEntryPaths.map((p) => {
      const row = machineEntryMap.get(p);
      return {
        path: p,
        title: this.pageLabel(p),
        hits: row?.hits || 0,
        lastSeenText: row?.last_seen ? formatShanghaiShort(row.last_seen) : '暂未抓取'
      };
    });

    const eventTotalsRows = this.db.prepare(`
      SELECT event, COUNT(*) AS count
      FROM event_hits
      WHERE day BETWEEN ? AND ?
      GROUP BY event
    `).all(startDay, endDay);

    const eventTotals = Object.fromEntries(Object.keys(EVENT_LABELS).map((k) => [k, 0]));
    for (const r of eventTotalsRows) {
      eventTotals[r.event] = r.count;
    }
    const conversionCount =
      eventTotals.consult_open +
      eventTotals.wechat_copy +
      eventTotals.phone_click +
      eventTotals.report_open +
      eventTotals.resource_download;

    const dailyPageRows = this.db.prepare(`
      SELECT
        day,
        SUM(CASE WHEN is_bot = 0 THEN 1 ELSE 0 END) AS human_pv,
        COUNT(DISTINCT CASE WHEN is_bot = 0 THEN visitor_hash END) AS human_uv,
        SUM(CASE WHEN is_bot = 1 THEN 1 ELSE 0 END) AS bot_hits
      FROM page_hits
      WHERE day BETWEEN ? AND ?
      GROUP BY day
    `).all(startDay, endDay);
    const dailyPageMap = new Map(dailyPageRows.map((r) => [r.day, r]));

    const dailyEventRows = this.db.prepare(`
      SELECT
        day,
        SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END) AS event_pv,
        SUM(CASE WHEN event != 'page_view' THEN 1 ELSE 0 END) AS conversions
      FROM event_hits
      WHERE day BETWEEN ? AND ?
      GROUP BY day
    `).all(startDay, endDay);
    const dailyEventMap = new Map(dailyEventRows.map((r) => [r.day, r]));

    const daily = dateLabels.map((day) => {
      const p = dailyPageMap.get(day);
      const e = dailyEventMap.get(day);
      return {
        day,
        shortDay: day.slice(5),
        humanPv: p?.human_pv || 0,
        humanUv: p?.human_uv || 0,
        botHits: p?.bot_hits || 0,
        eventPv: e?.event_pv || 0,
        conversions: e?.conversions || 0
      };
    });

    const sources = this.db.prepare(`
      SELECT source, COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 0
      GROUP BY source
      ORDER BY pv DESC
    `).all(startDay, endDay);

    const devices = this.db.prepare(`
      SELECT device, COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 0
      GROUP BY device
      ORDER BY pv DESC
    `).all(startDay, endDay);

    const topPages = this.db.prepare(`
      SELECT path, COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 0
      GROUP BY path
      ORDER BY pv DESC
      LIMIT 15
    `).all(startDay, endDay).map((r) => ({
      ...r,
      title: this.pageLabel(r.path)
    }));

    const topEventPages = this.db.prepare(`
      SELECT
        page,
        SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END) AS event_pv,
        SUM(CASE WHEN event != 'page_view' THEN 1 ELSE 0 END) AS conversions
      FROM event_hits
      WHERE day BETWEEN ? AND ?
      GROUP BY page
      ORDER BY event_pv DESC, conversions DESC
      LIMIT 15
    `).all(startDay, endDay).map((r) => {
      const target = this.resolveEventTarget(r.page);
      return {
        pageId: r.page,
        path: target.path,
        title: target.title,
        eventPv: r.event_pv,
        conversions: r.conversions
      };
    });

    const conversionBreakdown = Object.entries(EVENT_LABELS).map(([key, label]) => ({
      event: key,
      label,
      count: eventTotals[key] || 0
    }));

    const crawlers = this.db.prepare(`
      SELECT
        bot_name AS name,
        bot_category AS category,
        COUNT(*) AS hits,
        MAX(ts) AS last_seen
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1
      GROUP BY bot_name, bot_category
      ORDER BY hits DESC
      LIMIT 20
    `).all(startDay, endDay).map((r) => ({
      ...r,
      lastSeenText: formatShanghaiShort(r.last_seen)
    }));

    const crawlerTopPages = this.db.prepare(`
      SELECT path, COUNT(*) AS hits
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 1
      GROUP BY path
      ORDER BY hits DESC
      LIMIT 10
    `).all(startDay, endDay).map((r) => ({
      ...r,
      title: this.pageLabel(r.path)
    }));

    const recentVisits = this.db.prepare(`
      SELECT ts, path, source, device
      FROM page_hits
      WHERE day BETWEEN ? AND ? AND is_bot = 0
      ORDER BY ts DESC
      LIMIT 25
    `).all(startDay, endDay).map((r) => ({
      timeText: formatShanghaiShort(r.ts),
      path: r.path,
      title: this.pageLabel(r.path),
      source: r.source,
      device: r.device
    }));

    const coverage = this.db.prepare(`
      SELECT
        MIN(CASE WHEN source_kind = 'primary' THEN day END) AS primary_from,
        MIN(CASE WHEN source_kind = 'legacy' THEN day END) AS legacy_from,
        MAX(ts) AS latest_nginx_ts
      FROM page_hits
    `).get();
    const eventsCoverage = this.db.prepare('SELECT MIN(day) AS from_day, MAX(day) AS to_day, MAX(ts) AS latest_ts FROM event_hits').get();

    return {
      generatedAt: new Date().toISOString(),
      generatedAtText: formatShanghaiShort(new Date().toISOString()),
      days: allowedDays,
      range: { startDay, endDay },
      kpis: {
        humanPv: humanAgg?.pv || 0,
        humanUv: humanAgg?.uv || 0,
        activePages: humanAgg?.pages || 0,
        conversions: conversionCount,
        eventPageViews: eventTotals.page_view || 0,
        botHits: botAgg?.hits || 0,
        aiLiveHits: aiLiveAgg?.hits || 0,
        baiduHits: baiduAgg?.hits || 0,
        searchHumanPv: searchHumanAgg?.pv || 0
      },
      daily,
      conversionBreakdown,
      sources,
      devices,
      topPages,
      topEventPages,
      crawlers,
      crawlerTopPages,
      aiLiveBots,
      aiLivePages,
      aiEntrySummary,
      recentVisits,
      coverage: {
        primaryNginxFrom: coverage?.primary_from || null,
        legacyNginxFrom: coverage?.legacy_from || null,
        latestNginxText: coverage?.latest_nginx_ts ? formatShanghaiShort(coverage.latest_nginx_ts) : null,
        eventsFrom: eventsCoverage?.from_day || null,
        eventsTo: eventsCoverage?.to_day || null
      }
    };
  }
}
