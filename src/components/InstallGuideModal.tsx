import React from 'react';
import { Download, Share, X } from 'lucide-react';

interface InstallGuideModalProps {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ open, isIOS, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 shadow-2xl anim-enter"
        style={{ backgroundColor: 'var(--card)', color: 'var(--ink)' }}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <img
              src="/icon-192.png"
              alt="StackMate icon"
              className="w-11 h-11 rounded-xl shrink-0"
              referrerPolicy="no-referrer"
            />
            <div>
              <h2 id="install-guide-title" className="text-lg font-bold leading-tight">
                Add to home screen
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                Works offline like a native app
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-sm leading-relaxed">
          <div className={`p-3.5 rounded-2xl ${isIOS ? 'ring-1' : ''}`} style={{ backgroundColor: 'var(--sec)', borderColor: 'var(--accent)' }}>
            <div className="font-semibold flex items-center gap-2 mb-1.5">
              <Share className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              iPhone &amp; iPad (Safari)
            </div>
            <ol className="list-decimal pl-5 space-y-1 text-[13px]" style={{ color: 'var(--muted)' }}>
              <li>Tap the <strong style={{ color: 'var(--ink)' }}>Share</strong> button in Safari&rsquo;s toolbar.</li>
              <li>Scroll down and choose <strong style={{ color: 'var(--ink)' }}>Add to Home Screen</strong>.</li>
              <li>Tap <strong style={{ color: 'var(--ink)' }}>Add</strong>. It opens full-screen and works offline.</li>
            </ol>
          </div>

          <div className={`p-3.5 rounded-2xl ${!isIOS ? 'ring-1' : ''}`} style={{ backgroundColor: 'var(--sec)' }}>
            <div className="font-semibold flex items-center gap-2 mb-1.5">
              <Download className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Android (Chrome / Edge / Samsung)
            </div>
            <ol className="list-decimal pl-5 space-y-1 text-[13px]" style={{ color: 'var(--muted)' }}>
              <li>Tap the browser menu (<strong style={{ color: 'var(--ink)' }}>⋮</strong>).</li>
              <li>Tap <strong style={{ color: 'var(--ink)' }}>Install app</strong> or <strong style={{ color: 'var(--ink)' }}>Add to Home screen</strong>.</li>
              <li>Confirm to add StackMate right next to your other apps.</li>
            </ol>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[48px] rounded-xl font-semibold text-sm active:scale-[0.98] transition-transform"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
        >
          Got it
        </button>
      </div>
    </div>
  );
};
