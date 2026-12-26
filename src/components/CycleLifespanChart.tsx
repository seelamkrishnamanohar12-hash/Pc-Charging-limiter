import { useState } from 'react';
import { projectCapacityRetention } from '../lib/batteryModel';

interface CycleLifespanChartProps {
  stopLimit: number;
}

export function CycleLifespanChart({ stopLimit }: CycleLifespanChartProps) {
  const [hoverCycles, setHoverCycles] = useState<number | null>(null);

  const w = 720;
  const h = 290;
  const maxCycles = 1600;
  const pad = { top: 24, right: 28, bottom: 44, left: 52 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const xFor = (c: number) => pad.left + (c / maxCycles) * innerW;
  const yFor = (ret: number) => pad.top + ((100 - ret) / 45) * innerH; // 100% -> 55%

  const buildPath = (limit: number) => {
    const pts: string[] = [];
    for (let c = 0; c <= maxCycles; c += 50) {
      const r = Math.max(55, projectCapacityRetention(c, limit));
      pts.push(`${c === 0 ? 'M' : 'L'} ${xFor(c).toFixed(1)} ${yFor(r).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const activeCycles = hoverCycles ?? 1000;
  const customRetention = projectCapacityRetention(activeCycles, stopLimit);
  const fullRetention = projectCapacityRetention(activeCycles, 100);
  const deltaPts = (customRetention - fullRetention).toFixed(1);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * w;
    const raw = ((relX - pad.left) / innerW) * maxCycles;
    if (raw >= 0 && raw <= maxCycles) {
      setHoverCycles(Math.round(raw / 50) * 50);
    } else {
      setHoverCycles(null);
    }
  };

  const isStandardLimit = stopLimit === 60 || stopLimit === 80 || stopLimit === 100;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Projected Capacity Retention Over 1,600 Full Equivalent Cycles
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Empirical model comparing standard upper-cutoff limits against your {stopLimit}% target.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span>
            <span className="inline-block w-3 h-0.5 bg-teal-700 dark:bg-teal-400 mr-1.5 align-middle" />
            {stopLimit}% Limit
          </span>
          <span>
            <span className="inline-block w-3 h-0.5 bg-slate-400 dark:bg-slate-500 mr-1.5 align-middle" />
            100% Full
          </span>
          <span>
            <span className="inline-block w-3 h-0.5 bg-sky-600 dark:bg-sky-400 mr-1.5 align-middle" />
            60% Dock
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto cursor-crosshair block"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverCycles(null)}
        role="img"
        aria-label="Projected battery capacity retention curves over 1600 cycles comparing 60%, 80%, 100%, and current stop limit"
      >
        {/* Grid Y */}
        {[100, 90, 80, 70, 60].map((r) => (
          <g key={r}>
            <line
              x1={pad.left}
              y1={yFor(r)}
              x2={w - pad.right}
              y2={yFor(r)}
              className={
                r === 80
                  ? 'stroke-amber-500/70 dark:stroke-amber-400/60'
                  : 'stroke-slate-200 dark:stroke-slate-800'
              }
              strokeWidth="1"
              strokeDasharray={r === 80 ? '4 4' : undefined}
            />
            <text
              x={pad.left - 8}
              y={yFor(r) + 4}
              textAnchor="end"
              className={
                r === 80
                  ? 'fill-amber-700 dark:fill-amber-400 font-mono text-[10px] font-medium'
                  : 'fill-slate-500 dark:fill-slate-400 font-mono text-[10px]'
              }
            >
              {r}%
            </text>
          </g>
        ))}

        {/* 80% SoH label */}
        <text
          x={w - pad.right}
          y={yFor(80) - 5}
          textAnchor="end"
          className="fill-amber-700 dark:fill-amber-400 font-mono text-[9.5px]"
        >
          80% Service Threshold
        </text>

        {/* Grid X */}
        {[0, 400, 800, 1200, 1600].map((c) => (
          <text
            key={c}
            x={xFor(c)}
            y={h - 18}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
          >
            {c}
          </text>
        ))}

        {/* Reference curves */}
        <path
          d={buildPath(100)}
          fill="none"
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.75"
          strokeDasharray="4 3"
        />
        <path
          d={buildPath(60)}
          fill="none"
          className="stroke-sky-600/80 dark:stroke-sky-400/80"
          strokeWidth="1.75"
        />
        {!isStandardLimit && (
          <path
            d={buildPath(80)}
            fill="none"
            className="stroke-teal-700/40 dark:stroke-teal-400/40"
            strokeWidth="1.5"
            strokeDasharray="2 3"
          />
        )}

        {/* Active user stop limit curve */}
        <path
          d={buildPath(stopLimit)}
          fill="none"
          className="stroke-teal-700 dark:stroke-teal-400"
          strokeWidth="2.75"
        />

        {/* Crosshair */}
        <line
          x1={xFor(activeCycles)}
          y1={pad.top}
          x2={xFor(activeCycles)}
          y2={pad.top + innerH}
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle
          cx={xFor(activeCycles)}
          cy={yFor(Math.max(55, customRetention))}
          r="4.5"
          className="fill-teal-700 dark:fill-teal-400"
        />
        <circle
          cx={xFor(activeCycles)}
          cy={yFor(Math.max(55, fullRetention))}
          r="4"
          className="fill-slate-500 dark:fill-slate-400"
        />
      </svg>

      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <span>
          At <strong className="text-slate-900 dark:text-slate-100">{activeCycles} cycles</strong>
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <span>
            {stopLimit}% Limit: <strong className="text-teal-800 dark:text-teal-300">{customRetention.toFixed(1)}%</strong>
          </span>
          <span>
            100% Full: <strong className="text-slate-900 dark:text-slate-100">{fullRetention.toFixed(1)}%</strong>
          </span>
          <span>
            Health Preserved:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {Number(deltaPts) >= 0 ? `+${deltaPts}` : deltaPts}% pts
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
}
