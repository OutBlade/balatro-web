// Collects the events from usage.js and serves the dashboard. Runs on Cloudflare's free plan.
import dashboard from './dashboard.html';

const MAX_BODY = 60_000;
const MAX_EVENTS = 100;
const KEEP_DAYS = 180;
const NAME = /^[a-z0-9_:.-]{0,50}$/i;

const int = (v, max) => (Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), max) : null);

function cleanKeys(keys) {
  if (!keys || typeof keys !== 'object') return null;
  const entries = Object.entries(keys).slice(0, 12)
    .filter(([k, n]) => /^[a-z]{1,10}$/i.test(k) && int(n, 100_000));
  return entries.length ? JSON.stringify(Object.fromEntries(entries.map(([k, n]) => [k, int(n, 100_000)]))) : null;
}

async function collect(request, env) {
  if (request.headers.get('Origin') !== env.ALLOWED_ORIGIN) return new Response(null, { status: 403 });
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });

  let batch;
  try { batch = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  if (!/^[0-9a-f]{24}$/.test(batch?.sid) || !['touch', 'desktop'].includes(batch.device) ||
      !/^[0-9.]{1,10}$/.test(batch.version) || !Array.isArray(batch.events)) {
    return new Response(null, { status: 400 });
  }

  const insert = env.DB.prepare(
    `INSERT OR IGNORE INTO events (sid, seq, kind, screen, target, ms, ante, x, y, keys)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const rows = batch.events.slice(0, MAX_EVENTS)
    .filter(e => e && ['screen', 'click'].includes(e.kind) && int(e.seq, 1e6) !== null &&
                 NAME.test(e.screen ?? '') && NAME.test(e.target ?? ''))
    .map(e => insert.bind(batch.sid, int(e.seq, 1e6), e.kind, e.screen ?? '', e.target ?? '',
      int(e.ms, 86_400_000), int(e.ante, 99), int(e.x, 239), int(e.y, 159), cleanKeys(e.keys)));

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO sessions (sid, at, device, version, load_ms) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (sid) DO UPDATE SET load_ms = COALESCE(load_ms, excluded.load_ms)`)
      .bind(batch.sid, Math.floor(Date.now() / 1000), batch.device, batch.version, int(batch.load, 3_600_000)),
    ...rows,
  ]);
  return new Response(null, { status: 204 });
}

async function authorized(request, env) {
  if (!env.STATS_KEY) return false;
  const hash = async s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const given = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  return crypto.subtle.timingSafeEqual(await hash(given), await hash(env.STATS_KEY));
}

async function stats(request, env) {
  if (!(await authorized(request, env))) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const since = Math.floor(Date.now() / 1000) - (int(Number(params.get('days')), KEEP_DAYS) || 30) * 86400;
  const device = params.get('device') || '%';

  const s = `s AS (SELECT * FROM sessions WHERE at >= ?1 AND device LIKE ?2)`;
  const v = `v AS (SELECT e.* FROM events e JOIN s USING (sid) WHERE e.kind = 'screen')`;
  const queries = {
    totals: `WITH ${s}, ${v},
      p AS (SELECT sid, SUM(ms) ms FROM v GROUP BY sid),
      r AS (SELECT ms, ROW_NUMBER() OVER (ORDER BY ms) i, COUNT(*) OVER () n FROM p),
      l AS (SELECT load_ms, ROW_NUMBER() OVER (ORDER BY load_ms) i, COUNT(*) OVER () n FROM s WHERE load_ms IS NOT NULL)
      SELECT (SELECT COUNT(*) FROM s) sessions,
             (SELECT COUNT(*) FROM s WHERE load_ms IS NOT NULL) started,
             (SELECT ms FROM r WHERE i = (n + 1) / 2) median_ms,
             (SELECT load_ms FROM l WHERE i = (n + 1) / 2) median_load`,
    screens: `WITH ${s}, ${v},
      parts AS (SELECT sid, screen, ms, SUM(target != 'resumed') OVER (PARTITION BY sid, screen ORDER BY seq) stay FROM v),
      stays AS (SELECT screen, SUM(ms) ms FROM parts GROUP BY sid, screen, stay),
      m AS (SELECT screen, ms, ROW_NUMBER() OVER (PARTITION BY screen ORDER BY ms) i,
                   COUNT(*) OVER (PARTITION BY screen) n FROM stays),
      last AS (SELECT screen, COUNT(*) quits FROM
                (SELECT screen, ROW_NUMBER() OVER (PARTITION BY sid ORDER BY seq DESC) i FROM v) WHERE i = 1 GROUP BY screen)
      SELECT v.screen, SUM(v.ms) ms, SUM(v.target != 'resumed') visits, COUNT(DISTINCT v.sid) sessions,
             (SELECT ms FROM m WHERE m.screen = v.screen AND i = (n + 1) / 2) median_ms,
             COALESCE((SELECT quits FROM last WHERE last.screen = v.screen), 0) quits
      FROM v GROUP BY v.screen ORDER BY 2 DESC`,
    keys: `WITH ${s}, ${v}
      SELECT screen, j.key AS key, SUM(j.value) n FROM v, json_each(v.keys) j
      WHERE v.keys IS NOT NULL GROUP BY screen, j.key ORDER BY 3 DESC`,
    antes: `WITH ${s}, ${v}
      SELECT ante, COUNT(*) n FROM (SELECT sid, MAX(ante) ante FROM v WHERE screen IN ('round', 'shop', 'blind_select', 'round_end') GROUP BY sid)
      GROUP BY ante ORDER BY ante`,
    clicks: `WITH ${s}
      SELECT e.screen, e.x / 8 cx, e.y / 8 cy, COUNT(*) n, COUNT(DISTINCT e.sid) sessions
      FROM events e JOIN s USING (sid) WHERE e.kind = 'click' AND (e.target = 'game' OR e.target LIKE 'game:%') GROUP BY 1, 2, 3`,
    targets: `WITH ${s}
      SELECT e.target, COUNT(*) n, COUNT(DISTINCT e.sid) sessions
      FROM events e JOIN s USING (sid) WHERE e.kind = 'click' GROUP BY 1 ORDER BY 3 DESC, 2 DESC LIMIT 40`,
  };
  const names = Object.keys(queries);
  const results = await env.DB.batch(names.map(n => env.DB.prepare(queries[n]).bind(since, device)));
  return Response.json(Object.fromEntries(names.map((n, i) => [n, results[i].results])),
    { headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === 'POST' && pathname === '/e') return collect(request, env);
    if (request.method === 'GET' && pathname === '/stats') return stats(request, env);
    if (request.method === 'GET' && pathname === '/') {
      return new Response(dashboard, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
    }
    return new Response('Not found', { status: 404 });
  },
  async scheduled(_event, env) {
    const cutoff = Math.floor(Date.now() / 1000) - KEEP_DAYS * 86400;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM events WHERE sid IN (SELECT sid FROM sessions WHERE at < ?)').bind(cutoff),
      env.DB.prepare('DELETE FROM sessions WHERE at < ?').bind(cutoff),
    ]);
  },
};
