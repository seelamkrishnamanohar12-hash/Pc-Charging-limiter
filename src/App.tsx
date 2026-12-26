import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  Moon,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useBatteryMonitor } from './hooks/useBatteryMonitor';
import { BatteryCellGauge } from './components/BatteryCellGauge';
import { ControlSidebar } from './components/ControlSidebar';
import { VoltageWearChart } from './components/VoltageWearChart';
import { CycleLifespanChart } from './components/CycleLifespanChart';
import { HardwareLimiterView } from './components/HardwareLimiterView';
import { ChargeLogView } from './components/ChargeLogView';
import {
  downloadTextFile,
  estimateCellVoltage,
  estimateCyclesTo80SoH,
  estimateStressMultiplier,
  estimateYearsTo80SoH,
  formatDuration,
  formatTimeShort,
} from './lib/batteryModel';
import { generatePrimaryArtifact } from './lib/scriptGenerators';

type ActiveTab = 'monitor' | 'hardware' | 'lifespan' | 'log';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('monitor');

  const {
    settings,
    updateSettings,
    telemetry,
    logs,
    limitAlertActive,
    dismissLimitAlert,
    notificationPermission,
    requestNotificationPermission,
    simulationMode,
    toggleSimulationMode,
    simAutoCharge,
    setSimAutoCharge,
    simCutPowerActive,
    setSimCutPowerActive,
    setSimLevel,
    setSimCharging,
    logCurrentSnapshot,
    clearLogs,
    testChime,
    sendWebhook,
    webhookStatus,
  } = useBatteryMonitor();

  const osLabel =
    settings.operatingSystem === 'macos'
      ? 'macOS'
      : settings.operatingSystem === 'linux'
        ? 'Linux'
        : 'Windows';

  const primaryArtifact = useMemo(() => generatePrimaryArtifact(settings), [settings]);

  const stopCycles = estimateCyclesTo80SoH(settings.stopLimit);
  const fullCycles = estimateCyclesTo80SoH(100);
  const cycleMultiplier = (stopCycles / fullCycles).toFixed(1);
  const currentVoltage = estimateCellVoltage(telemetry.level);

  const etaToLimitText = useMemo(() => {
    if (!telemetry.charging) return formatDuration(telemetry.dischargingTime);
    if (telemetry.level >= settings.stopLimit) return 'Reached';
    if (!Number.isFinite(telemetry.chargingTime) || telemetry.chargingTime <= 0) return 'Calculating';
    const remainingToFull = Math.max(1, 100 - telemetry.level);
    const remainingToLimit = Math.max(0, settings.stopLimit - telemetry.level);
    const proportionalSec = (remainingToLimit / remainingToFull) * telemetry.chargingTime;
    return formatDuration(proportionalSec);
  }, [telemetry.charging, telemetry.chargingTime, telemetry.dischargingTime, telemetry.level, settings.stopLimit]);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'monitor', label: 'Monitor' },
    { id: 'hardware', label: 'Hardware Limit' },
    { id: 'lifespan', label: 'Lifespan Model' },
    { id: 'log', label: 'Charge Log' },
  ];

  const comparisonLimits = useMemo(() => {
    const base = [60, 80, 90, 100];
    if (!base.includes(settings.stopLimit)) {
      base.push(settings.stopLimit);
      base.sort((a, b) => a - b);
    }
    return base;
  }, [settings.stopLimit]);

  const handleQuickDownload = () => {
    downloadTextFile(primaryArtifact.filename, primaryArtifact.content);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f7f9] dark:bg-[#090c11] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0c1017]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('monitor')}
            className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ChargeCap
          </button>

          {/* Zone 2: 4 clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium pb-0.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === item.id
                    ? 'border-teal-700 text-slate-900 dark:border-teal-400 dark:text-slate-50'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleQuickDownload}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download Script
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          className="md:hidden border-t border-slate-100 dark:border-slate-800/80 px-4 py-2 flex items-center gap-4 overflow-x-auto"
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 pb-1 border-b-2 ${
                activeTab === item.id
                  ? 'border-teal-700 text-slate-900 dark:border-teal-400 dark:text-slate-50'
                  : 'border-transparent text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Workspace Toolbar (outside <header> per Top Bar Contract) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {telemetry.source === 'hardware' ? 'Live Battery API' : 'Simulation Preview'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Limit {settings.stopLimit}% / Resume {settings.resumeLimit}%
            </span>
            <span aria-hidden="true">·</span>
            <span>{osLabel} script ready</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Updated {formatTimeShort(telemetry.lastUpdated)}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => logCurrentSnapshot()}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              Save Snapshot
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() =>
                updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              {settings.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  Light
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  Dark
                </>
              )}
            </button>
          </div>
        </div>

        {/* High-Visibility Limit Reached Banner */}
        {limitAlertActive && (
          <div
            role="alert"
            className="border border-amber-400 dark:border-amber-500/70 bg-amber-50 dark:bg-amber-950/40 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                  Charge limit reached ({telemetry.level}% — target {settings.stopLimit}%)
                </p>
                <p className="text-xs text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                  Unplug your AC adapter now, or install the {osLabel} hardware cutoff script so charging stops automatically next time.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('hardware')}
                className="px-3.5 py-2 text-xs font-medium bg-amber-700 hover:bg-amber-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 rounded-md whitespace-nowrap cursor-pointer"
              >
                Setup Auto-Stop
              </button>
              <button
                type="button"
                onClick={dismissLimitAlert}
                aria-label="Dismiss alert"
                className="p-2 text-amber-800 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: Live Asymmetric Console */}
        {activeTab === 'monitor' && (
          <div className="flex flex-col lg:flex-row items-start gap-6">
            <ControlSidebar
              settings={settings}
              updateSettings={updateSettings}
              notificationPermission={notificationPermission}
              onRequestNotification={requestNotificationPermission}
              onTestChime={testChime}
              batterySupported={telemetry.supported}
              simulationMode={simulationMode}
              onToggleSimulation={toggleSimulationMode}
              simLevel={telemetry.level}
              simCharging={telemetry.charging}
              simAutoCharge={simAutoCharge}
              simCutPowerActive={simCutPowerActive}
              onSetSimLevel={setSimLevel}
              onSetSimCharging={setSimCharging}
              onSetSimAutoCharge={setSimAutoCharge}
              onSetSimCutPower={setSimCutPowerActive}
            />

            <div className="flex-1 min-w-0 w-full space-y-6">
              {/* Main Battery Gauge Stage */}
              <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-6 md:p-7">
                <BatteryCellGauge
                  level={telemetry.level}
                  charging={telemetry.charging}
                  stopLimit={settings.stopLimit}
                  resumeLimit={settings.resumeLimit}
                  limitReached={limitAlertActive}
                  simCutPowerActive={simCutPowerActive}
                  source={telemetry.source}
                />

                {/* 4-column Precision Telemetry Strip */}
                <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-6">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Power Source</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-50">
                      {telemetry.charging ? 'AC Adapter' : 'On Battery'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {telemetry.charging ? `Est. to ${settings.stopLimit}%` : 'Est. Remaining'}
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-50">
                      {etaToLimitText}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Cell Voltage</div>
                    <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-50">
                      {currentVoltage.toFixed(2)}
                      <span className="text-xs font-normal text-slate-400 ml-1">V</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Est. Cycle Life</div>
                    <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-teal-800 dark:text-teal-300">
                      {cycleMultiplier}×
                      <span className="text-xs font-normal text-slate-400 ml-1">vs 100%</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Hardware Auto-Stop Bridge Strip */}
              <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 max-w-2xl">
                  <Terminal className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Stop charging automatically at {settings.stopLimit}% on {osLabel}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Because browsers cannot cut laptop charging current directly, download the {osLabel} script ({primaryArtifact.filename}) to enforce your {settings.stopLimit}% limit at the OS/firmware level even when ChargeCap is closed.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('hardware')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Script Setup
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </section>

              {/* Voltage & Wear Chart */}
              <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 md:p-6">
                <VoltageWearChart
                  stopLimit={settings.stopLimit}
                  resumeLimit={settings.resumeLimit}
                  currentLevel={telemetry.level}
                />
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: Hardware Limit Installer */}
        {activeTab === 'hardware' && (
          <HardwareLimiterView
            settings={settings}
            updateSettings={updateSettings}
            currentLevel={telemetry.level}
            onSendWebhook={sendWebhook}
            webhookStatus={webhookStatus}
          />
        )}

        {/* TAB 3: Battery Lifespan Model */}
        {activeTab === 'lifespan' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 md:p-6">
                <CycleLifespanChart stopLimit={settings.stopLimit} />
              </section>
              <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 md:p-6">
                <VoltageWearChart
                  stopLimit={settings.stopLimit}
                  resumeLimit={settings.resumeLimit}
                  currentLevel={telemetry.level}
                />
              </section>
            </div>

            <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Empirical Upper-Cutoff Comparison Table
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Assumes ~220 full equivalent cycles per year at moderate ambient temperature (25 °C).
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5 font-medium">Stop Limit</th>
                    <th className="py-2.5 px-4 font-medium text-right">Peak Cell Voltage</th>
                    <th className="py-2.5 px-4 font-medium text-right">Stress Index</th>
                    <th className="py-2.5 px-4 font-medium text-right">Cycles to 80% Health</th>
                    <th className="py-2.5 px-5 font-medium text-right">Est. Service Life</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {comparisonLimits.map((lim) => {
                    const active = lim === settings.stopLimit;
                    const v = estimateCellVoltage(lim);
                    const s = estimateStressMultiplier(lim);
                    const cyc = estimateCyclesTo80SoH(lim);
                    const yrs = estimateYearsTo80SoH(lim);
                    return (
                      <tr
                        key={lim}
                        className={
                          active
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 text-slate-900 dark:text-slate-50'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        <td className="py-3 px-5 font-sans font-medium">
                          {lim}%{active ? ' (Selected)' : ''}
                        </td>
                        <td className="py-3 px-4 text-right">{v.toFixed(2)} V</td>
                        <td className="py-3 px-4 text-right">{s.toFixed(2)}×</td>
                        <td className="py-3 px-4 text-right">{cyc.toLocaleString()}</td>
                        <td className="py-3 px-5 text-right">{yrs.toFixed(1)} yrs</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* TAB 4: Charge Log */}
        {activeTab === 'log' && (
          <ChargeLogView
            logs={logs}
            onLogSnapshot={logCurrentSnapshot}
            onClearLogs={clearLogs}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 mt-10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>ChargeCap · All preferences and charge logs stay locally in your browser.</span>
          <span>Override to 100% every 1–2 months only if your battery gauge needs recalibration.</span>
        </div>
      </footer>
    </div>
  );
}
