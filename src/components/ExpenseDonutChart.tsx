import { useState } from 'react';
import { CategoryConfig, Language } from '../types';
import { formatFCFA, formatShortFCFA } from '../i18n';
import { CategoryIcon } from './CategoryIcon';

export interface CategorySlice {
  category: CategoryConfig;
  total: number;
  pct: number;
  exactPct?: number;
  count?: number;
  avg?: number;
  largest?: { title: string; amount: number };
  budgetLimit?: number;
}

interface ExpenseDonutChartProps {
  slices: CategorySlice[];
  totalAmount: number;
  centerLabel: string;
  lang: Language;
  customCategories?: CategoryConfig[];
  masked?: boolean;
  compact?: boolean;
  variant?: 'pie' | 'donut';
  externalActiveId?: string | null;
  onActiveChange?: (categoryId: string | null) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describePieWedge(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;
  return [
    `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function ExpenseDonutChart({
  slices,
  totalAmount,
  centerLabel,
  lang,
  customCategories = [],
  masked = false,
  compact = false,
  variant = 'donut',
  externalActiveId = null,
  onActiveChange,
}: ExpenseDonutChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  const isPie = variant === 'pie';
  const size = compact ? 180 : isPie ? 248 : 220;
  const strokeWidth = compact ? 22 : 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Pie geometry leaves room for 10px explode offset so hovered wedge never clips
  const cx = size / 2;
  const cy = size / 2;
  const pieRadius = size / 2 - 14;

  const activeId = hoveredId ?? externalActiveId ?? pinnedId;
  const activeSlice = activeId ? slices.find((s) => s.category.id === activeId) ?? null : null;

  const setHover = (id: string | null) => {
    setHoveredId(id);
    onActiveChange?.(id ?? pinnedId);
  };

  const togglePin = (id: string) => {
    setPinnedId((prev) => {
      const next = prev === id ? null : id;
      onActiveChange?.(next);
      return next;
    });
  };

  // Precompute pie wedge angles
  let angleCursor = 0;
  const pieWedges = slices.map((slice) => {
    const fraction = totalAmount > 0 ? slice.total / totalAmount : 0;
    const sweep = fraction * 360;
    const startAngle = angleCursor;
    const endAngle = angleCursor + sweep;
    const midAngle = startAngle + sweep / 2;
    angleCursor = endAngle;
    const rad = ((midAngle - 90) * Math.PI) / 180;
    const explodeX = Math.cos(rad) * 9;
    const explodeY = Math.sin(rad) * 9;
    const labelPos = polarToCartesian(cx, cy, pieRadius * 0.62, midAngle);
    return {
      slice,
      fraction,
      startAngle,
      endAngle,
      midAngle,
      explodeX,
      explodeY,
      labelPos,
    };
  });

  let cumulativeFraction = 0;

  return (
    <div className="space-y-4">
      <div
        className={`flex flex-col ${
          compact ? 'sm:flex-row' : 'md:flex-row'
        } items-center gap-6 lg:gap-8`}
      >
        {/* Interactive SVG Chart (Pie "Camembert" or Donut) + Floating Hover Tooltip */}
        <div
          className="relative shrink-0 flex items-center justify-center"
          style={{ width: size, height: size }}
          onMouseLeave={() => setHover(null)}
        >
          {/* Floating Interactive Tooltip Card on Hover / Tap */}
          {activeSlice && (
            <div
              role="tooltip"
              className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-30 w-64 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-xl border border-slate-700/80 p-3.5 text-xs animate-fade-in"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-bold truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeSlice.category.color }}
                  />
                  <span className="truncate">
                    {lang === 'fr' ? activeSlice.category.labelFr : activeSlice.category.labelEn}
                  </span>
                </span>
                <span className="font-mono tabular-nums font-extrabold text-blue-300 shrink-0">
                  {activeSlice.exactPct !== undefined
                    ? `${activeSlice.exactPct.toFixed(1)}%`
                    : `${activeSlice.pct}%`}
                </span>
              </div>

              <p className="mt-1.5 text-sm font-extrabold font-mono tabular-nums text-white">
                {formatFCFA(activeSlice.total, lang, undefined, masked)}
              </p>

              {(activeSlice.count !== undefined || activeSlice.avg !== undefined) && (
                <div className="mt-2 pt-2 border-t border-slate-700/80 flex items-center justify-between gap-2 text-[11px] text-slate-300 font-mono tabular-nums">
                  {activeSlice.count !== undefined && (
                    <span>
                      {activeSlice.count}{' '}
                      {lang === 'fr'
                        ? activeSlice.count > 1
                          ? 'opérations'
                          : 'opération'
                        : activeSlice.count > 1
                          ? 'transactions'
                          : 'transaction'}
                    </span>
                  )}
                  {activeSlice.avg !== undefined && (
                    <span>
                      {lang === 'fr' ? 'Moy.' : 'Avg.'}{' '}
                      {formatShortFCFA(activeSlice.avg, lang, masked)}
                    </span>
                  )}
                </div>
              )}

              {activeSlice.largest && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span className="truncate">
                    {lang === 'fr' ? 'Max :' : 'Top:'} {activeSlice.largest.title}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-white shrink-0">
                    {formatShortFCFA(activeSlice.largest.amount, lang, masked)}
                  </span>
                </div>
              )}

              {activeSlice.budgetLimit !== undefined && activeSlice.budgetLimit > 0 && (
                <div className="mt-1.5 pt-1.5 border-t border-slate-700/80 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-300">
                    {lang === 'fr' ? 'Budget :' : 'Budget:'}
                  </span>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      activeSlice.total > activeSlice.budgetLimit
                        ? 'text-orange-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {Math.round((activeSlice.total / activeSlice.budgetLimit) * 100)}% (
                    {formatShortFCFA(activeSlice.budgetLimit, lang, masked)})
                  </span>
                </div>
              )}
            </div>
          )}

          {isPie ? (
            /* INTERACTIVE FILLED PIE CHART ("CAMEMBERT") */
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="overflow-visible select-none"
              role="img"
              aria-label={centerLabel}
            >
              {slices.length === 1 ? (
                <g
                  className="cursor-pointer"
                  onMouseEnter={() => setHover(slices[0].category.id)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => togglePin(slices[0].category.id)}
                  style={{
                    transform:
                      activeId === slices[0].category.id ? 'scale(1.03)' : 'scale(1)',
                    transformOrigin: `${cx}px ${cy}px`,
                    transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={pieRadius}
                    fill={slices[0].category.color}
                    className="stroke-white dark:stroke-slate-900"
                    strokeWidth={2}
                  />
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#FFFFFF"
                    fontSize="14"
                    fontWeight="800"
                    className="font-mono tabular-nums pointer-events-none"
                  >
                    100%
                  </text>
                </g>
              ) : (
                pieWedges.map((w) => {
                  const isActive = activeId === w.slice.category.id;
                  const isDimmed = activeId !== null && !isActive;
                  const d = describePieWedge(cx, cy, pieRadius, w.startAngle, w.endAngle);
                  const showInlinePct = (w.slice.exactPct ?? w.slice.pct) >= 7;

                  return (
                    <g
                      key={w.slice.category.id}
                      className="cursor-pointer focus:outline-none"
                      tabIndex={0}
                      role="button"
                      aria-label={`${
                        lang === 'fr' ? w.slice.category.labelFr : w.slice.category.labelEn
                      }: ${w.slice.pct}%`}
                      onMouseEnter={() => setHover(w.slice.category.id)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(w.slice.category.id)}
                      onBlur={() => setHover(null)}
                      onClick={() => togglePin(w.slice.category.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          togglePin(w.slice.category.id);
                        }
                      }}
                      style={{
                        transform: isActive
                          ? `translate(${w.explodeX.toFixed(2)}px, ${w.explodeY.toFixed(2)}px)`
                          : 'translate(0px, 0px)',
                        opacity: isDimmed ? 0.36 : 1,
                        filter: isActive ? 'drop-shadow(0 8px 14px rgba(15, 23, 42, 0.22))' : 'none',
                        transition:
                          'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease',
                      }}
                    >
                      <path
                        d={d}
                        fill={w.slice.category.color}
                        className="stroke-white dark:stroke-slate-900"
                        strokeWidth={2}
                        strokeLinejoin="round"
                      />
                      {showInlinePct && (
                        <text
                          x={w.labelPos.x}
                          y={w.labelPos.y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#FFFFFF"
                          fontSize="11"
                          fontWeight="800"
                          className="font-mono tabular-nums pointer-events-none"
                          style={{ textShadow: '0 1px 3px rgba(15, 23, 42, 0.65)' }}
                        >
                          {Math.round(w.slice.exactPct ?? w.slice.pct)}%
                        </text>
                      )}
                    </g>
                  );
                })
              )}
            </svg>
          ) : (
            /* INTERACTIVE DONUT RING */
            <>
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90 select-none"
                role="img"
                aria-label={centerLabel}
              >
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  className="stroke-slate-100 dark:stroke-slate-800"
                  strokeWidth={strokeWidth}
                />
                {slices.map((slice) => {
                  const fraction = totalAmount > 0 ? slice.total / totalAmount : 0;
                  const dashLength = Math.max(
                    0,
                    fraction * circumference - (slices.length > 1 ? 2 : 0)
                  );
                  const dashOffset = -cumulativeFraction * circumference;
                  cumulativeFraction += fraction;

                  const isActive = activeId === slice.category.id;
                  const isDimmed = activeId !== null && !isActive;

                  return (
                    <circle
                      key={slice.category.id}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="none"
                      stroke={slice.category.color}
                      strokeWidth={isActive ? strokeWidth + 4 : strokeWidth}
                      strokeDasharray={`${dashLength} ${circumference}`}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="butt"
                      style={{
                        opacity: isDimmed ? 0.32 : 1,
                        transition: 'opacity 150ms ease, stroke-width 150ms ease',
                        cursor: 'pointer',
                      }}
                      onMouseEnter={() => setHover(slice.category.id)}
                      onMouseLeave={() => setHover(null)}
                      onClick={() => togglePin(slice.category.id)}
                    />
                  );
                })}
              </svg>

              {/* Center Readout (Donut mode) */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full">
                  {activeSlice
                    ? lang === 'fr'
                      ? activeSlice.category.labelFr
                      : activeSlice.category.labelEn
                    : centerLabel}
                </span>
                <span className="mt-0.5 text-base sm:text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {activeSlice
                    ? activeSlice.exactPct !== undefined
                      ? `${activeSlice.exactPct.toFixed(1)}%`
                      : `${activeSlice.pct}%`
                    : formatShortFCFA(totalAmount, lang, masked)}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {activeSlice ? formatFCFA(activeSlice.total, lang, undefined, masked) : 'FCFA'}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Category Breakdown Interactive Legend */}
        <div className="flex-1 w-full space-y-2">
          {slices.map((slice) => {
            const isActive = activeId === slice.category.id;
            const hasMeta =
              slice.count !== undefined ||
              (slice.budgetLimit !== undefined && slice.budgetLimit > 0);
            const budgetPct =
              slice.budgetLimit && slice.budgetLimit > 0
                ? Math.round((slice.total / slice.budgetLimit) * 100)
                : null;

            return (
              <button
                key={slice.category.id}
                type="button"
                onMouseEnter={() => setHover(slice.category.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(slice.category.id)}
                onBlur={() => setHover(null)}
                onClick={() => togglePin(slice.category.id)}
                className={`w-full text-left rounded-xl px-3 py-2.5 transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                  isActive
                    ? 'bg-slate-100/95 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: slice.category.color }}
                    >
                      <CategoryIcon
                        category={slice.category.id}
                        customCategories={customCategories}
                        className="w-3.5 h-3.5"
                      />
                    </span>
                    <div className="min-w-0">
                      <span className="block font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {lang === 'fr' ? slice.category.labelFr : slice.category.labelEn}
                      </span>
                      {hasMeta && !compact && (
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                          {slice.count !== undefined && (
                            <>
                              {slice.count} {lang === 'fr' ? 'op.' : 'tx'}
                              {slice.avg !== undefined
                                ? ` · ${lang === 'fr' ? 'moy.' : 'avg.'} ${formatShortFCFA(slice.avg, lang, masked)}`
                                : ''}
                            </>
                          )}
                          {budgetPct !== null && (
                            <span
                              className={`ml-1.5 font-semibold ${
                                budgetPct > 100
                                  ? 'text-orange-600 dark:text-orange-400'
                                  : budgetPct >= 85
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              · {budgetPct}% {lang === 'fr' ? 'budget' : 'budget'}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatFCFA(slice.total, lang, undefined, masked)}
                    </span>
                    <span className="ml-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {slice.exactPct !== undefined
                        ? `${slice.exactPct.toFixed(1)}%`
                        : `${slice.pct}%`}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(slice.pct, 3)}%`,
                      backgroundColor: slice.category.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Detailed Breakdown Strip for Active / Hovered Slice (full analytics mode) */}
      {!compact && activeSlice && (
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 p-3.5 sm:p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs animate-fade-in">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">
              {lang === 'fr' ? 'Catégorie sélectionnée' : 'Selected category'}
            </span>
            <span className="mt-0.5 font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeSlice.category.color }}
              />
              <span className="truncate">
                {lang === 'fr' ? activeSlice.category.labelFr : activeSlice.category.labelEn}
              </span>
            </span>
          </div>

          <div>
            <span className="text-slate-500 dark:text-slate-400 block">
              {lang === 'fr' ? 'Part & Volume' : 'Share & Count'}
            </span>
            <span className="mt-0.5 font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 block">
              {activeSlice.exactPct !== undefined
                ? `${activeSlice.exactPct.toFixed(1)}%`
                : `${activeSlice.pct}%`}
              {activeSlice.count !== undefined
                ? ` · ${activeSlice.count} ${lang === 'fr' ? 'op.' : 'tx'}`
                : ''}
            </span>
          </div>

          <div>
            <span className="text-slate-500 dark:text-slate-400 block">
              {lang === 'fr' ? 'Moyenne / opération' : 'Average / transaction'}
            </span>
            <span className="mt-0.5 font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 block">
              {activeSlice.avg !== undefined
                ? formatFCFA(activeSlice.avg, lang, undefined, masked)
                : '—'}
            </span>
          </div>

          <div>
            <span className="text-slate-500 dark:text-slate-400 block">
              {activeSlice.budgetLimit && activeSlice.budgetLimit > 0
                ? lang === 'fr'
                  ? 'Reste sur budget'
                  : 'Budget remaining'
                : lang === 'fr'
                  ? 'Plus grosse opération'
                  : 'Largest entry'}
            </span>
            {activeSlice.budgetLimit && activeSlice.budgetLimit > 0 ? (
              <span
                className={`mt-0.5 font-bold font-mono tabular-nums block ${
                  activeSlice.budgetLimit - activeSlice.total < 0
                    ? 'text-orange-600 dark:text-orange-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatFCFA(
                  Math.abs(activeSlice.budgetLimit - activeSlice.total),
                  lang,
                  activeSlice.budgetLimit - activeSlice.total < 0 ? '-' : '+',
                  masked
                )}
              </span>
            ) : activeSlice.largest ? (
              <span className="mt-0.5 font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 block truncate">
                {formatShortFCFA(activeSlice.largest.amount, lang, masked)} ·{' '}
                <span className="font-sans font-medium text-slate-500 dark:text-slate-400">
                  {activeSlice.largest.title}
                </span>
              </span>
            ) : (
              <span className="mt-0.5 text-slate-400 block">—</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
