/**
 * Empirical Lithium-Ion (NMC/LiPo laptop pouch cell) modeling helpers.
 * Values approximate standard single-cell voltage vs. State of Charge (SoC)
 * and upper-cutoff voltage cycle-life retention curves (3.0V – 4.20V).
 */

export function estimateCellVoltage(socPercent: number): number {
  const s = Math.max(0, Math.min(100, socPercent));
  // Piecewise-linear interpolation of a typical laptop Li-ion OCV curve
  const points: Array<[number, number]> = [
    [0, 3.3],
    [5, 3.55],
    [10, 3.68],
    [20, 3.74],
    [30, 3.78],
    [40, 3.81],
    [50, 3.85],
    [60, 3.91],
    [70, 3.97],
    [80, 4.05],
    [90, 4.12],
    [100, 4.2],
  ];

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (s >= x0 && s <= x1) {
      const t = (s - x0) / (x1 - x0);
      return Number((y0 + t * (y1 - y0)).toFixed(3));
    }
  }
  return 4.2;
}

/**
 * Relative cycle wear per unit charge compared to a 100% (4.20V) baseline.
 * Every ~0.10V drop above 3.90V roughly halves high-voltage parasitic stress.
 */
export function estimateStressMultiplier(socPercent: number): number {
  const v = estimateCellVoltage(socPercent);
  // Reference stress = 1.0 at 4.20V (100% SoC)
  const stress = Math.pow(2, (v - 4.2) / 0.115);
  return Number(Math.max(0.08, Math.min(1.0, stress)).toFixed(3));
}

/**
 * Estimated full equivalent cycles to reach 80% State of Health (SoH)
 * based on stopping charge at `stopLimit`.
 */
export function estimateCyclesTo80SoH(stopLimit: number): number {
  const clamped = Math.max(50, Math.min(100, stopLimit));
  // Baseline ~500 cycles at 100% (4.20V), ~1,200 at 80% (4.05V), ~2,400 at 60% (3.91V)
  const v = estimateCellVoltage(clamped);
  const cycles = 500 * Math.pow(2, (4.2 - v) / 0.118);
  return Math.round(cycles / 10) * 10;
}

/**
 * Returns projected capacity retention (%) at `cycles` for a given `stopLimit`.
 */
export function projectCapacityRetention(cycles: number, stopLimit: number): number {
  const cyclesTo80 = estimateCyclesTo80SoH(stopLimit);
  // Gentle accelerating fade curve calibrated so f(cyclesTo80) = 80%
  const ratio = cycles / Math.max(200, cyclesTo80);
  const retention = 100 - 20 * Math.pow(ratio, 0.92);
  return Number(Math.max(52, Math.min(100, retention)).toFixed(1));
}

/**
 * Estimated years of typical laptop use (180 equivalent cycles/year) before 80% SoH.
 */
export function estimateYearsTo80SoH(stopLimit: number): number {
  const cycles = estimateCyclesTo80SoH(stopLimit);
  return Number((cycles / 220).toFixed(1));
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatTimeShort(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Synthesizes a clean, unmistakable two-tone hardware chime when charge hits limit.
 */
export function playLimitChime(volume = 0.55): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const gainLevel = Math.max(0.05, Math.min(1, volume)) * 0.22;

    const notes = [587.33, 880.0, 1174.66]; // D5 -> A5 -> D6 clean harmonic chime
    notes.forEach((freq, idx) => {
      const ctx = sharedAudioCtx!;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.42);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.45);
    });
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function sanitizeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
