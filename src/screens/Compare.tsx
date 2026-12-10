// Spielvergleich: frei gewählte Spiele nebeneinander, mit Trend, Läufern und Werten pro Person.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { db } from '../db';
import type { Action, Match, Player } from '../model';
import { METRICS, GameRow, gameRow, sumPlayers, trend } from '../compare';
import { CAT } from '../columns';
import { bil, pctLabel } from '../stats';
import { fmtDate, go, team, useLive, words } from '../state';
import { setsWon } from './Home';

const KEY = 'statistiker.vergleich.auswahl';
const readSel = (): number[] | null => { try { const v = localStorage.getItem(KEY); return v ? JSON.parse(v) : null; } catch { return null; } };
const writeSel = (ids: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* egal */ } };
const fmt = (v: number | null | undefined, unit: '%' | 'n') => (v == null ? '·' : unit === '%' ? `${Math.round(v)} %` : v.toFixed(1).replace('.', ','));
const sg = (v: number, unit: '%' | 'n') => (Math.abs(v) < 0.05 ? '±0' : `${v > 0 ? '+' : '−'}${unit === '%' ? Math.round(Math.abs(v)) : Math.abs(v).toFixed(1).replace('.', ',')}`);
const catColor = (cat: string) => CAT[cat as keyof typeof CAT];

export function Compare() {
  const t = team.value;
  const W = words();
  const matches = useLive(async () => (t ? (await db.matches.where('teamId').equals(t.id!).toArray()).sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id)) : []), [t?.id], [] as Match[]);
  const players = useLive(async () => (t ? db.players.where('teamId').equals(t.id!).toArray() : []), [t?.id], [] as Player[]);
  const [sel, setSel] = useState<number[] | null>(readSel());
  const selected = useMemo(() => {
    const ids = sel ?? matches.filter((m) => m.finished).map((m) => m.id!);
    return matches.filter((m) => ids.includes(m.id!));
  }, [sel, matches]);
  const actions = useLive(async () => (selected.length ? db.actions.where('matchId').anyOf(selected.map((m) => m.id!)).sortBy('seq') : []), [selected.map((m) => m.id).join(',')], [] as Action[]);
  const rows: GameRow[] = useMemo(() => selected.map((m) => gameRow(m, actions.filter((a) => a.matchId === m.id), players)), [selected, actions, players]);
  const anyProfi = rows.some((r) => r.profi);
  const metrics = METRICS.filter((m) => !m.profi || anyProfi);
  const [chartKey, setChartKey] = useState('so');
  const chartMetric = metrics.find((m) => m.key === chartKey) ?? metrics[0];
  const pmap = useMemo(() => new Map(players.map((p) => [p.id!, p])), [players]);

  // Die Auswertung ist dunkel, auch der Seitenhintergrund.
  useEffect(() => {
    const prev = document.body.style.background;
    document.body.style.background = '#0f131a';
    return () => { document.body.style.background = prev; };
  }, []);

  const toggle = (id: number) => {
    const cur = selected.map((m) => m.id!);
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    setSel(next); writeSel(next);
  };
  const won = rows.filter((r) => r.won), lost = rows.filter((r) => !r.won);
  const avg = (rs: GameRow[], k: string) => { const v = rs.map((r) => r.v[k]).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const short = (m: Match) => (m.opponent.length > 12 ? m.opponent.slice(0, 11) + '…' : m.opponent);
  const psum = useMemo(() => sumPlayers(rows), [rows]);
  const prow = [...psum.entries()].filter(([, x]) => x.sets > 0).sort((a, b) => b[1].sets - a[1].sets);
  const profiRows = rows.filter((r) => r.profi);
  const rotTot = [0, 1, 2, 3, 4, 5].map((i) => profiRows.reduce((s, r) => ({ won: s.won + r.rot[i].won, lost: s.lost + r.rot[i].lost, soW: s.soW + r.rot[i].soW, soA: s.soA + r.rot[i].soA, bpW: s.bpW + r.rot[i].bpW, bpA: s.bpA + r.rot[i].bpA }), { won: 0, lost: 0, soW: 0, soA: 0, bpW: 0, bpA: 0 }));

  return (
    <div class="rep cmp">
      <header>
        <button class="rbtn2" onClick={() => go({ name: 'home' })} aria-label="Zurück">‹</button>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span class="kick">Spielvergleich {t?.name}</span>
          <h1>Trend über {rows.length} {rows.length === 1 ? 'Spiel' : 'Spiele'}</h1>
        </div>
      </header>

      <section class="panel">
        <h2>Welche Spiele?</h2>
        <div class="chipsel" data-testid="cmp-select">
          {matches.map((m) => {
            const [a, b] = setsWon(m);
            const on = selected.some((x) => x.id === m.id);
            return (
              <button class={on ? 'on' : ''} aria-pressed={on} onClick={() => toggle(m.id!)}>
                <span class="d">{fmtDate(m.date)}</span> {m.opponent} <b>{a}:{b}</b>{m.mode === 'profi' ? '' : ' · Simpel'}
              </button>
            );
          })}
        </div>
        <p>Antippen zum Aus- oder Abwählen. Werte nur aus dem Profi-Modus (Sideout, Break, Serien, Zuspiel, Abwehr, Läufer) stehen bei Simpel-Spielen als Punkt.</p>
      </section>

      {rows.length === 0 ? <section class="panel"><p>Bitte mindestens ein Spiel auswählen.</p></section> : (
        <>
          <section class="panel">
            <h2>Kennzahlen</h2>
            <div class="scroll-x">
              <table class="data cmpt" data-testid="cmp-table">
                <thead>
                  <tr><th>Kennzahl</th>{rows.map((r) => <th class={r.won ? 'w' : 'l'}>{fmtDate(r.match.date).slice(0, 6)}<br />{short(r.match)}<br />{setsWon(r.match).join(':')}</th>)}
                    <th>Trend</th>{won.length > 0 && lost.length > 0 && <><th>Ø Siege</th><th>Ø Niederl.</th></>}</tr>
                </thead>
                <tbody>
                  {metrics.map((m) => {
                    const vals = rows.map((r) => r.v[m.key]);
                    const tr = trend(vals);
                    const tol = m.unit === '%' ? 4 : 0.5;
                    const good = tr == null || Math.abs(tr) < tol || !m.better ? null : (tr > 0) === (m.better === 'up');
                    return (
                      <tr>
                        <td style={{ color: m.cat === 'ges' ? undefined : `color-mix(in srgb, ${catColor(m.cat)} 55%, white)` }}>{m.label}</td>
                        {vals.map((v) => <td>{fmt(v, m.unit)}</td>)}
                        <td class={good == null ? 'muted' : good ? 'good' : 'bad'}>{tr == null ? '·' : Math.abs(tr) < tol ? 'stabil' : `${tr > 0 ? '↑' : '↓'} ${sg(tr, m.unit)}`}</td>
                        {won.length > 0 && lost.length > 0 && <><td>{fmt(avg(won, m.key), m.unit)}</td><td>{fmt(avg(lost, m.key), m.unit)}</td></>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p>Trend = Veränderung vom ersten zum letzten gewählten Spiel (Ausgleichsgerade, ab 3 Spielen). Grün in die gewünschte Richtung, Rot in die andere, „stabil“ bis 3 Prozentpunkte bzw. 0,5 pro Satz.</p>
          </section>

          <section class="panel">
            <div class="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ margin: 0 }}>Verlauf</h2>
              <select class="rsel" value={chartMetric.key} onChange={(e) => setChartKey((e.target as HTMLSelectElement).value)} aria-label="Kennzahl für den Verlauf">
                {metrics.map((m) => <option value={m.key}>{m.label}</option>)}
              </select>
            </div>
            <LineChart rows={rows} metric={chartMetric} />
          </section>

          {anyProfi && (
            <section class="panel">
              <h2>Läufer über alle gewählten Profi-Spiele</h2>
              <table class="data">
                <thead><tr><th>Läufer</th>{profiRows.map((r) => <th>{short(r.match)}</th>)}<th>Summe</th><th>Sideout</th><th>Break</th></tr></thead>
                <tbody>
                  {rotTot.map((x, i) => (
                    <tr>
                      <td><b>{i + 1}</b></td>
                      {profiRows.map((r) => <td>{bil(r.rot[i].won - r.rot[i].lost)}</td>)}
                      <td class={x.won - x.lost > 0 ? 'good' : x.won - x.lost < 0 ? 'bad' : ''}><b>{bil(x.won - x.lost)}</b></td>
                      <td>{pctLabel(x.soW, x.soA)}</td><td>{pctLabel(x.bpW, x.bpA)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>Läufer = Position {W.one === 'Spieler' ? 'des Zuspielers' : 'der Zuspielerin'}. Bilanz = gewonnene minus verlorene Ballwechsel in dieser Rotation.</p>
            </section>
          )}

          <section class="panel">
            <h2>{W.many} über alle gewählten Spiele</h2>
            <div class="scroll-x">
              <table class="data">
                <thead><tr><th>{W.one}</th><th>Spiele</th><th>Sätze</th><th>Bilanz pro Satz</th><th>Angriff Kill · Eff.</th><th>Aufschlag Fehler</th><th>Annahme positiv</th><th>Abwehr gut</th><th>Block Pkt · Fehl.</th></tr></thead>
                <tbody>
                  {prow.map(([id, x]) => {
                    const p = pmap.get(id); const s = x.s;
                    const q = (a: number, b: number) => (b >= 5 ? `${pctLabel(a, b)} (${b})` : b ? `(${b})` : '·');
                    return (
                      <tr>
                        <td>{p ? `${p.number ?? ''} ${p.name}`.trim() : '?'}</td><td>{x.games}</td><td>{x.sets}</td>
                        <td>{(s.balance / Math.max(1, x.sets)).toFixed(1).replace('.', ',').replace('-', '−')}</td>
                        <td>{s.att >= 5 ? `${pctLabel(s.attK, s.att)} · ${pctLabel(s.attK - s.attE - s.attB, s.att)} (${s.att})` : s.att ? `(${s.att})` : '·'}</td>
                        <td>{q(s.srvE, s.srv)}</td><td>{q(s.recP + s.recG, s.rec)}</td><td>{q(s.digG, s.dig)}</td>
                        <td>{s.blkK + s.blkE + s.blkT ? `${s.blkK} · ${s.blkE}` : '·'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p>In Klammern die Anzahl der Aktionen, Prozentwerte ab 5 Aktionen. Bilanz pro Satz = (eigene Punkte minus eigene Fehler) geteilt durch gespielte Sätze.</p>
          </section>
        </>
      )}
    </div>
  );
}

/** Einfaches Liniendiagramm als SVG: ein Punkt pro Spiel, gefüllt = Sieg. */
function LineChart({ rows, metric }: { rows: GameRow[]; metric: (typeof METRICS)[number] }) {
  const vals = rows.map((r) => r.v[metric.key]);
  const ys = vals.filter((v): v is number => v != null);
  if (!ys.length) return <p>Für diese Kennzahl gibt es in den gewählten Spielen keine Werte.</p>;
  const W = 1000, H = 240, padL = 110, padR = 90, padT = 24, padB = 46;
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const span = hi - lo || (metric.unit === '%' ? 10 : 2);
  const y0 = Math.max(0, lo - span * 0.3), y1 = hi + span * 0.3;
  const x = (i: number) => padL + (rows.length === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (rows.length - 1));
  const y = (v: number) => padT + (1 - (v - y0) / (y1 - y0)) * (H - padT - padB);
  const pts = vals.map((v, i) => (v == null ? null : ([x(i), y(v)] as [number, number])));
  const path = pts.filter(Boolean).map((p, i) => `${i ? 'L' : 'M'}${p![0].toFixed(1)},${p![1].toFixed(1)}`).join(' ');
  const color = metric.cat === 'ges' ? '#e6ebf2' : `color-mix(in srgb, ${catColor(metric.cat)} 60%, white)`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} class="cmpchart" role="img" aria-label={`Verlauf ${metric.label}`}>
      {[0, 0.5, 1].map((f) => {
        const v = y0 + f * (y1 - y0);
        return <g><line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="#2c3545" /><text x={padL - 6} y={y(v) + 4} text-anchor="end" font-size="14" fill="#9aa6b8">{metric.unit === '%' ? Math.round(v) : v.toFixed(1)}</text></g>;
      })}
      <path d={path} fill="none" stroke={color} stroke-width="3" />
      {pts.map((p, i) => p && (
        <g>
          <circle cx={p[0]} cy={p[1]} r="7" fill={rows[i].won ? color : '#0f131a'} stroke={color} stroke-width="3" />
          <text x={p[0]} y={p[1] - 13} text-anchor="middle" font-size="16" font-weight="700" fill="#eef2f8">{fmt(vals[i], metric.unit)}</text>
        </g>
      ))}
      {rows.map((r, i) => <text x={x(i)} y={H - 18} text-anchor="middle" font-size="13" fill="#9aa6b8">{fmtDate(r.match.date).slice(0, 6)} {r.match.opponent.slice(0, 10)}</text>)}
      <text x={W - padR} y={H - 2} text-anchor="end" font-size="12" fill="#9aa6b8">gefüllter Punkt = Sieg</text>
    </svg>
  );
}
