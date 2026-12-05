import { useState } from 'react';
import { CategoryConfig, Language } from '../types';
import { formatFCFA, formatShortFCFA } from '../i18n';
import { CategoryIcon } from './CategoryIcon';

export interface CategorySlice {
  category: CategoryConfig;
  total: number;
  pct: number;
}

interface ExpenseDonutChartProps {
  slices: CategorySlice[];
  totalAmount: number;
  centerLabel: string;
  lang: Language;
  customCategories?: CategoryConfig[];
  masked?: boolean;
  compact?: boolean;
}

export function ExpenseDonutChart({
  slices,
  totalAmount,
  centerLabel,
  lang,
  customCategories = [],
  masked = false,
  compact = false,
}: ExpenseDonutChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const size = compact ? 176 : 212;
  const strokeWidth = compact ? 22 : 26;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const activeSlice = hoveredId ? slices.find((s) => s.category.id === hoveredId) : null;

  let cumulativeFraction = 0;

  return (
    <div
      className={`flex flex-col ${
        compact ? 'sm:flex-row' : 'md:flex-row'
      } items-center gap-6`}
    >
      {/* Interactive SVG Donut */}
      <div
        className="relative shrink-0 flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={centerLabel}
        >
          {/* Track */}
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
            const dashLength = Math.max(0, fraction * circumference - (slices.length > 1 ? 2 : 0));
            const dashOffset = -cumulativeFraction * circumference;
            cumulativeFraction += fraction;

            const isActive = hoveredId === slice.category.id;
            const isDimmed = hoveredId !== null && !isActive;

            return (
              <circle
                key={slice.category.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={slice.category.color}
                strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
                style={{
                  opacity: isDimmed ? 0.35 : 1,
                  transition: 'opacity 150ms ease, stroke-width 150ms ease',
                  cursor: 'pointer',
                }}
                onMouseEnter={() => setHoveredId(slice.category.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() =>
                  setHoveredId((prev) => (prev === slice.category.id ? null : slice.category.id))
                }
              />
            );
          })}
        </svg>

        {/* Center Readout */}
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
              ? `${activeSlice.pct}%`
              : formatShortFCFA(totalAmount, lang, masked)}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {activeSlice ? formatFCFA(activeSlice.total, lang, undefined, masked) : 'FCFA'}
          </span>
        </div>
      </div>

      {/* Category Breakdown List */}
      <div className="flex-1 w-full space-y-2.5">
        {slices.map((slice) => {
          const isActive = hoveredId === slice.category.id;
          return (
            <button
              key={slice.category.id}
              type="button"
              onMouseEnter={() => setHoveredId(slice.category.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() =>
                setHoveredId((prev) => (prev === slice.category.id ? null : slice.category.id))
              }
              className={`w-full text-left rounded-xl px-2.5 py-2 transition-colors ${
                isActive
                  ? 'bg-slate-100/90 dark:bg-slate-800'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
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
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {lang === 'fr' ? slice.category.labelFr : slice.category.labelEn}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatFCFA(slice.total, lang, undefined, masked)}
                  </span>
                  <span className="ml-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {slice.pct}%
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
  );
}
