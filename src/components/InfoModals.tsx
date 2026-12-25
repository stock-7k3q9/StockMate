import React, { useEffect, useState } from 'react';
import { Copy, MessageSquarePlus, Printer, ShieldCheck, X } from 'lucide-react';
import { APP_VERSION, copyToClipboard } from '../lib/math';

// Set your email or form link here whenever you're ready to receive submissions directly.
const FEEDBACK_EMAIL = '';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  onOpenTour: () => void;
  onOpenCheatSheet: () => void;
  onOpenPrivacy: () => void;
  onOpenFeedback: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({
  open,
  onClose,
  onOpenTour,
  onOpenCheatSheet,
  onOpenPrivacy,
  onOpenFeedback,
}) => {
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl p-6 shadow-2xl anim-enter"
        style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="help-title" className="text-xl font-bold tracking-tight">How it works</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="w-10 h-10 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-sm leading-relaxed">
          <div>
            <h3 className="font-bold mb-1">Count</h3>
            <p style={{ color: 'var(--muted)' }}>
              Enter cases per full layer, full layers, and any loose partial layer on top. Tap{' '}
              <strong style={{ color: 'var(--ink)' }}>Add to tally</strong> for a running total across pallets, or{' '}
              <strong style={{ color: 'var(--ink)' }}>Compare</strong> to send the pallet straight into Audit.
            </p>
          </div>

          <div>
            <h3 className="font-bold mb-1">Audit</h3>
            <p style={{ color: 'var(--muted)' }}>
              Enter the expected total, choose its unit (Cases, Packs, or Items), and count every pallet holding that item.
              Counting stock when expected is <strong style={{ color: 'var(--ink)' }}>0</strong> always flags{' '}
              <strong style={{ color: 'var(--ink)' }}>Count again</strong>. Every non-matching saved entry can be recounted in place.
            </p>
          </div>

          <div>
            <h3 className="font-bold mb-1">Barcode memory</h3>
            <p style={{ color: 'var(--muted)' }}>
              Tap the scan icon beside Product or Label. Give a barcode a name once and the app remembers both the name and its
              cases-per-layer and packaging setup on this device.
            </p>
          </div>

          <div className="pt-3 border-t flex flex-wrap gap-2.5" style={{ borderColor: 'var(--line)' }}>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTour();
              }}
              className="min-h-[42px] px-4 rounded-xl text-xs font-semibold"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              Show quick tour
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCheatSheet();
              }}
              className="min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <Printer className="w-3.5 h-3.5" />
              Print cheat sheet
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFeedback();
              }}
              className="min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Suggest a change
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrivacy();
              }}
              className="min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface QuickTourModalProps {
  open: boolean;
  onClose: () => void;
}

export const QuickTourModal: React.FC<QuickTourModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  const steps = [
    {
      title: 'Count pallets in seconds',
      body: 'Enter cases per layer, full layers, and partial cases using the built-in keypad or + / − buttons.',
    },
    {
      title: 'Scan barcodes to remember pallet setup',
      body: 'Scan an item once and name it. Next time, its name and packaging fill in automatically.',
    },
    {
      title: 'Compare & recount',
      body: 'Send any pallet to Audit to see whether a gap is estimating error or worth recounting. Install to your home screen for offline use.',
    },
  ];

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 shadow-2xl anim-enter"
        style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
      >
        <h2 id="tour-title" className="text-xl font-bold tracking-tight mb-4">Quick tour</h2>
        <ol className="space-y-4 mb-6">
          {steps.map((s, idx) => (
            <li key={s.title} className="flex items-start gap-3">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center font-num text-sm font-bold shrink-0 mt-0.5"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                {idx + 1}
              </span>
              <div>
                <div className="font-semibold text-[15px]">{s.title}</div>
                <p className="text-xs leading-relaxed mt-0.5" style={{ color: 'var(--muted)' }}>
                  {s.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl font-semibold text-sm active:scale-[0.98] transition-transform"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
        >
          Get started
        </button>
      </div>
    </div>
  );
};

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 shadow-2xl anim-enter"
        style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="privacy-title" className="text-xl font-bold tracking-tight">Privacy</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy"
            className="w-10 h-10 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
          <p>
            <strong style={{ color: 'var(--ink)' }}>Everything stays on this device.</strong> StackMate has no user
            accounts, no analytics, no advertising trackers, and no cloud database.
          </p>
          <p>
            Your tally, audit history, preferences, and remembered barcode names/specs are stored exclusively in your browser&rsquo;s
            local storage on your phone or computer.
          </p>
          <p>
            <strong style={{ color: 'var(--ink)' }}>Camera access:</strong> When you tap the scan button, camera video frames are
            processed locally in memory on your device to read barcodes. Nothing is recorded or uploaded anywhere.
          </p>
          <p>
            If you clear your browser data or switch phones, export a backup file from Settings first so you can restore your records.
          </p>
          <p className="text-xs font-num pt-2">
            Version {APP_VERSION} · © {new Date().getFullYear()} StackMate. All rights reserved.
          </p>
          <p className="text-[11px] leading-relaxed">
            Bundled barcode/QR helper libraries (ZXing, QR.js) remain under their respective open-source licenses.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[48px] rounded-xl font-semibold text-sm"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
        >
          Close
        </button>
      </div>
    </div>
  );
};

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
  onFlash: (msg: string) => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ open, onClose, onFlash }) => {
  const [kind, setKind] = useState<'idea' | 'bug' | 'layout'>('idea');
  const [message, setMessage] = useState('');
  const [includeDevice, setIncludeDevice] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = message.trim();
  const buildBody = () => {
    const label = kind === 'idea' ? 'Feature idea' : kind === 'bug' ? 'Bug report' : 'Layout / phone fit';
    const meta = includeDevice
      ? `\n\n---\nVersion: ${APP_VERSION}\nScreen: ${window.innerWidth}×${window.innerHeight}`
      : '';
    return `[${label}] StackMate\n\n${trimmed}${meta}`;
  };

  const handleCopy = async () => {
    if (!trimmed) return;
    await copyToClipboard(buildBody());
    setCopied(true);
    onFlash('Suggestion copied');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const mailtoHref =
    FEEDBACK_EMAIL && trimmed
      ? `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(`StackMate: ${kind}`)}&body=${encodeURIComponent(buildBody())}`
      : '';

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[432px] max-h-[85vh] overflow-y-auto overscroll-contain rounded-3xl p-5 shadow-2xl anim-enter"
        style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="feedback-title" className="text-lg font-bold tracking-tight">Suggest a change</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback"
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--muted)' }}>
          Share an idea, report a bug, or flag anything that looks off on your phone. Nothing is sent automatically.
        </p>

        <div className="seg-track grid grid-cols-3 gap-1 mb-3" role="group" aria-label="Feedback category">
          {(
            [
              ['idea', 'Idea'],
              ['bug', 'Bug'],
              ['layout', 'Layout'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              data-active={kind === key}
              onClick={() => setKind(key)}
              className="seg-btn min-h-[36px] text-xs font-semibold"
            >
              {label}
            </button>
          ))}
        </div>

        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="What would make counting or auditing faster?"
          maxLength={600}
          className="field-input w-full min-h-[110px] p-3 text-sm leading-relaxed"
        />

        <label className="mt-2.5 flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeDevice}
            onChange={(e) => setIncludeDevice(e.target.checked)}
            className="w-4 h-4 accent-current shrink-0"
            style={{ accentColor: 'var(--accent)' }}
          />
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            Include screen size &amp; app version (helps fix phone layout issues)
          </span>
        </label>

        <div className="mt-4 grid grid-cols-1 gap-2">
          {mailtoHref ? (
            <a
              href={mailtoHref}
              className="min-h-[46px] px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              Send email
            </a>
          ) : (
            <button
              type="button"
              disabled={!trimmed}
              onClick={handleCopy}
              className="min-h-[46px] px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <Copy className="w-4 h-4" />
              {copied ? 'Copied. Paste into text or email' : 'Copy suggestion'}
            </button>
          )}
          {!FEEDBACK_EMAIL && (
            <p className="text-[11px] text-center leading-snug" style={{ color: 'var(--muted)' }}>
              Paste the copied note into a text, email, or message to share your idea.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

