import { Bell, BellOff, Play, Pause, Volume2, VolumeX } from 'lucide-react';
import { CHARGE_PRESETS, ChargeSettings } from '../types/battery';
import { estimateCellVoltage } from '../lib/batteryModel';

interface ControlSidebarProps {
  settings: ChargeSettings;
  updateSettings: (patch: Partial<ChargeSettings>) => void;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotification: () => void;
  onTestChime: () => void;
  batterySupported: boolean;
  simulationMode: boolean;
  onToggleSimulation: (enable: boolean) => void;
  simLevel: number;
  simCharging: boolean;
  simAutoCharge: boolean;
  simCutPowerActive: boolean;
  onSetSimLevel: (level: number) => void;
  onSetSimCharging: (charging: boolean) => void;
  onSetSimAutoCharge: (active: boolean) => void;
  onSetSimCutPower: (active: boolean) => void;
}

export function ControlSidebar({
  settings,
  updateSettings,
  notificationPermission,
  onRequestNotification,
  onTestChime,
  batterySupported,
  simulationMode,
  onToggleSimulation,
  simLevel,
  simCharging,
  simAutoCharge,
  simCutPowerActive,
  onSetSimLevel,
  onSetSimCharging,
  onSetSimAutoCharge,
  onSetSimCutPower,
}: ControlSidebarProps) {
  const stopVoltage = estimateCellVoltage(settings.stopLimit);

  return (
    <aside className="w-full lg:w-[340px] shrink-0 space-y-5">
      {/* Charge Limit Control Card */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Charge Limit Thresholds
        </h2>

        {/* Stop Limit Slider */}
        <div className="mb-5">
          <div className="flex items-baseline justify-between mb-2">
            <label htmlFor="stop-limit-slider" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Stop Charging At
            </label>
            <div className="font-mono tabular-nums">
              <span className="text-xl font-semibold text-slate-900 dark:text-slate-50">
                {settings.stopLimit}
              </span>
              <span className="text-xs text-slate-400 ml-0.5">%</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-2">
                {stopVoltage.toFixed(2)}V
              </span>
            </div>
          </div>

          <input
            id="stop-limit-slider"
            type="range"
            min={50}
            max={100}
            step={1}
            value={settings.stopLimit}
            onChange={(e) => updateSettings({ stopLimit: Number(e.target.value) })}
            style={{
              background: `linear-gradient(to right, var(--slider-fill, #0f766e) ${((settings.stopLimit - 50) / 50) * 100}%, rgba(148,163,184,0.3) ${((settings.stopLimit - 50) / 50) * 100}%)`,
            }}
            className="w-full precision-slider cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1.5">
            <span>50%</span>
            <span>60%</span>
            <span>80%</span>
            <span>100%</span>
          </div>
        </div>

        {/* Resume Limit Slider */}
        <div className="mb-5 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-baseline justify-between mb-2">
            <label htmlFor="resume-limit-slider" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Resume Below
            </label>
            <div className="font-mono tabular-nums">
              <span className="text-base font-semibold text-slate-800 dark:text-slate-100">
                {settings.resumeLimit}
              </span>
              <span className="text-xs text-slate-400 ml-0.5">%</span>
            </div>
          </div>
          <input
            id="resume-limit-slider"
            type="range"
            min={40}
            max={Math.max(40, settings.stopLimit - 1)}
            step={1}
            value={settings.resumeLimit}
            onChange={(e) => updateSettings({ resumeLimit: Number(e.target.value) })}
            style={{
              background: `linear-gradient(to right, #64748b ${((settings.resumeLimit - 40) / Math.max(1, settings.stopLimit - 41)) * 100}%, rgba(148,163,184,0.3) ${((settings.resumeLimit - 40) / Math.max(1, settings.stopLimit - 41)) * 100}%)`,
            }}
            className="w-full precision-slider cursor-pointer"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
            Prevents rapid trickle-charge cycling between {settings.resumeLimit}% and {settings.stopLimit}%.
          </p>
        </div>

        {/* Presets */}
        <div>
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Target Presets
          </span>
          <div className="grid grid-cols-2 gap-2">
            {CHARGE_PRESETS.map((preset) => {
              const active = settings.stopLimit === preset.stopLimit;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    updateSettings({
                      stopLimit: preset.stopLimit,
                      resumeLimit: preset.resumeLimit,
                    })
                  }
                  className={`text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'border-teal-700 bg-teal-50/70 dark:border-teal-400 dark:bg-teal-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {preset.label}
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-teal-800 dark:text-teal-300">
                      {preset.stopLimit}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {preset.summary}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Alert & Alarm Settings */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Browser Guard Alerts
        </h2>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
            {settings.desktopNotifications && notificationPermission === 'granted' ? (
              <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
            ) : (
              <BellOff className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            )}
            <span>Desktop Notification</span>
          </div>
          {notificationPermission === 'granted' ? (
            <button
              type="button"
              onClick={() => updateSettings({ desktopNotifications: !settings.desktopNotifications })}
              className={`px-3 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                settings.desktopNotifications
                  ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              {settings.desktopNotifications ? 'On' : 'Off'}
            </button>
          ) : notificationPermission === 'unsupported' ? (
            <span className="text-[11px] text-slate-400">Unavailable</span>
          ) : (
            <button
              type="button"
              onClick={onRequestNotification}
              className="px-3 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 whitespace-nowrap cursor-pointer"
            >
              Allow
            </button>
          )}
        </div>

        <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              {settings.audioAlert ? (
                <Volume2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
              <span>Limit Reached Chime</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onTestChime}
                className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Test
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ audioAlert: !settings.audioAlert })}
                className={`px-3 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                  settings.audioAlert
                    ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {settings.audioAlert ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          {settings.audioAlert && (
            <input
              type="range"
              aria-label="Chime volume"
              min={0.1}
              max={1}
              step={0.05}
              value={settings.alertVolume}
              onChange={(e) => updateSettings({ alertVolume: Number(e.target.value) })}
              style={{
                background: `linear-gradient(to right, #0f766e ${settings.alertVolume * 100}%, rgba(148,163,184,0.3) ${settings.alertVolume * 100}%)`,
              }}
              className="w-full precision-slider cursor-pointer"
            />
          )}
        </div>
      </div>

      {/* Interactive Cutoff Simulator */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Cutoff Simulator
          </h2>
          {batterySupported && (
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 rounded">
              <button
                type="button"
                onClick={() => onToggleSimulation(false)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                  !simulationMode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Live
              </button>
              <button
                type="button"
                onClick={() => onToggleSimulation(true)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                  simulationMode
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Test
              </button>
            </div>
          )}
        </div>

        {!batterySupported && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            This browser does not expose the Web Battery API (use Chrome or Edge for live telemetry). Use the simulator below to test your {settings.stopLimit}% cutoff alert.
          </p>
        )}

        {simulationMode && (
          <>
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600 dark:text-slate-300">Simulated Charge</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {simLevel}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Simulated battery level"
                min={5}
                max={100}
                value={simLevel}
                onChange={(e) => onSetSimLevel(Number(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #0f766e ${((simLevel - 5) / 95) * 100}%, rgba(148,163,184,0.3) ${((simLevel - 5) / 95) * 100}%)`,
                }}
                className="w-full precision-slider cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSetSimCharging(!simCharging)}
                className="flex-1 py-2 px-3 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer"
              >
                {simCharging ? 'Unplug AC' : 'Plug In AC'}
              </button>
              <button
                type="button"
                onClick={() => onSetSimAutoCharge(!simAutoCharge)}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  simAutoCharge
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                }`}
              >
                {simAutoCharge ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Auto-Run
                  </>
                )}
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={simCutPowerActive}
                onChange={(e) => onSetSimCutPower(e.target.checked)}
                className="w-4 h-4 accent-teal-700 dark:accent-teal-400"
              />
              Preview hardware auto-stop at {settings.stopLimit}%
            </label>
          </>
        )}
      </div>
    </aside>
  );
}
