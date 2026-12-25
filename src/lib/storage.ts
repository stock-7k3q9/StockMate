import {
  AccentKey,
  AppPreferences,
  AuditDraft,
  AuditHistoryItem,
  AuditVerdict,
  CountState,
  SavedItemSpec,
  StockUnit,
  TallyEntry,
  ThemeMode,
  ToleranceConfig,
} from './types';

// Preserves compatibility with existing Stock Count Tools localStorage keys
const K_COUNT = 'qsc3';
const K_AUDIT = 'auc1';
const K_ITEMS = 'qsc_items';
const K_SPECS = 'qsc_item_specs';
const K_LOOK = 'qsc_look';
const K_DENSITY = 'qsc_density';
const K_KEYPAD = 'qsc_keypad';
const K_SPLIT = 'qsc_split';
const K_BLIND = 'qsc_blind';
const K_AWAKE = 'qsc_awake';
const K_RECENT_LOCS = 'qsc_recent_locs';
const K_BACKUP_ALL = 'qsc_bk_all';
const K_BACKUP_COUNT = 'qsc_bk';
const K_BACKUP_AUDIT = 'auc_bk';
const K_VER = 'qsc_ver';
const K_TOUR = 'qsc_tour_v2';

const VALID_THEMES: ThemeMode[] = ['auto', 'light', 'dark', 'oled'];
const VALID_ACCENTS: AccentKey[] = ['navy', 'green', 'purple', 'amber', 'slate'];
const VALID_UNITS: StockUnit[] = ['cases', 'packs', 'items'];
const VALID_VERDICTS: AuditVerdict[] = ['match', 'close', 'deep'];

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage quota full or unavailable
  }
}

const num0 = (x: unknown): x is number => Number.isFinite(Number(x)) && Number(x) >= 0;

export function cleanLog(arr: unknown): TallyEntry[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((e): e is Record<string, unknown> => !!e && typeof e === 'object')
    .slice(0, 500)
    .map((e) => ({
      name: String(e.name || 'Product').slice(0, 80),
      cases: Number(e.cases),
      packs: Number(e.packs),
      items: Number(e.items),
      t: Number(e.t) || 0,
      math: typeof e.math === 'string' && e.math.trim() ? e.math.trim().slice(0, 120) : undefined,
    }))
    .filter((e) => num0(e.cases) && num0(e.packs) && num0(e.items));
}

export function cleanHistory(arr: unknown): AuditHistoryItem[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((h): h is Record<string, unknown> => !!h && typeof h === 'object')
    .slice(0, 200)
    .map((h) => ({
      id: Number(h.id) || Date.now() + Math.floor(Math.random() * 1000),
      t: Number(h.t) || 0,
      label: String(h.label || '').slice(0, 80),
      note: h.note ? String(h.note).slice(0, 140) : undefined,
      code: String(h.code || '').slice(0, 40),
      sys: Number(h.sys),
      est: Number(h.est),
      prevEst: h.prevEst !== undefined && h.prevEst !== null && Number.isFinite(Number(h.prevEst)) ? Number(h.prevEst) : undefined,
      diff: Number(h.diff),
      pct: h.pct === null || h.pct === undefined ? null : Number(h.pct),
      lo: h.lo === null || h.lo === undefined ? null : Number(h.lo),
      v: VALID_VERDICTS.includes(h.v as AuditVerdict) ? (h.v as AuditVerdict) : 'deep',
      u: VALID_UNITS.includes(h.u as StockUnit) ? (h.u as StockUnit) : 'cases',
      np: Math.max(1, Math.round(Number(h.np) || 1)),
      ppc: Math.max(1, Number(h.ppc) || 1),
      ipp: Math.max(1, Number(h.ipp) || 1),
      math: String(h.math || '').slice(0, 240),
      locs: Array.isArray(h.locs) ? h.locs.map((l) => String(l).slice(0, 24)).filter(Boolean) : [],
      reason: h.reason ? String(h.reason).slice(0, 160) : undefined,
    }))
    .filter((h) => num0(h.sys) && num0(h.est) && Number.isFinite(h.diff) && (h.pct === null || Number.isFinite(h.pct)));
}

export function loadCountData(): { state: CountState; log: TallyEntry[] } {
  const s = readJson<Record<string, unknown>>(K_COUNT);
  return {
    state: {
      product: String(s?.product || ''),
      perLayer: s?.perLayer !== undefined ? String(s.perLayer) : '',
      layers: s?.layers !== undefined ? String(s.layers) : '',
      partial: s?.partial !== undefined ? String(s.partial) : '0',
      packsPerCase: s?.packsPerCase !== undefined ? String(s.packsPerCase) : '1',
      itemsPerPack: s?.itemsPerPack !== undefined ? String(s.itemsPerPack) : '1',
      code: '',
    },
    log: cleanLog(s?.log),
  };
}

export function saveCountData(state: CountState, log: TallyEntry[], prefs: AppPreferences): void {
  writeJson(K_COUNT, {
    product: state.product,
    perLayer: state.perLayer,
    layers: state.layers,
    partial: state.partial,
    packsPerCase: state.packsPerCase,
    itemsPerPack: state.itemsPerPack,
    log,
    theme: prefs.theme,
    accent: prefs.accent,
  });
}

export const EMPTY_DRAFT: AuditDraft = {
  sys: '',
  lab: '',
  note: '',
  ppc: '1',
  ipp: '1',
  unit: 'cases',
  pallets: [{ pl: '', ly: '', pa: '0', loc: '', mode: 'layers', direct: '' }],
  rep: null,
  code: '',
};

export function loadAuditData(): {
  draft: AuditDraft;
  hist: AuditHistoryItem[];
  tol: ToleranceConfig;
} {
  const s = readJson<Record<string, unknown>>(K_AUDIT);
  const hist = cleanHistory(s?.hist);
  const unit: StockUnit = VALID_UNITS.includes(s?.unit as StockUnit) ? (s?.unit as StockUnit) : 'cases';
  const tol: ToleranceConfig = {
    tp: typeof s?.tp === 'number' && Number.isFinite(s.tp) ? s.tp : 5,
    tl: typeof s?.tl === 'number' && Number.isFinite(s.tl) ? s.tl : 1,
    tw: typeof s?.tw === 'number' && Number.isFinite(s.tw) ? s.tw : 1,
    capWobble: typeof s?.capWobble === 'boolean' ? s.capWobble : false,
  };
  const rawDraft = s?.draft as Record<string, unknown> | undefined;
  const palletsRaw = Array.isArray(rawDraft?.pallets) ? rawDraft.pallets : [];
  const pallets =
    palletsRaw.length > 0
      ? palletsRaw.slice(0, 20).map((p) => {
          const obj = (p || {}) as Record<string, unknown>;
          return {
            pl: obj.pl !== undefined && obj.pl !== null ? String(obj.pl).slice(0, 12) : '',
            ly: obj.ly !== undefined && obj.ly !== null ? String(obj.ly).slice(0, 12) : '',
            pa: obj.pa !== undefined && obj.pa !== null ? String(obj.pa).slice(0, 12) : '0',
            loc: obj.loc !== undefined && obj.loc !== null ? String(obj.loc).slice(0, 24) : '',
            mode: obj.mode === 'direct' ? ('direct' as const) : ('layers' as const),
            direct: obj.direct !== undefined && obj.direct !== null ? String(obj.direct).slice(0, 12) : '',
          };
        })
      : [{ pl: '', ly: '', pa: '0', loc: '', mode: 'layers' as const, direct: '' }];

  const repId = typeof rawDraft?.rep === 'number' && hist.some((h) => h.id === rawDraft.rep) ? rawDraft.rep : null;

  return {
    draft: {
      sys: rawDraft?.sys !== undefined && rawDraft.sys !== null ? String(rawDraft.sys).slice(0, 20) : '',
      lab: rawDraft?.lab !== undefined && rawDraft.lab !== null ? String(rawDraft.lab).slice(0, 80) : '',
      note: rawDraft?.note !== undefined && rawDraft.note !== null ? String(rawDraft.note).slice(0, 140) : '',
      ppc: rawDraft?.ppc !== undefined && rawDraft.ppc !== null ? String(rawDraft.ppc).slice(0, 12) : '1',
      ipp: rawDraft?.ipp !== undefined && rawDraft.ipp !== null ? String(rawDraft.ipp).slice(0, 12) : '1',
      unit,
      pallets,
      rep: repId,
      code: rawDraft?.code !== undefined && rawDraft.code !== null ? String(rawDraft.code).slice(0, 40) : '',
    },
    hist,
    tol,
  };
}

export function saveAuditData(
  draft: AuditDraft,
  hist: AuditHistoryItem[],
  tol: ToleranceConfig,
  prefs: AppPreferences
): void {
  writeJson(K_AUDIT, {
    unit: draft.unit,
    tp: tol.tp,
    tl: tol.tl,
    tw: tol.tw,
    capWobble: tol.capWobble,
    theme: prefs.theme,
    accent: prefs.accent,
    hist,
    draft,
  });
}

export function loadPreferences(): AppPreferences {
  const look = readJson<{ theme?: string; accent?: string; customAccent?: unknown }>(K_LOOK);
  const q = readJson<{ theme?: string; accent?: string }>(K_COUNT);
  const a = readJson<{ theme?: string; accent?: string }>(K_AUDIT);
  const themeRaw = look?.theme ?? q?.theme ?? a?.theme ?? 'auto';
  const accentRaw = look?.accent ?? q?.accent ?? a?.accent ?? 'navy';
  let customAccent: [number, number] | undefined;
  if (Array.isArray(look?.customAccent) && look.customAccent.length === 2) {
    const ch = Number(look.customAccent[0]);
    const cs = Number(look.customAccent[1]);
    if (Number.isFinite(ch) && Number.isFinite(cs)) {
      customAccent = [((Math.round(ch) % 360) + 360) % 360, Math.max(0, Math.min(72, Math.round(cs)))];
    }
  }
  let density: 'compact' | 'roomy' = 'compact';
  let keypad: 'app' | 'system' = 'app';
  let split = true;
  let blindCount = false;
  let keepAwake = false;
  try {
    density = localStorage.getItem(K_DENSITY) === 'roomy' ? 'roomy' : 'compact';
    keypad = localStorage.getItem(K_KEYPAD) === 'system' ? 'system' : 'app';
    split = localStorage.getItem(K_SPLIT) !== 'off';
    blindCount = localStorage.getItem(K_BLIND) === 'on';
    keepAwake = localStorage.getItem(K_AWAKE) === 'on';
  } catch {
    // ignore
  }
  return {
    theme: VALID_THEMES.includes(themeRaw as ThemeMode) ? (themeRaw as ThemeMode) : 'auto',
    accent: VALID_ACCENTS.includes(accentRaw as AccentKey) ? (accentRaw as AccentKey) : 'navy',
    customAccent,
    density,
    keypad,
    split,
    blindCount,
    keepAwake,
  };
}

export function savePreferences(prefs: AppPreferences): void {
  writeJson(K_LOOK, {
    theme: prefs.theme,
    accent: prefs.accent,
    ...(prefs.customAccent ? { customAccent: prefs.customAccent } : {}),
  });
  try {
    localStorage.setItem(K_DENSITY, prefs.density);
    localStorage.setItem(K_KEYPAD, prefs.keypad);
    localStorage.setItem(K_SPLIT, prefs.split ? 'on' : 'off');
    localStorage.setItem(K_BLIND, prefs.blindCount ? 'on' : 'off');
    localStorage.setItem(K_AWAKE, prefs.keepAwake ? 'on' : 'off');
  } catch {
    // ignore
  }
}

export function loadRecentLocations(): string[] {
  const arr = readJson<unknown[]>(K_RECENT_LOCS);
  if (!Array.isArray(arr)) return [];
  return arr.map((x) => String(x || '').trim().slice(0, 24)).filter(Boolean).slice(0, 6);
}

export function saveRecentLocations(locs: string[]): void {
  writeJson(K_RECENT_LOCS, locs.slice(0, 6));
}

export function loadSavedNames(): Record<string, string> {
  const m = readJson<Record<string, unknown>>(K_ITEMS);
  if (!m || typeof m !== 'object') return {};
  const out: Record<string, string> = {};
  Object.keys(m).forEach((k) => {
    const val = String(m[k] ?? '').trim().slice(0, 80);
    if (k && val) out[k] = val;
  });
  return out;
}

export function saveSavedNames(map: Record<string, string>): void {
  const keys = Object.keys(map);
  const trimmed: Record<string, string> = {};
  keys.slice(Math.max(0, keys.length - 500)).forEach((k) => {
    trimmed[k] = map[k];
  });
  writeJson(K_ITEMS, trimmed);
}

export function loadSavedSpecs(): Record<string, SavedItemSpec> {
  const m = readJson<Record<string, unknown>>(K_SPECS);
  if (!m || typeof m !== 'object') return {};
  const out: Record<string, SavedItemSpec> = {};
  Object.keys(m).forEach((k) => {
    const v = m[k] as Record<string, unknown> | undefined;
    if (!k || !v || typeof v !== 'object') return;
    out[k] = {
      perLayer: v.perLayer ? String(v.perLayer).slice(0, 8) : undefined,
      packsPerCase: v.packsPerCase ? String(v.packsPerCase).slice(0, 8) : undefined,
      itemsPerPack: v.itemsPerPack ? String(v.itemsPerPack).slice(0, 8) : undefined,
      updatedAt: Number(v.updatedAt) || 0,
    };
  });
  return out;
}

export function saveSavedSpecs(map: Record<string, SavedItemSpec>): void {
  const keys = Object.keys(map);
  const trimmed: Record<string, SavedItemSpec> = {};
  keys.slice(Math.max(0, keys.length - 500)).forEach((k) => {
    trimmed[k] = map[k];
  });
  writeJson(K_SPECS, trimmed);
}

export function getLastBackupTime(): number {
  try {
    return Math.max(
      Number(localStorage.getItem(K_BACKUP_ALL)) || 0,
      Number(localStorage.getItem(K_BACKUP_COUNT)) || 0,
      Number(localStorage.getItem(K_BACKUP_AUDIT)) || 0
    );
  } catch {
    return 0;
  }
}

export function stampBackupTime(): number {
  const now = Date.now();
  try {
    localStorage.setItem(K_BACKUP_ALL, String(now));
  } catch {
    // ignore
  }
  return now;
}

export function formatBackupAge(t: number): string {
  if (!t) return 'Not backed up yet';
  const days = Math.floor((Date.now() - t) / 86_400_000);
  if (days <= 0) return 'Backed up today';
  if (days === 1) return 'Backed up yesterday';
  return `Backed up ${days} days ago`;
}

export function shouldShowTour(): boolean {
  try {
    if (localStorage.getItem(K_TOUR) === '1') return false;
    const hasCount = loadCountData().log.length > 0;
    const hasAudit = loadAuditData().hist.length > 0;
    if (hasCount || hasAudit) {
      localStorage.setItem(K_TOUR, '1');
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function markTourDone(): void {
  try {
    localStorage.setItem(K_TOUR, '1');
  } catch {
    // ignore
  }
}

export function getStoredVersion(): string | null {
  try {
    return localStorage.getItem(K_VER);
  } catch {
    return null;
  }
}

export function setStoredVersion(v: string): void {
  try {
    localStorage.setItem(K_VER, v);
  } catch {
    // ignore
  }
}

export interface UnifiedBackup {
  app: 'stock-count-tools';
  v: 2;
  exportedAt: number;
  log: TallyEntry[];
  hist: AuditHistoryItem[];
  names: Record<string, string>;
  specs: Record<string, SavedItemSpec>;
  tol: ToleranceConfig;
}

export function parseBackupJson(raw: string): {
  kind: 'unified' | 'count' | 'audit';
  log?: TallyEntry[];
  hist?: AuditHistoryItem[];
  names?: Record<string, string>;
  specs?: Record<string, SavedItemSpec>;
  tol?: ToleranceConfig;
} | null {
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object') return null;

    const cleanNames = (obj: unknown): Record<string, string> => {
      if (!obj || typeof obj !== 'object') return {};
      const res: Record<string, string> = {};
      Object.keys(obj as Record<string, unknown>)
        .slice(0, 500)
        .forEach((k) => {
          const code = String(k).slice(0, 40);
          const val = String((obj as Record<string, unknown>)[k] ?? '').trim().slice(0, 80);
          if (code && val) res[code] = val;
        });
      return res;
    };

    if (o.app === 'stock-count-catalog') {
      return {
        kind: 'unified',
        names: cleanNames(o.names),
        specs: (o.specs && typeof o.specs === 'object' ? o.specs : {}) as Record<string, SavedItemSpec>,
      };
    }

    if (o.app === 'stock-count-tools') {
      const tolRaw = o.tol as Record<string, unknown> | undefined;
      return {
        kind: 'unified',
        log: cleanLog(o.log),
        hist: cleanHistory(o.hist),
        names: cleanNames(o.names),
        specs: (o.specs && typeof o.specs === 'object' ? o.specs : {}) as Record<string, SavedItemSpec>,
        tol:
          tolRaw && typeof tolRaw === 'object'
            ? {
                tp: Number.isFinite(Number(tolRaw.tp)) ? Math.max(0, Number(tolRaw.tp)) : 5,
                tl: Number.isFinite(Number(tolRaw.tl)) ? Math.max(0, Number(tolRaw.tl)) : 1,
                tw: Number.isFinite(Number(tolRaw.tw)) ? Math.max(0, Number(tolRaw.tw)) : 1,
                capWobble: Boolean(tolRaw.capWobble),
              }
            : undefined,
      };
    }

    if (o.app === 'quick-stock-count' && Array.isArray(o.log)) {
      return { kind: 'count', log: cleanLog(o.log), names: cleanNames(o.names) };
    }

    if (o.app === 'audit-check' && Array.isArray(o.hist)) {
      return { kind: 'audit', hist: cleanHistory(o.hist), names: cleanNames(o.names) };
    }

    return null;
  } catch {
    return null;
  }
}
