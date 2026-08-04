/**
 * Build-time: fetch FPL fixtures and write public/fixture-kickoffs.json
 * (served same-origin so the planner always has dates/times even when
 * fantasy.premierleague.com is blocked by browser CORS).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'public', 'fixture-kickoffs.json');
const FIXTURES = 'https://fantasy.premierleague.com/api/fixtures/';
const BOOTSTRAP = 'https://fantasy.premierleague.com/api/bootstrap-static/';

async function main() {
  const [fixRes, bootRes] = await Promise.all([fetch(FIXTURES), fetch(BOOTSTRAP)]);
  if (!fixRes.ok) throw new Error(`fixtures HTTP ${fixRes.status}`);
  if (!bootRes.ok) throw new Error(`bootstrap HTTP ${bootRes.status}`);
  const fixtures = await fixRes.json();
  const boot = await bootRes.json();
  const idToName = Object.fromEntries((boot.teams || []).map((t) => [t.id, t.name]));

  /** @type {Record<string, { homeId: number; awayId: number; home: string; away: string; kickoff: string | null }[]>} */
  const byGw = {};
  for (const f of fixtures) {
    const gw = Number(f.event);
    const homeId = Number(f.team_h);
    const awayId = Number(f.team_a);
    if (!Number.isFinite(gw) || gw < 1 || !homeId || !awayId) continue;
    (byGw[String(gw)] ||= []).push({
      homeId,
      awayId,
      home: idToName[homeId] || '',
      away: idToName[awayId] || '',
      kickoff: f.kickoff_time || null,
    });
  }
  for (const gw of Object.keys(byGw)) {
    byGw[gw].sort((a, b) => {
      const ta = a.kickoff ? Date.parse(a.kickoff) : 0;
      const tb = b.kickoff ? Date.parse(b.kickoff) : 0;
      return ta - tb || a.homeId - b.homeId;
    });
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    source: 'fantasy.premierleague.com/api/fixtures/',
    byGw,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload));
  console.log(`Wrote ${OUT} (${Object.keys(byGw).length} GWs, ${fixtures.length} fixtures)`);
}

main().catch((err) => {
  console.warn('[fetch-fixture-kickoffs] skipped:', err?.message || err);
  if (!fs.existsSync(OUT)) {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ updatedAt: null, byGw: {} }));
  }
  process.exit(0);
});
