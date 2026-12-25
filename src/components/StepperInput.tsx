import React, { useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { DensityMode } from '../lib/types';

interface StepperInputProps {
  id: string;
  label: string;
  value: string;
  min?: number;
  placeholder?: string;
  hint?: string;
  density: DensityMode;
  useAppPad: boolean;
  padActive: boolean;
  padFresh: boolean;
  compactTrio?: boolean;
  tile?: boolean;
  onChange: (value: string) => void;
  onActivatePad?: () => void;
  onEnterNext?: () => void;
}

export const StepperInput: React.FC<StepperInputProps> = ({
  id,
  label,
  value,
  min = 0,
  placeholder,
  hint,
  density,
  useAppPad,
  padActive,
  padFresh,
  compactTrio = false,
  tile = false,
  onChange,
  onActivatePad,
  onEnterNext,
}) => {
  const holdTimer = useRef<number>(0);
  const repeatTimer = useRef<number>(0);
  const heldRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  const isAtMin = (raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    return Number.isFinite(parsed) && parsed <= min;
  };
  const atMin = isAtMin(value);

  const step = (delta: number) => {
    const current = valueRef.current === '' ? 0 : Number(valueRef.current);
    const base = Number.isFinite(current) ? current : 0;
    const next = Math.max(min, base + delta);
    if (next === base) {
      stopHold();
      return;
    }
    onChange(String(next));
  };

  const stopHold = () => {
    window.clearTimeout(holdTimer.current);
    window.clearInterval(repeatTimer.current);
    holdTimer.current = 0;
    repeatTimer.current = 0;
  };

  const startHold = (delta: number) => {
    if (delta < 0 && isAtMin(valueRef.current)) return;
    heldRef.current = false;
    try {
      if (navigator.vibrate) navigator.vibrate(8);
    } catch {
      // ignore
    }
    stopHold();
    holdTimer.current = window.setTimeout(() => {
      heldRef.current = true;
      repeatTimer.current = window.setInterval(() => step(delta), 90);
    }, 420);
  };

  const handleBtnClick = (delta: number) => {
    if (heldRef.current) {
      heldRef.current = false;
      return;
    }
    step(delta);
  };

  const compactGrid = density === 'compact' && compactTrio;

  if (tile) {
    return (
      <div
        className="surface-card min-w-0 p-2.5 flex flex-col justify-between transition-shadow"
        style={{
          borderRadius: '18px',
          borderColor: padActive ? 'var(--accent)' : 'var(--line)',
          boxShadow: padActive ? '0 0 0 3px color-mix(in srgb, var(--accent) 24%, transparent)' : undefined,
          backgroundColor: padActive && padFresh ? 'color-mix(in srgb, var(--accent) 9%, var(--card))' : 'var(--card)',
        }}
      >
        <label
          htmlFor={id}
          className="block text-[12px] font-medium text-center leading-tight truncate"
          style={{ color: 'var(--muted)' }}
        >
          {label}
        </label>
        <input
          id={id}
          type={useAppPad ? 'text' : 'number'}
          inputMode={useAppPad ? 'none' : 'numeric'}
          readOnly={useAppPad}
          min={min}
          step={1}
          value={value}
          placeholder={placeholder || '0'}
          onFocus={(e) => {
            if (useAppPad) {
              onActivatePad?.();
            } else {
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
            if (useAppPad) onActivatePad?.();
          }}
          onChange={(e) => {
            if (!useAppPad) onChange(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !useAppPad) {
              e.preventDefault();
              onEnterNext?.();
            }
          }}
          className="w-full bg-transparent border-0 outline-none text-center font-num text-[34px] sm:text-[38px] font-bold leading-none py-2.5 min-w-0 placeholder:opacity-30"
          style={{ color: 'var(--ink)' }}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={atMin}
            aria-label={`Decrease ${label.toLowerCase()}`}
            onMouseDown={(e) => {
              if (padActive) e.preventDefault();
            }}
            onPointerDown={() => startHold(-1)}
            onPointerUp={stopHold}
            onPointerCancel={stopHold}
            onPointerLeave={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => handleBtnClick(-1)}
            className="min-h-[38px] rounded-xl flex items-center justify-center select-none active:scale-[0.96] active:opacity-80 disabled:opacity-30 disabled:cursor-not-allowed disabled:active:scale-100 transition-all"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <Minus className="w-4 h-4" strokeWidth={2.25} />
          </button>
          <button
            type="button"
            aria-label={`Increase ${label.toLowerCase()}`}
            onMouseDown={(e) => {
              if (padActive) e.preventDefault();
            }}
            onPointerDown={() => startHold(1)}
            onPointerUp={stopHold}
            onPointerCancel={stopHold}
            onPointerLeave={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => handleBtnClick(1)}
            className="min-h-[38px] rounded-xl flex items-center justify-center select-none active:scale-[0.96] active:opacity-80 transition-transform"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <Plus className="w-4 h-4" strokeWidth={2.25} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className={`block font-semibold mb-1.5 ${
          compactGrid ? 'text-[12px] text-center leading-tight min-h-[1.3em] truncate' : 'text-sm leading-snug'
        }`}
        style={compactGrid ? { color: 'var(--muted)' } : undefined}
      >
        {label}
      </label>

      {compactGrid ? (
        <div className="grid grid-cols-2 gap-1.5">
          <input
            id={id}
            type={useAppPad ? 'text' : 'number'}
            inputMode={useAppPad ? 'none' : 'numeric'}
            readOnly={useAppPad}
            min={min}
            step={1}
            value={value}
            placeholder={placeholder}
            data-pad-active={padActive ? 'true' : undefined}
            data-pad-fresh={padActive && padFresh ? 'true' : undefined}
            onFocus={(e) => {
              if (useAppPad) {
                onActivatePad?.();
              } else {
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
              if (useAppPad) onActivatePad?.();
            }}
            onChange={(e) => {
              if (!useAppPad) onChange(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !useAppPad) {
                e.preventDefault();
                onEnterNext?.();
              }
            }}
            className="col-span-2 field-input h-[46px] px-2 text-center font-num text-xl font-semibold min-w-0"
          />
          <button
            type="button"
            disabled={atMin}
            aria-label={`Decrease ${label.toLowerCase()}`}
            onMouseDown={(e) => {
              if (padActive) e.preventDefault();
            }}
            onPointerDown={() => startHold(-1)}
            onPointerUp={stopHold}
            onPointerCancel={stopHold}
            onPointerLeave={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => handleBtnClick(-1)}
            className="min-h-[42px] rounded-xl flex items-center justify-center select-none active:scale-[0.96] active:opacity-80 disabled:opacity-35 disabled:cursor-not-allowed disabled:active:scale-100 transition-all"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <Minus className="w-5 h-5" strokeWidth={2.25} />
          </button>
          <button
            type="button"
            aria-label={`Increase ${label.toLowerCase()}`}
            onMouseDown={(e) => {
              if (padActive) e.preventDefault();
            }}
            onPointerDown={() => startHold(1)}
            onPointerUp={stopHold}
            onPointerCancel={stopHold}
            onPointerLeave={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => handleBtnClick(1)}
            className="min-h-[42px] rounded-xl flex items-center justify-center select-none active:scale-[0.96] active:opacity-80 transition-transform"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <Plus className="w-5 h-5" strokeWidth={2.25} />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[50px_1fr_50px] gap-2 items-center">
          <button
            type="button"
            disabled={atMin}
            aria-label={`Decrease ${label.toLowerCase()}`}
            onMouseDown={(e) => {
              if (padActive) e.preventDefault();
            }}
            onPointerDown={() => startHold(-1)}
            onPointerUp={stopHold}
            onPointerCancel={stopHold}
            onPointerLeave={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => handleBtnClick(-1)}
            className="h-[52px] w-[50px] rounded-xl flex items-center justify-center select-none active:scale-[0.96] active:opacity-80 disabled:opacity-35 disabled:cursor-not-allowed disabled:active:scale-100 transition-all"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <Minus className="w-5 h-5" strokeWidth={2.25} />
          </button>
          <input
            id={id}
            type={useAppPad ? 'text' : 'number'}
            inputMode={useAppPad ? 'none' : 'numeric'}
            readOnly={useAppPad}
            min={min}
            step={1}
            value={value}
            placeholder={placeholder}
            data-pad-active={padActive ? 'true' : undefined}
            data-pad-fresh={padActive && padFresh ? 'true' : undefined}
            onFocus={(e) => {
              if (useAppPad) {
                onActivatePad?.();
              } else {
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
              if (useAppPad) onActivatePad?.();
            }}
            onChange={(e) => {
              if (!useAppPad) onChange(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !useAppPad) {
                e.preventDefault();
                onEnterNext?.();
              }
            }}
            className="field-input h-[52px] px-3 text-center font-num text-xl font-semibold min-w-0"
          />
          <button
            type="button"
            aria-label={`Increase ${label.toLowerCase()}`}
            onMouseDown={(e) => {
              if (padActive) e.preventDefault();
            }}
            onPointerDown={() => startHold(1)}
            onPointerUp={stopHold}
            onPointerCancel={stopHold}
            onPointerLeave={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => handleBtnClick(1)}
            className="h-[52px] w-[50px] rounded-xl flex items-center justify-center select-none active:scale-[0.96] active:opacity-80 transition-transform"
            style={{ backgroundColor: 'var(--sec)', color: 'var(--ink)' }}
          >
            <Plus className="w-5 h-5" strokeWidth={2.25} />
          </button>
        </div>
      )}

      {hint && !compactGrid && (
        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
          {hint}
        </p>
      )}
    </div>
  );
};
