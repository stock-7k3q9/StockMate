import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Copy, Download, MessageSquarePlus, Trash2, Upload, X } from 'lucide-react';
import { getAccentPreviewColor, resolveAccentHsl } from '../lib/theme';
import { ColorWheel } from './ColorWheel';
import {
  copyToClipboard,
  getPresetKey,
  TOLERANCE_PRESETS,
  triggerDownload,
} from '../lib/math';
import {
  formatBackupAge,
  parseBackupJson,
  UnifiedBackup,
} from '../lib/storage';
import {
  AppPreferences,
  AuditHistoryItem,
  DensityMode,
  KeypadMode,
  SavedItemSpec,
  TallyEntry,
  ThemeMode,
  ToleranceConfig,
  TolerancePreset,
} from '../lib/types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  prefs: AppPreferences;
  isDark: boolean;
  isTouch: boolean;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  tol: ToleranceConfig;
  onUpdateTol: (patch: Partial<ToleranceConfig>) => void;
  savedNames: Record<string, string>;
  savedSpecs: Record<string, SavedItemSpec>;
  onRenameItem: (code: string, name: string) => void;
  onDeleteItem: (code: string) => void;
  onClearAllItems: () => void;
  log: TallyEntry[];
  hist: AuditHistoryItem[];
  lastBackupTime: number;
  onBackupDone: () => void;
  onRestoreBackup: (
    data: NonNullable<ReturnType<typeof parseBackupJson>>,
    mode: 'replace' | 'merge'
  ) => void;
  onFlash: (msg: string) => void;
  onOpenFeedback: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  prefs,
  isDark,
  isTouch,
  onUpdatePrefs,
  tol,
  onUpdateTol,
  savedNames,
  savedSpecs,
  onRenameItem,
  onDeleteItem,
  onClearAllItems,
  log,
  hist,
  lastBackupTime,
  onBackupDone,
  onRestoreBackup,
  onFlash,
  onOpenFeedback,
}) => {
  const [nameQuery, setNameQuery] = useState('');
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [armedDelete, setArmedDelete] = useState<string | null>(null);
  const [backupText, setBackupText] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<'color' | 'tol' | 'backup' | 'barcodes' | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const toggleSection = (key: 'color' | 'tol' | 'backup' | 'barcodes') => {
    setOpenSection((cur) => (cur === key ? null : key));
  };

  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement as HTMLElement | null;
    window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  const presetKey = useMemo(() => getPresetKey(tol), [tol]);

  const savedCount = Object.keys(savedNames).length;

  const itemCodes = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    return Object.keys(savedNames)
      .reverse()
      .filter((code) => !q || code.toLowerCase().includes(q) || savedNames[code].toLowerCase().includes(q));
  }, [savedNames, nameQuery]);

  if (!open) return null;

  const buildBackupJson = (): string => {
    const payload: UnifiedBackup = {
      app: 'stock-count-tools',
      v: 2,
      exportedAt: Date.now(),
      log,
      hist,
      names: savedNames,
      specs: savedSpecs,
      tol,
    };
    return JSON.stringify(payload, null, 2);
  };

  const handleCopyBackup = async () => {
    await copyToClipboard(buildBackupJson());
    onBackupDone();
    setBackupStatus('Backup copied to clipboard.');
    setTimeout(() => setBackupStatus(null), 2500);
  };

  const handleDownloadBackup = () => {
    triggerDownload(
      `stackmate-backup-${new Date().toISOString().slice(0, 10)}.json`,
      buildBackupJson(),
      'application/json'
    );
    onBackupDone();
    onFlash('Backup downloaded');
  };

  const handleExportCatalog = () => {
    const catalog = {
      app: 'stock-count-catalog',
      v: 1,
      exportedAt: Date.now(),
      names: savedNames,
      specs: savedSpecs,
    };
    triggerDownload(
      `stackmate-barcodes-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(catalog, null, 2),
      'application/json'
    );
    onFlash('Barcode library exported');
  };

  const applyRawBackup = (raw: string) => {
    const parsed = parseBackupJson(raw);
    if (!parsed) {
      setBackupStatus('That does not look like a valid StackMate backup.');
      return;
    }
    onRestoreBackup(parsed, restoreMode);
    setBackupText('');
    setBackupStatus(`Backup restored (${restoreMode}).`);
    setTimeout(() => setBackupStatus(null), 2500);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') applyRawBackup(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const [curHue, curSat] = resolveAccentHsl(prefs.accent, prefs.customAccent);
  const isDefaultAccent = !prefs.customAccent && prefs.accent === 'navy';
  const accentPreview = getAccentPreviewColor(curHue, curSat, isDark);
  const presetLabel = presetKey.charAt(0).toUpperCase() + presetKey.slice(1);

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Display options and settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md h-full flex flex-col overflow-hidden shadow-2xl anim-enter"
        style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
      >
        <div
          className="shrink-0 border-b safe-top"
          style={{ borderColor: 'var(--line)', backgroundColor: 'var(--card)' }}
        >
          <div className="h-12 sm:h-[52px] px-5 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold tracking-tight">Settings</h2>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 pt-4 space-y-4"
          style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom, 0px))' }}
        >
          {/* Appearance */}
          <section className="space-y-3">
            <div>
              <div className="text-sm font-semibold mb-1.5">Appearance</div>
              <div className="seg-track grid grid-cols-4 gap-1">
                {(['auto', 'light', 'dark', 'oled'] as ThemeMode[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    data-active={prefs.theme === t}
                    onClick={() => onUpdatePrefs({ theme: t })}
                    className="seg-btn min-h-[38px] text-xs sm:text-sm font-semibold capitalize"
                  >
                    {t === 'oled' ? 'OLED' : t}
                  </button>
                ))}
              </div>
              {prefs.theme === 'oled' && (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                  True black for high contrast and battery savings.
                </p>
              )}
            </div>

            {/* Collapsible Accent color */}
            <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--line)' }}>
              <button
                type="button"
                aria-expanded={openSection === 'color'}
                onClick={() => toggleSection('color')}
                className="w-full min-h-[44px] px-3 flex items-center justify-between gap-2 text-left"
                style={{ backgroundColor: 'var(--sec)' }}
              >
                <span className="text-sm font-semibold">Accent color</span>
                <span className="flex items-center gap-2 shrink-0">
                  <span
                    className="w-4 h-4 rounded-full border border-black/15"
                    style={{ backgroundColor: accentPreview }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    {isDefaultAccent ? 'Default' : 'Custom'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${openSection === 'color' ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--muted)' }}
                  />
                </span>
              </button>
              {openSection === 'color' && (
                <div className="p-3.5 space-y-3" style={{ backgroundColor: 'var(--card)' }}>
                  <ColorWheel
                    hue={curHue}
                    sat={curSat}
                    isDark={isDark}
                    onChange={(h, s) => onUpdatePrefs({ customAccent: [h, s] })}
                  />
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {!isDefaultAccent ? (
                      <button
                        type="button"
                        onClick={() => onUpdatePrefs({ accent: 'navy', customAccent: undefined })}
                        className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold hover:opacity-80"
                        style={{ color: 'var(--accent)' }}
                      >
                        Reset
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => setOpenSection(null)}
                      className="min-h-[36px] px-4 rounded-lg text-xs font-semibold"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Layout & Keypad */}
          <section className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--line)' }}>
            <div>
              <div className="text-sm font-semibold mb-1.5">Entry layout</div>
              <div className="seg-track grid grid-cols-2 gap-1">
                {(['compact', 'roomy'] as DensityMode[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    data-active={prefs.density === d}
                    onClick={() => onUpdatePrefs({ density: d })}
                    className="seg-btn min-h-[38px] text-sm font-semibold capitalize"
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-1.5">Number entry</div>
              <div className="seg-track grid grid-cols-2 gap-1">
                {([
                  ['app', 'App keypad'],
                  ['system', 'Phone keyboard'],
                ] as [KeypadMode, string][]).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    data-active={prefs.keypad === k}
                    onClick={() => onUpdatePrefs({ keypad: k })}
                    className="seg-btn min-h-[38px] text-sm font-semibold whitespace-nowrap"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {prefs.keypad === 'app' && !isTouch && (
                <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                  Hardware keyboard active (no touch screen detected).
                </p>
              )}
            </div>

            <div className="pt-2 space-y-2.5 border-t" style={{ borderColor: 'var(--line)' }}>
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.keepAwake}
                  onChange={(e) => onUpdatePrefs({ keepAwake: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-current shrink-0"
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span className="text-xs leading-snug">
                  <span className="block font-semibold text-sm" style={{ color: 'var(--ink)' }}>
                    Keep screen awake
                  </span>
                  <span style={{ color: 'var(--muted)' }}>
                    Stops screen locking between pallets.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.blindCount}
                  onChange={(e) => onUpdatePrefs({ blindCount: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-current shrink-0"
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span className="text-xs leading-snug">
                  <span className="block font-semibold text-sm" style={{ color: 'var(--ink)' }}>
                    Blind count mode
                  </span>
                  <span style={{ color: 'var(--muted)' }}>
                    Hides the audit verdict until you tap Reveal.
                  </span>
                </span>
              </label>
            </div>
          </section>

          {/* Collapsible utility rows */}
          <section className="border-t divide-y" style={{ borderColor: 'var(--line)' }}>
            {/* Audit tolerance */}
            <div style={{ borderColor: 'var(--line)' }}>
              <button
                type="button"
                aria-expanded={openSection === 'tol'}
                onClick={() => toggleSection('tol')}
                className="w-full min-h-[48px] py-2 flex items-center justify-between gap-3 text-left"
              >
                <span className="text-sm font-semibold">Audit tolerance</span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    {presetLabel}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${openSection === 'tol' ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--muted)' }}
                  />
                </span>
              </button>
              {openSection === 'tol' && (
                <div className="pb-4 pt-1">
                  <div className="seg-track grid grid-cols-3 gap-1">
                    {(['strict', 'normal', 'relaxed'] as Exclude<TolerancePreset, 'custom'>[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        data-active={presetKey === p}
                        onClick={() => onUpdateTol({ ...TOLERANCE_PRESETS[p] })}
                        className="seg-btn min-h-[38px] text-sm font-semibold capitalize"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2.5 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                    Flag &ldquo;Count again&rdquo; only if off by more than all three:
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="s-tp" className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>
                        % off
                      </label>
                      <input
                        id="s-tp"
                        type="number"
                        min={0}
                        step={0.5}
                        value={tol.tp}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (e.target.value !== '' && v >= 0) onUpdateTol({ tp: v });
                        }}
                        className="field-input w-full h-11 px-2 text-center font-num text-base font-semibold"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-tl" className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>
                        Layers/pallet
                      </label>
                      <input
                        id="s-tl"
                        type="number"
                        min={0}
                        step={0.5}
                        value={tol.tl}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (e.target.value !== '' && v >= 0) onUpdateTol({ tl: v });
                        }}
                        className="field-input w-full h-11 px-2 text-center font-num text-base font-semibold"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-tw" className="block text-xs mb-1" style={{ color: 'var(--muted)' }}>
                        Wobble/layer
                      </label>
                      <input
                        id="s-tw"
                        type="number"
                        min={0}
                        step={0.5}
                        value={tol.tw}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (e.target.value !== '' && v >= 0) onUpdateTol({ tw: v });
                        }}
                        className="field-input w-full h-11 px-2 text-center font-num text-base font-semibold"
                      />
                    </div>
                  </div>

                  <label className="mt-3 flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={tol.capWobble}
                      onChange={(e) => onUpdateTol({ capWobble: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-current"
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    <span className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                      Cap layer wobble at <strong style={{ color: 'var(--ink)' }}>12% of expected count</strong> so very tall pallets can&rsquo;t hide large percentage gaps.
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Unified Backup & Restore */}
            <div style={{ borderColor: 'var(--line)' }}>
              <button
                type="button"
                aria-expanded={openSection === 'backup'}
                onClick={() => toggleSection('backup')}
                className="w-full min-h-[48px] py-2 flex items-center justify-between gap-3 text-left"
              >
                <span className="text-sm font-semibold">Backup &amp; restore</span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    {formatBackupAge(lastBackupTime)}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${openSection === 'backup' ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--muted)' }}
                  />
                </span>
              </button>
              {openSection === 'backup' && (
                <div className="pb-4 pt-1">
                  <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--muted)' }}>
                    Saves your tally, audit history, tolerances, barcode names, and packaging sizes.
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      className="min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                    >
                      <Download className="w-4 h-4" />
                      Save file
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyBackup}
                      className="min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                      style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
                    >
                      <Copy className="w-4 h-4" />
                      Copy JSON
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="seg-track inline-grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        data-active={restoreMode === 'merge'}
                        onClick={() => setRestoreMode('merge')}
                        className="seg-btn min-h-[34px] px-3 text-xs font-semibold"
                      >
                        Merge
                      </button>
                      <button
                        type="button"
                        data-active={restoreMode === 'replace'}
                        onClick={() => setRestoreMode('replace')}
                        className="seg-btn min-h-[34px] px-3 text-xs font-semibold"
                      >
                        Replace
                      </button>
                    </div>
                    <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFileImport} className="hidden" />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import file
                    </button>
                  </div>

                  <textarea
                    value={backupText}
                    onChange={(e) => setBackupText(e.target.value)}
                    placeholder="Or paste a backup JSON here (supports older Count/Audit backups too)"
                    spellCheck={false}
                    className="field-input mt-2.5 w-full min-h-[76px] p-2.5 font-num text-xs"
                  />
                  {backupText.trim() && (
                    <button
                      type="button"
                      onClick={() => applyRawBackup(backupText)}
                      className="mt-2 w-full min-h-[42px] rounded-xl text-sm font-semibold"
                      style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
                    >
                      Restore pasted backup ({restoreMode})
                    </button>
                  )}
                  {backupStatus && (
                    <p className="mt-2 text-xs font-medium" style={{ color: 'var(--accent)' }}>
                      {backupStatus}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Saved barcode names + packaging specs */}
            <div style={{ borderColor: 'var(--line)' }}>
              <button
                type="button"
                aria-expanded={openSection === 'barcodes'}
                onClick={() => toggleSection('barcodes')}
                className="w-full min-h-[48px] py-2 flex items-center justify-between gap-3 text-left"
              >
                <span className="text-sm font-semibold">Saved barcode memory</span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs font-num font-medium" style={{ color: 'var(--muted)' }}>
                    {savedCount} saved
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${openSection === 'barcodes' ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--muted)' }}
                  />
                </span>
              </button>
              {openSection === 'barcodes' && (
                <div className="pb-4 pt-1">
                  <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--muted)' }}>
                    Names, cases per layer, and packaging sizes remembered on this device.
                  </p>
                  {savedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCatalog}
                      className="mb-3 w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                      style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export barcode library (share with crew)
                    </button>
                  )}

                  {savedCount > 5 && (
                    <input
                      type="search"
                      value={nameQuery}
                      onChange={(e) => setNameQuery(e.target.value)}
                      placeholder="Search saved names or barcodes"
                      className="field-input w-full h-11 px-3 text-sm mb-2"
                    />
                  )}

                  {itemCodes.length === 0 ? (
                    <p className="text-xs py-2" style={{ color: 'var(--muted)' }}>
                      No saved barcodes yet.
                    </p>
                  ) : (
                    <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                      {itemCodes.map((code) => {
                        const spec = savedSpecs[code];
                        const specText = [
                          spec?.perLayer ? `${spec.perLayer}/layer` : '',
                          spec?.packsPerCase && spec.packsPerCase !== '1' ? `${spec.packsPerCase} pk/cs` : '',
                          spec?.itemsPerPack && spec.itemsPerPack !== '1' ? `${spec.itemsPerPack}/pk` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        if (editingCode === code) {
                          return (
                            <div key={code} className="py-2.5 flex items-center gap-2" style={{ borderColor: 'var(--line)' }}>
                              <input
                                type="text"
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && editingValue.trim()) {
                                    onRenameItem(code, editingValue.trim());
                                    setEditingCode(null);
                                  }
                                  if (e.key === 'Escape') setEditingCode(null);
                                }}
                                autoFocus
                                className="field-input flex-1 min-w-0 h-10 px-2.5 text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingValue.trim()) onRenameItem(code, editingValue.trim());
                                  setEditingCode(null);
                                }}
                                className="min-h-[40px] px-3 rounded-lg text-xs font-semibold"
                                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                              >
                                Save
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div key={code} className="py-2.5 flex items-center justify-between gap-2" style={{ borderColor: 'var(--line)' }}>
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-sm truncate">{savedNames[code]}</div>
                              <div className="font-num text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                                {code}
                                {specText ? ` · ${specText}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCode(code);
                                  setEditingValue(savedNames[code]);
                                  setArmedDelete(null);
                                }}
                                className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold"
                                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (armedDelete === code) {
                                    onDeleteItem(code);
                                    setArmedDelete(null);
                                  } else {
                                    setArmedDelete(code);
                                    setTimeout(() => setArmedDelete((c) => (c === code ? null : c)), 2500);
                                  }
                                }}
                                className="min-h-[36px] px-2 rounded-lg text-xs font-semibold"
                                style={{ color: 'var(--danger)' }}
                              >
                                {armedDelete === code ? 'Sure?' : 'Delete'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {savedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (armedDelete === '*') {
                          onClearAllItems();
                          setArmedDelete(null);
                        } else {
                          setArmedDelete('*');
                          setTimeout(() => setArmedDelete((c) => (c === '*' ? null : c)), 3000);
                        }
                      }}
                      className="mt-3 w-full min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {armedDelete === '*' ? 'Tap again to delete all saved barcodes' : 'Delete all saved barcodes'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="pt-2 space-y-2">
            <div className="rounded-2xl p-3 flex items-center justify-between gap-3" style={{ backgroundColor: 'var(--sec)' }}>
              <div className="min-w-0">
                <div className="text-sm font-semibold">Suggest a change</div>
                <div className="text-xs leading-snug mt-0.5" style={{ color: 'var(--muted)' }}>
                  Ideas, bugs, or phone layout tweaks.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFeedback();
                }}
                className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-transform"
                style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
              >
                <MessageSquarePlus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Feedback</span>
              </button>
            </div>

            <p className="text-xs text-center pt-0.5" style={{ color: 'var(--muted)' }}>
              Free, offline-ready, and ad-free.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
