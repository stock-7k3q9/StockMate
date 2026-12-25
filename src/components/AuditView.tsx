import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Download,
  Eye,
  EyeOff,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  ScanBarcode,
  Search,
  Share2,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { StepperInput } from './StepperInput';
import { ShiftSummaryModal } from './ShiftSummaryModal';
import {
  auditHistoryToDelimited,
  auditSummaryToText,
  canNativeShare,
  computeAudit,
  copyToClipboard,
  fmt,
  fmtSigned,
  fmtSignedPct,
  fmtDateOrTime,
  fmtDayHeading,
  shareText,
  triggerDownload,
  VERDICT_ADVICE,
  VERDICT_LABELS,
} from '../lib/math';
import {
  AuditDraft,
  AuditHistoryItem,
  DensityMode,
  PadTarget,
  PalletBlock,
  StockUnit,
  ToleranceConfig,
} from '../lib/types';

interface AuditViewProps {
  draft: AuditDraft;
  onChangeDraft: (patch: Partial<AuditDraft>) => void;
  onUpdatePallet: (index: number, patch: Partial<PalletBlock>) => void;
  onAddPallet: () => void;
  onRemovePallet: (index: number) => void;
  onResetDraft: () => void;
  onSaveAudit: (item: Omit<AuditHistoryItem, 'id' | 't'>) => void;
  onStartRecount: (item: AuditHistoryItem) => void;
  onEditHistory: (id: number, patch: { label: string; locs: string[]; note: string }) => void;
  onDeleteHistory: (item: AuditHistoryItem) => void;
  onClearHistory: () => void;
  hist: AuditHistoryItem[];
  tol: ToleranceConfig;
  onOpenLabelScanner: () => void;
  onOpenLocationScanner: (palletIndex: number) => void;
  onDuplicatePallet?: (index: number) => void;
  density: DensityMode;
  useAppPad: boolean;
  activePadId: string | null;
  padFresh: boolean;
  onActivatePad: (target: PadTarget, sequence: PadTarget[]) => void;
  onFlash: (msg: string) => void;
  compactColumns: boolean;
  scanHint?: string | null;
  onUnlinkCode?: () => void;
  onForgetBarcode?: () => void;
  blindCount?: boolean;
  blindRevealed?: boolean;
  onToggleReveal?: () => void;
  dockHasPrimary?: boolean;
}

export const AuditView: React.FC<AuditViewProps> = ({
  draft,
  onChangeDraft,
  onUpdatePallet,
  onAddPallet,
  onRemovePallet,
  onResetDraft,
  onSaveAudit,
  onStartRecount,
  onEditHistory,
  onDeleteHistory,
  onClearHistory,
  hist,
  tol,
  onOpenLabelScanner,
  onOpenLocationScanner,
  onDuplicatePallet,
  density,
  useAppPad,
  activePadId,
  padFresh,
  onActivatePad,
  onFlash,
  compactColumns,
  scanHint,
  onUnlinkCode,
  onForgetBarcode,
  blindCount = false,
  blindRevealed = true,
  onToggleReveal,
  dockHasPrimary = false,
}) => {
  const [filter, setFilter] = useState<'all' | 'deep'>('all');
  const [histSearch, setHistSearch] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [armedClear, setArmedClear] = useState(false);
  const [showMath, setShowMath] = useState(false);
  const [sysHidden, setSysHidden] = useState(false);
  const palletRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (blindCount && !blindRevealed && draft.rep !== null && draft.sys !== '') {
      setSysHidden(true);
    } else if (!blindCount || blindRevealed || draft.sys === '') {
      setSysHidden(false);
    }
  }, [blindCount, blindRevealed, draft.rep]);

  const countedSummary = useMemo(() => {
    let cases = 0;
    let np = 0;
    draft.pallets.forEach((p) => {
      if (p.mode === 'direct') {
        const d = (p.direct || '').trim();
        const dn = Number(d);
        if (d !== '' && Number.isFinite(dn) && dn >= 0) {
          cases += dn;
          np += 1;
        }
      } else {
        const pl = Number(p.pl);
        const ly = Number(p.ly);
        const pa = p.pa.trim() === '' ? 0 : Number(p.pa);
        if (p.pl.trim() !== '' && p.ly.trim() !== '' && [pl, ly, pa].every((n) => Number.isFinite(n) && n >= 0)) {
          cases += pl * ly + pa;
          np += 1;
        }
      }
    });
    if (np === 0) return null;
    const ppc = Math.max(1, Number(draft.ppc) || 1);
    const ipp = Math.max(1, Number(draft.ipp) || 1);
    const est = draft.unit === 'cases' ? cases : draft.unit === 'packs' ? cases * ppc : cases * ppc * ipp;
    return { est, np, unit: draft.unit };
  }, [draft.pallets, draft.ppc, draft.ipp, draft.unit]);

  const result = useMemo(
    () => computeAudit(draft.sys, draft.unit, draft.ppc, draft.ipp, draft.pallets, tol),
    [draft.sys, draft.unit, draft.ppc, draft.ipp, draft.pallets, tol]
  );

  const shareSupported = useMemo(() => canNativeShare(), []);

  const existingForCode = useMemo(() => {
    if (!draft.code) return null;
    return hist.find((h) => h.code === draft.code && h.id !== draft.rep) || null;
  }, [draft.code, draft.rep, hist]);

  const recountingItem = useMemo(() => {
    if (!draft.rep) return null;
    return hist.find((h) => h.id === draft.rep) || null;
  }, [draft.rep, hist]);

  const deepCount = useMemo(() => hist.filter((h) => h.v === 'deep').length, [hist]);
  const visibleHist = useMemo(() => {
    const base = filter === 'deep' ? hist.filter((h) => h.v === 'deep') : hist;
    const q = histSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((h) => {
      const hay = [h.label, h.code, (h.locs || []).join(' '), h.note || ''].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [hist, filter, histSearch]);

  const padSequence = useMemo<PadTarget[]>(() => {
    const seq: PadTarget[] = [
      { id: 'a-sys', label: 'Expected quantity', value: draft.sys, onChange: (v) => onChangeDraft({ sys: v }) },
    ];
    if (draft.unit !== 'cases') {
      seq.push({ id: 'a-ppc', label: 'Packs per case', value: draft.ppc, onChange: (v) => onChangeDraft({ ppc: v }) });
    }
    if (draft.unit === 'items') {
      seq.push({ id: 'a-ipp', label: 'Items per pack', value: draft.ipp, onChange: (v) => onChangeDraft({ ipp: v }) });
    }
    draft.pallets.forEach((p, idx) => {
      const pName = `Pallet ${idx + 1}`;
      if (p.mode === 'direct') {
        seq.push({
          id: `a-p${idx}-dr`,
          label: `${pName} · Total cases`,
          value: p.direct || '',
          onChange: (v) => onUpdatePallet(idx, { direct: v }),
        });
      } else {
        seq.push(
          { id: `a-p${idx}-pl`, label: `${pName} · Cases per layer`, value: p.pl, onChange: (v) => onUpdatePallet(idx, { pl: v }) },
          { id: `a-p${idx}-ly`, label: `${pName} · Full layers`, value: p.ly, onChange: (v) => onUpdatePallet(idx, { ly: v }) },
          { id: `a-p${idx}-pa`, label: `${pName} · Partial layer`, value: p.pa, onChange: (v) => onUpdatePallet(idx, { pa: v }) }
        );
      }
    });
    return seq;
  }, [draft, onChangeDraft, onUpdatePallet]);

  const activateById = (id: string) => {
    const t = padSequence.find((x) => x.id === id);
    if (t) onActivatePad(t, padSequence);
  };

  const flashCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const handleSaveNext = () => {
    if (!result) {
      onResetDraft();
      return;
    }
    onSaveAudit({
      label: draft.lab.trim(),
      code: draft.code,
      sys: result.sys,
      est: result.est,
      diff: result.diff,
      pct: result.pct,
      lo: result.lo,
      v: result.verdict,
      u: result.unit,
      np: result.np,
      ppc: result.ppc,
      ipp: result.ipp,
      math: result.compactMath,
      locs: result.locs,
      reason: result.reason,
      note: draft.note.trim() || undefined,
    });
    setShowMath(false);
    onFlash(draft.rep ? 'Recount saved' : 'Saved');
  };

  const handleClearHist = () => {
    if (!armedClear) {
      setArmedClear(true);
      window.setTimeout(() => setArmedClear(false), 3000);
      return;
    }
    setArmedClear(false);
    onClearHistory();
  };

  const handleAddPalletClick = () => {
    const nextIdx = draft.pallets.length;
    onAddPallet();
    window.setTimeout(() => {
      palletRefs.current[nextIdx]?.scrollIntoView({ behavior: 'auto', block: 'center' });
    }, 40);
  };

  const verdictColor = (v: 'match' | 'close' | 'deep') =>
    v === 'match' ? 'var(--ok)' : v === 'close' ? 'var(--warn)' : 'var(--danger)';

  const verdictSoft = (v: 'match' | 'close' | 'deep') =>
    v === 'match' ? 'var(--ok-soft)' : v === 'close' ? 'var(--warn-soft)' : 'var(--danger-soft)';

  return (
    <div className={compactColumns ? 'space-y-2.5' : 'grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start'}>
      {/* Left column: System count + Pallets */}
      <div className={compactColumns ? 'space-y-2.5' : 'lg:col-span-7 space-y-3'}>
        {recountingItem && (
          <div
            className="surface-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
            style={{ backgroundColor: 'var(--accent-soft)' }}
          >
            <span className="min-w-0 truncate">
              Recounting <strong>{recountingItem.label || 'saved item'}</strong>.
            </span>
            <button
              type="button"
              onClick={onResetDraft}
              className="min-h-[32px] px-2.5 rounded-lg font-semibold text-xs shrink-0 whitespace-nowrap"
              style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
            >
              Cancel
            </button>
          </div>
        )}

        <section className={`surface-card ${density === 'compact' ? 'p-3.5' : 'p-4 sm:p-5'}`}>
          <div className="mb-2.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label htmlFor="a-sys" className="block text-[13px] font-semibold">
                {blindCount && !blindRevealed ? 'Expected (enter after counting)' : 'Expected'}
              </label>
              {blindCount && !blindRevealed && draft.sys !== '' && (
                <button
                  type="button"
                  onClick={() => setSysHidden((v) => !v)}
                  className="text-xs font-semibold flex items-center gap-1 hover:opacity-80"
                  style={{ color: 'var(--accent)' }}
                >
                  {sysHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {sysHidden ? 'Show' : 'Hide'}
                </button>
              )}
            </div>
            {blindCount && !blindRevealed && draft.sys !== '' && sysHidden ? (
              <button
                type="button"
                onClick={() => setSysHidden(false)}
                className="field-input w-full h-[46px] px-3 text-center text-[15px] font-medium flex items-center justify-center gap-2"
                style={{ color: 'var(--muted)' }}
              >
                <EyeOff className="w-4 h-4 shrink-0" />
                <span>Hidden during blind count (tap to show)</span>
              </button>
            ) : (
              <input
                id="a-sys"
                type={useAppPad ? 'text' : 'number'}
                inputMode={useAppPad ? 'none' : 'numeric'}
                readOnly={useAppPad}
                min={0}
                step={1}
                value={draft.sys}
                placeholder={blindCount && !blindRevealed ? 'Optional until done counting' : 'Total expected quantity'}
                data-pad-active={activePadId === 'a-sys' ? 'true' : undefined}
                data-pad-fresh={activePadId === 'a-sys' && padFresh ? 'true' : undefined}
                onFocus={(e) => {
                  if (useAppPad) activateById('a-sys');
                  else {
                    const el = e.currentTarget;
                    setTimeout(() => {
                      try {
                        el.select();
                      } catch {
                        // ignore
                      }
                    }, 0);
                  }
                }}
                onClick={() => {
                  if (useAppPad) activateById('a-sys');
                }}
                onChange={(e) => {
                  if (!useAppPad) onChangeDraft({ sys: e.target.value });
                }}
                className={`field-input w-full h-[46px] px-3 text-center ${
                  draft.sys ? 'font-num text-xl font-semibold' : 'text-[15px] font-medium'
                }`}
              />
            )}
            <div className="seg-track grid grid-cols-3 gap-1 mt-2" role="group" aria-label="Expected unit">
              {(['cases', 'packs', 'items'] as StockUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  data-active={draft.unit === u}
                  onClick={() => onChangeDraft({ unit: u })}
                  className="seg-btn min-h-[40px] text-sm font-semibold capitalize whitespace-nowrap"
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-1">
            <label htmlFor="a-lab" className={density === 'compact' ? 'sr-only' : 'block text-sm font-semibold mb-1.5'}>
              Label or item number (optional)
            </label>
            <div className="field-input flex items-center h-[48px] pl-3.5 pr-1.5 gap-2 rounded-2xl focus-within:border-[var(--accent)] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_24%,transparent)]">
              <input
                id="a-lab"
                type="text"
                value={draft.lab}
                onChange={(e) => onChangeDraft({ lab: e.target.value })}
                placeholder="Label or item number (optional)"
                autoComplete="off"
                className="flex-1 bg-transparent border-0 outline-none text-[15px] font-medium min-w-0 placeholder:text-[var(--muted)]"
                style={{ color: 'var(--ink)' }}
              />
              <button
                type="button"
                onClick={onOpenLabelScanner}
                aria-label="Scan barcode"
                title="Scan barcode"
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 active:scale-[0.96] transition-transform"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
              >
                <ScanBarcode className="w-[18px] h-[18px]" />
              </button>
            </div>
            {(scanHint || draft.code) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-snug">
                {scanHint && <span style={{ color: 'var(--accent)' }}>{scanHint}</span>}
                {draft.code && onUnlinkCode && (
                  <button
                    type="button"
                    onClick={onUnlinkCode}
                    className="font-semibold underline underline-offset-2 hover:opacity-75 whitespace-nowrap"
                    style={{ color: 'var(--muted)' }}
                  >
                    Unlink
                  </button>
                )}
                {draft.code && onForgetBarcode && (
                  <button
                    type="button"
                    onClick={onForgetBarcode}
                    className="font-semibold underline underline-offset-2 hover:opacity-75 whitespace-nowrap"
                    style={{ color: 'var(--danger)' }}
                  >
                    Forget barcode
                  </button>
                )}
              </div>
            )}
            <div className="mt-2">
              <input
                id="a-note"
                type="text"
                value={draft.note}
                onChange={(e) => onChangeDraft({ note: e.target.value })}
                placeholder="Note (optional, e.g. endcap, incoming PO)"
                maxLength={120}
                autoComplete="off"
                className="field-input w-full h-10 px-3 text-sm"
              />
            </div>
            {existingForCode && (
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" style={{ color: 'var(--muted)' }}>
                <span>
                  Saved {fmtDateOrTime(existingForCode.t)} · {VERDICT_LABELS[existingForCode.v]}
                </span>
                {existingForCode.v !== 'match' && (
                  <button
                    type="button"
                    onClick={() => onStartRecount(existingForCode)}
                    className="font-semibold underline underline-offset-2"
                    style={{ color: 'var(--accent)' }}
                  >
                    Recount
                  </button>
                )}
              </div>
            )}
          </div>

          {draft.unit !== 'cases' && (
            <div className="mt-4 pt-3.5 border-t grid grid-cols-1 sm:grid-cols-2 gap-4" style={{ borderColor: 'var(--line)' }}>
              <StepperInput
                id="a-ppc"
                label="Packs per case"
                value={draft.ppc}
                min={1}
                density="roomy"
                useAppPad={useAppPad}
                padActive={activePadId === 'a-ppc'}
                padFresh={padFresh}
                onChange={(v) => onChangeDraft({ ppc: v })}
                onActivatePad={() => activateById('a-ppc')}
              />
              {draft.unit === 'items' && (
                <StepperInput
                  id="a-ipp"
                  label="Items per pack"
                  value={draft.ipp}
                  min={1}
                  density="roomy"
                  useAppPad={useAppPad}
                  padActive={activePadId === 'a-ipp'}
                  padFresh={padFresh}
                  onChange={(v) => onChangeDraft({ ipp: v })}
                  onActivatePad={() => activateById('a-ipp')}
                />
              )}
            </div>
          )}
        </section>

        {/* Pallets card */}
        <section className={`surface-card ${density === 'compact' ? 'p-3.5' : 'p-4 sm:p-5'}`}>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <h2 className="text-[15px] font-bold tracking-tight">What you count</h2>
            {draft.pallets.length > 1 && (
              <span className="text-xs font-num" style={{ color: 'var(--muted)' }}>
                {draft.pallets.length} pallets
              </span>
            )}
          </div>

          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {draft.pallets.map((p, idx) => {
              const isDirect = p.mode === 'direct';
              const dVal = (p.direct || '').trim();
              const dNum = Number(dVal);
              const pl = Number(p.pl);
              const ly = Number(p.ly);
              const pa = p.pa.trim() === '' ? 0 : Number(p.pa);
              const palCases = isDirect
                ? dVal !== '' && Number.isFinite(dNum) && dNum >= 0
                  ? dNum
                  : null
                : p.pl.trim() !== '' && p.ly.trim() !== '' && [pl, ly, pa].every((n) => Number.isFinite(n) && n >= 0)
                ? pl * ly + pa
                : null;

              return (
                <div
                  key={idx}
                  ref={(el) => {
                    palletRefs.current[idx] = el;
                  }}
                  className={idx === 0 ? 'pb-3.5' : 'py-3.5'}
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-[15px]">Pallet {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => onOpenLocationScanner(idx)}
                        className="min-h-[32px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 max-w-[155px] whitespace-nowrap"
                        style={{
                          backgroundColor: p.loc ? 'var(--accent-soft)' : 'var(--sec)',
                          color: p.loc ? 'var(--accent)' : 'var(--muted)',
                        }}
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{p.loc || 'Location'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="seg-track inline-grid grid-cols-2 gap-0.5" role="group" aria-label={`Pallet ${idx + 1} count mode`}>
                        <button
                          type="button"
                          data-active={!isDirect}
                          onClick={() => onUpdatePallet(idx, { mode: 'layers' })}
                          className="seg-btn min-h-[28px] px-2 text-[11px] font-semibold"
                        >
                          Layers
                        </button>
                        <button
                          type="button"
                          data-active={isDirect}
                          onClick={() => onUpdatePallet(idx, { mode: 'direct' })}
                          className="seg-btn min-h-[28px] px-2 text-[11px] font-semibold"
                        >
                          Direct
                        </button>
                      </div>
                      {palCases !== null && (
                        <span className="font-num text-xs font-semibold whitespace-nowrap" style={{ color: 'var(--muted)' }}>
                          {fmt(palCases)} cs
                        </span>
                      )}
                      {onDuplicatePallet && draft.pallets.length < 20 && (
                        <button
                          type="button"
                          onClick={() => {
                            onDuplicatePallet(idx);
                            onFlash(`Duplicated Pallet ${idx + 1}`);
                            window.setTimeout(() => {
                              palletRefs.current[idx + 1]?.scrollIntoView({ behavior: 'auto', block: 'center' });
                            }, 40);
                          }}
                          className="min-h-[32px] px-2 text-xs font-semibold rounded-lg flex items-center gap-1 hover:opacity-80 whitespace-nowrap"
                          style={{ color: 'var(--accent)' }}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Duplicate
                        </button>
                      )}
                      {draft.pallets.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemovePallet(idx)}
                          className="min-h-[32px] px-2 text-xs font-semibold rounded-lg hover:opacity-80"
                          style={{ color: 'var(--danger)' }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {isDirect ? (
                    <StepperInput
                      id={`a-p${idx}-dr`}
                      label="Total cases counted"
                      hint="Use for mixed, repacked, or hand-counted pallets."
                      value={p.direct || ''}
                      density={density}
                      useAppPad={useAppPad}
                      padActive={activePadId === `a-p${idx}-dr`}
                      padFresh={padFresh}
                      onChange={(v) => onUpdatePallet(idx, { direct: v })}
                      onActivatePad={() => activateById(`a-p${idx}-dr`)}
                    />
                  ) : (
                    <>
                      <div className={density === 'compact' ? 'grid grid-cols-3 gap-2.5 items-end' : 'space-y-4'}>
                        <StepperInput
                          id={`a-p${idx}-pl`}
                          label={density === 'compact' ? 'Per layer' : 'Cases per layer'}
                          value={p.pl}
                          density={density}
                          useAppPad={useAppPad}
                          compactTrio
                          padActive={activePadId === `a-p${idx}-pl`}
                          padFresh={padFresh}
                          onChange={(v) => onUpdatePallet(idx, { pl: v })}
                          onActivatePad={() => activateById(`a-p${idx}-pl`)}
                        />
                        <StepperInput
                          id={`a-p${idx}-ly`}
                          label="Full layers"
                          value={p.ly}
                          density={density}
                          useAppPad={useAppPad}
                          compactTrio
                          padActive={activePadId === `a-p${idx}-ly`}
                          padFresh={padFresh}
                          onChange={(v) => onUpdatePallet(idx, { ly: v })}
                          onActivatePad={() => activateById(`a-p${idx}-ly`)}
                        />
                        <StepperInput
                          id={`a-p${idx}-pa`}
                          label={density === 'compact' ? 'Partial' : 'Partial layer'}
                          value={p.pa}
                          density={density}
                          useAppPad={useAppPad}
                          compactTrio
                          padActive={activePadId === `a-p${idx}-pa`}
                          padFresh={padFresh}
                          onChange={(v) => onUpdatePallet(idx, { pa: v })}
                          onActivatePad={() => activateById(`a-p${idx}-pa`)}
                        />
                      </div>
                      {(() => {
                        const plInt = Math.floor(pl);
                        const lyInt = Math.max(0, Math.floor(ly || 0));
                        const paInt = Math.floor(pa);
                        if (!Number.isFinite(plInt) || plInt <= 0 || !Number.isFinite(paInt) || paInt < plInt) {
                          return null;
                        }
                        const extra = Math.floor(paInt / plInt);
                        const rem = paInt % plInt;
                        const nextLy = lyInt + extra;
                        return (
                          <div
                            className="mt-2.5 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs leading-snug border"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent-border)',
                              color: 'var(--ink)',
                            }}
                          >
                            <span className="min-w-0">
                              <strong>{paInt}</strong> loose cases fills <strong>{extra}</strong> full{' '}
                              {extra === 1 ? 'layer' : 'layers'} of {plInt}
                              {rem > 0 ? ` (${rem} left over).` : '.'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdatePallet(idx, { ly: String(nextLy), pa: String(rem) });
                                onFlash('Moved to full layers');
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg font-semibold text-xs shrink-0 whitespace-nowrap active:scale-[0.97] transition-transform"
                              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                            >
                              Convert ({nextLy} full, {rem} partial)
                            </button>
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleAddPalletClick}
            className="mt-2 w-full min-h-[48px] rounded-xl border border-dashed font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
            style={{ borderColor: 'var(--fline)', color: 'var(--accent)' }}
          >
            <Plus className="w-4 h-4" />
            Add another pallet
          </button>
          <p className="mt-2.5 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
            Use one block per pallet or location. Totals are summed and compared with the expected count.
          </p>
        </section>

        {/* Desktop history */}
        {!compactColumns && (
          <section className={`surface-card hidden lg:block ${density === 'compact' ? 'p-4' : 'p-5'}`}>
            <HistorySection
              hist={hist}
              visibleHist={visibleHist}
              deepCount={deepCount}
              filter={filter}
              onFilter={setFilter}
              search={histSearch}
              onSearch={setHistSearch}
              copiedKey={copiedKey}
              armedClear={armedClear}
              shareSupported={shareSupported}
              onStartRecount={onStartRecount}
              onEdit={onEditHistory}
              onDelete={onDeleteHistory}
              onOpenSummary={() => setSummaryOpen(true)}
              onCopySummary={async () => {
                await copyToClipboard(auditSummaryToText(visibleHist));
                flashCopied('hsum');
              }}
              onCopyAll={async () => {
                await copyToClipboard(auditHistoryToDelimited(visibleHist, '\t'));
                flashCopied('hall');
              }}
              onShareAll={() =>
                shareText(filter === 'deep' ? 'Items to recount' : 'Audit summary', auditSummaryToText(visibleHist))
              }
              onDownloadCsv={() => {
                const prefix = filter === 'deep' ? 'audit-recounts' : 'audit-results';
                triggerDownload(
                  `${prefix}-${new Date().toISOString().slice(0, 10)}.csv`,
                  auditHistoryToDelimited(visibleHist, ','),
                  'text/csv;charset=utf-8'
                );
                onFlash('CSV downloaded');
              }}
              onClear={handleClearHist}
            />
          </section>
        )}
      </div>

      {/* Right column: Verdict result card */}
      <div className={compactColumns ? 'space-y-2.5' : 'lg:col-span-5 lg:sticky lg:top-[64px] space-y-3'}>
        <section className={`surface-card ${density === 'compact' ? 'p-3.5' : 'p-4 sm:p-5'}`}>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-[15px] font-bold tracking-tight">Result</h2>
            {blindCount && result && onToggleReveal && (
              <button
                type="button"
                onClick={onToggleReveal}
                className="min-h-[30px] px-2 rounded-lg text-xs font-semibold flex items-center gap-1 hover:opacity-80"
                style={{ color: 'var(--accent)' }}
              >
                {blindRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {blindRevealed ? 'Hide' : 'Reveal'}
              </button>
            )}
          </div>

          {!result ? (
            blindCount && countedSummary ? (
              <div
                className="rounded-2xl p-4 text-center anim-enter"
                style={{ backgroundColor: 'var(--sec)' }}
                aria-live="polite"
              >
                <div className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                  Blind count · {countedSummary.np} {countedSummary.np === 1 ? 'pallet' : 'pallets'} counted
                </div>
                <div className="font-display font-num text-4xl font-extrabold mt-1 tracking-tight">
                  {fmt(countedSummary.est)} <span className="text-base font-semibold">{countedSummary.unit}</span>
                </div>
                <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                  Enter the expected number when done counting to compare.
                </p>
              </div>
            ) : (
              <div
                className="rounded-2xl p-4 text-sm leading-relaxed"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--muted)' }}
              >
                {blindCount
                  ? 'Count your pallets first. Enter the expected number afterward to compare without bias.'
                  : 'Enter the expected number and pallet count to check the gap.'}
              </div>
            )
          ) : blindCount && !blindRevealed ? (
            <div
              className="rounded-2xl p-4 text-center anim-enter"
              style={{ backgroundColor: 'var(--sec)' }}
              aria-live="polite"
            >
              <div className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                Blind count mode · Your count
              </div>
              <div className="font-display font-num text-4xl font-extrabold mt-1 tracking-tight">
                {fmt(result.est)} <span className="text-base font-semibold">{result.unit}</span>
              </div>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                Verdict is hidden so your count stays unbiased.
              </p>
              {onToggleReveal && (
                <button
                  type="button"
                  onClick={onToggleReveal}
                  className="mt-3 min-h-[42px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5"
                  style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
                >
                  <Eye className="w-4 h-4" />
                  Reveal result
                </button>
              )}
            </div>
          ) : (
            <div
              className="rounded-2xl p-4 anim-enter"
              style={{ backgroundColor: verdictSoft(result.verdict) }}
              aria-live="polite"
            >
              <div
                className="font-display text-2xl sm:text-[28px] font-extrabold leading-tight tracking-tight flex items-center gap-2"
                style={{ color: verdictColor(result.verdict) }}
              >
                {result.verdict === 'match' ? (
                  <CheckCircle2 className="w-6 h-6 shrink-0" strokeWidth={2.5} />
                ) : result.verdict === 'close' ? (
                  <AlertCircle className="w-6 h-6 shrink-0" strokeWidth={2.5} />
                ) : (
                  <TriangleAlert className="w-6 h-6 shrink-0" strokeWidth={2.5} />
                )}
                <span>{VERDICT_LABELS[result.verdict]}</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed">{VERDICT_ADVICE[result.verdict]}</p>

              <div className="mt-4 space-y-1 text-[15px] font-num">
                <div className="flex justify-between gap-2">
                  <span style={{ color: 'var(--muted)' }}>Expected</span>
                  <strong className="font-semibold">
                    {fmt(result.sys)} {result.unit}
                  </strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span style={{ color: 'var(--muted)' }}>
                    Counted{result.np > 1 ? ` (${result.np} pallets)` : ''}
                  </span>
                  <strong className="font-semibold">
                    {fmt(result.est)} {result.unit}
                  </strong>
                </div>
              </div>

              {result.diff !== 0 && (
                <div className="mt-4 pt-3 border-t" style={{ borderColor: 'color-mix(in srgb, var(--ink) 12%, transparent)' }}>
                  <div className="font-display font-num text-2xl font-bold">
                    {result.diff < 0 ? 'Short by ' : 'Over by '}
                    {fmt(Math.abs(result.diff))} {result.unit}
                    {result.pct !== null && (
                      <span className="text-lg font-semibold ml-1.5" style={{ color: 'var(--muted)' }}>
                        ({Math.abs(result.pct).toFixed(1)}%)
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-sm font-semibold">
                    Estimating-error likelihood: {result.chance}
                  </div>
                  <div className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                    {result.reason}
                  </div>
                </div>
              )}

              {result.verdict === 'deep' && (
                <div className="mt-3 space-y-1.5 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {result.unitHint && <p className="font-medium" style={{ color: 'var(--ink)' }}>{result.unitHint}</p>}
                  <p>Before recounting, check other locations, top stock, pending receipts or transfers, and damaged stock.</p>
                </div>
              )}

              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowMath((v) => !v)}
                  aria-expanded={showMath}
                  className="text-xs font-semibold flex items-center gap-1 hover:opacity-80"
                  style={{ color: 'var(--muted)' }}
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMath ? 'rotate-180' : ''}`} />
                  {showMath ? 'Hide the math' : 'Show the math'}
                </button>
                {showMath && (
                  <div
                    className="mt-2 pt-2 border-t font-num text-xs leading-relaxed whitespace-pre-line"
                    style={{ borderColor: 'color-mix(in srgb, var(--ink) 12%, transparent)', color: 'var(--muted)' }}
                  >
                    {result.mathLines.join('\n')}
                  </div>
                )}
              </div>
            </div>
          )}

          {!dockHasPrimary ? (
            <>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveNext}
                  className={`min-h-[48px] px-4 rounded-xl font-semibold text-sm active:scale-[0.98] transition-transform whitespace-nowrap ${
                    result && (!blindCount || blindRevealed) ? '' : 'col-span-2'
                  }`}
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                >
                  {result ? 'Save & next' : 'Next item'}
                </button>
                {result && (!blindCount || blindRevealed) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(result.shareText);
                      flashCopied('res');
                    }}
                    className="min-h-[48px] px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform whitespace-nowrap"
                    style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
                  >
                    <Copy className="w-4 h-4" />
                    {copiedKey === 'res' ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onResetDraft}
                className="mt-1.5 w-full min-h-[42px] text-xs font-semibold rounded-lg hover:opacity-80"
                style={{ color: 'var(--muted)' }}
              >
                Clear without saving
              </button>
            </>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2">
              {result && (!blindCount || blindRevealed) ? (
                <button
                  type="button"
                  onClick={async () => {
                    await copyToClipboard(result.shareText);
                    flashCopied('res');
                  }}
                  className="min-h-[42px] px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform whitespace-nowrap"
                  style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
                >
                  <Copy className="w-4 h-4" />
                  {copiedKey === 'res' ? 'Copied' : 'Copy result'}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={onResetDraft}
                className="min-h-[42px] px-2 text-xs font-semibold rounded-lg hover:opacity-80 whitespace-nowrap"
                style={{ color: 'var(--muted)' }}
              >
                Clear without saving
              </button>
            </div>
          )}
        </section>

        {/* History on mobile or split view */}
        <section className={`surface-card ${compactColumns ? '' : 'lg:hidden'} ${density === 'compact' ? 'p-4' : 'p-5'}`}>
          <HistorySection
            hist={hist}
            visibleHist={visibleHist}
            deepCount={deepCount}
            filter={filter}
            onFilter={setFilter}
            search={histSearch}
            onSearch={setHistSearch}
            copiedKey={copiedKey}
            armedClear={armedClear}
            shareSupported={shareSupported}
            onStartRecount={onStartRecount}
            onEdit={onEditHistory}
            onDelete={onDeleteHistory}
            onOpenSummary={() => setSummaryOpen(true)}
            onCopySummary={async () => {
              await copyToClipboard(auditSummaryToText(visibleHist));
              flashCopied('hsum');
            }}
            onCopyAll={async () => {
              await copyToClipboard(auditHistoryToDelimited(visibleHist, '\t'));
              flashCopied('hall');
            }}
            onShareAll={() =>
              shareText(filter === 'deep' ? 'Items to recount' : 'Audit summary', auditSummaryToText(visibleHist))
            }
            onDownloadCsv={() => {
              const prefix = filter === 'deep' ? 'audit-recounts' : 'audit-results';
              triggerDownload(
                `${prefix}-${new Date().toISOString().slice(0, 10)}.csv`,
                auditHistoryToDelimited(visibleHist, ','),
                'text/csv;charset=utf-8'
              );
              onFlash('CSV downloaded');
            }}
            onClear={handleClearHist}
          />
        </section>
      </div>

      <ShiftSummaryModal
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        hist={hist}
        onFlash={onFlash}
      />
    </div>
  );
};

interface HistorySectionProps {
  hist: AuditHistoryItem[];
  visibleHist: AuditHistoryItem[];
  deepCount: number;
  filter: 'all' | 'deep';
  onFilter: (f: 'all' | 'deep') => void;
  search: string;
  onSearch: (q: string) => void;
  copiedKey: string | null;
  armedClear: boolean;
  shareSupported: boolean;
  onStartRecount: (item: AuditHistoryItem) => void;
  onEdit: (id: number, patch: { label: string; locs: string[]; note: string }) => void;
  onDelete: (item: AuditHistoryItem) => void;
  onOpenSummary: () => void;
  onCopySummary: () => void;
  onCopyAll: () => void;
  onShareAll: () => void;
  onDownloadCsv: () => void;
  onClear: () => void;
}

const stripSingleLocPrefix = (math: string, locs?: string[], np?: number) => {
  if ((np ?? 1) === 1 && locs && locs[0]) {
    const prefix = `${locs[0]}: `;
    if (math.startsWith(prefix)) return math.slice(prefix.length);
  }
  return math;
};

const HistorySection: React.FC<HistorySectionProps> = ({
  hist,
  visibleHist,
  deepCount,
  filter,
  onFilter,
  search,
  onSearch,
  copiedKey,
  armedClear,
  shareSupported,
  onStartRecount,
  onEdit,
  onDelete,
  onOpenSummary,
  onCopySummary,
  onCopyAll,
  onShareAll,
  onDownloadCsv,
  onClear,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editLocs, setEditLocs] = useState('');
  const [editNote, setEditNote] = useState('');

  const beginEdit = (h: AuditHistoryItem) => {
    setEditingId(h.id);
    setEditLabel(h.label || '');
    setEditLocs((h.locs || []).join(', '));
    setEditNote(h.note || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const submitEdit = (id: number) => {
    const locs = editLocs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onEdit(id, { label: editLabel, locs, note: editNote });
    setEditingId(null);
  };

  const verdictColor = (v: 'match' | 'close' | 'deep') =>
    v === 'match' ? 'var(--ok)' : v === 'close' ? 'var(--warn)' : 'var(--danger)';

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold tracking-tight leading-tight">Saved items</h2>
          {hist.length > 0 && (
            <span className="text-xs font-num" style={{ color: 'var(--muted)' }}>
              {hist.length - deepCount} fine · {deepCount} to recount
            </span>
          )}
        </div>
        {hist.length > 0 && (
          <button
            type="button"
            onClick={onOpenSummary}
            className="min-h-[36px] px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap active:scale-[0.97] transition-transform"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Summary
          </button>
        )}
      </div>

      {hist.length === 0 ? (
        <p className="text-sm py-2" style={{ color: 'var(--muted)' }}>
          Items you save show up here with recounting, a shift summary card, and export.
        </p>
      ) : (
        <>
          <div className="seg-track inline-grid grid-cols-2 gap-1 my-2.5" role="tablist" aria-label="Filter saved items">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              data-active={filter === 'all'}
              onClick={() => onFilter('all')}
              className="seg-btn min-h-[36px] px-3.5 text-xs font-semibold whitespace-nowrap"
            >
              All ({hist.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'deep'}
              data-active={filter === 'deep'}
              onClick={() => onFilter('deep')}
              className="seg-btn min-h-[36px] px-3.5 text-xs font-semibold whitespace-nowrap"
            >
              To recount ({deepCount})
            </button>
          </div>

          {hist.length >= 5 && (
            <div className="mb-2.5 field-input flex items-center h-10 pl-3 pr-1.5 gap-2 rounded-xl focus-within:border-[var(--accent)]">
              <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="Search item, location, or note"
                autoComplete="off"
                className="flex-1 bg-transparent border-0 outline-none text-sm min-w-0 placeholder:text-[var(--muted)]"
                style={{ color: 'var(--ink)' }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearch('')}
                  aria-label="Clear search"
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 hover:opacity-80"
                  style={{ color: 'var(--muted)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {visibleHist.length === 0 ? (
            <p className="text-sm py-3" style={{ color: 'var(--muted)' }}>
              {search.trim() ? 'No saved items match that search.' : 'Nothing to recount right now.'}
            </p>
          ) : (() => {
            const dayLabels = visibleHist.map((item) => fmtDayHeading(item.t));
            const multiDay = new Set(dayLabels.filter(Boolean)).size > 1;
            return (
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {visibleHist.map((h, idx) => {
                const origIdx = hist.findIndex((item) => item.id === h.id);
                const itemNumber = hist.length - (origIdx >= 0 ? origIdx : 0);
                const mathDisplay = stripSingleLocPrefix(h.math, h.locs, h.np);
                const isEditing = editingId === h.id;
                const dayLabel = dayLabels[idx];
                const showDayHeader = multiDay && dayLabel && dayLabel !== dayLabels[idx - 1];

                return (
                  <React.Fragment key={h.id}>
                    {showDayHeader && (
                      <div
                        className="pt-3 pb-1 first:pt-1 text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: 'var(--muted)', borderTopWidth: idx === 0 ? 0 : undefined }}
                      >
                        {dayLabel}
                      </div>
                    )}
                  <div className="py-3.5 first:pt-1" style={{ borderColor: 'var(--line)' }}>
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="font-semibold text-[15px] truncate">
                        {h.label || `Item ${itemNumber}`}
                      </div>
                      <span
                        className="text-xs font-bold shrink-0 whitespace-nowrap"
                        style={{ color: verdictColor(h.v) }}
                      >
                        {VERDICT_LABELS[h.v]}
                      </span>
                    </div>

                    {isEditing ? (
                      <form
                        className="mt-2.5 space-y-2 rounded-2xl p-3"
                        style={{ backgroundColor: 'var(--sec)' }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          submitEdit(h.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') cancelEdit();
                        }}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label htmlFor={`ed-lab-${h.id}`} className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>
                              Item name
                            </label>
                            <input
                              id={`ed-lab-${h.id}`}
                              type="text"
                              value={editLabel}
                              onChange={(e) => setEditLabel(e.target.value)}
                              placeholder={`Item ${itemNumber}`}
                              autoComplete="off"
                              className="field-input w-full h-[38px] px-2.5 text-sm font-medium rounded-xl"
                            />
                          </div>
                          <div>
                            <label htmlFor={`ed-loc-${h.id}`} className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>
                              Location{h.np > 1 ? 's (comma separated)' : ''}
                            </label>
                            <input
                              id={`ed-loc-${h.id}`}
                              type="text"
                              value={editLocs}
                              onChange={(e) => setEditLocs(e.target.value)}
                              placeholder="e.g. B12-10"
                              autoComplete="off"
                              autoFocus
                              className="field-input w-full h-[38px] px-2.5 text-sm font-medium rounded-xl"
                            />
                          </div>
                        </div>
                        <div>
                          <label htmlFor={`ed-note-${h.id}`} className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>
                            Note (optional)
                          </label>
                          <input
                            id={`ed-note-${h.id}`}
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            placeholder="Add a note"
                            autoComplete="off"
                            className="field-input w-full h-[38px] px-2.5 text-sm rounded-xl"
                          />
                        </div>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="submit"
                            className="min-h-[38px] px-4 rounded-xl text-xs font-semibold"
                            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                          >
                            Save changes
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold"
                            style={{ color: 'var(--muted)' }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="mt-1 flex items-baseline justify-between gap-2 text-[13px] font-num">
                          <div className="min-w-0">
                            <span>
                              Expected {fmt(h.sys)} · Counted {fmt(h.est)} {h.u}
                            </span>
                            {h.diff !== 0 && (
                              <span className="ml-1.5 font-semibold" style={{ color: verdictColor(h.v) }}>
                                {fmtSigned(h.diff)} ({fmtSignedPct(h.pct)})
                              </span>
                            )}
                          </div>
                          <span className="text-xs shrink-0 whitespace-nowrap" style={{ color: 'var(--muted)' }}>
                            {fmtDateOrTime(h.t)}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-num" style={{ color: 'var(--muted)' }}>
                          {h.locs && h.locs.length > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--ink)' }}>
                              <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                              {h.locs.join(', ')}
                            </span>
                          )}
                          {h.np > 1 && <span>{h.np} pallets</span>}
                          <span>{mathDisplay}</span>
                        </div>

                        {h.prevEst !== undefined && (
                          <div className="mt-1 text-xs font-num font-medium" style={{ color: 'var(--accent)' }}>
                            Recounted · was {fmt(h.prevEst)} → now {fmt(h.est)}
                          </div>
                        )}
                        {h.note && (
                          <div className="mt-1 text-xs italic leading-snug" style={{ color: 'var(--muted)' }}>
                            Note: {h.note}
                          </div>
                        )}

                        <div className="mt-2 flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => beginEdit(h)}
                            className="min-h-[34px] text-xs font-semibold flex items-center gap-1 hover:opacity-80"
                            style={{ color: 'var(--muted)' }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          {h.v !== 'match' && (
                            <button
                              type="button"
                              onClick={() => onStartRecount(h)}
                              className="min-h-[34px] text-xs font-semibold flex items-center gap-1 hover:opacity-80"
                              style={{ color: 'var(--accent)' }}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Recount
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDelete(h)}
                            className="min-h-[34px] text-xs font-semibold hover:opacity-80"
                            style={{ color: 'var(--danger)' }}
                          >
                            Delete
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  </React.Fragment>
                );
              })}
            </div>
            );
          })()}

          <div className="mt-3 pt-3 border-t grid grid-cols-2 gap-2" style={{ borderColor: 'var(--line)' }}>
            <button
              type="button"
              disabled={visibleHist.length === 0}
              onClick={onCopySummary}
              className="min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <Copy className="w-4 h-4" />
              {copiedKey === 'hsum' ? 'Copied' : filter === 'deep' ? 'Copy recounts' : 'Copy summary'}
            </button>
            {shareSupported ? (
              <button
                type="button"
                disabled={visibleHist.length === 0}
                onClick={onShareAll}
                className="min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
              >
                <Share2 className="w-4 h-4" />
                {filter === 'deep' ? 'Share recounts' : 'Share'}
              </button>
            ) : (
              <button
                type="button"
                disabled={visibleHist.length === 0}
                onClick={onDownloadCsv}
                className="min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
              >
                <Download className="w-4 h-4" />
                Save CSV
              </button>
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={visibleHist.length === 0}
                onClick={onCopyAll}
                className="min-h-[40px] px-2 text-xs font-semibold hover:opacity-80 disabled:opacity-40 whitespace-nowrap"
                style={{ color: 'var(--accent)' }}
              >
                {copiedKey === 'hall' ? 'Table copied' : filter === 'deep' ? 'Copy recount table' : 'Copy table'}
              </button>
              {shareSupported && (
                <button
                  type="button"
                  disabled={visibleHist.length === 0}
                  onClick={onDownloadCsv}
                  className="min-h-[40px] px-2 text-xs font-semibold hover:opacity-80 disabled:opacity-40 whitespace-nowrap"
                  style={{ color: 'var(--accent)' }}
                >
                  Save CSV
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClear}
              className="min-h-[40px] px-2 text-xs font-semibold flex items-center gap-1 hover:opacity-80 whitespace-nowrap"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {armedClear ? 'Tap again to clear' : 'Clear history'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
