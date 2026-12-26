import { useState } from 'react';
import { Check, Copy, Download, RotateCcw, Send, Terminal } from 'lucide-react';
import {
  ChargeSettings,
  LinuxMethod,
  MacMethod,
  OperatingSystem,
  WindowsVendor,
} from '../types/battery';
import { generatePrimaryArtifact, generateRestoreArtifact } from '../lib/scriptGenerators';
import { downloadTextFile } from '../lib/batteryModel';

interface HardwareLimiterViewProps {
  settings: ChargeSettings;
  updateSettings: (patch: Partial<ChargeSettings>) => void;
  currentLevel: number;
  onSendWebhook: (event: 'limit_reached' | 'resume_charging' | 'test', level: number) => void;
  webhookStatus: { state: 'idle' | 'sending' | 'ok' | 'error'; message: string };
}

export function HardwareLimiterView({
  settings,
  updateSettings,
  currentLevel,
  onSendWebhook,
  webhookStatus,
}: HardwareLimiterViewProps) {
  const [copiedKey, setCopiedKey] = useState<'cmd' | 'code' | 'restore' | null>(null);
  const [showRestore, setShowRestore] = useState(false);

  const primaryArtifact = generatePrimaryArtifact(settings);
  const restoreArtifact = generateRestoreArtifact(settings);
  const activeArtifact = showRestore ? restoreArtifact : primaryArtifact;

  const copyText = async (text: string, key: 'cmd' | 'code' | 'restore') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be denied in non-secure contexts
    }
  };

  const osOptions: Array<{ id: OperatingSystem; label: string }> = [
    { id: 'windows', label: 'Windows' },
    { id: 'macos', label: 'macOS' },
    { id: 'linux', label: 'Linux' },
  ];

  const windowsVendors: Array<{ id: WindowsVendor; label: string }> = [
    { id: 'generic', label: 'Any Laptop (Guard)' },
    { id: 'lenovo', label: 'Lenovo' },
    { id: 'asus', label: 'ASUS' },
    { id: 'dell', label: 'Dell' },
    { id: 'hp', label: 'HP' },
  ];

  const linuxMethods: Array<{ id: LinuxMethod; label: string }> = [
    { id: 'systemd', label: 'systemd (Persistent)' },
    { id: 'tlp', label: 'TLP Config' },
    { id: 'oneshot', label: 'Immediate sysfs' },
  ];

  const macMethods: Array<{ id: MacMethod; label: string }> = [
    { id: 'battery-cli', label: 'SMC Cutoff (battery CLI)' },
    { id: 'launchd-alert', label: 'Alert Daemon (No sudo)' },
  ];

  return (
    <div className="space-y-6">
      {/* Honest Hardware Architecture Note */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="max-w-3xl">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Hardware Charge Cutoff Installer ({settings.stopLimit}% Stop / {settings.resumeLimit}% Resume)
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Web browsers can read your battery level and alert you, but browser sandboxes cannot write directly to laptop charging firmware (EC/SMC). Run the generated script below once on your laptop to physically stop charging at{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {settings.stopLimit}%
              </span>{' '}
              even when plugged in overnight.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadTextFile(primaryArtifact.filename, primaryArtifact.content)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download {primaryArtifact.filename}
            </button>
          </div>
        </div>

        {/* OS & Method Configurator */}
        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Operating System */}
          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Operating System
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-md">
              {osOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    updateSettings({ operatingSystem: opt.id });
                    setShowRestore(false);
                  }}
                  className={`py-2 px-3 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    settings.operatingSystem === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Vendor / Method selector */}
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              {settings.operatingSystem === 'windows'
                ? 'Laptop Brand / Method'
                : settings.operatingSystem === 'linux'
                  ? 'Linux Persistence Method'
                  : 'macOS Enforcement Mode'}
            </label>

            {settings.operatingSystem === 'windows' && (
              <div className="flex flex-wrap gap-1.5">
                {windowsVendors.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => updateSettings({ windowsVendor: v.id })}
                    className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      settings.windowsVendor === v.id
                        ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}

            {settings.operatingSystem === 'linux' && (
              <div className="flex flex-wrap gap-1.5">
                {linuxMethods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateSettings({ linuxMethod: m.id })}
                    className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      settings.linuxMethod === m.id
                        ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {settings.operatingSystem === 'macos' && (
              <div className="flex flex-wrap gap-1.5">
                {macMethods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateSettings({ macMethod: m.id })}
                    className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      settings.macMethod === m.id
                        ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* OS-Specific Extra Input */}
          <div className="lg:col-span-3">
            {settings.operatingSystem === 'linux' ? (
              <div>
                <label
                  htmlFor="linux-bat-name"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2"
                >
                  Battery Device ID
                </label>
                <input
                  id="linux-bat-name"
                  type="text"
                  value={settings.linuxBatteryName}
                  onChange={(e) => updateSettings({ linuxBatteryName: e.target.value })}
                  placeholder="BAT0"
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="poll-interval"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2"
                >
                  Monitor Check Interval
                </label>
                <select
                  id="poll-interval"
                  value={settings.pollIntervalSec}
                  onChange={(e) => updateSettings({ pollIntervalSec: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                >
                  <option value={30}>Every 30 seconds</option>
                  <option value={60}>Every 1 minute</option>
                  <option value={120}>Every 2 minutes</option>
                  <option value={300}>Every 5 minutes</option>
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Generated Script Viewer */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowRestore(false)}
              className={`text-xs font-semibold pb-0.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                !showRestore
                  ? 'border-teal-700 text-slate-900 dark:border-teal-400 dark:text-slate-50'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Install Limit ({settings.stopLimit}%)
            </button>
            <button
              type="button"
              onClick={() => setShowRestore(true)}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold pb-0.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                showRestore
                  ? 'border-teal-700 text-slate-900 dark:border-teal-400 dark:text-slate-50'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Restore 100%
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(activeArtifact.content, showRestore ? 'restore' : 'code')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedKey === (showRestore ? 'restore' : 'code') ? (
                <>
                  <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Script
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(activeArtifact.filename, activeArtifact.content)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download
            </button>
          </div>
        </div>

        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
          <p className="text-xs text-slate-600 dark:text-slate-300 mb-2.5">{activeArtifact.description}</p>
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-900 text-slate-100 rounded-md font-mono text-xs overflow-x-auto">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <Terminal className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
              <span>{activeArtifact.runCommand}</span>
            </div>
            <button
              type="button"
              onClick={() => copyText(activeArtifact.runCommand, 'cmd')}
              className="text-xs text-slate-300 hover:text-white shrink-0 pl-2 cursor-pointer"
            >
              {copiedKey === 'cmd' ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <pre className="p-5 text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200 overflow-x-auto bg-white dark:bg-[#0c1017] max-h-[420px]">
          <code>{activeArtifact.content}</code>
        </pre>
      </div>

      {/* Optional Smart Plug Cutoff Webhook */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Smart Plug AC Cutoff Webhook (Optional)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              If your laptop firmware does not support a built-in charge cap, connect a local Home Assistant, Shelly, or IFTTT webhook to cut AC outlet power automatically at {settings.stopLimit}%. When enabled, this URL is also embedded in your downloaded script.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={settings.webhookEnabled}
              onChange={(e) => updateSettings({ webhookEnabled: e.target.checked })}
              className="w-4 h-4 accent-teal-700 dark:accent-teal-400"
            />
            Enable Webhook
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-7">
            <label
              htmlFor="webhook-url"
              className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5"
            >
              POST Webhook Endpoint
            </label>
            <input
              id="webhook-url"
              type="url"
              value={settings.webhookUrl}
              onChange={(e) => updateSettings({ webhookUrl: e.target.value })}
              placeholder="http://homeassistant.local:8123/api/webhook/chargecap_off"
              className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoTriggerWebhookOnLimit}
                disabled={!settings.webhookEnabled}
                onChange={(e) => updateSettings({ autoTriggerWebhookOnLimit: e.target.checked })}
                className="w-4 h-4 accent-teal-700 dark:accent-teal-400"
              />
              Auto-fire in browser
            </label>
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              disabled={!settings.webhookUrl.trim() || webhookStatus.state === 'sending'}
              onClick={() => onSendWebhook('test', currentLevel)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Test POST
            </button>
          </div>
        </div>

        {webhookStatus.message && (
          <p
            className={`mt-2.5 text-xs font-mono ${
              webhookStatus.state === 'error'
                ? 'text-rose-700 dark:text-rose-400'
                : webhookStatus.state === 'ok'
                  ? 'text-teal-800 dark:text-teal-300'
                  : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {webhookStatus.message}
          </p>
        )}
      </div>

      {/* Quick OEM Reference Table */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Built-In Firmware Charge Cap Reference
          </h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-5 font-medium">Manufacturer</th>
              <th className="py-2.5 px-5 font-medium">Native Cutoff Path</th>
              <th className="py-2.5 px-5 font-medium">Linux Kernel Interface</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
            <tr>
              <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">Lenovo ThinkPad / IdeaPad</td>
              <td className="py-3 px-5">Lenovo Vantage → Power → Charge Threshold</td>
              <td className="py-3 px-5 font-mono text-[11px]">thinkpad_acpi / ideapad_laptop</td>
            </tr>
            <tr>
              <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">ASUS Zenbook / ROG</td>
              <td className="py-3 px-5">MyASUS Battery Care or G-Helper</td>
              <td className="py-3 px-5 font-mono text-[11px]">asus_wmi (charge_control_end_threshold)</td>
            </tr>
            <tr>
              <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">Dell XPS / Latitude</td>
              <td className="py-3 px-5">BIOS → Power or Dell Command | Configure</td>
              <td className="py-3 px-5 font-mono text-[11px]">dell_smm / libsmbios</td>
            </tr>
            <tr>
              <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">Apple MacBook (M1–M4 / Intel)</td>
              <td className="py-3 px-5">battery CLI / AlDente / Optimized Charging</td>
              <td className="py-3 px-5 font-mono text-[11px]">Apple SMC (BCLM / CH0B / CH0C)</td>
            </tr>
            <tr>
              <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">HP EliteBook / Pavilion</td>
              <td className="py-3 px-5">BIOS (F10) → Battery Health Manager (80%)</td>
              <td className="py-3 px-5 font-mono text-[11px]">BIOS-managed (EC enforced)</td>
            </tr>
            <tr>
              <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">Framework Laptop</td>
              <td className="py-3 px-5">BIOS → Charge Limit (20%–100%)</td>
              <td className="py-3 px-5 font-mono text-[11px]">cros_charge_control</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
