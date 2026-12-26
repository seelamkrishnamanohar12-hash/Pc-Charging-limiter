import { useMemo, useState } from 'react';
import { estimateCellVoltage, estimateStressMultiplier } from '../lib/batteryModel';

interface VoltageWearChartProps {
  stopLimit: number;
  resumeLimit: number;
  currentLevel: number;
}

export function VoltageWearChart({ stopLimit, resumeLimit, currentLevel }: VoltageWearChartProps) {
  const [hoverSoc, setHoverSoc] = useState<number | null>(null);

  const w = 720;
  const h = 290;
  const pad = { top: 28, right: 56, bottom: 44, left: 56 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const xFor = (soc: number) => pad.left + (soc / 100) * innerW;
  const yVolt = (v: number) => pad.top + ((4.25 - v) / (4.25 - 3.25)) * innerH;
  const yStress = (s: number) => pad.top + ((1.05 - s) / 1.05) * innerH;

  const data = useMemo(() => {
    const pts = [];
    for (let soc = 0; soc <= 100; soc += 2) {
      pts.push({
        soc,
        voltage: estimateCellVoltage(soc),
        stress: estimateStressMultiplier(soc),
      });
    }
    return pts;
  }, []);

  const voltagePath = data
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.soc).toFixed(1)} ${yVolt(p.voltage).toFixed(1)}`)
    .join(' ');

  const stressPath = data
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.soc).toFixed(1)} ${yStress(p.stress).toFixed(1)}`)
    .join(' ');

  const stressArea = `${stressPath} L ${xFor(100).toFixed(1)} ${(pad.top + innerH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(pad.top + innerH).toFixed(1)} Z`;

  const activeSoc = hoverSoc ?? stopLimit;
  const activeVolt = estimateCellVoltage(activeSoc);
  const activeStress = estimateStressMultiplier(activeSoc);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * w;
    const pct = Math.round(((relX - pad.left) / innerW) * 100);
    if (pct >= 0 && pct <= 100) {
      setHoverSoc(pct);
    } else {
      setHoverSoc(null);
    }
  };

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Cell Voltage & Relative Wear vs. State of Charge
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hover across the curve to inspect open-circuit voltage and relative high-voltage stress (1.00× at 4.20V).
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span>
            <span className="inline-block w-3 h-0.5 bg-teal-700 dark:bg-teal-400 mr-1.5 align-middle" />
            Voltage
          </span>
          <span>
            <span className="inline-block w-3 h-0.5 bg-amber-600 dark:bg-amber-400 border-b border-dashed mr-1.5 align-middle" />
            Stress Index
          </span>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-auto cursor-crosshair block"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverSoc(null)}
          role="img"
          aria-label="Dual axis chart of Li-ion cell voltage and relative wear stress from 0 to 100 percent charge"
        >
          {/* Horizontal Gridlines */}
          {[3.4, 3.6, 3.8, 4.0, 4.2].map((v) => (
            <g key={v}>
              <line
                x1={pad.left}
                y1={yVolt(v)}
                x2={w - pad.right}
                y2={yVolt(v)}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={yVolt(v) + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
              >
                {v.toFixed(1)}V
              </text>
            </g>
          ))}

          {/* Right Y-axis Stress ticks */}
          {[0.25, 0.5, 0.75, 1.0].map((s) => (
            <text
              key={s}
              x={w - pad.right + 8}
              y={yStress(s) + 4}
              textAnchor="start"
              className="fill-amber-700 dark:fill-amber-400 font-mono text-[10px]"
            >
              {s.toFixed(2)}×
            </text>
          ))}

          {/* X-axis ticks */}
          {[0, 20, 40, 60, 80, 100].map((soc) => (
            <text
              key={soc}
              x={xFor(soc)}
              y={h - 18}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
            >
              {soc}%
            </text>
          ))}

          {/* Shaded operating band (resumeLimit -> stopLimit) */}
          <rect
            x={xFor(resumeLimit)}
            y={pad.top}
            width={Math.max(0, xFor(stopLimit) - xFor(resumeLimit))}
            height={innerH}
            className="fill-teal-600/10 dark:fill-teal-400/10"
          />

          {/* Stress area */}
          <path d={stressArea} className="fill-amber-500/10 dark:fill-amber-400/10" />

          {/* Stress Curve */}
          <path
            d={stressPath}
            fill="none"
            className="stroke-amber-600 dark:stroke-amber-400"
            strokeWidth="2"
            strokeDasharray="5 3"
          />

          {/* Voltage Curve */}
          <path
            d={voltagePath}
            fill="none"
            className="stroke-teal-700 dark:stroke-teal-400"
            strokeWidth="2.5"
          />

          {/* Current live battery marker */}
          <circle
            cx={xFor(currentLevel)}
            cy={yVolt(estimateCellVoltage(currentLevel))}
            r="4.5"
            className="fill-white dark:fill-slate-950 stroke-teal-700 dark:stroke-teal-400"
            strokeWidth="2"
          />

          {/* Stop Limit Vertical Line */}
          <line
            x1={xFor(stopLimit)}
            y1={pad.top}
            x2={xFor(stopLimit)}
            y2={pad.top + innerH}
            className="stroke-amber-600 dark:stroke-amber-400"
            strokeWidth="1.5"
          />
          <text
            x={xFor(stopLimit)}
            y={pad.top - 8}
            textAnchor={stopLimit > 88 ? 'end' : 'middle'}
            className="fill-amber-700 dark:fill-amber-400 font-mono text-[10px] font-semibold"
          >
            STOP {stopLimit}%
          </text>

          {/* Interactive Crosshair */}
          {hoverSoc !== null && (
            <g>
              <line
                x1={xFor(hoverSoc)}
                y1={pad.top}
                x2={xFor(hoverSoc)}
                y2={pad.top + innerH}
                className="stroke-slate-400 dark:stroke-slate-500"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={xFor(hoverSoc)}
                cy={yVolt(activeVolt)}
                r="4"
                className="fill-teal-700 dark:fill-teal-400"
              />
              <circle
                cx={xFor(hoverSoc)}
                cy={yStress(activeStress)}
                r="4"
                className="fill-amber-600 dark:fill-amber-400"
              />
            </g>
          )}
        </svg>

        {/* Compact Monospace Readout Strip */}
        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span>
            {hoverSoc !== null ? 'Inspecting' : 'At Stop Limit'}: <strong className="text-slate-900 dark:text-slate-100">{activeSoc}% SoC</strong>
          </span>
          <div className="flex items-center gap-4">
            <span>
              Voltage: <strong className="text-slate-900 dark:text-slate-100">{activeVolt.toFixed(3)} V</strong>
            </span>
            <span>
              Wear Factor: <strong className="text-amber-700 dark:text-amber-400">{activeStress.toFixed(2)}×</strong>
            </span>
            <span>
              Reduction vs 100%: <strong className="text-teal-800 dark:text-teal-300">{Math.round((1 - activeStress) * 100)}%</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
