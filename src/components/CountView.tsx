import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Package,
  Plus,
  ScanBarcode,
  Share2,
  Trash2,
} from 'lucide-react';
import { StepperInput } from './StepperInput';
import { PalletDiagram } from './PalletDiagram';
import {
  canNativeShare,
  computeCount,
  copyToClipboard,
  fmt,
  fmtDateOrTime,
  groupTally,
  shareText,
  tallyToCsv,
  tallyToText,
  triggerDownload,
  unitParts,
} from '../lib/math';
import { CountState, DensityMode, PadTarget, TallyEntry } from '../lib/types';

interface CountViewProps {
  state: CountState;
  onChangeState: (patch: Partial<CountState>) => void;
  onResetForm: () => void;
  log: TallyEntry[];
  onAddEntry: (entry: TallyEntry) => void;
  onRemoveLastFromGroup: (groupKey: string) => void;
  onRemoveEntryAt?: (index: number) => void;
  onClearTally: () => void;
  onSendToAudit: () => void;
  onSendGroupToAudit?: (group: { name: string; cases: number }) => void;
  onOpenScanner: () => void;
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
  lastAdded?: TallyEntry | null;
  onRepeatLast?: () => void;
  dockHasPrimary?: boolean;
}

export const CountView: React.FC<CountViewProps> = ({
  state,
  onChangeState,
  onResetForm,
  log,
  onAddEntry,
  onRemoveLastFromGroup,
  onRemoveEntryAt,
  onClearTally,
  onSendToAudit,
  onSendGroupToAudit,
  onOpenScanner,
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
  lastAdded,
  onRepeatLast,
  dockHasPrimary = false,
}) => {
  const [pkgOpen, setPkgOpen] = useState(
    () => (Number(state.packsPerCase) || 1) !== 1 || (Number(state.itemsPerPack) || 1) !== 1
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [armedClear, setArmedClear] = useState(false);
  const productRef = useRef<HTMLInputElement | null>(null);

  const calc = useMemo(() => computeCount(state), [state]);
  const { groups, totals } = useMemo(() => groupTally(log), [log]);
  const shareSupported = useMemo(() => canNativeShare(), []);

  const partialOverflow = useMemo(() => {
    const pl = Math.floor(Number(state.perLayer));
    const ly = Math.max(0, Math.floor(Number(state.layers) || 0));
    const pa = Math.floor(Number(state.partial));
    if (!Number.isFinite(pl) || pl <= 0 || !Number.isFinite(pa) || pa < pl) return null;
    const extraLayers = Math.floor(pa / pl);
    const remPartial = pa % pl;
    return {
      pl,
      pa,
      extraLayers,
      remPartial,
      newLayers: ly + extraLayers,
    };
  }, [state.perLayer, state.layers, state.partial]);

  const flashCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const pkgSummary = useMemo(() => {
    const ppc = Number(state.packsPerCase) || 1;
    const ipp = Number(state.itemsPerPack) || 1;
    const parts: string[] = [];
    if (ppc !== 1) parts.push(`${ppc} packs/case`);
    if (ipp !== 1) parts.push(`${ipp} items/pack`);
    return parts.length ? parts.join(' · ') : 'Sold as whole cases';
  }, [state.packsPerCase, state.itemsPerPack]);

  const padSequence = useMemo<PadTarget[]>(() => {
    const list: PadTarget[] = [
      { id: 'c-pl', label: 'Cases per layer', value: state.perLayer, onChange: (v) => onChangeState({ perLayer: v }) },
      { id: 'c-ly', label: 'Full layers', value: state.layers, onChange: (v) => onChangeState({ layers: v }) },
      { id: 'c-pa', label: 'Partial layer', value: state.partial, onChange: (v) => onChangeState({ partial: v }) },
    ];
    if (pkgOpen) {
      list.push(
        { id: 'c-ppc', label: 'Packs per case', value: state.packsPerCase, onChange: (v) => onChangeState({ packsPerCase: v }) },
        { id: 'c-ipp', label: 'Items per pack', value: state.itemsPerPack, onChange: (v) => onChangeState({ itemsPerPack: v }) }
      );
    }
    return list;
  }, [state, pkgOpen, onChangeState]);

  const handleAdd = () => {
    if (!calc) {
      document.getElementById('c-pl')?.focus();
      return;
    }
    onAddEntry({
      name: state.product.trim() || 'Product',
      cases: calc.cases,
      packs: calc.packs,
      items: calc.items,
      t: Date.now(),
      math: calc.math,
    });
    onFlash('Added to tally');
  };

  const handleCopyCount = async () => {
    if (!calc) return;
    const ppc = Number(state.packsPerCase) || 1;
    const ipp = Number(state.itemsPerPack) || 1;
    const text = [
      state.product.trim() || 'Product',
      calc.math,
      `Estimated cases: ${fmt(calc.cases)}`,
      ppc !== 1 ? `Sellable packs: ${fmt(calc.packs)}` : '',
      ipp !== 1 ? `Individual items: ${fmt(calc.items)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    await copyToClipboard(text);
    flashCopied('count');
  };

  const handleClearTally = () => {
    if (!armedClear) {
      setArmedClear(true);
      window.setTimeout(() => setArmedClear(false), 3000);
      return;
    }
    setArmedClear(false);
    onClearTally();
  };

  const showPacks = (Number(state.packsPerCase) || 1) !== 1;
  const showItems = (Number(state.itemsPerPack) || 1) !== 1;
  const hasAnyValue =
    state.product.trim() !== '' ||
    state.perLayer !== '' ||
    state.layers !== '' ||
    (state.partial !== '' && state.partial !== '0') ||
    state.code !== '';

  return (
    <div className={compactColumns ? 'space-y-3' : 'grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start'}>
      {/* Left column: Standalone barcode bar + 3 floating tiles + slim Packaging row */}
      <div className={compactColumns ? 'space-y-3' : 'lg:col-span-7 space-y-3'}>
        {/* Sleek floating barcode/product bar */}
        <div>
          <label htmlFor="c-product" className="sr-only">
            Product name or barcode
          </label>
          <div className="field-input flex items-center h-[48px] pl-3.5 pr-1.5 gap-2 rounded-2xl focus-within:border-[var(--accent)] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_24%,transparent)]">
            <input
              ref={productRef}
              id="c-product"
              type="text"
              value={state.product}
              onChange={(e) => onChangeState({ product: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  document.getElementById('c-pl')?.focus();
                }
              }}
              placeholder="Scan or name product"
              autoComplete="off"
              autoCapitalize="sentences"
              className="flex-1 bg-transparent border-0 outline-none text-[15px] font-medium min-w-0 placeholder:text-[var(--muted)]"
              style={{ color: 'var(--ink)' }}
            />
            <button
              type="button"
              onClick={onOpenScanner}
              aria-label="Scan barcode"
              title="Scan barcode"
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 active:scale-[0.96] transition-transform"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <ScanBarcode className="w-[18px] h-[18px]" />
            </button>
          </div>
          {(scanHint || state.code || hasAnyValue) && (
            <div className="mt-1.5 px-1 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-xs leading-snug">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                {scanHint && (
                  <span style={{ color: 'var(--accent)' }}>{scanHint}</span>
                )}
                {state.code && onUnlinkCode && (
                  <button
                    type="button"
                    onClick={onUnlinkCode}
                    className="font-semibold underline underline-offset-2 hover:opacity-75 whitespace-nowrap"
                    style={{ color: 'var(--muted)' }}
                  >
                    Unlink
                  </button>
                )}
                {state.code && onForgetBarcode && (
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
              {hasAnyValue && (
                <button
                  type="button"
                  onClick={() => {
                    onResetForm();
                    setTimeout(() => document.getElementById('c-pl')?.focus(), 20);
                  }}
                  className="font-semibold hover:opacity-75 whitespace-nowrap ml-auto"
                  style={{ color: 'var(--accent)' }}
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>

        {/* Three sleek floating number tiles */}
        <div className="grid grid-cols-3 gap-2">
          <StepperInput
            id="c-pl"
            label="Per layer"
            value={state.perLayer}
            density={density}
            useAppPad={useAppPad}
            tile
            padActive={activePadId === 'c-pl'}
            padFresh={padFresh}
            onChange={(v) => onChangeState({ perLayer: v })}
            onActivatePad={() => onActivatePad(padSequence[0], padSequence)}
            onEnterNext={() => document.getElementById('c-ly')?.focus()}
          />
          <StepperInput
            id="c-ly"
            label="Full layers"
            value={state.layers}
            density={density}
            useAppPad={useAppPad}
            tile
            padActive={activePadId === 'c-ly'}
            padFresh={padFresh}
            onChange={(v) => onChangeState({ layers: v })}
            onActivatePad={() => onActivatePad(padSequence[1], padSequence)}
            onEnterNext={() => document.getElementById('c-pa')?.focus()}
          />
          <StepperInput
            id="c-pa"
            label="Partial"
            value={state.partial}
            density={density}
            useAppPad={useAppPad}
            tile
            padActive={activePadId === 'c-pa'}
            padFresh={padFresh}
            onChange={(v) => onChangeState({ partial: v })}
            onActivatePad={() => onActivatePad(padSequence[2], padSequence)}
            onEnterNext={() => {
              if (calc) handleAdd();
            }}
          />
        </div>

        {partialOverflow && (
          <div
            className="rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs leading-snug border"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-border)',
              color: 'var(--ink)',
            }}
          >
            <span className="min-w-0">
              <strong>{partialOverflow.pa}</strong> loose cases fills{' '}
              <strong>{partialOverflow.extraLayers}</strong> full{' '}
              {partialOverflow.extraLayers === 1 ? 'layer' : 'layers'} of {partialOverflow.pl}
              {partialOverflow.remPartial > 0 ? ` (${partialOverflow.remPartial} left over).` : '.'}
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeState({
                  layers: String(partialOverflow.newLayers),
                  partial: String(partialOverflow.remPartial),
                });
                onFlash('Moved to full layers');
              }}
              className="min-h-[34px] px-3 rounded-full font-semibold text-xs shrink-0 whitespace-nowrap active:scale-[0.97] transition-transform"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              Convert ({partialOverflow.newLayers} full, {partialOverflow.remPartial} partial)
            </button>
          </div>
        )}

        {/* Standalone slim Packaging row */}
        <section className="surface-card rounded-2xl px-4 py-3">
          <button
            type="button"
            onClick={() => setPkgOpen((v) => !v)}
            aria-expanded={pkgOpen}
            className="w-full flex items-center justify-between gap-3 text-left min-h-[26px]"
          >
            <span className="text-[14px] tracking-tight truncate">
              <strong className="font-semibold">Packaging</strong>
              <span className="mx-1.5" style={{ color: 'var(--muted)' }}>·</span>
              <span style={{ color: 'var(--muted)' }}>{pkgSummary}</span>
            </span>
            <ChevronRight
              className={`w-4 h-4 shrink-0 transition-transform ${pkgOpen ? 'rotate-90' : ''}`}
              style={{ color: 'var(--muted)' }}
            />
          </button>

          {pkgOpen && (
            <div className="mt-3 pt-3 border-t grid grid-cols-1 sm:grid-cols-2 gap-4" style={{ borderColor: 'var(--line)' }}>
              <StepperInput
                id="c-ppc"
                label="Packs per case"
                value={state.packsPerCase}
                min={1}
                density="roomy"
                useAppPad={useAppPad}
                padActive={activePadId === 'c-ppc'}
                padFresh={padFresh}
                onChange={(v) => onChangeState({ packsPerCase: v })}
                onActivatePad={() => {
                  const t = padSequence.find((p) => p.id === 'c-ppc');
                  if (t) onActivatePad(t, padSequence);
                }}
              />
              <StepperInput
                id="c-ipp"
                label="Items per pack"
                value={state.itemsPerPack}
                min={1}
                hint="A joined 2-pack of jars = 2."
                density="roomy"
                useAppPad={useAppPad}
                padActive={activePadId === 'c-ipp'}
                padFresh={padFresh}
                onChange={(v) => onChangeState({ itemsPerPack: v })}
                onActivatePad={() => {
                  const t = padSequence.find((p) => p.id === 'c-ipp');
                  if (t) onActivatePad(t, padSequence);
                }}
              />
            </div>
          )}
        </section>

        {/* Tally card (in single-column mode stays below, in desktop grid stays left under packaging) */}
        {!compactColumns && (
          <section className={`surface-card hidden lg:block ${density === 'compact' ? 'p-4' : 'p-5'}`}>
            <TallySection
              groups={groups}
              totals={totals}
              copiedKey={copiedKey}
              armedClear={armedClear}
              shareSupported={shareSupported}
              onRemoveLast={onRemoveLastFromGroup}
              onRemoveEntryAt={onRemoveEntryAt}
              onCompareGroup={onSendGroupToAudit}
              onCopyAll={async () => {
                await copyToClipboard(tallyToText(groups));
                flashCopied('all');
              }}
              onShareAll={() => shareText('Stock tally', tallyToText(groups))}
              onCopyCsv={async () => {
                await copyToClipboard(tallyToCsv(groups));
                flashCopied('csv');
              }}
              onDownloadCsv={() => {
                triggerDownload(`stock-tally-${new Date().toISOString().slice(0, 10)}.csv`, tallyToCsv(groups), 'text/csv;charset=utf-8');
                onFlash('CSV downloaded');
              }}
              onClear={handleClearTally}
            />
          </section>
        )}
      </div>

      {/* Right column: Calm elevated Result card */}
      <div className={compactColumns ? 'space-y-3' : 'lg:col-span-5 lg:sticky lg:top-[64px] space-y-3'}>
        <section className="surface-card rounded-2xl p-4" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-display font-num text-[48px] sm:text-[52px] font-extrabold leading-none tracking-tight">
                  {calc ? fmt(calc.cases) : '0'}
                </span>
                <span className="text-base font-medium" style={{ color: 'var(--muted)' }}>
                  cases
                </span>
              </div>
              <div className="font-num text-xs sm:text-[13px] mt-1.5 leading-snug" style={{ color: 'var(--muted)' }}>
                {calc ? calc.math : 'Enter per layer and full layers'}
              </div>
              {state.code && (
                <div className="font-num text-[11px] mt-1 truncate max-w-[180px]" style={{ color: 'var(--muted)' }}>
                  {state.code}
                </div>
              )}
            </div>

            {calc && (
              <div className="shrink-0">
                <PalletDiagram
                  perLayer={Number(state.perLayer) || 0}
                  layers={Number(state.layers) || 0}
                  partial={Number(state.partial) || 0}
                  compact
                />
              </div>
            )}
          </div>

          {calc && (showPacks || showItems) && (
            <div className="mt-3 pt-2.5 border-t space-y-2" style={{ borderColor: 'var(--line)' }}>
              {showPacks && (
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">Sellable packs</div>
                    <div className="font-num text-xs" style={{ color: 'var(--muted)' }}>{calc.packMath}</div>
                  </div>
                  <strong className="font-num text-lg font-bold">{fmt(calc.packs)}</strong>
                </div>
              )}
              {showItems && (
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">Individual items</div>
                    <div className="font-num text-xs" style={{ color: 'var(--muted)' }}>{calc.itemMath}</div>
                  </div>
                  <strong className="font-num text-lg font-bold">{fmt(calc.items)}</strong>
                </div>
              )}
            </div>
          )}

          {calc?.largeWarning && (
            <div
              className="mt-3 rounded-xl px-3.5 py-2.5 text-xs sm:text-[13px] font-medium"
              style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
            >
              That total looks unusually large. Double-check layers and cases per layer.
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2">
            {!dockHasPrimary && (
              <button
                type="button"
                onClick={handleAdd}
                className="col-span-2 min-h-[44px] px-4 rounded-full font-semibold text-sm active:scale-[0.98] transition-transform whitespace-nowrap"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                Add to tally
              </button>
            )}
            <button
              type="button"
              disabled={!calc}
              onClick={handleCopyCount}
              className="min-h-[42px] px-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 border disabled:opacity-40 active:scale-[0.98] transition-transform whitespace-nowrap"
              style={{
                backgroundColor: 'var(--field)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedKey === 'count' ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={onSendToAudit}
              className="min-h-[42px] px-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 border active:scale-[0.98] transition-transform whitespace-nowrap"
              style={{
                backgroundColor: 'var(--field)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              Compare
            </button>
            {lastAdded && onRepeatLast && (
              <button
                type="button"
                onClick={onRepeatLast}
                className="col-span-2 min-h-[38px] px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform min-w-0"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold shrink-0">Add another</span>
                <span className="truncate font-normal opacity-90 font-num">
                  · {lastAdded.name && lastAdded.name !== 'Product' ? `${lastAdded.name}, ` : ''}
                  {fmt(lastAdded.cases)} {lastAdded.cases === 1 ? 'case' : 'cases'}
                </span>
              </button>
            )}
          </div>
        </section>

        <p className="px-1 text-[11px] leading-snug text-center" style={{ color: 'var(--muted)' }}>
          Estimate only: verify mixed or damaged pallets by hand.
        </p>

        {/* Tally card on mobile or split view */}
        <section className={`surface-card ${compactColumns ? '' : 'lg:hidden'} ${density === 'compact' ? 'p-4' : 'p-5'}`}>
          <TallySection
            groups={groups}
            totals={totals}
            copiedKey={copiedKey}
            armedClear={armedClear}
            shareSupported={shareSupported}
            onRemoveLast={onRemoveLastFromGroup}
            onRemoveEntryAt={onRemoveEntryAt}
            onCompareGroup={onSendGroupToAudit}
            onCopyAll={async () => {
              await copyToClipboard(tallyToText(groups));
              flashCopied('all');
            }}
            onShareAll={() => shareText('Stock tally', tallyToText(groups))}
            onCopyCsv={async () => {
              await copyToClipboard(tallyToCsv(groups));
              flashCopied('csv');
            }}
            onDownloadCsv={() => {
              triggerDownload(`stock-tally-${new Date().toISOString().slice(0, 10)}.csv`, tallyToCsv(groups), 'text/csv;charset=utf-8');
              onFlash('CSV downloaded');
            }}
            onClear={handleClearTally}
          />
        </section>
      </div>
    </div>
  );
};

interface TallySectionProps {
  groups: ReturnType<typeof groupTally>['groups'];
  totals: ReturnType<typeof groupTally>['totals'];
  copiedKey: string | null;
  armedClear: boolean;
  shareSupported: boolean;
  onRemoveLast: (key: string) => void;
  onRemoveEntryAt?: (index: number) => void;
  onCompareGroup?: (group: { name: string; cases: number }) => void;
  onCopyAll: () => void;
  onShareAll: () => void;
  onCopyCsv: () => void;
  onDownloadCsv: () => void;
  onClear: () => void;
}

const TallySection: React.FC<TallySectionProps> = ({
  groups,
  totals,
  copiedKey,
  armedClear,
  shareSupported,
  onRemoveLast,
  onRemoveEntryAt,
  onCompareGroup,
  onCopyAll,
  onShareAll,
  onCopyCsv,
  onDownloadCsv,
  onClear,
}) => {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <h2 className="text-[17px] font-bold tracking-tight">Tally</h2>
        {groups.length > 0 && (
          <span className="text-xs font-num" style={{ color: 'var(--muted)' }}>
            {totals.entries} {totals.entries === 1 ? 'entry' : 'entries'} · {groups.length}{' '}
            {groups.length === 1 ? 'item' : 'items'}
          </span>
        )}
      </div>

      {groups.length === 0 ? (
        <div className="py-4 flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--muted)' }}
          >
            <Package className="w-5 h-5" />
          </div>
          <p className="text-sm leading-snug" style={{ color: 'var(--muted)' }}>
            No entries yet. Add a pallet to start a running total.
          </p>
        </div>
      ) : (
        <>
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {groups.map((g) => {
              const entries = g.entries || [];
              const hasDetails = entries.length > 1 || (entries.length === 1 && !!entries[0].entry.math);
              const isOpen = expandedKey === g.key;
              const breakdownLine =
                entries.length > 1 ? entries.map((x) => fmt(x.entry.cases)).join(' + ') : entries[0]?.entry.math;

              return (
                <div key={g.key} className="py-3 first:pt-1" style={{ borderColor: 'var(--line)' }}>
                  <div className="flex items-center justify-between gap-2">
                    {hasDetails ? (
                      <button
                        type="button"
                        onClick={() => setExpandedKey((prev) => (prev === g.key ? null : g.key))}
                        aria-expanded={isOpen}
                        className="min-w-0 flex-1 text-left flex items-start gap-1.5 group"
                      >
                        <ChevronDown
                          className={`w-4 h-4 mt-0.5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                          style={{ color: 'var(--muted)' }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[15px] truncate">{g.name}</div>
                          <div className="text-xs font-num mt-0.5 leading-snug" style={{ color: 'var(--muted)' }}>
                            {unitParts(g.cases, g.packs, g.items)
                              .concat(`${g.count} ${g.count === 1 ? 'entry' : 'entries'}`)
                              .join(' · ')}
                          </div>
                          {breakdownLine && !isOpen && (
                            <div className="text-[11px] font-num mt-0.5 truncate" style={{ color: 'var(--muted)' }}>
                              {breakdownLine}
                            </div>
                          )}
                        </div>
                      </button>
                    ) : (
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[15px] truncate">{g.name}</div>
                        <div className="text-xs font-num mt-0.5 leading-snug" style={{ color: 'var(--muted)' }}>
                          {unitParts(g.cases, g.packs, g.items)
                            .concat(`${g.count} ${g.count === 1 ? 'entry' : 'entries'}`)
                            .join(' · ')}
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-1 shrink-0">
                      {onCompareGroup && (
                        <button
                          type="button"
                          onClick={() => onCompareGroup({ name: g.name, cases: g.cases })}
                          className="min-h-[38px] px-2 rounded-lg text-xs font-semibold shrink-0 hover:opacity-80 whitespace-nowrap"
                          style={{ color: 'var(--accent)' }}
                        >
                          Compare
                        </button>
                      )}
                      {!isOpen && (
                        <button
                          type="button"
                          onClick={() => onRemoveLast(g.key)}
                          className="min-h-[38px] px-2 rounded-lg text-xs font-semibold shrink-0 hover:opacity-80 whitespace-nowrap"
                          style={{ color: 'var(--danger)' }}
                        >
                          Remove last
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && entries.length > 0 && (
                    <div
                      className="mt-2 ml-5 rounded-xl px-3 py-1.5 divide-y text-xs font-num"
                      style={{ backgroundColor: 'var(--sec)', borderColor: 'var(--line)' }}
                    >
                      {entries.map((item, i) => (
                        <div
                          key={`${item.index}-${item.entry.t}`}
                          className="py-1.5 flex items-center justify-between gap-2"
                          style={{ borderColor: 'var(--line)' }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold" style={{ color: 'var(--ink)' }}>
                              #{i + 1} · {unitParts(item.entry.cases, item.entry.packs, item.entry.items).join(', ')}
                            </div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                              {[item.entry.math, item.entry.t ? fmtDateOrTime(item.entry.t) : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                          {onRemoveEntryAt && (
                            <button
                              type="button"
                              onClick={() => {
                                if (entries.length === 1) setExpandedKey(null);
                                onRemoveEntryAt(item.index);
                              }}
                              className="min-h-[30px] px-2 rounded-lg text-[11px] font-semibold font-sans shrink-0 hover:opacity-80"
                              style={{ color: 'var(--danger)' }}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div
            className="mt-2 pt-3 border-t flex items-baseline justify-between gap-3"
            style={{ borderColor: 'var(--line)' }}
          >
            <span className="text-sm font-medium" style={{ color: 'var(--muted)' }}>
              Total across entries
            </span>
            <strong className="font-num text-sm sm:text-[15px] font-bold text-right">
              {unitParts(totals.cases, totals.packs, totals.items).join(' · ')}
            </strong>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCopyAll}
              className="min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <Copy className="w-4 h-4" />
              {copiedKey === 'all' ? 'Copied' : 'Copy tally'}
            </button>
            {shareSupported ? (
              <button
                type="button"
                onClick={onShareAll}
                className="min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
            ) : (
              <button
                type="button"
                onClick={onDownloadCsv}
                className="min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
              >
                <Download className="w-4 h-4" />
                Save CSV
              </button>
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCopyCsv}
                className="min-h-[40px] px-2.5 rounded-lg text-xs font-semibold hover:opacity-80 whitespace-nowrap"
                style={{ color: 'var(--accent)' }}
              >
                {copiedKey === 'csv' ? 'CSV copied' : 'Copy CSV'}
              </button>
              {shareSupported && (
                <button
                  type="button"
                  onClick={onDownloadCsv}
                  className="min-h-[40px] px-2.5 rounded-lg text-xs font-semibold hover:opacity-80 whitespace-nowrap"
                  style={{ color: 'var(--accent)' }}
                >
                  Save CSV
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClear}
              className="min-h-[40px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 hover:opacity-80 whitespace-nowrap"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {armedClear ? 'Tap again to clear' : 'Clear tally'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
