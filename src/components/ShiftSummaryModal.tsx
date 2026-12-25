import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, MapPin, Share2, X } from 'lucide-react';
import {
  auditSummaryToText,
  copyToClipboard,
  fmt,
  fmtDateOrTime,
  fmtDayHeading,
  fmtSigned,
  fmtSignedPct,
  VERDICT_LABELS,
} from '../lib/math';
import { AuditHistoryItem, AuditVerdict } from '../lib/types';

type SummaryScope = 'today' | 'all' | 'deep';

interface ShiftSummaryModalProps {
  open: boolean;
  onClose: () => void;
  hist: AuditHistoryItem[];
  onFlash: (msg: string) => void;
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderSummaryBlob(
  items: AuditHistoryItem[],
  hist: AuditHistoryItem[],
  heading: string,
  subtitle: string
): Promise<Blob | null> {
  const palette = {
    bg: readCssVar('--bg', '#0C0E12'),
    card: readCssVar('--card', '#14171D'),
    sec: readCssVar('--sec', '#1B2029'),
    ink: readCssVar('--ink', '#F4F6F9'),
    muted: readCssVar('--muted', '#9AA4B2'),
    line: readCssVar('--line', '#262D38'),
    ok: readCssVar('--ok', '#22C55E'),
    warn: readCssVar('--warn', '#F59E0B'),
    danger: readCssVar('--danger', '#EF4444'),
    accent: readCssVar('--accent', '#5B9BFF'),
  };

  const verdictHex = (v: AuditVerdict) =>
    v === 'match' ? palette.ok : v === 'close' ? palette.warn : palette.danger;

  const flagged = items.filter((h) => h.v === 'deep');
  const close = items.filter((h) => h.v === 'close');
  const matched = items.filter((h) => h.v === 'match');

  const sections: { title: string; color: string; rows: AuditHistoryItem[] }[] = [];
  if (flagged.length) sections.push({ title: 'Needs recount', color: palette.danger, rows: flagged });
  if (close.length) sections.push({ title: 'Probably fine', color: palette.warn, rows: close });
  if (matched.length) sections.push({ title: 'Matches', color: palette.ok, rows: matched });

  const W = 960;
  const pad = 44;
  const innerPad = 36;
  const contentW = W - pad * 2 - innerPad * 2;

  // Measure pass using a scratch canvas
  const scratch = document.createElement('canvas');
  const mctx = scratch.getContext('2d');
  if (!mctx) return Promise.resolve(null);

  const rowLayouts = sections.map((sec) => {
    const measuredRows = sec.rows.map((h) => {
      const origIdx = hist.findIndex((x) => x.id === h.id);
      const itemNum = hist.length - (origIdx >= 0 ? origIdx : 0);
      const title = h.label || `Item ${itemNum}`;
      const locStr = h.locs && h.locs.length ? h.locs.join(', ') : '';
      const detail = `Expected ${fmt(h.sys)} · Counted ${fmt(h.est)} ${h.u}`;
      const delta = h.diff === 0 ? '' : `${fmtSigned(h.diff)} (${fmtSignedPct(h.pct)})`;
      const when = fmtDateOrTime(h.t);

      mctx.font = 'italic 21px "DM Sans", -apple-system, sans-serif';
      const noteLines = h.note ? wrapText(mctx, `Note: ${h.note}`, contentW) : [];
      const rowH = 66 + (locStr ? 26 : 0) + (noteLines.length ? noteLines.length * 26 + 4 : 0);
      return { h, title, locStr, detail, delta, when, noteLines, rowH };
    });
    const sectionH = 44 + measuredRows.reduce((s, r) => s + r.rowH, 0);
    return { ...sec, measuredRows, sectionH };
  });

  const headerH = 98;
  const statsH = 104;
  const bodyH = rowLayouts.reduce((s, sec, i) => s + sec.sectionH + (i > 0 ? 18 : 0), 0);
  const footerH = 64;
  const cardH = innerPad + headerH + statsH + 22 + bodyH + footerH + 24;
  const H = cardH + pad * 2;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.scale(scale, scale);

  // Outer backdrop
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // Card surface
  const cx = pad;
  const cy = pad;
  const cw = W - pad * 2;
  roundedRect(ctx, cx, cy, cw, cardH, 32);
  ctx.fillStyle = palette.card;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.line;
  ctx.stroke();

  const lx = cx + innerPad;
  const rx = cx + cw - innerPad;
  let y = cy + innerPad;

  // Header
  ctx.fillStyle = palette.accent;
  roundedRect(ctx, lx, y + 2, 10, 44, 5);
  ctx.fill();

  ctx.fillStyle = palette.ink;
  ctx.font = 'bold 34px "Plus Jakarta Sans", "DM Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(heading, lx + 24, y);

  ctx.fillStyle = palette.muted;
  ctx.font = '500 22px "DM Sans", -apple-system, sans-serif';
  ctx.fillText(subtitle, lx + 24, y + 42);

  y += headerH;

  // Stats strip
  const statCols: { label: string; value: string; color: string }[] = [
    { label: 'Checked', value: String(items.length), color: palette.ink },
    { label: 'Matches', value: String(matched.length), color: matched.length ? palette.ok : palette.muted },
    ...(close.length > 0 ? [{ label: 'Close', value: String(close.length), color: palette.warn }] : []),
    { label: 'Recount', value: String(flagged.length), color: flagged.length ? palette.danger : palette.muted },
  ];
  const gap = 14;
  const boxW = (contentW - gap * (statCols.length - 1)) / statCols.length;
  statCols.forEach((st, i) => {
    const bx = lx + i * (boxW + gap);
    roundedRect(ctx, bx, y, boxW, 88, 18);
    ctx.fillStyle = palette.sec;
    ctx.fill();
    ctx.fillStyle = st.color;
    ctx.font = 'bold 36px "DM Sans", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.value, bx + boxW / 2, y + 14);
    ctx.fillStyle = palette.muted;
    ctx.font = '600 18px "DM Sans", -apple-system, sans-serif';
    ctx.fillText(st.label, bx + boxW / 2, y + 58);
  });
  ctx.textAlign = 'left';

  y += statsH + 22;

  // Sections & rows
  rowLayouts.forEach((sec, si) => {
    if (si > 0) y += 18;
    ctx.fillStyle = sec.color;
    ctx.font = 'bold 18px "DM Sans", -apple-system, sans-serif';
    ctx.fillText(`${sec.title.toUpperCase()} (${sec.rows.length})`, lx, y + 8);
    y += 40;

    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx, y);
    ctx.lineTo(rx, y);
    ctx.stroke();

    sec.measuredRows.forEach((r, ri) => {
      if (ri > 0) {
        ctx.strokeStyle = palette.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lx, y);
        ctx.lineTo(rx, y);
        ctx.stroke();
      }
      const rowTop = y + 14;

      // Item name + verdict
      ctx.fillStyle = palette.ink;
      ctx.font = 'bold 25px "DM Sans", -apple-system, sans-serif';
      ctx.textAlign = 'left';
      const maxTitleW = contentW - 165;
      let displayTitle = r.title;
      while (displayTitle.length > 3 && ctx.measureText(displayTitle).width > maxTitleW) {
        displayTitle = `${displayTitle.slice(0, -2)}…`;
      }
      ctx.fillText(displayTitle, lx, rowTop);

      ctx.fillStyle = verdictHex(r.h.v);
      ctx.font = 'bold 20px "DM Sans", -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(VERDICT_LABELS[r.h.v], rx, rowTop + 3);

      // Expected / Counted + time
      const line2Y = rowTop + 31;
      ctx.textAlign = 'left';
      ctx.fillStyle = palette.muted;
      ctx.font = '500 21px "DM Sans", -apple-system, sans-serif';
      const maxDetailW = contentW - 180;
      const detailText = r.delta ? `${r.detail}  ${r.delta}` : r.detail;
      ctx.fillText(r.detail, lx, line2Y, maxDetailW);
      if (r.delta && ctx.measureText(detailText).width <= maxDetailW) {
        const w = ctx.measureText(r.detail).width;
        ctx.fillStyle = verdictHex(r.h.v);
        ctx.font = 'bold 21px "DM Sans", -apple-system, sans-serif';
        ctx.fillText(`  ${r.delta}`, lx + w, line2Y);
      } else if (r.delta) {
        // Put delta safely on right side of line above? No, keep line2 clean by showing it trimmed
        ctx.fillStyle = verdictHex(r.h.v);
        ctx.font = 'bold 19px "DM Sans", -apple-system, sans-serif';
        ctx.fillText(r.delta, lx + Math.min(ctx.measureText(r.detail).width, maxDetailW - 120) + 10, line2Y);
      }

      ctx.fillStyle = palette.muted;
      ctx.font = '500 19px "DM Sans", -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(r.when, rx, line2Y + 1);

      let extraY = line2Y + 26;
      ctx.textAlign = 'left';
      if (r.locStr) {
        ctx.fillStyle = palette.ink;
        ctx.font = '600 19px "DM Sans", -apple-system, sans-serif';
        ctx.fillText(`Loc: ${r.locStr}`, lx, extraY);
        extraY += 26;
      }
      if (r.noteLines.length) {
        ctx.fillStyle = palette.muted;
        ctx.font = 'italic 20px "DM Sans", -apple-system, sans-serif';
        r.noteLines.forEach((nl) => {
          ctx.fillText(nl, lx, extraY + 2);
          extraY += 26;
        });
      }

      y += r.rowH;
    });
  });

  // Footer
  y += 24;
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(lx, y);
  ctx.lineTo(rx, y);
  ctx.stroke();

  const stamp = new Date().toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  ctx.fillStyle = palette.muted;
  ctx.font = '500 19px "DM Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('StackMate · Offline count log', lx, y + 20);
  ctx.textAlign = 'right';
  ctx.fillText(stamp, rx, y + 20);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export const ShiftSummaryModal: React.FC<ShiftSummaryModalProps> = ({ open, onClose, hist, onFlash }) => {
  const todayItems = useMemo(() => hist.filter((h) => fmtDayHeading(h.t) === 'Today'), [hist]);
  const deepCount = useMemo(() => hist.filter((h) => h.v === 'deep').length, [hist]);

  const [scope, setScope] = useState<SummaryScope>(() => (todayItems.length > 0 ? 'today' : 'all'));
  const [copied, setCopied] = useState(false);
  const [savingImg, setSavingImg] = useState(false);

  useEffect(() => {
    if (open) {
      setScope(todayItems.length > 0 ? 'today' : 'all');
      setCopied(false);
    }
  }, [open, todayItems.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const scopedItems = useMemo(() => {
    if (scope === 'today') return todayItems;
    if (scope === 'deep') return hist.filter((h) => h.v === 'deep');
    return hist;
  }, [scope, hist, todayItems]);

  const stats = useMemo(() => {
    const matched = scopedItems.filter((h) => h.v === 'match');
    const close = scopedItems.filter((h) => h.v === 'close');
    const flagged = scopedItems.filter((h) => h.v === 'deep');
    return { matched, close, flagged };
  }, [scopedItems]);

  const heading = scope === 'deep' ? 'Recount list' : scope === 'today' ? 'Shift summary' : 'Audit summary';
  const subtitle = useMemo(() => {
    if (scope === 'today') {
      return new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
    }
    if (scopedItems.length === 0) return 'No saved counts';
    const times = scopedItems.map((h) => h.t).filter(Boolean);
    if (!times.length) return `${scopedItems.length} saved items`;
    const minD = new Date(Math.min(...times));
    const maxD = new Date(Math.max(...times));
    const fmtOpts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
    const a = minD.toLocaleDateString([], fmtOpts);
    const b = maxD.toLocaleDateString([], fmtOpts);
    return a === b ? a : `${minD.toLocaleDateString([], { month: 'short', day: 'numeric' })} to ${b}`;
  }, [scope, scopedItems]);

  if (!open) return null;

  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof File !== 'undefined';

  const handleSaveImage = async () => {
    if (!scopedItems.length || savingImg) return;
    setSavingImg(true);
    try {
      const blob = await renderSummaryBlob(scopedItems, hist, heading, subtitle);
      if (!blob) {
        onFlash('Could not create image');
        return;
      }
      const filename = `stackmate-summary-${new Date().toISOString().slice(0, 10)}.png`;
      if (canShareFiles) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: heading });
            return;
          } catch {
            // User canceled share or browser declined file share -> fall back to download
          }
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onFlash('Summary image saved');
    } finally {
      setSavingImg(false);
    }
  };

  const handleCopyText = async () => {
    if (!scopedItems.length) return;
    await copyToClipboard(auditSummaryToText(scopedItems));
    setCopied(true);
    onFlash('Summary copied');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const verdictColor = (v: AuditVerdict) =>
    v === 'match' ? 'var(--ok)' : v === 'close' ? 'var(--warn)' : 'var(--danger)';

  const groups: { title: string; color: string; rows: AuditHistoryItem[] }[] = [];
  if (stats.flagged.length) groups.push({ title: 'Needs recount', color: 'var(--danger)', rows: stats.flagged });
  if (stats.close.length) groups.push({ title: 'Probably fine', color: 'var(--warn)', rows: stats.close });
  if (stats.matched.length) groups.push({ title: 'Matches', color: 'var(--ok)', rows: stats.matched });

  const showScopeBar = (todayItems.length > 0 && todayItems.length < hist.length) || deepCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-summary-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] my-auto flex flex-col gap-3 anim-enter">
        {/* Controls outside the screenshot card */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-medium text-white/75">
            Ready to screenshot or save
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close summary"
            className="w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {showScopeBar && (
          <div
            className={`seg-track grid gap-1 ${
              todayItems.length > 0 && todayItems.length < hist.length && deepCount > 0
                ? 'grid-cols-3'
                : 'grid-cols-2'
            }`}
            role="tablist"
            aria-label="Summary range"
          >
            {todayItems.length > 0 && todayItems.length < hist.length && (
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'today'}
                data-active={scope === 'today'}
                onClick={() => setScope('today')}
                className="seg-btn min-h-[36px] text-xs font-semibold whitespace-nowrap"
              >
                Today ({todayItems.length})
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'all'}
              data-active={scope === 'all'}
              onClick={() => setScope('all')}
              className="seg-btn min-h-[36px] text-xs font-semibold whitespace-nowrap"
            >
              All ({hist.length})
            </button>
            {deepCount > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'deep'}
                data-active={scope === 'deep'}
                onClick={() => setScope('deep')}
                className="seg-btn min-h-[36px] text-xs font-semibold whitespace-nowrap"
              >
                Recount ({deepCount})
              </button>
            )}
          </div>
        )}

        {/* Screenshot-ready proof card */}
        <div
          className="rounded-3xl p-5 border max-h-[68vh] overflow-y-auto overscroll-contain"
          style={{ backgroundColor: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-1.5 h-10 rounded-full shrink-0 mt-0.5"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            <div className="min-w-0 flex-1">
              <h2 id="shift-summary-title" className="text-xl font-extrabold tracking-tight leading-tight">
                {heading}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                {subtitle}
              </p>
            </div>
          </div>

          {/* KPI strip */}
          <div
            className={`mt-4 grid gap-2 ${stats.close.length > 0 ? 'grid-cols-4' : 'grid-cols-3'}`}
          >
            <div className="rounded-2xl py-2.5 px-2 text-center" style={{ backgroundColor: 'var(--sec)' }}>
              <div className="font-num text-2xl font-extrabold leading-none">{scopedItems.length}</div>
              <div className="text-[11px] font-semibold mt-1" style={{ color: 'var(--muted)' }}>
                Checked
              </div>
            </div>
            <div className="rounded-2xl py-2.5 px-2 text-center" style={{ backgroundColor: 'var(--sec)' }}>
              <div
                className="font-num text-2xl font-extrabold leading-none"
                style={{ color: stats.matched.length ? 'var(--ok)' : 'var(--muted)' }}
              >
                {stats.matched.length}
              </div>
              <div className="text-[11px] font-semibold mt-1" style={{ color: 'var(--muted)' }}>
                Matches
              </div>
            </div>
            {stats.close.length > 0 && (
              <div className="rounded-2xl py-2.5 px-2 text-center" style={{ backgroundColor: 'var(--sec)' }}>
                <div className="font-num text-2xl font-extrabold leading-none" style={{ color: 'var(--warn)' }}>
                  {stats.close.length}
                </div>
                <div className="text-[11px] font-semibold mt-1" style={{ color: 'var(--muted)' }}>
                  Close
                </div>
              </div>
            )}
            <div className="rounded-2xl py-2.5 px-2 text-center" style={{ backgroundColor: 'var(--sec)' }}>
              <div
                className="font-num text-2xl font-extrabold leading-none"
                style={{ color: stats.flagged.length ? 'var(--danger)' : 'var(--muted)' }}
              >
                {stats.flagged.length}
              </div>
              <div className="text-[11px] font-semibold mt-1" style={{ color: 'var(--muted)' }}>
                Recount
              </div>
            </div>
          </div>

          {/* Itemized list */}
          {scopedItems.length === 0 ? (
            <p className="mt-5 text-sm text-center py-4" style={{ color: 'var(--muted)' }}>
              No counts in this range.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {groups.map((grp) => (
                <div key={grp.title}>
                  <div
                    className="text-[11px] font-bold uppercase tracking-wider mb-1.5"
                    style={{ color: grp.color }}
                  >
                    {grp.title} ({grp.rows.length})
                  </div>
                  <div className="divide-y border-t" style={{ borderColor: 'var(--line)' }}>
                    {grp.rows.map((h) => {
                      const origIdx = hist.findIndex((item) => item.id === h.id);
                      const itemNum = hist.length - (origIdx >= 0 ? origIdx : 0);
                      return (
                        <div key={h.id} className="py-2.5" style={{ borderColor: 'var(--line)' }}>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-bold truncate">
                              {h.label || `Item ${itemNum}`}
                            </span>
                            <span
                              className="text-[11px] font-bold shrink-0 whitespace-nowrap"
                              style={{ color: verdictColor(h.v) }}
                            >
                              {VERDICT_LABELS[h.v]}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-baseline justify-between gap-2 text-xs font-num">
                            <div className="min-w-0" style={{ color: 'var(--muted)' }}>
                              <span>
                                Expected {fmt(h.sys)} · Counted {fmt(h.est)} {h.u}
                              </span>
                              {h.diff !== 0 && (
                                <span className="ml-1.5 font-semibold" style={{ color: verdictColor(h.v) }}>
                                  {fmtSigned(h.diff)} ({fmtSignedPct(h.pct)})
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] shrink-0 whitespace-nowrap" style={{ color: 'var(--muted)' }}>
                              {fmtDateOrTime(h.t)}
                            </span>
                          </div>
                          {h.locs && h.locs.length > 0 && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-num font-semibold">
                              <MapPin className="w-3 h-3 opacity-70" />
                              <span>{h.locs.join(', ')}</span>
                            </div>
                          )}
                          {h.note && (
                            <div className="mt-0.5 text-[11px] italic leading-snug" style={{ color: 'var(--muted)' }}>
                              Note: {h.note}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Proof card footer */}
          <div
            className="mt-4 pt-3 border-t flex items-center justify-between gap-2 text-[11px]"
            style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
          >
            <span>StackMate · Offline count log</span>
            <span className="font-num whitespace-nowrap">
              {new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </span>
          </div>
        </div>

        {/* Actions outside the screenshot frame */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!scopedItems.length || savingImg}
            onClick={handleSaveImage}
            className="min-h-[46px] px-4 rounded-full font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
          >
            {canShareFiles ? <Share2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            {savingImg ? 'Preparing...' : 'Save image'}
          </button>
          <button
            type="button"
            disabled={!scopedItems.length}
            onClick={handleCopyText}
            className="min-h-[46px] px-4 rounded-full font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40 border"
            style={{ backgroundColor: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy text'}
          </button>
        </div>
      </div>
    </div>
  );
};
