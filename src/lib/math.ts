import {
  AuditVerdict,
  CountState,
  PalletBlock,
  StockUnit,
  TallyEntry,
  TallyGroup,
  ToleranceConfig,
  TolerancePreset,
} from './types';

export const APP_VERSION = '2.0.0';

export const TOLERANCE_PRESETS: Record<Exclude<TolerancePreset, 'custom'>, Omit<ToleranceConfig, 'capWobble'>> = {
  strict: { tp: 2, tl: 0.5, tw: 0.5 },
  normal: { tp: 5, tl: 1, tw: 1 },
  relaxed: { tp: 10, tl: 1.5, tw: 2 },
};

export const VERDICT_LABELS: Record<AuditVerdict, string> = {
  match: 'Matches',
  close: 'Probably fine',
  deep: 'Count again',
};

export const VERDICT_ADVICE: Record<AuditVerdict, string> = {
  match: 'Your count matches the expected quantity.',
  close: 'Within normal estimating error. No recount needed.',
  deep: 'Too far off to be an estimate gap. Recount or check for a stock issue.',
};

export function fmt(n: number): string {
  return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—';
}

export function fmtSigned(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const prefix = n > 0 ? '+' : n < 0 ? '−' : '';
  return prefix + fmt(Math.abs(n));
}

export function fmtSignedPct(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return 'n/a';
  const prefix = p > 0 ? '+' : p < 0 ? '−' : '';
  return `${prefix}${Math.abs(p).toFixed(1)}%`;
}

export function fmtTimestamp(t: number): string {
  if (!t) return '';
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtTimeShort(t: number): string {
  if (!t) return '';
  return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function fmtDateOrTime(t: number): string {
  if (!t) return '';
  const d = new Date(t);
  const now = new Date();
  const time = fmtTimeShort(t);
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return time;
  const dateOpts: Intl.DateTimeFormatOptions =
    d.getFullYear() === now.getFullYear()
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' };
  return `${d.toLocaleDateString([], dateOpts)} · ${time}`;
}

export function fmtDayHeading(t: number): string {
  if (!t) return '';
  const d = new Date(t);
  const now = new Date();
  const startOfDay = (dt: Date) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  const dateOpts: Intl.DateTimeFormatOptions =
    d.getFullYear() === now.getFullYear()
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' };
  return d.toLocaleDateString([], dateOpts);
}

/** Protects spreadsheet exports against formula injection including leading whitespace/control chars. */
export function safeCell(value: string): string {
  const s = String(value ?? '');
  return /^[\s\t\r]*[=+\-@]/.test(s) ? `'${s}` : s;
}

export function unitParts(cases: number, packs: number, items: number): string[] {
  const parts = [`${fmt(cases)} cases`];
  if (packs !== cases) parts.push(`${fmt(packs)} packs`);
  if (items !== packs) parts.push(`${fmt(items)} items`);
  return parts;
}

export function normalizeKey(name: string): string {
  return name.trim().toLowerCase();
}

export function computeCount(state: CountState): {
  cases: number;
  packs: number;
  items: number;
  math: string;
  packMath: string;
  itemMath: string;
  largeWarning: boolean;
} | null {
  const raw = [state.perLayer, state.layers, state.partial, state.packsPerCase, state.itemsPerPack];
  if (raw.some((v) => v.trim() === '')) return null;
  const pl = Number(state.perLayer);
  const ly = Number(state.layers);
  const pa = Number(state.partial);
  const ppc = Number(state.packsPerCase);
  const ipp = Number(state.itemsPerPack);
  if (![pl, ly, pa, ppc, ipp].every((n) => Number.isFinite(n) && n >= 0)) return null;
  if (ppc <= 0 || ipp <= 0) return null;

  const cases = pl * ly + pa;
  const packs = cases * ppc;
  const items = packs * ipp;
  const math = `${fmt(pl)} × ${fmt(ly)}${pa > 0 ? ` + ${fmt(pa)}` : ''} = ${fmt(cases)} cases`;
  const packMath = `${fmt(cases)} × ${fmt(ppc)} = ${fmt(packs)}`;
  const itemMath = `${fmt(packs)} × ${fmt(ipp)} = ${fmt(items)}`;
  const largeWarning = ly > 15 || pl > 60 || cases > 1500;
  return { cases, packs, items, math, packMath, itemMath, largeWarning };
}

export function groupTally(log: TallyEntry[]): {
  groups: TallyGroup[];
  totals: { cases: number; packs: number; items: number; entries: number };
} {
  const map = new Map<string, TallyGroup>();
  log.forEach((entry, index) => {
    const k = normalizeKey(entry.name);
    let g = map.get(k);
    if (!g) {
      g = { key: k, name: entry.name, count: 0, cases: 0, packs: 0, items: 0, lastTime: 0, entries: [] };
      map.set(k, g);
    }
    g.count += 1;
    g.cases += entry.cases;
    g.packs += entry.packs;
    g.items += entry.items;
    g.lastTime = Math.max(g.lastTime, entry.t || 0);
    g.entries!.push({ entry, index });
  });
  const groups = [...map.values()];
  // Bug fix: properly sum individual items as tot.items instead of reusing tot.packs
  const totals = groups.reduce(
    (acc, g) => ({
      cases: acc.cases + g.cases,
      packs: acc.packs + g.packs,
      items: acc.items + g.items,
      entries: acc.entries + g.count,
    }),
    { cases: 0, packs: 0, items: 0, entries: 0 }
  );
  return { groups, totals };
}

export function getPresetKey(tol: ToleranceConfig): TolerancePreset {
  for (const [k, p] of Object.entries(TOLERANCE_PRESETS) as [Exclude<TolerancePreset, 'custom'>, Omit<ToleranceConfig, 'capWobble'>][]) {
    if (p.tp === tol.tp && p.tl === tol.tl && p.tw === tol.tw) return k;
  }
  return 'custom';
}

export interface AuditResult {
  sys: number;
  est: number;
  diff: number;
  pct: number | null;
  lo: number | null;
  verdict: AuditVerdict;
  chance: 'High' | 'Medium' | 'Low';
  unit: StockUnit;
  np: number;
  ppc: number;
  ipp: number;
  sumCases: number;
  sumLayers: number;
  avgLayer: number;
  allowLayers: number;
  wobble: number;
  wobbleCapped: boolean;
  reason: string;
  unitHint: string | null;
  mathLines: string[];
  compactMath: string;
  locs: string[];
  shareText: string;
}

export function computeAudit(
  sysStr: string,
  unit: StockUnit,
  ppcStr: string,
  ippStr: string,
  pallets: PalletBlock[],
  tol: ToleranceConfig
): AuditResult | null {
  if (sysStr.trim() === '') return null;
  const sys = Number(sysStr);
  const ppc = ppcStr.trim() === '' ? 1 : Number(ppcStr);
  const ipp = ippStr.trim() === '' ? 1 : Number(ippStr);
  if (!Number.isFinite(sys) || sys < 0 || !Number.isFinite(ppc) || ppc < 1 || !Number.isFinite(ipp) || ipp < 1) {
    return null;
  }

  const m = unit === 'cases' ? 1 : unit === 'packs' ? ppc : ppc * ipp;
  let sumCases = 0;
  let sumLayer = 0;
  let sumLayers = 0;
  let layerPalletCount = 0;
  const parsed: { mode: 'layers' | 'direct'; pl: number; ly: number; pa: number; loc: string; cases: number }[] = [];

  for (const p of pallets) {
    if (p.mode === 'direct') {
      const raw = (p.direct || '').trim();
      if (raw === '') return null;
      const dCases = Number(raw);
      if (!Number.isFinite(dCases) || dCases < 0) return null;
      sumCases += dCases;
      parsed.push({ mode: 'direct', pl: 0, ly: 0, pa: 0, loc: p.loc.trim(), cases: dCases });
      continue;
    }
    if (p.pl.trim() === '' || p.ly.trim() === '') return null;
    const pl = Number(p.pl);
    const ly = Number(p.ly);
    const pa = p.pa.trim() === '' ? 0 : Number(p.pa);
    if (![pl, ly, pa].every((x) => Number.isFinite(x) && x >= 0)) return null;
    const cases = pl * ly + pa;
    sumCases += cases;
    sumLayer += pl * m;
    sumLayers += ly;
    layerPalletCount += 1;
    parsed.push({ mode: 'layers', pl, ly, pa, loc: p.loc.trim(), cases });
  }

  if (!parsed.length) return null;

  const np = parsed.length;
  const est = sumCases * m;
  const diff = est - sys;
  const avgLayer = layerPalletCount > 0 ? sumLayer / layerPalletCount : 0;
  const pct = sys > 0 ? (diff / sys) * 100 : null;
  const lo = avgLayer > 0 ? diff / avgLayer : null;
  const allowLayers = tol.tl * Math.max(0, layerPalletCount);
  const rawWobble = tol.tw * sumLayers * m;
  // Optional cap prevents tall pallets from quietly passing with huge % errors
  const wobbleCapLimit = sys > 0 ? sys * 0.12 : Infinity;
  const wobbleCapped = tol.capWobble && rawWobble > wobbleCapLimit && sys > 0;
  const wobble = wobbleCapped ? Math.max(0, Math.round(wobbleCapLimit)) : rawWobble;

  const inPct = pct !== null && Math.abs(pct) <= tol.tp;
  const inLay = layerPalletCount > 0 && lo !== null && Math.abs(lo) <= allowLayers;
  const inWob = layerPalletCount > 0 && Math.abs(diff) <= wobble;

  // Bug fix: finding stock when system says 0 must always flag "Count again"
  let verdict: AuditVerdict = 'deep';
  let reason = '';
  if (diff === 0) {
    verdict = 'match';
    reason = 'Matches the expected quantity.';
  } else if (sys === 0 && est > 0) {
    verdict = 'deep';
    reason = 'Expected is 0, but stock was counted.';
  } else if (layerPalletCount === 0) {
    // Direct hand-count has no estimating wobble — only check % tolerance
    if (inPct) {
      verdict = 'close';
      reason = `Within ${tol.tp}% tolerance.`;
    } else {
      verdict = 'deep';
      reason = `Direct count differs by more than ${tol.tp}%.`;
    }
  } else if (inPct || inLay || inWob) {
    verdict = 'close';
    const matched: string[] = [];
    if (inPct) matched.push(`within ${tol.tp}%`);
    if (inLay) matched.push(`within ${allowLayers} layer${allowLayers === 1 ? '' : 's'}`);
    if (inWob) matched.push(`within ±${fmt(wobble)} wobble`);
    reason = `Passed because gap is ${matched.join(', ')}.`;
  } else {
    verdict = 'deep';
    reason = `Exceeds ${tol.tp}%, ${allowLayers} layer${allowLayers === 1 ? '' : 's'}, and ±${fmt(wobble)} wobble.`;
  }

  const chance: 'High' | 'Medium' | 'Low' =
    sys === 0 && est > 0 ? 'Low' : inWob ? 'High' : verdict === 'close' ? 'Medium' : 'Low';

  let unitHint: string | null = null;
  if (verdict === 'deep' && sys > 0 && est > 0) {
    const ratio = Math.max(est, sys) / Math.min(est, sys);
    const near = Math.round(ratio);
    if (near >= 2 && Math.abs(ratio - near) / near < 0.04) {
      unitHint = `The gap is about ${near}×. Double-check that expected and counted use the same unit (cases, packs, or items).`;
    }
  }

  const line = parsed.map((p, i) => {
    const prefix = np > 1 ? `Pallet ${i + 1}${p.loc ? ` (${p.loc})` : ''}: ` : p.loc ? `${p.loc}: ` : '';
    if (p.mode === 'direct') return `${prefix}${fmt(p.cases)} cases (direct)`;
    return `${prefix}${p.pl} × ${p.ly}${p.pa ? ` + ${p.pa}` : ''} = ${fmt(p.cases)} cases`;
  });
  const totLines = [
    np > 1 ? `Total: ${parsed.map((p) => fmt(p.cases)).join(' + ')} = ${fmt(sumCases)} cases` : '',
    m !== 1 ? `${fmt(sumCases)} cases × ${m} = ${fmt(est)} ${unit}` : '',
  ].filter(Boolean);

  const mathLines = [
    ...line,
    ...totLines,
    pct !== null ? `(${fmt(est)} − ${fmt(sys)}) ÷ ${fmt(sys)} = ${fmtSignedPct(pct)}` : 'Expected is 0, so % is not defined',
    lo !== null && diff !== 0
      ? `Average layer: ${fmt(avgLayer)} ${unit} · ${fmt(Math.abs(diff))} ÷ ${fmt(avgLayer)} = ${Math.abs(lo).toFixed(1)} layers (allowed up to ${allowLayers})`
      : '',
    diff !== 0
      ? `Wobble: ${tol.tw} × ${sumLayers} layer${sumLayers === 1 ? '' : 's'}${m !== 1 ? ` × ${m}` : ''} = ±${fmt(rawWobble)} ${unit}${wobbleCapped ? ` (capped at ±${fmt(wobble)})` : ''}`
      : '',
  ].filter(Boolean);

  const singleCompact =
    parsed[0].mode === 'direct'
      ? `${fmt(parsed[0].cases)} cases (direct)`
      : `${parsed[0].pl} × ${parsed[0].ly}${parsed[0].pa ? ` + ${parsed[0].pa}` : ''} = ${fmt(parsed[0].cases)} cases`;

  const compactMath =
    (np > 1
      ? `${parsed.map((p) => `${p.loc ? `${p.loc} ` : ''}${fmt(p.cases)}`).join(' + ')} = ${fmt(sumCases)} cases`
      : singleCompact) + (m !== 1 ? ` × ${m}` : '');

  const locs = parsed.map((p) => p.loc).filter(Boolean);
  const shareText = `Expected ${fmt(sys)} ${unit} · Counted ${fmt(est)} ${unit} · Difference ${diff === 0 ? 'none' : `${fmtSigned(diff)} (${fmtSignedPct(pct)})`} · ${VERDICT_LABELS[verdict]}\n${mathLines.join('\n')}`;

  return {
    sys,
    est,
    diff,
    pct,
    lo,
    verdict,
    chance,
    unit,
    np,
    ppc,
    ipp,
    sumCases,
    sumLayers,
    avgLayer,
    allowLayers,
    wobble,
    wobbleCapped,
    reason,
    unitHint,
    mathLines,
    compactMath,
    locs,
    shareText,
  };
}

export function tallyToText(groups: TallyGroup[]): string {
  return groups
    .map((g) => {
      const base = `${g.name}: ${unitParts(g.cases, g.packs, g.items).join(', ')}`;
      if (g.entries && g.entries.length > 1) {
        const parts = g.entries.map((x) => fmt(x.entry.cases)).join(' + ');
        return `${base} (${parts})`;
      }
      return base;
    })
    .join('\n');
}

export function tallyToCsv(groups: TallyGroup[]): string {
  const header = 'Product,Entries,Cases,Packs,Items,Last counted';
  const rows = groups.map(
    (g) =>
      `"${safeCell(g.name).replace(/"/g, '""')}",${g.count},${g.cases},${g.packs},${g.items},"${fmtTimestamp(g.lastTime)}"`
  );
  return [header, ...rows].join('\n');
}

export function auditHistoryToDelimited(hist: import('./types').AuditHistoryItem[], sep: '\t' | ','): string {
  const esc = (v: string | number) => {
    const clean = safeCell(String(v).replace(/[\t\r\n]+/g, ' '));
    return sep === ',' ? `"${clean.replace(/"/g, '""')}"` : clean;
  };
  const header = ['Time', 'Label', 'Barcode', 'Locations', 'Pallets', 'Expected', 'Counted', 'Previous', 'Difference', '% off', 'Verdict', 'Unit', 'Note', 'Breakdown'].join(sep);
  const rows = [...hist].reverse().map((h) =>
    [
      fmtTimestamp(h.t),
      h.label || '',
      h.code || '',
      (h.locs || []).join(' / '),
      h.np || 1,
      h.sys,
      h.est,
      h.prevEst !== undefined ? h.prevEst : '',
      h.diff,
      h.pct === null || h.pct === undefined ? '' : h.pct.toFixed(1),
      VERDICT_LABELS[h.v],
      h.u,
      h.note || '',
      h.math || '',
    ]
      .map(esc)
      .join(sep)
  );
  return [header, ...rows].join('\n');
}

export function auditSummaryToText(hist: import('./types').AuditHistoryItem[]): string {
  const total = hist.length;
  const matched = hist.filter((h) => h.v === 'match');
  const close = hist.filter((h) => h.v === 'close');
  const flagged = hist.filter((h) => h.v === 'deep');
  const lines: string[] = [
    `Audit summary (${fmtTimestamp(Date.now())})`,
    `${total} item${total === 1 ? '' : 's'} checked · ${matched.length} match · ${close.length} probably fine · ${flagged.length} to recount`,
  ];

  const formatLine = (h: import('./types').AuditHistoryItem) => {
    const name = h.label || h.code || 'Item';
    const loc = h.locs && h.locs.length ? ` [${h.locs.join(', ')}]` : '';
    const diff = h.diff === 0 ? '' : ` (${fmtSigned(h.diff)} ${h.u})`;
    const unitSuffix = h.diff === 0 ? ` ${h.u}` : '';
    const when = h.t ? ` · ${fmtDateOrTime(h.t)}` : '';
    const note = h.note ? ` · Note: ${h.note}` : '';
    return `• ${name}${loc}: expected ${fmt(h.sys)}, counted ${fmt(h.est)}${unitSuffix}${diff}${when}${note}`;
  };

  if (flagged.length > 0) {
    lines.push('');
    lines.push('Needs recount:');
    flagged.forEach((h) => lines.push(formatLine(h)));
  }
  if (close.length > 0) {
    lines.push('');
    lines.push('Probably fine:');
    close.forEach((h) => lines.push(formatLine(h)));
  }
  if (matched.length > 0) {
    lines.push('');
    lines.push('Matches:');
    matched.forEach((h) => lines.push(formatLine(h)));
  }
  return lines.join('\n');
}

export function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export function canNativeShare(): boolean {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') return true;
  const w = window as unknown as { AndroidApp?: { share?: (title: string, text: string) => void } };
  return !!w.AndroidApp?.share;
}

export function shareText(title: string, text: string): boolean {
  const w = window as unknown as { AndroidApp?: { share?: (title: string, text: string) => void } };
  try {
    if (w.AndroidApp?.share) {
      w.AndroidApp.share(title, text);
      return true;
    }
    if (typeof navigator.share === 'function') {
      navigator.share({ title, text }).catch(() => {});
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
