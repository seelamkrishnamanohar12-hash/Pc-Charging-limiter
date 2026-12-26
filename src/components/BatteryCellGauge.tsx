import { Zap, ShieldCheck, AlertTriangle, Battery } from 'lucide-react';
import { estimateCellVoltage } from '../lib/batteryModel';

interface BatteryCellGaugeProps {
  level: number;
  charging: boolean;
  stopLimit: number;
  resumeLimit: number;
  limitReached: boolean;
  simCutPowerActive: boolean;
  source: 'hardware' | 'simulation';
}

export function BatteryCellGauge({
  level,
  charging,
  stopLimit,
  resumeLimit,
  limitReached,
  simCutPowerActive,
  source,
}: BatteryCellGaugeProps) {
  const voltage = estimateCellVoltage(level);
  const stopVoltage = estimateCellVoltage(stopLimit);
  const clampedLevel = Math.max(0, Math.min(100, level));
  const clampedStop = Math.max(50, Math.min(100, stopLimit));
  const clampedResume = Math.max(40, Math.min(clampedStop - 1, resumeLimit));

  const statusTone = limitReached
    ? 'amber'
    : clampedLevel >= 95 && charging
      ? 'rose'
      : 'teal';

  const fillColorClass =
    statusTone === 'amber'
      ? 'fill-amber-500 dark:fill-amber-400'
      : statusTone === 'rose'
        ? 'fill-rose-600 dark:fill-rose-500'
        : 'fill-teal-700 dark:fill-teal-400';

  const statusLabel = limitReached
    ? 'Limit Reached — Unplug AC'
    : simCutPowerActive && source === 'simulation' && !charging && clampedLevel >= clampedStop
      ? 'Cutoff Engaged (Simulated)'
      : charging
        ? `Charging to ${clampedStop}% Cutoff`
        : clampedLevel <= clampedResume
          ? 'In Resume Band — Ready to Charge'
          : 'Discharging on Battery';

  const StatusIcon = limitReached
    ? AlertTriangle
    : charging
      ? Zap
      : simCutPowerActive && clampedLevel >= clampedStop
        ? ShieldCheck
        : Battery;

  const statusTextClass =
    statusTone === 'amber'
      ? 'text-amber-700 dark:text-amber-400'
      : statusTone === 'rose'
        ? 'text-rose-700 dark:text-rose-400'
        : 'text-teal-800 dark:text-teal-300';

  // Gauge coordinate box inside SVG viewBox 0 0 800 176
  const x0 = 24;
  const width = 732;
  const y0 = 48;
  const height = 74;
  const xFor = (pct: number) => x0 + (pct / 100) * width;

  const fillWidth = Math.max(0, (clampedLevel / 100) * width);
  const resumeX = xFor(clampedResume);
  const stopX = xFor(clampedStop);
  const highVoltX = xFor(80);
  const ticks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  return (
    <div className="w-full">
      {/* Header status readout row */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>State of Charge</span>
            <span aria-hidden="true">·</span>
            <span>{source === 'hardware' ? 'Live Battery API' : 'Simulation Preview'}</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono tabular-nums text-5xl md:text-6xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {clampedLevel}
            </span>
            <span className="font-mono text-xl font-medium text-slate-400 dark:text-slate-500">
              %
            </span>
            <span className="ml-4 font-mono tabular-nums text-sm text-slate-500 dark:text-slate-400">
              ~{voltage.toFixed(2)} V / cell
            </span>
          </div>
        </div>

        <div className={`flex items-center gap-2 text-sm font-medium ${statusTextClass}`}>
          <StatusIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusLabel}</span>
        </div>
      </div>

      {/* Precision SVG Battery Cell Cutaway */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox="0 0 800 172"
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Battery charge level ${clampedLevel} percent with stop limit at ${clampedStop} percent and resume threshold at ${clampedResume} percent`}
        >
          <defs>
            <pattern
              id="highVoltHatch"
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="2"
              />
            </pattern>
          </defs>

          {/* Stop Limit Label above cell */}
          <text
            x={Math.min(stopX, x0 + width - 48)}
            y="22"
            textAnchor={clampedStop >= 92 ? 'end' : 'middle'}
            className="fill-amber-700 dark:fill-amber-400 font-mono text-[11px] font-semibold"
          >
            STOP {clampedStop}% ({stopVoltage.toFixed(2)}V)
          </text>
          <line
            x1={stopX}
            y1="28"
            x2={stopX}
            y2="46"
            className="stroke-amber-600 dark:stroke-amber-400"
            strokeWidth="2"
          />

          {/* Resume Band Label */}
          {clampedStop - clampedResume >= 6 && (
            <text
              x={(resumeX + stopX) / 2}
              y="39"
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
            >
              BAND
            </text>
          )}

          {/* Outer Battery Chassis */}
          <rect
            x={x0 - 2}
            y={y0 - 2}
            width={width + 4}
            height={height + 4}
            rx="6"
            className="fill-slate-100 dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1.5"
          />

          {/* Battery Positive Terminal Cap */}
          <rect
            x={x0 + width + 2}
            y={y0 + 21}
            width="14"
            height="32"
            rx="3"
            className="fill-slate-300 dark:fill-slate-700"
          />

          {/* High-voltage stress region (>80%) subtle hatching */}
          <rect
            x={highVoltX}
            y={y0}
            width={x0 + width - highVoltX}
            height={height}
            fill="url(#highVoltHatch)"
            opacity="0.55"
          />

          {/* Hysteresis Resume Band background */}
          <rect
            x={resumeX}
            y={y0}
            width={Math.max(0, stopX - resumeX)}
            height={height}
            className="fill-teal-600/10 dark:fill-teal-400/10"
          />

          {/* Live Charge Fill Bar */}
          <rect
            x={x0}
            y={y0}
            width={fillWidth}
            height={height}
            rx="4"
            className={`${fillColorClass} transition-[width,fill] duration-200 ease-out`}
          />

          {/* Subtle internal cell segment dividers (5 segments at 20% intervals) */}
          {[20, 40, 60, 80].map((seg) => (
            <line
              key={seg}
              x1={xFor(seg)}
              y1={y0}
              x2={xFor(seg)}
              y2={y0 + height}
              className="stroke-white/40 dark:stroke-slate-950/45"
              strokeWidth="1.5"
            />
          ))}

          {/* Resume threshold dashed line */}
          <line
            x1={resumeX}
            y1={y0}
            x2={resumeX}
            y2={y0 + height}
            className="stroke-slate-700 dark:stroke-slate-200"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />

          {/* Hard Stop Limit line */}
          <line
            x1={stopX}
            y1={y0 - 4}
            x2={stopX}
            y2={y0 + height + 6}
            className="stroke-amber-600 dark:stroke-amber-400"
            strokeWidth="3"
          />

          {/* Ruler Ticks */}
          {ticks.map((t) => {
            const tx = xFor(t);
            const major = t % 20 === 0;
            return (
              <g key={t}>
                <line
                  x1={tx}
                  y1={y0 + height + 6}
                  x2={tx}
                  y2={y0 + height + (major ? 14 : 10)}
                  className={
                    major
                      ? 'stroke-slate-400 dark:stroke-slate-500'
                      : 'stroke-slate-300 dark:stroke-slate-700'
                  }
                  strokeWidth="1"
                />
                {major && (
                  <text
                    x={tx}
                    y={y0 + height + 29}
                    textAnchor={t === 0 ? 'start' : t === 100 ? 'end' : 'middle'}
                    className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px]"
                  >
                    {t}%
                  </text>
                )}
              </g>
            );
          })}

          {/* High-voltage annotation below right end */}
          <text
            x={x0 + width}
            y={y0 + height + 46}
            textAnchor="end"
            className="fill-slate-400 dark:fill-slate-500 font-mono text-[10px]"
          >
            Hatched region (&gt;80%): high-voltage stress zone (4.05V – 4.20V)
          </text>
          <text
            x={x0}
            y={y0 + height + 46}
            textAnchor="start"
            className="fill-slate-400 dark:fill-slate-500 font-mono text-[10px]"
          >
            Dashed line: resume at {clampedResume}%
          </text>
        </svg>
      </div>
    </div>
  );
}
