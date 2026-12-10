// Datenmodell und Zählregeln der App "Statistiker".

export type Position = 'Außen' | 'Mitte' | 'Diagonal' | 'Zuspiel' | 'Libero' | '';
export const POSITIONS: Position[] = ['Außen', 'Mitte', 'Diagonal', 'Zuspiel', 'Libero'];

/** Damen, Herren oder Mixed. Steuert die Anrede (Spielerin oder Spieler). */
export type Kategorie = 'damen' | 'herren' | 'mixed';
export const KATEGORIEN: { key: Kategorie; label: string }[] = [
  { key: 'damen', label: 'Damen / weiblich' },
  { key: 'herren', label: 'Herren / männlich' },
  { key: 'mixed', label: 'Mixed' },
];

/** Eine Mannschaft mit eigenem Kader und eigenen Spielen. */
export interface Team {
  id?: number;
  name: string;
  kategorie?: Kategorie; // fehlt bei alten Daten, dann gilt 'damen'
  liga?: string; // z. B. Landesliga, U16 Oberliga
  logo?: string; // Bild als data-URL
  color1: string; // Vereinsfarbe 1
  color2: string; // Vereinsfarbe 2
}

export interface Player {
  id?: number;
  teamId: number;
  name: string;
  number: number | null;
  position: Position;
  extraPositions?: Position[]; // Nebenpositionen, z. B. Außen spielt auch Zuspiel oder Diagonal
  order: number;
  active: boolean; // false = nicht mehr im Kader (bleibt für alte Spiele erhalten)
}

export type Mode = 'simpel' | 'profi';

export interface SetInfo {
  nr: number;
  final: [number, number] | null; // eingetippter Endstand (wir, Gegner)
  // Nur Profi:
  lineup?: number[]; // Startaufstellung: 6 Personen, Index 0 = Position I (Aufschlag) bis Index 5 = Position VI
  liberos?: number[]; // Libero(s) dieses Satzes
  setterId?: number; // Zuspielerin, nach der die Läufer gezählt werden
  firstServe?: 'us' | 'them'; // wer schlägt im Satz zuerst auf
}

export interface Match {
  id?: number;
  teamId: number;
  date: string; // JJJJ-MM-TT
  opponent: string;
  place: string;
  league: string;
  mode: Mode;
  playerIds: number[];
  sets: SetInfo[];
  currentSet: number;
  finished: boolean;
  createdAt: number;
  court?: number[]; // Bogen: wer gerade spielt, steht oben (von Hand gewählt)
  video?: { name: string; size: number }; // Profi: zuletzt verknüpftes Video (bleibt nur als Name gespeichert)
}

export type ElementKey = 'att' | 'srv' | 'rec' | 'set' | 'dig' | 'blk' | 'oth' | 'opp' | 'sub' | 'tmo';

export interface Action {
  id?: number;
  matchId: number;
  set: number;
  seq: number; // Reihenfolge im Spiel
  playerId: number | null; // null bei Gegner-Aktionen
  element: ElementKey;
  result: string;
  pos?: number; // Position auf dem Feld (Angriff 1 bis 6, Annahme 1, 5, 6)
  from?: number; // Profi: Startzone 1 bis 6
  to?: number; // Profi: Zielzone 1 bis 6 im gegnerischen Feld
  bo?: boolean; // Profi: Angriffspunkt über den Block ins Aus (Block-Aus), ohne Zielzone
  vt?: number; // Profi: Videozeit in Sekunden
  out?: number; // Wechsel: wer das Feld verlässt (playerId = wer reinkommt)
  role?: Position; // Wechsel: welche Rolle die reinkommende Person übernimmt (bei Nebenpositionen)
  kind?: string; // Profi: Aufschlagart bzw. Angriffsart (siehe SRV_KINDS, ATT_KINDS)
  ts: number;
}

/** Wirkung eines Ergebnisses auf den Spielstand. */
export type Effect = 'point' | 'error' | 'opppoint' | 'none';

export interface ResultDef {
  key: string;
  label: string;
  effect: Effect;
  tone: 'good' | 'ok' | 'mid' | 'low' | 'bad'; // nur für Button-Farben
  legacy?: boolean; // kein Eingabeknopf mehr, nur für ältere Daten
}

export interface ElementDef {
  key: ElementKey;
  label: string;
  short: string;
  profiOnly?: boolean;
  internal?: boolean; // kein Eingabeknopf (z. B. Wechsel)
  needsPlayer: boolean;
  /** Welche Positionen abgefragt werden (Simpel und Profi). */
  positions?: number[];
  /** Profi: Start- und/oder Zielzone abfragen. */
  zones?: { from?: boolean; to?: boolean };
  results: ResultDef[];
}

export const ELEMENTS: ElementDef[] = [
  {
    key: 'att', label: 'Angriff', short: 'A', needsPlayer: true,
    positions: [4, 3, 2, 5, 6, 1], zones: { to: true },
    results: [
      { key: 'K', label: 'Punkt', effect: 'point', tone: 'good' },
      { key: 'N', label: 'im Spiel', effect: 'none', tone: 'mid' },
      // Freeball: Ball nur rübergespielt, kein echter Angriff. Zählt nicht als Angriff, braucht keine Zielzone.
      { key: 'F', label: 'Freeball', effect: 'none', tone: 'low' },
      { key: 'B', label: 'geblockt', effect: 'error', tone: 'low' },
      { key: 'E', label: 'Fehler', effect: 'error', tone: 'bad' },
    ],
  },
  {
    key: 'srv', label: 'Aufschlag', short: 'S', needsPlayer: true,
    zones: { to: true },
    results: [
      { key: 'A', label: 'Ass', effect: 'point', tone: 'good' },
      { key: 'G', label: 'gut', effect: 'none', tone: 'ok' },
      { key: 'O', label: 'ok', effect: 'none', tone: 'mid' },
      { key: 'S', label: 'schlecht', effect: 'none', tone: 'low' },
      { key: 'E', label: 'Fehler', effect: 'error', tone: 'bad' },
    ],
  },
  {
    key: 'rec', label: 'Annahme', short: 'R', needsPlayer: true,
    positions: [4, 3, 2, 5, 6, 1], // vorne selten (Netzroller, kurze Aufschläge), aber möglich
    results: [
      { key: 'P', label: 'perfekt', effect: 'none', tone: 'good' },
      { key: 'G', label: 'gut', effect: 'none', tone: 'ok' },
      { key: 'O', label: 'ok', effect: 'none', tone: 'mid' },
      { key: 'S', label: 'schlecht', effect: 'none', tone: 'low' },
      { key: 'E', label: 'Fehler', effect: 'error', tone: 'bad' },
    ],
  },
  {
    key: 'set', label: 'Zuspiel', short: 'Z', needsPlayer: true, profiOnly: true,
    results: [
      { key: 'G', label: 'gut angreifbar', effect: 'none', tone: 'good' },
      { key: 'L', label: 'eingeschränkt', effect: 'none', tone: 'mid' },
      { key: 'N', label: 'nicht angreifbar', effect: 'none', tone: 'low' },
      { key: 'E', label: 'Fehler', effect: 'error', tone: 'bad' },
    ],
  },
  {
    key: 'dig', label: 'Abwehr', short: 'D', needsPlayer: true, profiOnly: true,
    results: [
      { key: 'G', label: 'gut', effect: 'none', tone: 'good' },
      { key: 'O', label: 'ok', effect: 'none', tone: 'mid' },
      // Vermeidbar: Ballkontrolle, Absprache. Zählt als eigener Fehler.
      { key: 'E', label: 'Fehler (vermeidbar)', effect: 'error', tone: 'bad' },
      // Früher: gut erzielter Gegnerpunkt, nicht zu halten. Seit 12.2026 kein Knopf mehr (subjektiv), dafür „Gegner punktet“.
      { key: 'U', label: 'Gegner punktet (unhaltbar)', effect: 'opppoint', tone: 'mid', legacy: true },
    ],
  },
  {
    key: 'blk', label: 'Block', short: 'B', needsPlayer: true,
    results: [
      { key: 'K', label: 'Punkt', effect: 'point', tone: 'good' },
      { key: 'T', label: 'guter Touch', effect: 'none', tone: 'ok' },
      { key: 'E', label: 'Fehler', effect: 'error', tone: 'bad' },
    ],
  },
  {
    key: 'oth', label: 'Sonstiges', short: 'X', needsPlayer: true,
    results: [
      { key: 'E', label: 'Fehler (Netz, Übertritt, Doppel)', effect: 'error', tone: 'bad' },
    ],
  },
  {
    key: 'opp', label: 'Gegner', short: 'G', needsPlayer: false,
    results: [
      { key: 'SE', label: 'Aufschlagfehler', effect: 'point', tone: 'good' },
      { key: 'F', label: 'Fehler (Netz, Doppel, ohne Zutun)', effect: 'point', tone: 'good' },
      { key: 'P', label: 'Punkt Gegner (sonstiger)', effect: 'opppoint', tone: 'mid' },
    ],
  },
  {
    key: 'sub', label: 'Wechsel', short: 'W', needsPlayer: true, internal: true,
    results: [{ key: 'IN', label: 'Wechsel', effect: 'none', tone: 'mid' }],
  },
  {
    // Profi: Auszeit, gehört zu keinem Ballwechsel
    key: 'tmo', label: 'Auszeit', short: 'T', needsPlayer: false, internal: true,
    results: [{ key: 'US', label: 'wir', effect: 'none', tone: 'mid' }, { key: 'THEM', label: 'Gegner', effect: 'none', tone: 'mid' }],
  },
];

/** Profi: Aufschlag- und Angriffsart (freiwillige Angabe). */
export const SRV_KINDS = [{ key: 'J', label: 'Sprung' }, { key: 'JF', label: 'Sprungflatter', short: 'Sprungfl.' }, { key: 'F', label: 'Flatter' }] as { key: string; label: string; short?: string }[];
export const ATT_KINDS = [{ key: 'H', label: 'hart' }, { key: 'P', label: 'platziert' }, { key: 'L', label: 'Leger' }] as { key: string; label: string; short?: string }[];
export function kindLabel(a: Pick<Action, 'element' | 'kind'>): string | undefined {
  if (!a.kind) return undefined;
  return (a.element === 'srv' ? SRV_KINDS : ATT_KINDS).find((k) => k.key === a.kind)?.label;
}
/** Alle Positionen einer Person (Haupt- und Nebenpositionen). */
export function positionsOf(p: Player | undefined): Position[] {
  if (!p) return [];
  return [p.position, ...(p.extraPositions ?? [])].filter((x, i, arr): x is Position => !!x && arr.indexOf(x) === i);
}

/** Elemente, die beim Erfassen als Spalte bzw. Knopf erscheinen. */
export const INPUT_ELEMENTS = ELEMENTS.filter((e) => e.key !== 'opp' && !e.internal);

export const EL: Record<ElementKey, ElementDef> = Object.fromEntries(
  ELEMENTS.map((e) => [e.key, e]),
) as Record<ElementKey, ElementDef>;

export function resultDef(a: Pick<Action, 'element' | 'result'>): ResultDef | undefined {
  return EL[a.element]?.results.find((r) => r.key === a.result);
}

export function effectOf(a: Pick<Action, 'element' | 'result'>): Effect {
  return resultDef(a)?.effect ?? 'none';
}

/** Laufender Spielstand eines Satzes aus den erfassten Aktionen. */
export function liveScore(actions: Action[]): [number, number] {
  let us = 0;
  let them = 0;
  for (const a of actions) {
    const e = effectOf(a);
    if (e === 'point') us++;
    else if (e === 'error' || e === 'opppoint') them++;
  }
  return [us, them];
}

export function playerLabel(p: Player | undefined): string {
  if (!p) return 'Gegner';
  return p.number != null ? `${p.number} ${p.name}` : p.name;
}

export function describeAction(a: Action, p?: Player): string {
  const el = EL[a.element];
  const r = resultDef(a);
  if (a.element === 'sub') return `Wechsel: ${playerLabel(p)} kommt rein${a.role ? ` (als ${a.role})` : ''}`;
  if (a.element === 'tmo') return `Auszeit ${a.result === 'US' ? 'wir' : 'Gegner'}`;
  const parts = a.element === 'opp' ? [r?.label ?? a.result] : [el?.label ?? a.element, r?.label ?? a.result];
  if (a.pos) parts.push(`Pos. ${a.pos}`);
  if (a.from) parts.push(`von ${a.from}`);
  if (a.to) parts.push(`nach ${a.to}`);
  if (a.bo) parts.push('Block-Aus');
  const k = kindLabel(a);
  if (k) parts.push(k);
  return `${a.playerId == null ? 'Gegner' : playerLabel(p)}: ${parts.join(', ')}`;
}

/** Braucht dieses Ergebnis keine Zielzone? Aufschlagfehler, Angriffsfehler (Aus, Netz) und geblockte Angriffe landen nicht im Gegnerfeld. */
export function noTarget(element: ElementKey | null | undefined, result: string | null | undefined): boolean {
  return (element === 'srv' && result === 'E') || (element === 'att' && (result === 'E' || result === 'B' || result === 'F'));
}

/** Zuspielverteilung aus den Angriffspositionen. */
export function distribution(actions: Action[]) {
  const d = { p4: 0, p3: 0, p2: 0, back: 0, total: 0 };
  for (const a of actions) {
    if (a.element !== 'att' || !a.pos || a.result === 'F') continue;
    d.total++;
    if (a.pos === 4) d.p4++;
    else if (a.pos === 3) d.p3++;
    else if (a.pos === 2) d.p2++;
    else d.back++;
  }
  return d;
}
