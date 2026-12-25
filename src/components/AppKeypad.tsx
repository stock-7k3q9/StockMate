import React, { useEffect, useRef } from 'react';
import { Delete } from 'lucide-react';
import { PadTarget } from '../lib/types';

interface AppKeypadProps {
  target: PadTarget | null;
  fresh: boolean;
  isLast: boolean;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onNext: () => void;
  onClose: () => void;
  onHeightChange: (h: number) => void;
  splitSide?: 'left' | 'right' | 'full';
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const AppKeypad: React.FC<AppKeypadProps> = ({
  target,
  isLast,
  onDigit,
  onBackspace,
  onNext,
  onClose,
  onHeightChange,
  splitSide = 'full',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!target) {
      onHeightChange(0);
      return;
    }
    const update = () => {
      const h = ref.current?.offsetHeight || 0;
      onHeightChange(h);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [target, onHeightChange]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        onDigit(e.key);
      } else if (e.key === '.' && target.allowDecimal) {
        e.preventDefault();
        onDigit('.');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        onBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onNext();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onDigit, onBackspace, onNext, onClose]);

  if (!target) return null;

  const buzz = () => {
    try {
      if (navigator.vibrate) navigator.vibrate(8);
    } catch {
      // ignore
    }
  };

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Number pad"
      onMouseDown={(e) => e.preventDefault()}
      className={`no-print fixed bottom-0 z-40 border-t px-3 pt-2.5 safe-bottom shadow-[0_-10px_28px_rgba(0,0,0,0.12)] ${
        splitSide === 'left'
          ? 'left-0 w-1/2 border-r'
          : splitSide === 'right'
          ? 'right-0 w-1/2 border-l'
          : 'left-0 right-0'
      }`}
      style={{
        backgroundColor: 'var(--card)',
        borderColor: 'var(--line)',
      }}
    >
      <div className="max-w-[460px] mx-auto pb-2.5">
        <div className="flex items-center justify-between px-1 pb-2 text-xs" style={{ color: 'var(--muted)' }}>
          <span className="truncate font-medium">{target.label}</span>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold px-2 py-0.5 rounded-md hover:opacity-80 whitespace-nowrap"
            style={{ color: 'var(--accent)' }}
          >
            Hide
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                buzz();
                onDigit(k);
              }}
              className="min-h-[48px] rounded-xl font-num text-[22px] font-semibold active:scale-[0.97] active:opacity-80 transition-transform"
              style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            aria-label="Delete"
            onClick={() => {
              buzz();
              onBackspace();
            }}
            className="min-h-[48px] rounded-xl flex items-center justify-center active:scale-[0.97] active:opacity-80 transition-transform"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <Delete className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => {
              buzz();
              onDigit('0');
            }}
            className="min-h-[48px] rounded-xl font-num text-[22px] font-semibold active:scale-[0.97] active:opacity-80 transition-transform"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            0
          </button>
          <button
            type="button"
            onClick={() => {
              buzz();
              onNext();
            }}
            className="min-h-[48px] rounded-xl text-[15px] font-semibold active:scale-[0.97] active:opacity-85 transition-transform"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
          >
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};
