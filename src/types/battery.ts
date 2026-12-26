export type OperatingSystem = 'windows' | 'macos' | 'linux';

export type WindowsVendor = 'generic' | 'lenovo' | 'asus' | 'dell' | 'hp';
export type LinuxMethod = 'systemd' | 'tlp' | 'oneshot';
export type MacMethod = 'battery-cli' | 'launchd-alert';

export type ChargePresetId = 'dock' | 'daily' | 'balanced' | 'travel';

export interface ChargePreset {
  id: ChargePresetId;
  label: string;
  stopLimit: number;
  resumeLimit: number;
  summary: string;
}

export interface ChargeSettings {
  stopLimit: number;
  resumeLimit: number;
  desktopNotifications: boolean;
  audioAlert: boolean;
  alertVolume: number; // 0 to 1
  pollIntervalSec: number;
  operatingSystem: OperatingSystem;
  windowsVendor: WindowsVendor;
  linuxMethod: LinuxMethod;
  macMethod: MacMethod;
  linuxBatteryName: string;
  webhookUrl: string;
  webhookEnabled: boolean;
  autoTriggerWebhookOnLimit: boolean;
  theme: 'light' | 'dark';
}

export type LogEventType =
  | 'limit-reached'
  | 'resume-band'
  | 'plug-connected'
  | 'plug-removed'
  | 'reading'
  | 'webhook'
  | 'note';

export interface ChargeLogEntry {
  id: string;
  timestamp: number;
  level: number;
  charging: boolean;
  type: LogEventType;
  message: string;
  source: 'hardware' | 'simulation';
}

export interface BatteryTelemetry {
  supported: boolean;
  initialized: boolean;
  level: number; // 0 - 100 integer
  charging: boolean;
  chargingTime: number; // seconds or Infinity
  dischargingTime: number; // seconds or Infinity
  source: 'hardware' | 'simulation';
  lastUpdated: number;
}

export interface GeneratedArtifact {
  filename: string;
  language: string;
  title: string;
  description: string;
  runCommand: string;
  content: string;
}

export const CHARGE_PRESETS: ChargePreset[] = [
  {
    id: 'dock',
    label: 'Desk Dock',
    stopLimit: 60,
    resumeLimit: 55,
    summary: 'Plugged in all day',
  },
  {
    id: 'daily',
    label: 'Daily Health',
    stopLimit: 80,
    resumeLimit: 75,
    summary: 'Balanced longevity',
  },
  {
    id: 'balanced',
    label: 'Extended Day',
    stopLimit: 90,
    resumeLimit: 85,
    summary: 'Long mobile sessions',
  },
  {
    id: 'travel',
    label: 'Travel Top-Up',
    stopLimit: 100,
    resumeLimit: 95,
    summary: 'Full capacity override',
  },
];

export const DEFAULT_SETTINGS: ChargeSettings = {
  stopLimit: 80,
  resumeLimit: 75,
  desktopNotifications: true,
  audioAlert: true,
  alertVolume: 0.55,
  pollIntervalSec: 30,
  operatingSystem: detectInitialOS(),
  windowsVendor: 'generic',
  linuxMethod: 'systemd',
  macMethod: 'battery-cli',
  linuxBatteryName: 'BAT0',
  webhookUrl: '',
  webhookEnabled: false,
  autoTriggerWebhookOnLimit: false,
  theme: 'light',
};

function detectInitialOS(): OperatingSystem {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('linux') && !ua.includes('android')) return 'linux';
  return 'windows';
}
