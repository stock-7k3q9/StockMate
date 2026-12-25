export type ThemeMode = 'auto' | 'light' | 'dark' | 'oled';
export type AccentKey = 'navy' | 'green' | 'purple' | 'amber' | 'slate';
export type DensityMode = 'compact' | 'roomy';
export type KeypadMode = 'app' | 'system';
export type StockUnit = 'cases' | 'packs' | 'items';
export type AuditVerdict = 'match' | 'close' | 'deep';
export type TolerancePreset = 'strict' | 'normal' | 'relaxed' | 'custom';
export type ToolTab = 'count' | 'audit';

export interface TallyEntry {
  name: string;
  cases: number;
  packs: number;
  items: number;
  t: number;
  math?: string;
}

export interface TallyGroup {
  key: string;
  name: string;
  count: number;
  cases: number;
  packs: number;
  items: number;
  lastTime: number;
  entries?: { entry: TallyEntry; index: number }[];
}

export interface CountState {
  product: string;
  perLayer: string;
  layers: string;
  partial: string;
  packsPerCase: string;
  itemsPerPack: string;
  code: string;
}

export interface PalletBlock {
  pl: string;
  ly: string;
  pa: string;
  loc: string;
  mode?: 'layers' | 'direct';
  direct?: string;
}

export interface AuditDraft {
  sys: string;
  lab: string;
  note: string;
  ppc: string;
  ipp: string;
  unit: StockUnit;
  pallets: PalletBlock[];
  rep: number | null;
  code: string;
}

export interface AuditHistoryItem {
  id: number;
  t: number;
  label: string;
  note?: string;
  code: string;
  sys: number;
  est: number;
  prevEst?: number;
  diff: number;
  pct: number | null;
  lo: number | null;
  v: AuditVerdict;
  u: StockUnit;
  np: number;
  ppc: number;
  ipp: number;
  math: string;
  locs?: string[];
  reason?: string;
}

export interface ToleranceConfig {
  tp: number; // % off allowed
  tl: number; // layers off per pallet allowed
  tw: number; // wobble cases per layer
  capWobble: boolean; // optional cap so tall pallets can't hide huge % gaps
}

export interface SavedItemSpec {
  perLayer?: string;
  packsPerCase?: string;
  itemsPerPack?: string;
  updatedAt: number;
}

export interface AppPreferences {
  theme: ThemeMode;
  accent: AccentKey;
  customAccent?: [number, number];
  density: DensityMode;
  keypad: KeypadMode;
  split: boolean;
  blindCount: boolean;
  keepAwake: boolean;
}

export interface HandoffPayload {
  t: number;
  name: string;
  pl: number;
  ly: number;
  pa: number;
  ppc: number;
  ipp: number;
  code: string;
}

export interface PadTarget {
  id: string;
  label: string;
  value: string;
  allowDecimal?: boolean;
  onChange: (next: string) => void;
}
