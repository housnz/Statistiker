// Spielvergleich: Kennzahlen pro Spiel und Trend über frei gewählte Spiele.
import { Action, Match, Player, liveScore } from './model';
import { proStats, replaySet } from './rally';
import { PlayerStats, emptyStats, statsByPlayer, teamStats } from './stats';

export interface GameRow {
  match: Match;
  sets: number; // gespielte Sätze
  won: boolean;
  profi: boolean;
  v: Record<string, number | null>; // Kennzahl → Wert (null = in diesem Modus nicht erfasst)
  rot: { won: number; lost: number; soW: number; soA: number; bpW: number; bpA: number }[]; // Läufer 1 bis 6 (nur Profi)
  players: Map<number, PlayerStats>;
  setsPlayed: Map<number, number>;
}

export interface Metric { key: string; label: string; unit: '%' | 'n'; better: 'up' | 'down' | null; profi?: boolean; cat: string }

/** Die Kennzahlen im Vergleich. better = welche Richtung gut ist (null = ohne Wertung). */
export const METRICS: Metric[] = [
  { key: 'pts', label: 'Punkte gewonnen', unit: '%', better: 'up', cat: 'ges' },
  { key: 'so', label: 'Sideout', unit: '%', better: 'up', profi: true, cat: 'ges' },
  { key: 'fbso', label: 'First-Ball-Sideout', unit: '%', better: 'up', profi: true, cat: 'ges' },
  { key: 'bp', label: 'Break', unit: '%', better: 'up', profi: true, cat: 'ges' },
  { key: 'err', label: 'Eigene Fehler pro Satz', unit: 'n', better: 'down', cat: 'ges' },
  { key: 'series', label: 'Gegnerpunkte in Serien ab 3', unit: '%', better: 'down', profi: true, cat: 'ges' },
  { key: 'kill', label: 'Kill-Quote', unit: '%', better: 'up', cat: 'att' },
  { key: 'eff', label: 'Angriffs-Effizienz', unit: '%', better: 'up', cat: 'att' },
  { key: 'srvE', label: 'Aufschlag Fehlerquote', unit: '%', better: 'down', cat: 'srv' },
  { key: 'srvA', label: 'Aufschlag Ass-Quote', unit: '%', better: 'up', cat: 'srv' },
  { key: 'srvP', label: 'Aufschlagdruck', unit: '%', better: 'up', cat: 'srv' },
  { key: 'rec', label: 'Annahme positiv', unit: '%', better: 'up', cat: 'rec' },
  { key: 'blk', label: 'Blockpunkte pro Satz', unit: 'n', better: 'up', cat: 'blk' },
  { key: 'set', label: 'Zuspiel gut angreifbar', unit: '%', better: 'up', profi: true, cat: 'set' },
  { key: 'dig', label: 'Abwehr gut', unit: '%', better: 'up', profi: true, cat: 'dig' },
];

const pc = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);

export function gameRow(match: Match, actions: Action[], players: Player[]): GameRow {
  const pmap = new Map(players.map((p) => [p.id!, p]));
  const profi = match.mode === 'profi';
  const played = match.sets.filter((s) => (s.final && s.final[0] + s.final[1] > 0) || actions.some((a) => a.set === s.nr));
  const scores = played.map((s) => (s.final && s.final[0] + s.final[1] > 0 ? s.final : liveScore(actions.filter((a) => a.set === s.nr))));
  const us = scores.reduce((n, s) => n + s[0], 0), them = scores.reduce((n, s) => n + s[1], 0);
  const setsW = scores.filter((s) => s[0] > s[1]).length, setsL = scores.filter((s) => s[0] < s[1]).length;
  const t = teamStats(actions);
  const n = Math.max(1, played.length);
  const v: GameRow['v'] = {
    pts: pc(us, us + them), err: t.errors / n,
    kill: pc(t.attK, t.att), eff: pc(t.attK - t.attE - t.attB, t.att),
    srvE: pc(t.srvE, t.srv), srvA: pc(t.srvA, t.srv), srvP: pc(t.srvA + t.srvG, t.srv),
    rec: pc(t.recP + t.recG, t.rec), blk: t.blkK / n,
    so: null, fbso: null, bp: null, series: null, set: null, dig: null,
  };
  const rot = [1, 2, 3, 4, 5, 6].map(() => ({ won: 0, lost: 0, soW: 0, soA: 0, bpW: 0, bpA: 0 }));
  if (profi) {
    const ps = proStats(match.sets, actions, pmap);
    v.so = pc(ps.sideout.won, ps.sideout.all); v.fbso = pc(ps.fbso.won, ps.fbso.all); v.bp = pc(ps.breakp.won, ps.breakp.all);
    v.set = pc(t.setG, t.set); v.dig = pc(t.digG, t.dig);
    let lost = 0, inSeries = 0;
    for (const s of played) {
      const st = replaySet(s, actions.filter((a) => a.set === s.nr), pmap);
      let run = 0;
      for (const r of [...st.rallies, null]) {
        if (r && r.winner === 'them') { run++; lost++; continue; }
        if (run >= 3) inSeries += run;
        run = 0;
      }
    }
    v.series = pc(inSeries, lost);
    ps.perRot.forEach((r, i) => Object.assign(rot[i], { won: r.won, lost: r.lost, soW: r.soWon, soA: r.soAll, bpW: r.bpWon, bpA: r.bpAll }));
  }
  const setsPlayed = new Map<number, number>();
  for (const s of played) {
    for (const id of new Set(actions.filter((a) => a.set === s.nr && a.playerId != null && a.element !== 'sub').map((a) => a.playerId!))) {
      setsPlayed.set(id, (setsPlayed.get(id) ?? 0) + 1);
    }
  }
  return { match, sets: played.length, won: setsW > setsL, profi, v, rot, players: statsByPlayer(actions), setsPlayed };
}

/** Veränderung über die gewählten Spiele (Ausgleichsgerade, vom ersten bis zum letzten Spiel). */
export function trend(values: (number | null)[]): number | null {
  const pts = values.map((y, x) => ({ x, y })).filter((p): p is { x: number; y: number } => p.y != null);
  if (pts.length < 3) return null;
  const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const num = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0), den = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  if (!den) return null;
  return (num / den) * (pts[pts.length - 1].x - pts[0].x);
}

/** Werte pro Person über mehrere Spiele addieren. */
export function sumPlayers(rows: GameRow[]) {
  const sum = new Map<number, { s: PlayerStats; sets: number; games: number }>();
  for (const r of rows) {
    for (const [id, s] of r.players) {
      const cur = sum.get(id) ?? { s: emptyStats(), sets: 0, games: 0 };
      for (const k of Object.keys(s) as (keyof PlayerStats)[]) cur.s[k] += s[k];
      cur.sets += r.setsPlayed.get(id) ?? 0; cur.games++;
      sum.set(id, cur);
    }
  }
  for (const x of sum.values()) x.s.balance = x.s.points - x.s.errors;
  return sum;
}
