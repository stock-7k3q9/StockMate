import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Download,
  HelpCircle,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import { CountView } from './components/CountView';
import { AuditView } from './components/AuditView';
import { ScannerModal } from './components/ScannerModal';
import { AppKeypad } from './components/AppKeypad';
import { SettingsDrawer } from './components/SettingsDrawer';
import { CheatSheetModal } from './components/CheatSheetModal';
import { FeedbackModal, HelpModal, PrivacyModal, QuickTourModal } from './components/InfoModals';
import { InstallGuideModal } from './components/InstallGuideModal';
import { BrandMark } from './components/BrandMark';
import { useOnlineStatus, usePWAInstall, useTouchDevice, useWakeLock, useWideScreen } from './hooks/useDevice';
import { applyThemeTokens } from './lib/theme';
import {
  APP_VERSION,
  computeAudit,
  computeCount,
  fmt,
  normalizeKey,
  VERDICT_LABELS,
} from './lib/math';
import {
  EMPTY_DRAFT,
  getLastBackupTime,
  loadAuditData,
  loadCountData,
  loadPreferences,
  loadRecentLocations,
  loadSavedNames,
  loadSavedSpecs,
  markTourDone,
  parseBackupJson,
  saveAuditData,
  saveCountData,
  savePreferences,
  saveRecentLocations,
  saveSavedNames,
  saveSavedSpecs,
  setStoredVersion,
  shouldShowTour,
  stampBackupTime,
} from './lib/storage';
import {
  AppPreferences,
  AuditDraft,
  AuditHistoryItem,
  CountState,
  PadTarget,
  PalletBlock,
  SavedItemSpec,
  TallyEntry,
  ToleranceConfig,
  ToolTab,
} from './lib/types';

interface ToastState {
  msg: string;
  undo?: () => void;
}

interface ScannerRequest {
  kind: 'count-product' | 'audit-label' | 'audit-loc';
  palletIndex?: number;
}

interface PendingHandoff {
  name: string;
  pl: string;
  ly: string;
  pa: string;
  ppc: string;
  ipp: string;
  code: string;
  direct?: string;
}

interface PendingRename {
  code: string;
  oldName: string;
  newName: string;
  spec?: { perLayer?: string; packsPerCase?: string; itemsPerPack?: string };
}

export default function App() {
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [isDark, setIsDark] = useState(false);

  const initialCount = useMemo(() => loadCountData(), []);
  const initialAudit = useMemo(() => loadAuditData(), []);

  const [countState, setCountState] = useState<CountState>(initialCount.state);
  const [log, setLog] = useState<TallyEntry[]>(initialCount.log);

  const [draft, setDraft] = useState<AuditDraft>(initialAudit.draft);
  const [hist, setHist] = useState<AuditHistoryItem[]>(initialAudit.hist);
  const [tol, setTol] = useState<ToleranceConfig>(initialAudit.tol);

  const [savedNames, setSavedNames] = useState<Record<string, string>>(() => loadSavedNames());
  const [savedSpecs, setSavedSpecs] = useState<Record<string, SavedItemSpec>>(() => loadSavedSpecs());
  const [recentLocations, setRecentLocations] = useState<string[]>(() => loadRecentLocations());
  const [lastBackupTime, setLastBackupTime] = useState<number>(() => getLastBackupTime());
  const [lastAdded, setLastAdded] = useState<TallyEntry | null>(null);
  const [blindRevealed, setBlindRevealed] = useState(false);

  const [activeTab, setActiveTab] = useState<ToolTab>('count');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [cheatOpen, setCheatOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [scannerReq, setScannerReq] = useState<ScannerRequest | null>(null);
  const [pendingHandoff, setPendingHandoff] = useState<PendingHandoff | null>(null);
  const [pendingRename, setPendingRename] = useState<PendingRename | null>(null);

  const [countScanHint, setCountScanHint] = useState<string | null>(null);
  const [auditScanHint, setAuditScanHint] = useState<string | null>(null);

  const [flashMsg, setFlashMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const flashTimer = useRef<number>(0);
  const toastTimer = useRef<number>(0);

  // App keypad state
  const isTouch = useTouchDevice();
  const isWide = useWideScreen();
  const isOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  useWakeLock(prefs.keepAwake);
  const useAppPad = isTouch && prefs.keypad === 'app';
  const showSplit = isWide && prefs.split;

  const [padTargetId, setPadTargetId] = useState<string | null>(null);
  const [padSequence, setPadSequence] = useState<PadTarget[]>([]);
  const [padFresh, setPadFresh] = useState(false);
  const [padHeight, setPadHeight] = useState(0);

  const activePadTarget = useMemo(() => {
    if (!padTargetId || !useAppPad) return null;
    return padSequence.find((p) => p.id === padTargetId) || null;
  }, [padTargetId, padSequence, useAppPad]);

  const activePadIdx = useMemo(
    () => (padTargetId ? padSequence.findIndex((p) => p.id === padTargetId) : -1),
    [padTargetId, padSequence]
  );

  // Apply dynamic WCAG contrast-fitted theme tokens
  useEffect(() => {
    const sync = () => setIsDark(applyThemeTokens(prefs.theme, prefs.accent, prefs.customAccent));
    sync();
    document.documentElement.setAttribute('data-density', prefs.density);
    savePreferences(prefs);

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (mq?.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    return undefined;
  }, [prefs]);

  // Persist domain state
  useEffect(() => {
    saveCountData(countState, log, prefs);
  }, [countState, log, prefs]);

  useEffect(() => {
    saveAuditData(draft, hist, tol, prefs);
  }, [draft, hist, tol, prefs]);

  useEffect(() => {
    saveSavedNames(savedNames);
  }, [savedNames]);

  useEffect(() => {
    saveSavedSpecs(savedSpecs);
  }, [savedSpecs]);

  useEffect(() => {
    saveRecentLocations(recentLocations);
  }, [recentLocations]);

  // Lock page scrolling while any drawer or modal is open (prevents double scrollbars)
  const anyOverlayOpen =
    settingsOpen ||
    helpOpen ||
    cheatOpen ||
    privacyOpen ||
    feedbackOpen ||
    tourOpen ||
    installGuideOpen ||
    !!scannerReq ||
    !!pendingHandoff ||
    !!pendingRename;

  useEffect(() => {
    if (!anyOverlayOpen) return undefined;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPadding = body.style.paddingRight;
    const scrollbarW = window.innerWidth - html.clientWidth;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    if (scrollbarW > 0) body.style.paddingRight = `${scrollbarW}px`;

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPadding;
    };
  }, [anyOverlayOpen]);

  // First-visit tour
  useEffect(() => {
    setStoredVersion(APP_VERSION);
    if (shouldShowTour()) {
      const t = window.setTimeout(() => setTourOpen(true), 450);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, []);

  const flash = useCallback((msg: string) => {
    setFlashMsg(msg);
    try {
      if (navigator.vibrate) navigator.vibrate([12, 40, 12]);
    } catch {
      // ignore
    }
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashMsg(null), 1200);
  }, []);

  const showToast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);

  const rememberBarcode = useCallback(
    (code: string, name: string, spec?: { perLayer?: string; packsPerCase?: string; itemsPerPack?: string }) => {
      const cleanCode = code.trim().slice(0, 40);
      const cleanName = name.trim().slice(0, 80);
      if (!cleanCode) return;

      if (cleanName && cleanName !== cleanCode) {
        setSavedNames((prev) => {
          const next = { ...prev };
          delete next[cleanCode];
          next[cleanCode] = cleanName;
          return next;
        });
      }

      if (spec && (spec.perLayer || spec.packsPerCase || spec.itemsPerPack)) {
        setSavedSpecs((prev) => ({
          ...prev,
          [cleanCode]: {
            perLayer: spec.perLayer || prev[cleanCode]?.perLayer,
            packsPerCase: spec.packsPerCase || prev[cleanCode]?.packsPerCase,
            itemsPerPack: spec.itemsPerPack || prev[cleanCode]?.itemsPerPack,
            updatedAt: Date.now(),
          },
        }));
      }
    },
    []
  );

  const saveOrPromptBarcode = useCallback(
    (code: string, name: string, spec?: { perLayer?: string; packsPerCase?: string; itemsPerPack?: string }) => {
      const cleanCode = code.trim().slice(0, 40);
      const cleanName = name.trim().slice(0, 80);
      if (!cleanCode) return;

      const existing = savedNames[cleanCode];
      if (
        existing &&
        cleanName &&
        cleanName !== cleanCode &&
        cleanName.toLowerCase() !== existing.toLowerCase()
      ) {
        // Keep specs updated, but confirm before overwriting the saved product name
        if (spec && (spec.perLayer || spec.packsPerCase || spec.itemsPerPack)) {
          setSavedSpecs((prev) => ({
            ...prev,
            [cleanCode]: {
              perLayer: spec.perLayer || prev[cleanCode]?.perLayer,
              packsPerCase: spec.packsPerCase || prev[cleanCode]?.packsPerCase,
              itemsPerPack: spec.itemsPerPack || prev[cleanCode]?.itemsPerPack,
              updatedAt: Date.now(),
            },
          }));
        }
        setPendingRename({ code: cleanCode, oldName: existing, newName: cleanName, spec });
        return;
      }

      rememberBarcode(cleanCode, cleanName, spec);
    },
    [savedNames, rememberBarcode]
  );

  const forgetBarcodeWithUndo = useCallback(
    (code: string, clearSource: 'count' | 'audit') => {
      const prevName = savedNames[code];
      const prevSpec = savedSpecs[code];
      setSavedNames((prev) => {
        const next = { ...prev };
        delete next[code];
        return next;
      });
      setSavedSpecs((prev) => {
        const next = { ...prev };
        delete next[code];
        return next;
      });
      if (clearSource === 'count') {
        setCountState((prev) => ({ ...prev, code: '' }));
        setCountScanHint(null);
      } else {
        setDraft((prev) => ({ ...prev, code: '' }));
        setAuditScanHint(null);
      }
      showToast('Barcode forgotten', () => {
        if (prevName) setSavedNames((prev) => ({ ...prev, [code]: prevName }));
        if (prevSpec) setSavedSpecs((prev) => ({ ...prev, [code]: prevSpec }));
      });
    },
    [savedNames, savedSpecs, showToast]
  );

  // Keypad handlers
  const handleActivatePad = useCallback((target: PadTarget, sequence: PadTarget[]) => {
    setPadSequence(sequence);
    setPadTargetId(target.id);
    setPadFresh(true);
    setTimeout(() => {
      document.getElementById(target.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 60);
  }, []);

  const handlePadDigit = useCallback(
    (digit: string) => {
      if (!activePadTarget) return;
      const base = padFresh ? '' : activePadTarget.value;
      if (base.length >= 7) return;
      if (digit === '.' && base.includes('.')) return;
      const next = base === '0' && digit !== '.' ? digit : base + digit;
      activePadTarget.onChange(next);
      setPadFresh(false);
    },
    [activePadTarget, padFresh]
  );

  const handlePadBackspace = useCallback(() => {
    if (!activePadTarget) return;
    if (padFresh) {
      activePadTarget.onChange('');
      setPadFresh(false);
    } else {
      activePadTarget.onChange(activePadTarget.value.slice(0, -1));
    }
  }, [activePadTarget, padFresh]);

  const handlePadNext = useCallback(() => {
    if (activePadIdx >= 0 && activePadIdx < padSequence.length - 1) {
      const next = padSequence[activePadIdx + 1];
      setPadTargetId(next.id);
      setPadFresh(true);
      setTimeout(() => {
        document.getElementById(next.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 60);
    } else {
      setPadTargetId(null);
      setPadFresh(false);
    }
  }, [activePadIdx, padSequence]);

  // Count handlers
  const updateCount = useCallback((patch: Partial<CountState>) => {
    setCountState((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetCountForm = useCallback(() => {
    setCountScanHint(null);
    setCountState({
      product: '',
      perLayer: '',
      layers: '',
      partial: '0',
      packsPerCase: '1',
      itemsPerPack: '1',
      code: '',
    });
  }, []);

  const handleAddEntry = useCallback(
    (entry: TallyEntry) => {
      setLog((prev) => [...prev, entry]);
      setLastAdded(entry);
      if (countState.code) {
        saveOrPromptBarcode(countState.code, countState.product, {
          perLayer: countState.perLayer,
          packsPerCase: countState.packsPerCase,
          itemsPerPack: countState.itemsPerPack,
        });
      }
      setCountScanHint(null);
      setCountState((prev) => ({ ...prev, layers: '', partial: '0', code: '' }));
    },
    [countState, saveOrPromptBarcode]
  );

  const handleRepeatLast = useCallback(() => {
    if (!lastAdded) return;
    const entry: TallyEntry = { ...lastAdded, t: Date.now() };
    setLog((prev) => [...prev, entry]);
    flash(`Added ${fmt(entry.cases)} ${entry.cases === 1 ? 'case' : 'cases'} again`);
  }, [lastAdded, flash]);

  const handleRemoveEntryAt = useCallback(
    (index: number) => {
      if (index < 0 || index >= log.length) return;
      const removed = log[index];
      setLog((prev) => prev.filter((_, i) => i !== index));
      showToast('Removed entry', () => {
        setLog((prev) => {
          const copy = [...prev];
          copy.splice(Math.min(index, copy.length), 0, removed);
          return copy;
        });
      });
    },
    [log, showToast]
  );

  const handleRemoveLastFromGroup = useCallback(
    (groupKey: string) => {
      const idx = log.map((e) => normalizeKey(e.name)).lastIndexOf(groupKey);
      if (idx < 0) return;
      handleRemoveEntryAt(idx);
    },
    [log, handleRemoveEntryAt]
  );

  const handleClearTally = useCallback(() => {
    const old = log;
    setLog([]);
    showToast('Tally cleared', () => setLog(old));
  }, [log, showToast]);

  // Audit handlers
  const updateDraft = useCallback((patch: Partial<AuditDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const updatePallet = useCallback((index: number, patch: Partial<PalletBlock>) => {
    setDraft((prev) => ({
      ...prev,
      pallets: prev.pallets.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    }));
  }, []);

  const addPallet = useCallback(() => {
    setDraft((prev) => {
      const last = prev.pallets[prev.pallets.length - 1];
      return {
        ...prev,
        pallets: [...prev.pallets, { pl: last?.pl || '', ly: '', pa: '0', loc: '', mode: 'layers', direct: '' }],
      };
    });
  }, []);

  const removePallet = useCallback((index: number) => {
    setDraft((prev) => ({
      ...prev,
      pallets: prev.pallets.length > 1 ? prev.pallets.filter((_, i) => i !== index) : prev.pallets,
    }));
  }, []);

  const duplicatePallet = useCallback((index: number) => {
    setDraft((prev) => {
      const src = prev.pallets[index];
      if (!src || prev.pallets.length >= 20) return prev;
      const clone: PalletBlock = { ...src, loc: '' };
      const next = [...prev.pallets];
      next.splice(index + 1, 0, clone);
      return { ...prev, pallets: next };
    });
  }, []);

  const resetDraft = useCallback(() => {
    setAuditScanHint(null);
    setBlindRevealed(false);
    setDraft({ ...EMPTY_DRAFT, pallets: [{ pl: '', ly: '', pa: '0', loc: '', mode: 'layers', direct: '' }] });
  }, []);

  const clearDraftWithUndo = useCallback(() => {
    const hasContent =
      draft.sys.trim() !== '' ||
      draft.lab.trim() !== '' ||
      draft.note.trim() !== '' ||
      draft.code.trim() !== '' ||
      draft.rep !== null ||
      draft.pallets.some((p) => p.pl || p.ly || (p.direct && p.direct.trim()) || p.loc);
    if (!hasContent) {
      resetDraft();
      return;
    }
    const prevDraft = draft;
    const prevHint = auditScanHint;
    const prevRevealed = blindRevealed;
    resetDraft();
    showToast('Draft cleared', () => {
      setDraft(prevDraft);
      setAuditScanHint(prevHint);
      setBlindRevealed(prevRevealed);
    });
  }, [draft, auditScanHint, blindRevealed, resetDraft, showToast]);

  const handleSaveAudit = useCallback(
    (item: Omit<AuditHistoryItem, 'id' | 't'>) => {
      if (draft.code) {
        saveOrPromptBarcode(draft.code, draft.lab, {
          perLayer: draft.pallets[0]?.mode === 'direct' ? undefined : draft.pallets[0]?.pl,
          packsPerCase: draft.ppc,
          itemsPerPack: draft.ipp,
        });
      }
      const now = Date.now();
      setHist((prev) => {
        const prevItem = draft.rep ? prev.find((h) => h.id === draft.rep) : undefined;
        const record: AuditHistoryItem = {
          ...item,
          id: now,
          t: now,
          prevEst: prevItem ? prevItem.est : item.prevEst,
        };
        const filtered = draft.rep ? prev.filter((h) => h.id !== draft.rep) : prev;
        return [record, ...filtered].slice(0, 200);
      });
      resetDraft();
      setTimeout(() => document.getElementById('a-sys')?.focus(), 40);
    },
    [draft, saveOrPromptBarcode, resetDraft]
  );

  const handleStartRecount = useCallback((item: AuditHistoryItem) => {
    setAuditScanHint(null);
    setBlindRevealed(false);
    setDraft({
      sys: String(item.sys),
      lab: item.label || '',
      ppc: String(item.ppc || 1),
      ipp: String(item.ipp || 1),
      unit: item.u,
      pallets: [{ pl: '', ly: '', pa: '0', loc: '', mode: 'layers', direct: '' }],
      rep: item.id,
      code: item.code || '',
      note: item.note || '',
    });
    if (!showSplit) setActiveTab('audit');
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    setTimeout(() => document.getElementById('a-p0-pl')?.focus(), 80);
  }, [showSplit]);

  const handleEditHistory = useCallback(
    (id: number, patch: { label: string; locs: string[]; note: string }) => {
      setHist((prev) =>
        prev.map((h) => {
          if (h.id !== id) return h;
          let nextMath = h.math;
          if (h.np === 1 && h.locs && h.locs[0]) {
            const oldPrefix = `${h.locs[0]}: `;
            if (nextMath.startsWith(oldPrefix)) {
              nextMath = nextMath.slice(oldPrefix.length);
            }
          }
          const cleanNote = patch.note.trim();
          return {
            ...h,
            label: patch.label.trim(),
            locs: patch.locs.length > 0 ? patch.locs : undefined,
            note: cleanNote ? cleanNote : undefined,
            math: nextMath,
          };
        })
      );
      flash('Saved');
    },
    [flash]
  );

  const handleDeleteHistory = useCallback(
    (item: AuditHistoryItem) => {
      const idx = hist.findIndex((h) => h.id === item.id);
      setHist((prev) => prev.filter((h) => h.id !== item.id));
      showToast('Deleted', () => {
        setHist((prev) => {
          const copy = [...prev];
          copy.splice(Math.max(0, Math.min(idx, copy.length)), 0, item);
          return copy;
        });
      });
    },
    [hist, showToast]
  );

  const handleClearHistory = useCallback(() => {
    const old = hist;
    setHist([]);
    showToast('History cleared', () => setHist(old));
  }, [hist, showToast]);

  // Smart handoff: checks whether an Audit draft is already in progress so it never silently wipes work
  const applyHandoffReplace = useCallback(
    (h: PendingHandoff) => {
      setAuditScanHint(null);
      setBlindRevealed(false);
      setDraft({
        sys: '',
        lab: h.name,
        ppc: h.ppc || '1',
        ipp: h.ipp || '1',
        unit: 'cases',
        pallets: [
          h.direct
            ? { pl: '', ly: '', pa: '0', loc: '', mode: 'direct', direct: h.direct }
            : { pl: h.pl, ly: h.ly, pa: h.pa || '0', loc: '', mode: 'layers', direct: '' },
        ],
        rep: null,
        code: h.code,
        note: '',
      });
      setPendingHandoff(null);
      if (!showSplit) setActiveTab('audit');
      flash('Sent to Audit');
      setTimeout(() => document.getElementById('a-sys')?.focus(), 80);
    },
    [showSplit, flash]
  );

  const applyHandoffAppend = useCallback(
    (h: PendingHandoff) => {
      setDraft((prev) => {
        const last = prev.pallets[prev.pallets.length - 1];
        const isLastBlank = prev.pallets.length === 1 && !last.pl && !last.ly && !last.direct;
        const added: PalletBlock = h.direct
          ? { pl: '', ly: '', pa: '0', loc: '', mode: 'direct', direct: h.direct }
          : { pl: h.pl, ly: h.ly, pa: h.pa || '0', loc: '', mode: 'layers', direct: '' };
        return {
          ...prev,
          lab: prev.lab || h.name,
          code: prev.code || h.code,
          pallets: isLastBlank ? [added] : [...prev.pallets, added],
        };
      });
      setPendingHandoff(null);
      if (!showSplit) setActiveTab('audit');
      flash('Pallet added to Audit');
    },
    [showSplit, flash]
  );

  const handleSendToAudit = useCallback(() => {
    const calc = computeCount(countState);
    if (!calc) {
      document.getElementById('c-pl')?.focus();
      return;
    }
    const payload: PendingHandoff = {
      name: countState.product.trim(),
      pl: countState.perLayer,
      ly: countState.layers,
      pa: countState.partial || '0',
      ppc: countState.packsPerCase || '1',
      ipp: countState.itemsPerPack || '1',
      code: countState.code,
    };
    const hasAuditWork =
      draft.sys.trim() !== '' ||
      draft.lab.trim() !== '' ||
      draft.pallets.some((p) => p.pl.trim() !== '' || p.ly.trim() !== '' || (p.direct || '').trim() !== '');

    if (hasAuditWork) {
      setPendingHandoff(payload);
    } else {
      applyHandoffReplace(payload);
    }
  }, [countState, draft, applyHandoffReplace]);

  const handleSendTallyToAudit = useCallback(
    (g: { name: string; cases: number }) => {
      const payload: PendingHandoff = {
        name: g.name === 'Product' ? '' : g.name,
        pl: '',
        ly: '',
        pa: '0',
        ppc: '1',
        ipp: '1',
        code: '',
        direct: String(Math.round(g.cases)),
      };
      const hasAuditWork =
        draft.sys.trim() !== '' ||
        draft.lab.trim() !== '' ||
        draft.pallets.some((p) => p.pl.trim() !== '' || p.ly.trim() !== '' || (p.direct || '').trim() !== '');
      if (hasAuditWork) {
        setPendingHandoff(payload);
      } else {
        applyHandoffReplace(payload);
      }
    },
    [draft, applyHandoffReplace]
  );

  // Barcode scanner result routing
  const handleScanResult = useCallback(
    (res: { code: string; typed?: boolean; cleared?: boolean }) => {
      const req = scannerReq;
      setScannerReq(null);
      if (!req) return;

      if (req.kind === 'audit-loc' && typeof req.palletIndex === 'number') {
        const cleanLoc = res.cleared ? '' : res.code.trim().slice(0, 24);
        updatePallet(req.palletIndex, { loc: cleanLoc });
        if (cleanLoc) {
          setRecentLocations((prev) => [cleanLoc, ...prev.filter((x) => x !== cleanLoc)].slice(0, 6));
        }
        return;
      }

      if (!res.code) return;
      const rememberedName = savedNames[res.code] || '';
      const rememberedSpec = savedSpecs[res.code];

      if (req.kind === 'count-product') {
        setCountState((prev) => ({
          ...prev,
          code: res.code,
          product: rememberedName || res.code,
          perLayer: rememberedSpec?.perLayer || prev.perLayer,
          packsPerCase: rememberedSpec?.packsPerCase || prev.packsPerCase,
          itemsPerPack: rememberedSpec?.itemsPerPack || prev.itemsPerPack,
        }));
        const extra = rememberedSpec?.perLayer ? ` · loaded ${rememberedSpec.perLayer}/layer` : '';
        setCountScanHint(
          rememberedName
            ? `Found ${rememberedName}${extra}. Edit name to rename.`
            : `Scanned ${res.code}. Type a name to remember it and its pallet layout.`
        );
        setTimeout(() => {
          if (rememberedName) document.getElementById('c-ly')?.focus();
          else document.getElementById('c-product')?.focus();
        }, 60);
      } else if (req.kind === 'audit-label') {
        setDraft((prev) => ({
          ...prev,
          code: res.code,
          lab: rememberedName || res.code,
          ppc: rememberedSpec?.packsPerCase || prev.ppc,
          ipp: rememberedSpec?.itemsPerPack || prev.ipp,
          pallets:
            rememberedSpec?.perLayer && prev.pallets[0] && !prev.pallets[0].pl
              ? [{ ...prev.pallets[0], pl: rememberedSpec.perLayer }, ...prev.pallets.slice(1)]
              : prev.pallets,
        }));
        const extra = rememberedSpec?.perLayer ? ` · loaded ${rememberedSpec.perLayer}/layer` : '';
        setAuditScanHint(
          rememberedName
            ? `Found ${rememberedName}${extra}.`
            : `Scanned ${res.code}. Type a name to remember it.`
        );
        setBlindRevealed(false);
        setTimeout(() => {
          if (!draft.sys) document.getElementById('a-sys')?.focus();
          else if (!rememberedName) document.getElementById('a-lab')?.focus();
        }, 60);
      }
    },
    [scannerReq, savedNames, savedSpecs, updatePallet, draft.sys]
  );

  // Restore backup (supports unified v2 and legacy v1 Count/Audit backups)
  const handleRestoreBackup = useCallback(
    (data: NonNullable<ReturnType<typeof parseBackupJson>>, mode: 'replace' | 'merge') => {
      if (data.log) {
        if (mode === 'replace') {
          setLog(data.log);
        } else {
          setLog((prev) => {
            const seen = new Set(prev.map((e) => `${e.name}|${e.t}|${e.cases}`));
            const merged = [...prev];
            data.log!.forEach((e) => {
              const k = `${e.name}|${e.t}|${e.cases}`;
              if (!seen.has(k)) merged.push(e);
            });
            return merged.slice(0, 500);
          });
        }
      }
      if (data.hist) {
        if (mode === 'replace') {
          setHist(data.hist);
        } else {
          setHist((prev) => {
            const seen = new Set(prev.map((h) => h.id));
            const merged = [...prev];
            data.hist!.forEach((h) => {
              if (!seen.has(h.id)) merged.push(h);
            });
            merged.sort((a, b) => b.t - a.t);
            return merged.slice(0, 200);
          });
        }
      }
      if (data.names) {
        setSavedNames((prev) => (mode === 'replace' ? data.names! : { ...prev, ...data.names! }));
      }
      if (data.specs) {
        setSavedSpecs((prev) => (mode === 'replace' ? data.specs! : { ...prev, ...data.specs! }));
      }
      if (data.tol) {
        setTol(data.tol);
      }
      flash('Backup restored');
    },
    [flash]
  );

  // Mobile dock computed summaries
  const countCalc = useMemo(() => computeCount(countState), [countState]);
  const auditRes = useMemo(
    () => computeAudit(draft.sys, draft.unit, draft.ppc, draft.ipp, draft.pallets, tol),
    [draft.sys, draft.unit, draft.ppc, draft.ipp, draft.pallets, tol]
  );
  const auditCountedSummary = useMemo(() => {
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

  const handleInstallClick = async () => {
    if (pwa.isInstallable) {
      await pwa.install();
    } else {
      setInstallGuideOpen(true);
    }
  };

  return (
    <div className="min-h-screen flex flex-col canvas-ambient" style={{ color: 'var(--ink)' }}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      {/* Clean single-row Top Bar Contract */}
      <header
        className="no-print sticky top-0 z-30 border-b dock-solid safe-top"
        style={{ borderColor: 'var(--line)' }}
      >
        <div
          className={`mx-auto h-12 sm:h-[52px] px-3.5 flex items-center justify-between gap-2 ${
            showSplit ? 'max-w-[960px]' : 'max-w-[460px]'
          }`}
        >
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('count')}
            className="font-display text-[17px] font-extrabold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2"
            style={{ color: 'var(--ink)' }}
          >
            <BrandMark className="w-7 h-7 shrink-0" />
            <span>StackMate</span>
          </button>

          {/* Zone 2: Clean utility controls sized for phones (390-430px) and unfolded Fold */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!pwa.isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-transform"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            )}
            {isWide && (
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, split: !p.split }))}
                aria-label="Toggle split view"
                aria-pressed={prefs.split}
                title="Split view"
                className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0"
                style={{
                  backgroundColor: prefs.split ? 'var(--accent-soft)' : 'var(--sec)',
                  color: prefs.split ? 'var(--accent)' : 'var(--ink)',
                }}
              >
                <Columns2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Help"
              title="Help"
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              title="Settings"
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
        {/* Phone-first segmented tab switcher pinned cleanly inside solid header */}
        {!showSplit && (
          <div className="max-w-[460px] mx-auto px-3.5 pb-2 pt-0.5">
            <div className="seg-track grid grid-cols-2 gap-1" role="tablist" aria-label="Switch tool">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'count'}
                data-active={activeTab === 'count'}
                onClick={() => {
                  setActiveTab('count');
                  setPadTargetId(null);
                }}
                className="seg-btn min-h-[38px] text-sm font-semibold whitespace-nowrap"
              >
                Count
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'audit'}
                data-active={activeTab === 'audit'}
                onClick={() => {
                  setActiveTab('audit');
                  setPadTargetId(null);
                }}
                className="seg-btn min-h-[38px] text-sm font-semibold whitespace-nowrap"
              >
                Audit
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className={`no-print flex-1 w-full mx-auto px-3.5 pt-3 focus:outline-none ${
          showSplit ? 'max-w-[960px] pb-10' : 'max-w-[460px]'
        }`}
        style={{
          paddingBottom:
            activePadTarget && padHeight > 0
              ? `${padHeight + 96}px`
              : showSplit
              ? '32px'
              : '104px',
        }}
      >
        {/* Subtle offline banner when disconnected */}
        {!isOnline && (
          <div
            className="mb-2.5 rounded-xl px-3.5 py-1.5 text-xs font-medium flex items-center gap-2"
            style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
            role="status"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Offline mode. Everything saves locally on this device.</span>
          </div>
        )}

        {/* Workspace body: either Split View or single active tool */}
        {showSplit ? (
          <div className="grid grid-cols-2 gap-3.5 lg:gap-6 items-start">
            <section className="min-w-0">
              <h1 className="text-sm font-bold tracking-tight mb-2 px-0.5" style={{ color: 'var(--muted)' }}>
                Count
              </h1>
              <CountView
                state={countState}
                onChangeState={updateCount}
                onResetForm={resetCountForm}
                log={log}
                onAddEntry={handleAddEntry}
                onRemoveLastFromGroup={handleRemoveLastFromGroup}
                onRemoveEntryAt={handleRemoveEntryAt}
                onClearTally={handleClearTally}
                onSendToAudit={handleSendToAudit}
                onSendGroupToAudit={handleSendTallyToAudit}
                onOpenScanner={() => setScannerReq({ kind: 'count-product' })}
                density={prefs.density}
                useAppPad={useAppPad}
                activePadId={padTargetId}
                padFresh={padFresh}
                onActivatePad={handleActivatePad}
                onFlash={flash}
                compactColumns
                scanHint={countScanHint}
                onUnlinkCode={() => {
                  setCountState((prev) => ({ ...prev, code: '' }));
                  setCountScanHint(null);
                  flash('Barcode unlinked');
                }}
                onForgetBarcode={() => countState.code && forgetBarcodeWithUndo(countState.code, 'count')}
                lastAdded={lastAdded}
                onRepeatLast={handleRepeatLast}
              />
            </section>

            <section className="min-w-0 pl-3.5 lg:pl-6 border-l" style={{ borderColor: 'var(--line)' }}>
              <h1 className="text-sm font-bold tracking-tight mb-2 px-0.5" style={{ color: 'var(--muted)' }}>
                Audit
              </h1>
              <AuditView
                draft={draft}
                onChangeDraft={updateDraft}
                onUpdatePallet={updatePallet}
                onAddPallet={addPallet}
                onDuplicatePallet={duplicatePallet}
                onRemovePallet={removePallet}
                onResetDraft={clearDraftWithUndo}
                onSaveAudit={handleSaveAudit}
                onStartRecount={handleStartRecount}
                onEditHistory={handleEditHistory}
                onDeleteHistory={handleDeleteHistory}
                onClearHistory={handleClearHistory}
                hist={hist}
                tol={tol}
                onOpenLabelScanner={() => setScannerReq({ kind: 'audit-label' })}
                onOpenLocationScanner={(idx) => setScannerReq({ kind: 'audit-loc', palletIndex: idx })}
                density={prefs.density}
                useAppPad={useAppPad}
                activePadId={padTargetId}
                padFresh={padFresh}
                onActivatePad={handleActivatePad}
                onFlash={flash}
                compactColumns
                scanHint={auditScanHint}
                onUnlinkCode={() => {
                  setDraft((prev) => ({ ...prev, code: '' }));
                  setAuditScanHint(null);
                  flash('Barcode unlinked');
                }}
                onForgetBarcode={() => draft.code && forgetBarcodeWithUndo(draft.code, 'audit')}
                blindCount={prefs.blindCount}
                blindRevealed={blindRevealed}
                onToggleReveal={() => setBlindRevealed((v) => !v)}
              />
            </section>
          </div>
        ) : activeTab === 'count' ? (
          <div>
            {prefs.density === 'roomy' ? (
              <div className="mb-2.5 flex items-baseline justify-between gap-3">
                <h1 className="text-lg font-bold tracking-tight">Count</h1>
                <span className="hidden sm:inline text-xs" style={{ color: 'var(--muted)' }}>
                  Estimate cases, packs, and items on a pallet
                </span>
              </div>
            ) : (
              <h1 className="sr-only">Count</h1>
            )}
            <CountView
              state={countState}
              onChangeState={updateCount}
              onResetForm={resetCountForm}
              log={log}
              onAddEntry={handleAddEntry}
              onRemoveLastFromGroup={handleRemoveLastFromGroup}
              onRemoveEntryAt={handleRemoveEntryAt}
              onClearTally={handleClearTally}
              onSendToAudit={handleSendToAudit}
              onSendGroupToAudit={handleSendTallyToAudit}
              onOpenScanner={() => setScannerReq({ kind: 'count-product' })}
              density={prefs.density}
              useAppPad={useAppPad}
              activePadId={padTargetId}
              padFresh={padFresh}
              onActivatePad={handleActivatePad}
              onFlash={flash}
              compactColumns
              scanHint={countScanHint}
              onUnlinkCode={() => {
                setCountState((prev) => ({ ...prev, code: '' }));
                setCountScanHint(null);
                flash('Barcode unlinked');
              }}
              onForgetBarcode={() => countState.code && forgetBarcodeWithUndo(countState.code, 'count')}
              lastAdded={lastAdded}
              onRepeatLast={handleRepeatLast}
              dockHasPrimary
            />
          </div>
        ) : (
          <div>
            {prefs.density === 'roomy' ? (
              <div className="mb-2.5 flex items-baseline justify-between gap-3">
                <h1 className="text-lg font-bold tracking-tight">Audit</h1>
                <span className="hidden sm:inline text-xs" style={{ color: 'var(--muted)' }}>
                  Compare counted stock with the expected total
                </span>
              </div>
            ) : (
              <h1 className="sr-only">Audit</h1>
            )}
            <AuditView
              draft={draft}
              onChangeDraft={updateDraft}
              onUpdatePallet={updatePallet}
              onAddPallet={addPallet}
              onDuplicatePallet={duplicatePallet}
              onRemovePallet={removePallet}
              onResetDraft={clearDraftWithUndo}
              onSaveAudit={handleSaveAudit}
              onStartRecount={handleStartRecount}
              onEditHistory={handleEditHistory}
              onDeleteHistory={handleDeleteHistory}
              onClearHistory={handleClearHistory}
              hist={hist}
              tol={tol}
              onOpenLabelScanner={() => setScannerReq({ kind: 'audit-label' })}
              onOpenLocationScanner={(idx) => setScannerReq({ kind: 'audit-loc', palletIndex: idx })}
              density={prefs.density}
              useAppPad={useAppPad}
              activePadId={padTargetId}
              padFresh={padFresh}
              onActivatePad={handleActivatePad}
              onFlash={flash}
              compactColumns
              scanHint={auditScanHint}
              onUnlinkCode={() => {
                setDraft((prev) => ({ ...prev, code: '' }));
                setAuditScanHint(null);
                flash('Barcode unlinked');
              }}
              onForgetBarcode={() => draft.code && forgetBarcodeWithUndo(draft.code, 'audit')}
              blindCount={prefs.blindCount}
              blindRevealed={blindRevealed}
              onToggleReveal={() => setBlindRevealed((v) => !v)}
              dockHasPrimary
            />
          </div>
        )}

        {/* Quiet, clean footer */}
        <footer className="mt-8 pt-4 border-t text-center text-xs leading-relaxed" style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}>
          <span>© {new Date().getFullYear()} StackMate · Estimates only</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <button type="button" onClick={() => setCheatOpen(true)} className="underline underline-offset-2 hover:opacity-80">
            Cheat sheet
          </button>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <button type="button" onClick={() => setFeedbackOpen(true)} className="underline underline-offset-2 hover:opacity-80">
            Feedback
          </button>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <button type="button" onClick={() => setPrivacyOpen(true)} className="underline underline-offset-2 hover:opacity-80">
            Privacy
          </button>
        </footer>
      </main>

      {/* Phone Sticky Bottom Dock (solid surface avoids button bleed-through on Fold/Android) */}
      {!showSplit && (
        <div
          className="no-print fixed left-0 right-0 z-30 border-t dock-solid pt-2.5"
          style={{
            bottom: activePadTarget ? `${padHeight}px` : '0px',
            paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
            borderColor:
              activeTab === 'audit' && auditRes && (!prefs.blindCount || blindRevealed)
                ? auditRes.verdict === 'match'
                  ? 'var(--ok)'
                  : auditRes.verdict === 'close'
                  ? 'var(--warn)'
                  : 'var(--danger)'
                : 'var(--line)',
          }}
        >
          <div className="max-w-[460px] mx-auto px-3.5 flex items-center justify-between gap-3">
            {activeTab === 'count' ? (
              <>
                <div className="min-w-0 flex-1">
                  <div className="font-num text-2xl font-extrabold leading-none">
                    {countCalc ? fmt(countCalc.cases) : '—'}{' '}
                    <span className="text-xs font-semibold font-sans" style={{ color: 'var(--muted)' }}>
                      cases
                    </span>
                  </div>
                  <div className="text-xs truncate mt-1 font-num" style={{ color: 'var(--muted)' }}>
                    {countCalc ? countCalc.math : 'Fill in the pallet layout'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!countCalc) {
                      document.getElementById('c-pl')?.focus();
                      return;
                    }
                    handleAddEntry({
                      name: countState.product.trim() || 'Product',
                      cases: countCalc.cases,
                      packs: countCalc.packs,
                      items: countCalc.items,
                      t: Date.now(),
                      math: countCalc.math,
                    });
                    flash('Added to tally');
                  }}
                  className="min-h-[46px] px-6 rounded-full font-semibold text-sm shrink-0 whitespace-nowrap active:scale-[0.97] transition-transform"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                >
                  Add to tally
                </button>
              </>
            ) : (
              <>
                <div className="min-w-0 flex-1">
                  {auditRes && prefs.blindCount && !blindRevealed ? (
                    <>
                      <div className="font-num text-xl font-extrabold leading-tight truncate">
                        {fmt(auditRes.est)} {auditRes.unit}
                      </div>
                      <button
                        type="button"
                        onClick={() => setBlindRevealed(true)}
                        className="text-xs font-semibold underline underline-offset-2"
                        style={{ color: 'var(--accent)' }}
                      >
                        Blind mode · Tap to reveal
                      </button>
                    </>
                  ) : !auditRes && prefs.blindCount && auditCountedSummary ? (
                    <>
                      <div className="font-num text-xl font-extrabold leading-tight truncate">
                        {fmt(auditCountedSummary.est)} {auditCountedSummary.unit}
                      </div>
                      <div className="text-xs truncate" style={{ color: 'var(--muted)' }}>
                        Blind mode · {auditCountedSummary.np} {auditCountedSummary.np === 1 ? 'pallet' : 'pallets'} counted
                      </div>
                    </>
                  ) : (
                    <>
                      <div
                        className="font-display text-lg font-extrabold leading-tight truncate"
                        style={{
                          color: auditRes
                            ? auditRes.verdict === 'match'
                              ? 'var(--ok)'
                              : auditRes.verdict === 'close'
                              ? 'var(--warn)'
                              : 'var(--danger)'
                            : 'var(--ink)',
                        }}
                      >
                        {auditRes ? VERDICT_LABELS[auditRes.verdict] : 'Enter numbers'}
                      </div>
                      <div className="text-xs truncate font-num" style={{ color: 'var(--muted)' }}>
                        {auditRes
                          ? auditRes.diff === 0
                            ? 'Exact match'
                            : `${auditRes.diff < 0 ? 'Short' : 'Over'} ${fmt(Math.abs(auditRes.diff))} ${auditRes.unit}`
                          : 'Expected number and pallet count'}
                      </div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!auditRes) {
                      resetDraft();
                      return;
                    }
                    handleSaveAudit({
                      label: draft.lab.trim(),
                      code: draft.code,
                      sys: auditRes.sys,
                      est: auditRes.est,
                      diff: auditRes.diff,
                      pct: auditRes.pct,
                      lo: auditRes.lo,
                      v: auditRes.verdict,
                      u: auditRes.unit,
                      np: auditRes.np,
                      ppc: auditRes.ppc,
                      ipp: auditRes.ipp,
                      math: auditRes.compactMath,
                      locs: auditRes.locs,
                      reason: auditRes.reason,
                      note: draft.note.trim() || undefined,
                    });
                    flash(draft.rep ? 'Recount saved' : 'Saved');
                  }}
                  className="min-h-[46px] px-6 rounded-full font-semibold text-sm shrink-0 whitespace-nowrap active:scale-[0.97] transition-transform"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                >
                  {auditRes ? 'Save & next' : 'Next item'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Custom Touch Keypad */}
      {useAppPad && (
        <AppKeypad
          target={activePadTarget}
          fresh={padFresh}
          isLast={activePadIdx >= 0 && activePadIdx === padSequence.length - 1}
          onDigit={handlePadDigit}
          onBackspace={handlePadBackspace}
          onNext={handlePadNext}
          onClose={() => {
            setPadTargetId(null);
            setPadFresh(false);
          }}
          onHeightChange={setPadHeight}
          splitSide={
            showSplit
              ? activePadTarget?.id.startsWith('c-')
                ? 'left'
                : activePadTarget?.id.startsWith('a-')
                ? 'right'
                : 'full'
              : 'full'
          }
        />
      )}

      {/* Short checkmark flash */}
      {flashMsg && (
        <div
          role="status"
          className="no-print fixed left-1/2 z-50 flex items-center gap-2 rounded-full bg-[#161a20]/95 text-white px-4 py-2.5 text-sm font-semibold shadow-xl pointer-events-none anim-flash"
          style={{
            bottom: activePadTarget ? `${padHeight + 92}px` : '92px',
          }}
        >
          <Check className="w-4 h-4 text-[#5fd68f]" strokeWidth={3} />
          <span>{flashMsg}</span>
        </div>
      )}

      {/* Undo toast */}
      {toast && (
        <div
          role="status"
          className="no-print fixed left-3.5 right-3.5 z-50 max-w-[432px] mx-auto rounded-2xl bg-[#161a20]/95 text-white pl-4 pr-2 py-2 flex items-center justify-between gap-3 shadow-2xl"
          style={{
            bottom: activePadTarget ? `${padHeight + 92}px` : '88px',
          }}
        >
          <span className="text-sm font-medium">{toast.msg}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#258a57] text-white text-sm font-semibold whitespace-nowrap"
            >
              Undo
            </button>
          )}
        </div>
      )}

      {/* Handoff confirmation modal when Audit already has a draft open */}
      {pendingHandoff && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="handoff-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingHandoff(null);
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-6 shadow-2xl anim-enter"
            style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
          >
            <h2 id="handoff-title" className="text-lg font-bold tracking-tight">
              Audit already has a count
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
              Add this pallet to your current audit, or replace the open draft?
            </p>
            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={() => applyHandoffAppend(pendingHandoff)}
                className="w-full min-h-[46px] rounded-xl font-semibold text-sm"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                Add as another pallet
              </button>
              <button
                type="button"
                onClick={() => applyHandoffReplace(pendingHandoff)}
                className="w-full min-h-[46px] rounded-xl font-semibold text-sm"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
              >
                Replace open draft
              </button>
              <button
                type="button"
                onClick={() => setPendingHandoff(null)}
                className="w-full min-h-[40px] rounded-xl text-xs font-semibold"
                style={{ color: 'var(--muted)' }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe barcode rename confirmation modal */}
      {pendingRename && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingRename(null);
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-6 shadow-2xl anim-enter"
            style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
          >
            <h2 id="rename-title" className="text-lg font-bold tracking-tight">
              Update saved barcode name?
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
              Barcode <span className="font-num font-semibold">{pendingRename.code}</span> is saved as{' '}
              <strong style={{ color: 'var(--ink)' }}>&ldquo;{pendingRename.oldName}&rdquo;</strong>. Save{' '}
              <strong style={{ color: 'var(--ink)' }}>&ldquo;{pendingRename.newName}&rdquo;</strong> for future scans?
            </p>
            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={() => {
                  rememberBarcode(pendingRename.code, pendingRename.newName, pendingRename.spec);
                  setPendingRename(null);
                  flash('Saved name updated');
                }}
                className="w-full min-h-[46px] rounded-xl font-semibold text-sm"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                Update saved name
              </button>
              <button
                type="button"
                onClick={() => setPendingRename(null)}
                className="w-full min-h-[46px] rounded-xl font-semibold text-sm"
                style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
              >
                Keep &ldquo;{pendingRename.oldName}&rdquo; (just this time)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals & Drawers */}
      <ScannerModal
        open={!!scannerReq}
        title={scannerReq?.kind === 'audit-loc' ? 'Scan the location label' : 'Point the camera at the barcode'}
        placeholder={scannerReq?.kind === 'audit-loc' ? 'Location, e.g. A12-03' : 'Type barcode'}
        currentValue={
          scannerReq?.kind === 'audit-loc' && typeof scannerReq.palletIndex === 'number'
            ? draft.pallets[scannerReq.palletIndex]?.loc || ''
            : ''
        }
        recentLocations={scannerReq?.kind === 'audit-loc' ? recentLocations : []}
        onResult={handleScanResult}
        onClose={() => setScannerReq(null)}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        isDark={isDark}
        isTouch={isTouch}
        onUpdatePrefs={(patch) => setPrefs((p) => ({ ...p, ...patch }))}
        tol={tol}
        onUpdateTol={(patch) => setTol((t) => ({ ...t, ...patch }))}
        savedNames={savedNames}
        savedSpecs={savedSpecs}
        onRenameItem={(code, name) => setSavedNames((prev) => ({ ...prev, [code]: name }))}
        onDeleteItem={(code) => {
          setSavedNames((prev) => {
            const next = { ...prev };
            delete next[code];
            return next;
          });
          setSavedSpecs((prev) => {
            const next = { ...prev };
            delete next[code];
            return next;
          });
        }}
        onClearAllItems={() => {
          setSavedNames({});
          setSavedSpecs({});
        }}
        log={log}
        hist={hist}
        lastBackupTime={lastBackupTime}
        onBackupDone={() => setLastBackupTime(stampBackupTime())}
        onRestoreBackup={handleRestoreBackup}
        onFlash={flash}
        onOpenFeedback={() => setFeedbackOpen(true)}
      />

      <CheatSheetModal open={cheatOpen} onClose={() => setCheatOpen(false)} />
      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onOpenTour={() => setTourOpen(true)}
        onOpenCheatSheet={() => setCheatOpen(true)}
        onOpenPrivacy={() => setPrivacyOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
      />
      <QuickTourModal
        open={tourOpen}
        onClose={() => {
          markTourDone();
          setTourOpen(false);
        }}
      />
      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} onFlash={flash} />
      <InstallGuideModal
        open={installGuideOpen}
        isIOS={pwa.isIOS}
        onClose={() => setInstallGuideOpen(false)}
      />
    </div>
  );
}
