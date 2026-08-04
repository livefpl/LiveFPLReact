/**
 * xDangers — port of the mobile XDangersModal.
 * Two sections: club defences ranked by combined GK+DEF (xEO − your exposure),
 * then the top individual threats, both searchable.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  POS_NAME,
  clubCrestUri,
  displayMoney,
  exposureMulFor,
  shortFixture,
  statusMeta,
} from '@/services/planner-engine';
import { nextFixtures, type GwFixtures } from '@/services/planner-fixtures';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { EoHelpDialog } from './EoHelpDialog';

interface DefenseRow {
  teamName: string;
  teamId: number;
  dangerPct: number;
  emoji: string;
  fixtureGw: GwFixtures | null;
}

interface PlayerRow {
  id: number;
  name: string;
  pos: number;
  price: number;
  teamName: string;
  fixtureGw: GwFixtures | null;
  dangerPct: number;
  emoji: string;
  flag: { color: string; label: string | null } | null;
}

interface Props {
  planner: UsePlannerReturn;
  fixtureOpts: Parameters<typeof nextFixtures>[2];
  open: boolean;
  onClose: () => void;
  onOpenPlayerInfo: (pid: number) => void;
}

const emojiForDanger = (pct: number) => (pct > 50 ? '💀' : pct > 30 ? '😈' : '');
const fmtPct = (pct: number) => (pct > 0 ? Math.round(pct) : pct.toFixed(1));

function FixtureChips({ fx }: { fx: GwFixtures | null }) {
  if (!fx || fx.isBlank || !fx.fixtures.length) {
    return (
      <span className="rounded px-1.5 py-px text-[10px] font-extrabold bg-muted text-muted-foreground">
        —
      </span>
    );
  }
  return (
    <>
      {fx.fixtures.map((f, i) => (
        <span
          key={`${f.label}-${i}`}
          className="rounded px-1.5 py-px text-[10px] font-extrabold whitespace-nowrap"
          style={{ background: f.color, color: f.textColor }}
        >
          {shortFixture(f.label)}
        </span>
      ))}
    </>
  );
}

export function XDangersModal({ planner: p, fixtureOpts, open, onClose, onOpenPlayerInfo }: Props) {
  const [defSearch, setDefSearch] = useState('');
  const [playerSearch, setPlayerSearch] = useState('');
  const [eoHelpOpen, setEoHelpOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setDefSearch('');
      setPlayerSearch('');
    }
  }, [open]);

  const current = p.current;
  const gw = p.gw;

  const exposure = useMemo(() => {
    const picks = (current?.picks || []).map(Number);
    return {
      xiSet: new Set(picks.slice(0, 11)),
      capId: current?.cap != null ? Number(current.cap) : null,
      tcOn: current?.chip === '3xc',
    };
  }, [current]);

  const players = useMemo<PlayerRow[]>(() => {
    if (!open || !p.players || !p.predictedEos || gw == null) return [];
    const out: PlayerRow[] = [];
    for (const [pidStr, name] of Object.entries(p.players)) {
      const pid = Number(pidStr);
      if (!Number.isFinite(pid)) continue;
      const eoFrac = Number(p.predictedEos[pidStr] ?? NaN);
      if (!Number.isFinite(eoFrac)) continue;
      const danger = eoFrac - exposureMulFor(pid, exposure.xiSet, exposure.capId, exposure.tcOn);
      if (danger <= 0) continue;
      const st = statusMeta(pid, p.extendedInfo);
      if (st.status === 'u') continue;
      const dangerPct = danger * 100;
      out.push({
        id: pid,
        name: String(name),
        pos: Number(p.types?.[pid] || 0),
        price: Number(p.costs?.[pid] || 0),
        teamName: p.teamOf(pid) || '',
        fixtureGw: nextFixtures(pid, gw, fixtureOpts)[0] || null,
        dangerPct,
        emoji: emojiForDanger(dangerPct),
        flag: st.flag,
      });
    }
    out.sort((a, b) => b.dangerPct - a.dangerPct);
    return out.slice(0, 100);
  }, [open, p, gw, exposure, fixtureOpts]);

  const defenses = useMemo<DefenseRow[]>(() => {
    if (!open || !p.players || !p.predictedEos || gw == null) return [];
    const byTeam = new Map<
      string,
      { teamName: string; teamId: number; dangerFrac: number; samplePid: number | null }
    >();

    // Seed every club so the list always covers all 20 sides.
    for (const pidStr of Object.keys(p.playersInfo?.teams || {})) {
      const teamName = p.teamOf(Number(pidStr));
      if (!teamName || byTeam.has(teamName)) continue;
      byTeam.set(teamName, {
        teamName,
        teamId: Number(p.teamNumsMap?.[pidStr] ?? 0) || 0,
        dangerFrac: 0,
        samplePid: null,
      });
    }

    for (const pidStr of Object.keys(p.players)) {
      const pid = Number(pidStr);
      if (!Number.isFinite(pid)) continue;
      const pos = Number(p.types?.[pid] || 0);
      if (pos !== 1 && pos !== 2) continue;
      const eoFrac = Number(p.predictedEos[pidStr] ?? NaN);
      if (!Number.isFinite(eoFrac)) continue;
      if (statusMeta(pid, p.extendedInfo).status === 'u') continue;
      const teamName = p.teamOf(pid);
      if (!teamName) continue;
      const teamId = Number(p.teamNumsMap?.[pid] ?? 0) || 0;
      const row =
        byTeam.get(teamName) || { teamName, teamId, dangerFrac: 0, samplePid: null };
      if (!row.teamId && teamId) row.teamId = teamId;
      row.dangerFrac += eoFrac - exposureMulFor(pid, exposure.xiSet, exposure.capId, exposure.tcOn);
      if (row.samplePid == null) row.samplePid = pid;
      byTeam.set(teamName, row);
    }

    return Array.from(byTeam.values())
      .map((r) => {
        const dangerPct = r.dangerFrac * 100;
        return {
          teamName: r.teamName,
          teamId: r.teamId,
          dangerPct,
          emoji: emojiForDanger(dangerPct),
          fixtureGw: r.samplePid ? nextFixtures(r.samplePid, gw, fixtureOpts)[0] || null : null,
        };
      })
      .sort((a, b) => b.dangerPct - a.dangerPct);
  }, [open, p, gw, exposure, fixtureOpts]);

  const filteredDefenses = useMemo(() => {
    const q = defSearch.trim().toLowerCase();
    const ranked = defenses.map((d, i) => ({ ...d, rank: i + 1 }));
    return q ? ranked.filter((d) => d.teamName.toLowerCase().includes(q)) : ranked;
  }, [defenses, defSearch]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    const ranked = players.map((x, i) => ({ ...x, rank: i + 1 }));
    return q
      ? ranked.filter(
          (x) => x.name.toLowerCase().includes(q) || x.teamName.toLowerCase().includes(q)
        )
      : ranked;
  }, [players, playerSearch]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col gap-2">
        <DialogHeader className="space-y-1">
          <div className="flex items-start justify-between gap-2 pr-6">
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-base">xDangers</DialogTitle>
              <p className="text-[11px] text-muted-foreground font-semibold">
                Players you don't own who are widely owned in GW {gw ?? '—'}.
              </p>
            </div>
            <EoHelpDialog
              open={eoHelpOpen}
              onOpenChange={setEoHelpOpen}
              triggerClassName="h-7 px-2 shrink-0"
            />
          </div>
        </DialogHeader>

        {!p.predictedEos ? (
          <p className="text-sm text-muted-foreground py-6">No predicted EO file for this GW.</p>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <p className="text-[10px] font-bold text-muted-foreground uppercase pt-1 pb-1.5">
              Most dangerous defences (GK + DEF)
            </p>
            <Input
              className="h-8 text-xs mb-1.5"
              placeholder="Search club"
              value={defSearch}
              onChange={(e) => setDefSearch(e.target.value)}
            />
            {!filteredDefenses.length ? (
              <p className="text-xs text-muted-foreground font-semibold pb-2">
                {defenses.length ? 'No clubs match your search.' : 'No defence data.'}
              </p>
            ) : (
              <div className="max-h-[88px] overflow-y-auto overscroll-contain border rounded-lg pr-1">
                {filteredDefenses.map((d) => (
                  <div
                    key={`def-${d.teamName}`}
                    className="flex items-center gap-1.5 px-2 py-1 border-b border-border/40 last:border-0"
                    style={d.rank === 1 ? { background: 'rgba(239,68,68,0.08)' } : undefined}
                  >
                    <span className="w-5 text-[11px] text-muted-foreground tabular-nums">
                      {d.rank}
                    </span>
                    <img
                      src={clubCrestUri(d.teamId || 1)}
                      alt=""
                      className="h-[18px] w-[18px] shrink-0 object-contain"
                    />
                    <span className="text-xs font-black truncate">{d.teamName}</span>
                    {!!d.emoji && <span className="text-[13px]">{d.emoji}</span>}
                    <span className="flex items-center gap-0.5 min-w-0">
                      <FixtureChips fx={d.fixtureGw} />
                    </span>
                    <span
                      className="ml-auto text-xs font-black tabular-nums min-w-[52px] text-right"
                      style={{ color: d.dangerPct > 0 ? '#ef4444' : undefined }}
                    >
                      {fmtPct(d.dangerPct)}%
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] font-bold text-muted-foreground uppercase pt-3 pb-1.5">
              Most dangerous players
            </p>
            <Input
              className="h-8 text-xs mb-1.5"
              placeholder="Search player"
              value={playerSearch}
              onChange={(e) => setPlayerSearch(e.target.value)}
            />
            <div className="flex items-center gap-2 px-2 py-1 border-y text-[10px] font-bold text-muted-foreground uppercase">
              <span className="flex-[2.8]">Player</span>
              <span className="flex-[0.7]">Pos</span>
              <span className="flex-[0.9]">Price</span>
              <span className="flex-[1.8]">xEO against you</span>
            </div>
            {!filteredPlayers.length ? (
              <p className="text-xs text-muted-foreground font-semibold py-4">
                {playerSearch.trim() ? 'No players match your search.' : 'No dangers — nice squad.'}
              </p>
            ) : (
              filteredPlayers.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className="w-full flex items-start gap-2 px-2 py-1.5 border-b border-border/40 text-left hover:bg-accent/40"
                  onClick={() => onOpenPlayerInfo(x.id)}
                >
                  <div className="flex-[2.8] flex items-start gap-1.5 min-w-0">
                    <span className="w-5 text-[11px] text-muted-foreground tabular-nums mt-0.5">
                      {x.rank}
                    </span>
                    <img
                      src={clubCrestUri(p.teamNumsMap?.[x.id] || 1)}
                      alt=""
                      className="h-4 w-4 shrink-0 object-contain mt-0.5"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 min-w-0">
                        {x.flag && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: x.flag.color }}
                          />
                        )}
                        <span className="text-xs truncate">{x.name}</span>
                        {!!x.emoji && <span className="text-xs">{x.emoji}</span>}
                      </span>
                      <span className="flex flex-wrap items-center gap-0.5 mt-0.5">
                        <FixtureChips fx={x.fixtureGw} />
                      </span>
                    </span>
                  </div>
                  <span className="flex-[0.7] text-xs mt-0.5">{POS_NAME[x.pos] || '—'}</span>
                  <span className="flex-[0.9] text-xs mt-0.5">{displayMoney(x.price)}</span>
                  <span className="flex-[1.8] text-xs font-black mt-0.5" style={{ color: '#ef4444' }}>
                    {fmtPct(x.dangerPct)}%
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
