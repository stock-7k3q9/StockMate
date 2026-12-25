import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';

interface CheatSheetModalProps {
  open: boolean;
  onClose: () => void;
}

type QrFn = (typeNumber: number, errorCorrectionLevel: string) => {
  addData: (data: string) => void;
  make: () => void;
  createSvgTag: (opts: { cellSize: number; margin: number; scalable: boolean }) => string;
};

let qrPromise: Promise<QrFn> | null = null;
function loadQr(): Promise<QrFn> {
  const w = window as unknown as { qrcode?: QrFn };
  if (w.qrcode) return Promise.resolve(w.qrcode);
  if (qrPromise) return qrPromise;
  qrPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/qr.js';
    s.onload = () => (w.qrcode ? resolve(w.qrcode) : reject(new Error('qr')));
    s.onerror = () => {
      qrPromise = null;
      reject(new Error('qr'));
    };
    document.head.appendChild(s);
  });
  return qrPromise;
}

const PUBLISHED_URL = 'https://stackmate.ai.studio/';

export const CheatSheetModal: React.FC<CheatSheetModalProps> = ({ open, onClose }) => {
  const [qrSvg, setQrSvg] = useState<string>('');
  const isPreviewHost =
    typeof window !== 'undefined' &&
    (/^(ais-(dev|pre)-|localhost$|127\.0\.0\.1$)/i.test(window.location.hostname));
  const appUrl =
    typeof window !== 'undefined'
      ? isPreviewHost
        ? PUBLISHED_URL
        : window.location.origin + '/'
      : PUBLISHED_URL;

  useEffect(() => {
    if (!open) return;
    let active = true;
    loadQr()
      .then((qrcode) => {
        if (!active) return;
        const qr = qrcode(0, 'M');
        qr.addData(appUrl);
        qr.make();
        setQrSvg(qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }));
      })
      .catch(() => setQrSvg(''));
    return () => {
      active = false;
    };
  }, [open, appUrl]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Printable cheat sheet"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[820px] my-auto">
        <div className="no-print mb-3 flex items-center justify-between gap-2 text-white">
          <span className="text-sm font-medium">One-page Letter cheat sheet ready to print or share.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] px-4 rounded-xl bg-white text-slate-900 font-semibold text-sm flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cheat sheet"
              className="w-[42px] h-[42px] rounded-xl bg-white/20 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <article className="print-sheet bg-white text-[#161B22] rounded-2xl p-6 sm:p-10 shadow-2xl">
          <header className="flex items-center gap-4 border-b-[3px] border-[#2C5896] pb-4 mb-6">
            <img src="/icon-192.png" alt="StackMate" className="w-14 h-14 rounded-xl shrink-0" referrerPolicy="no-referrer" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#161B22]">StackMate</h1>
              <p className="text-sm text-[#575F6B] mt-0.5">Count pallets quickly. Compare expected vs. counted. Works offline.</p>
            </div>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_1fr] gap-7">
            <div className="space-y-5 text-sm leading-relaxed">
              <div>
                <h2 className="text-xs font-bold tracking-wider uppercase text-[#2C5896] mb-2">Count a pallet</h2>
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>Scan the barcode or type an optional product name.</li>
                  <li>Enter <strong>Cases per layer</strong>, <strong>Full layers</strong>, and any <strong>Partial layer</strong>.</li>
                  <li>Tap <strong>Add to tally</strong> to keep a running total across pallets.</li>
                  <li>Tap <strong>Compare</strong> to send the pallet directly to Audit.</li>
                </ol>
              </div>

              <div>
                <h2 className="text-xs font-bold tracking-wider uppercase text-[#2C5896] mb-2">Audit an item</h2>
                <ol className="list-decimal pl-5 space-y-1.5">
                  <li>Enter the <strong>expected</strong> quantity and pick Cases, Packs, or Items.</li>
                  <li>Scan or enter each pallet. Tap <strong>Location</strong> to scan or type where it sits.</li>
                  <li>Read the verdict, then tap <strong>Save &amp; next</strong> to log it.</li>
                  <li>Use <strong>Recount</strong> from Saved items to replace an old count after verifying.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-[#C9D0DA] p-3.5 space-y-1 text-xs">
                <div><strong className="text-[#196B42] inline-block w-28">Matches</strong> Exact match with expected quantity.</div>
                <div><strong className="text-[#885207] inline-block w-28">Probably fine</strong> Within normal pallet estimating error.</div>
                <div><strong className="text-[#AA2418] inline-block w-28">Count again</strong> Too far off to be an estimate gap.</div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-[#2C5896] p-4 text-center">
                {qrSvg ? (
                  <div
                    className="w-40 h-40 mx-auto"
                    aria-label="QR code to open StackMate"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                ) : (
                  <div className="w-40 h-40 mx-auto flex items-center justify-center text-xs text-[#575F6B] border border-dashed border-[#C9D0DA] rounded-xl">
                    QR code ready when printed
                  </div>
                )}
                <div className="mt-2 font-bold text-sm">Scan to open on any phone</div>
                <div className="text-[11px] text-[#575F6B] break-all mt-0.5">{appUrl}</div>
              </div>

              <div className="rounded-xl border border-[#C9D0DA] p-3.5 text-xs space-y-1">
                <h2 className="font-bold text-[#2C5896] uppercase tracking-wider mb-1">Save to home screen</h2>
                <p><strong>iPhone:</strong> Share button, then Add to Home Screen.</p>
                <p><strong>Android:</strong> Menu (⋮), then Install app.</p>
              </div>

              <div className="rounded-xl border border-[#C9D0DA] p-3.5 text-xs space-y-1">
                <h2 className="font-bold text-[#2C5896] uppercase tracking-wider mb-1">Good to know</h2>
                <ul className="list-disc pl-4 space-y-1">
                  <li>All counts stay private on your phone.</li>
                  <li>Export a backup from Settings now and then.</li>
                  <li>Scanned names and cases per layer are remembered automatically.</li>
                </ul>
              </div>
            </div>
          </div>

          <footer className="mt-6 pt-3 border-t border-[#E3E7ED] text-[11px] text-[#575F6B]">
            StackMate · Estimates only. Always verify damaged, mixed, or unusual pallets by hand.
          </footer>
        </article>
      </div>
    </div>
  );
};
