import React, { useCallback, useRef } from 'react';
import { getAccentPreviewColor } from '../lib/theme';

interface ColorWheelProps {
  hue: number;
  sat: number;
  isDark: boolean;
  onChange: (hue: number, sat: number) => void;
}

const MAX_SAT = 72;

export const ColorWheel: React.FC<ColorWheelProps> = ({ hue, sat, isDark, onChange }) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const pickFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = wheelRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const radius = rect.width / 2;
      const dx = clientX - (rect.left + radius);
      const dy = clientY - (rect.top + radius);
      const dist = Math.min(radius, Math.hypot(dx, dy));
      const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
      const nextSat = Math.round((dist / radius) * MAX_SAT);
      onChange(Math.round(angle), nextSat);
    },
    [onChange]
  );

  const normSat = Math.max(0, Math.min(MAX_SAT, sat));
  const thumbPctR = (normSat / MAX_SAT) * 50;
  const rad = (hue * Math.PI) / 180;
  const thumbLeft = 50 + thumbPctR * Math.cos(rad);
  const thumbTop = 50 + thumbPctR * Math.sin(rad);
  const preview = getAccentPreviewColor(hue, normSat, isDark);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const stepH = e.shiftKey ? 15 : 5;
    const stepS = e.shiftKey ? 10 : 4;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onChange((hue + stepH) % 360, normSat);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange((hue - stepH + 360) % 360, normSat);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(hue, Math.min(MAX_SAT, normSat + stepS));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(hue, Math.max(0, normSat - stepS));
    }
  };

  return (
    <div className="flex items-center gap-4">
      <div
        ref={wheelRef}
        role="slider"
        tabIndex={0}
        aria-label="Accent color wheel"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={hue}
        aria-valuetext={`Hue ${hue} degrees, saturation ${normSat}%`}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          pickFromPoint(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          pickFromPoint(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="relative w-[176px] h-[176px] shrink-0 rounded-full cursor-crosshair select-none touch-none border focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{
          borderColor: 'var(--line)',
          backgroundImage:
            'radial-gradient(circle at center, #ffffff 0%, rgba(255,255,255,0) 70%), conic-gradient(from 90deg, hsl(0 85% 58%), hsl(60 85% 58%), hsl(120 85% 58%), hsl(180 85% 58%), hsl(240 85% 58%), hsl(300 85% 58%), hsl(360 85% 58%))',
        }}
      >
        <div
          className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full pointer-events-none transition-[transform] duration-75"
          style={{
            left: `${thumbLeft}%`,
            top: `${thumbTop}%`,
            backgroundColor: preview,
            boxShadow: '0 0 0 3px #ffffff, 0 2px 8px rgba(0,0,0,0.45)',
          }}
        />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div
            className="w-10 h-10 rounded-xl shrink-0 border"
            style={{ backgroundColor: preview, borderColor: 'var(--line)' }}
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-tight">Selected color</div>
            <div className="text-xs font-num mt-0.5" style={{ color: 'var(--muted)' }}>
              {normSat < 8 ? 'Neutral' : `Hue ${hue}° · ${Math.round((normSat / MAX_SAT) * 100)}%`}
            </div>
          </div>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
          Drag or tap the wheel to pick any color. Brightness adjusts automatically so text stays readable.
        </p>
      </div>
    </div>
  );
};
