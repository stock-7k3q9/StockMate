import React from 'react';

interface PalletDiagramProps {
  perLayer: number;
  layers: number;
  partial: number;
  compact?: boolean;
}

/**
 * Live geometric pallet stack visualizer.
 * Helps spot typoed pallet counts immediately and adapts to Light, Dark, OLED, and all accent palettes.
 */
export const PalletDiagram: React.FC<PalletDiagramProps> = ({
  perLayer,
  layers,
  partial,
  compact = false,
}) => {
  const safePerLayer = Number.isFinite(perLayer) && perLayer > 0 ? Math.round(perLayer) : 0;
  const safeLayers = Number.isFinite(layers) && layers > 0 ? Math.round(layers) : 0;
  const safePartial = Number.isFinite(partial) && partial > 0 ? Math.round(partial) : 0;

  if (safePerLayer === 0 || (safeLayers === 0 && safePartial === 0)) {
    return null;
  }

  // Visual caps so extreme numbers still render cleanly without clipping
  const maxDrawnLayers = compact ? 6 : 8;
  const drawnLayers = Math.min(safeLayers, maxDrawnLayers);
  const compressed = safeLayers > maxDrawnLayers;

  const cols = Math.max(2, Math.min(6, safePerLayer <= 4 ? safePerLayer : Math.ceil(Math.sqrt(safePerLayer)) + 1));
  const partialRatio = safePerLayer > 0 ? Math.min(1, safePartial / safePerLayer) : 0;
  const partialCols = safePartial > 0 ? Math.max(1, Math.min(cols, Math.round(partialRatio * cols))) : 0;

  const w = compact ? 160 : 204;
  const h = compact ? 84 : 108;
  const palletW = compact ? 124 : 156;
  const startX = (w - palletW) / 2;
  const baseY = h - 15;
  const layerH = compact ? 8.5 : 10;
  const gapY = 1.8;
  const caseGap = 2.5;
  const caseW = (palletW - caseGap * (cols - 1)) / cols;

  const totalLayerHeight = drawnLayers * (layerH + gapY);
  const partialY = baseY - totalLayerHeight - (safePartial > 0 ? layerH + gapY : 0);

  return (
    <div className="flex items-center justify-center gap-3 py-0.5" aria-hidden="true">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className={compact ? 'w-[132px] h-[68px] shrink-0' : 'w-[168px] h-[88px] shrink-0'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Soft floor shadow */}
        <ellipse
          cx={w / 2}
          cy={h - 5}
          rx={palletW * 0.48}
          ry="4"
          fill="var(--ink)"
          opacity="0.09"
        />

        {/* Pallet deck & runner blocks */}
        <rect x={startX - 3} y={baseY + 1} width={palletW + 6} height="5" rx="1.5" fill="var(--muted)" opacity="0.55" />
        <rect x={startX + 4} y={baseY + 6} width="16" height="6" rx="1.5" fill="var(--muted)" opacity="0.4" />
        <rect x={w / 2 - 9} y={baseY + 6} width="18" height="6" rx="1.5" fill="var(--muted)" opacity="0.4" />
        <rect x={startX + palletW - 20} y={baseY + 6} width="16" height="6" rx="1.5" fill="var(--muted)" opacity="0.4" />

        {/* Full stacked layers */}
        {Array.from({ length: drawnLayers }).map((_, lIdx) => {
          const y = baseY - (lIdx + 1) * (layerH + gapY) + gapY;
          const isAlt = lIdx % 2 === 1;
          return (
            <g key={`l-${lIdx}`}>
              {Array.from({ length: cols }).map((__, cIdx) => {
                const x = startX + cIdx * (caseW + caseGap);
                return (
                  <rect
                    key={`c-${lIdx}-${cIdx}`}
                    x={x}
                    y={y}
                    width={caseW}
                    height={layerH}
                    rx="2"
                    fill="var(--ink)"
                    opacity={isAlt ? 0.24 : 0.16}
                  />
                );
              })}
            </g>
          );
        })}

        {/* Compressed height indicator for very tall stacks */}
        {compressed && (() => {
          const badgeText = `${safeLayers} layers`;
          const badgeW = Math.max(58, Math.round(badgeText.length * 6.2 + 14));
          return (
            <g>
              <rect
                x={w / 2 - badgeW / 2}
                y={baseY - totalLayerHeight / 2 - 8}
                width={badgeW}
                height="16"
                rx="8"
                fill="var(--card)"
                stroke="var(--line)"
                strokeWidth="1"
              />
              <text
                x={w / 2}
                y={baseY - totalLayerHeight / 2 + 3.5}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--ink)"
              >
                {badgeText}
              </text>
            </g>
          );
        })()}

        {/* Partial loose layer highlighted in brand accent */}
        {safePartial > 0 &&
          Array.from({ length: partialCols }).map((_, cIdx) => {
            const x = startX + cIdx * (caseW + caseGap);
            return (
              <rect
                key={`p-${cIdx}`}
                x={x}
                y={Math.max(4, partialY + gapY)}
                width={caseW}
                height={layerH}
                rx="2"
                fill="var(--accent)"
                opacity="0.92"
              />
            );
          })}
      </svg>

      {!compact && (
        <div className="text-[11px] font-num space-y-1.5 min-w-0" style={{ color: 'var(--muted)' }}>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: 'var(--ink)', opacity: 0.22 }} />
            <span>
              {safeLayers} full × {safePerLayer}
            </span>
          </div>
          {safePartial > 0 && (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: 'var(--accent)' }} />
              <span>+{safePartial} partial</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
