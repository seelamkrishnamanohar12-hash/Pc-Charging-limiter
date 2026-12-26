import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryTelemetry,
  ChargeLogEntry,
  ChargeSettings,
  DEFAULT_SETTINGS,
  LogEventType,
} from '../types/battery';
import { playLimitChime } from '../lib/batteryModel';

interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  level: number;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
}

const SETTINGS_KEY = 'chargecap.settings.v1';
const LOG_KEY = 'chargecap.log.v1';
const MAX_LOG_ENTRIES = 120;

function loadSettings(): ChargeSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ChargeSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      stopLimit: clamp(Number(parsed.stopLimit ?? DEFAULT_SETTINGS.stopLimit), 50, 100),
      resumeLimit: clamp(Number(parsed.resumeLimit ?? DEFAULT_SETTINGS.resumeLimit), 40, 99),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadLogs(): ChargeLogEntry[] {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_LOG_ENTRIES) : [];
  } catch {
    return [];
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function useBatteryMonitor() {
  const [settings, setSettingsState] = useState<ChargeSettings>(loadSettings);
  const [logs, setLogs] = useState<ChargeLogEntry[]>(loadLogs);
  const [limitAlertActive, setLimitAlertActive] = useState(false);
  const [alertDismissedAtLevel, setAlertDismissedAtLevel] = useState<number | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [webhookStatus, setWebhookStatus] = useState<{ state: 'idle' | 'sending' | 'ok' | 'error'; message: string }>({
    state: 'idle',
    message: '',
  });

  const [telemetry, setTelemetry] = useState<BatteryTelemetry>({
    supported: false,
    initialized: false,
    level: 68,
    charging: true,
    chargingTime: 1620,
    dischargingTime: Infinity,
    source: 'simulation',
    lastUpdated: Date.now(),
  });

  const [simulationMode, setSimulationMode] = useState(false);
  const [simAutoCharge, setSimAutoCharge] = useState(false);
  const [simCutPowerActive, setSimCutPowerActive] = useState(false);

  const batteryRef = useRef<BatteryManagerLike | null>(null);
  const prevLevelRef = useRef<number | null>(null);
  const prevChargingRef = useRef<boolean | null>(null);
  const lastLimitNotifiedRef = useRef<boolean>(false);

  const addLog = useCallback(
    (type: LogEventType, message: string, level: number, charging: boolean, source: 'hardware' | 'simulation') => {
      const entry: ChargeLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        level,
        charging,
        type,
        message,
        source,
      };
      setLogs((prev) => [entry, ...prev].slice(0, MAX_LOG_ENTRIES));
    },
    []
  );

  // Persist settings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  // Apply dark mode class cleanly on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Persist logs
  useEffect(() => {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(logs));
    } catch {
      // ignore storage quota errors
    }
  }, [logs]);

  const updateSettings = useCallback((patch: Partial<ChargeSettings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      if (next.resumeLimit >= next.stopLimit) {
        next.resumeLimit = Math.max(40, next.stopLimit - 5);
      }
      if (next.stopLimit <= next.resumeLimit) {
        next.stopLimit = Math.min(100, next.resumeLimit + 5);
      }
      return next;
    });
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      setNotificationPermission('denied');
    }
  }, []);

  const sendWebhook = useCallback(
    async (event: 'limit_reached' | 'resume_charging' | 'test', level: number) => {
      const url = settings.webhookUrl.trim();
      if (!url) {
        setWebhookStatus({ state: 'error', message: 'Enter a valid webhook URL first.' });
        return;
      }
      let parsed: URL;
      try {
        parsed = new URL(url);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          throw new Error('Protocol must be http or https');
        }
      } catch {
        setWebhookStatus({ state: 'error', message: 'Webhook URL must start with https:// or http://' });
        return;
      }

      setWebhookStatus({ state: 'sending', message: 'Sending request…' });
      try {
        const res = await fetch(parsed.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            app: 'ChargeCap',
            event,
            level,
            stopLimit: settings.stopLimit,
            resumeLimit: settings.resumeLimit,
            timestamp: new Date().toISOString(),
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        setWebhookStatus({ state: 'ok', message: `Webhook delivered (HTTP ${res.status})` });
        addLog('webhook', `Webhook '${event}' delivered (HTTP ${res.status})`, level, telemetry.charging, telemetry.source);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Request blocked by CORS or network';
        setWebhookStatus({ state: 'error', message: `Could not reach webhook: ${msg}` });
        addLog('webhook', `Webhook '${event}' failed: ${msg}`, level, telemetry.charging, telemetry.source);
      }
    },
    [addLog, settings.resumeLimit, settings.stopLimit, settings.webhookUrl, telemetry.charging, telemetry.source]
  );

  // Connect to real Web Battery Status API
  useEffect(() => {
    const nav = navigator as NavigatorWithBattery;
    if (!nav.getBattery) {
      setTelemetry((prev) => ({ ...prev, supported: false, initialized: true, source: 'simulation' }));
      setSimulationMode(true);
      return;
    }

    let cancelled = false;

    const syncFromBattery = () => {
      const bm = batteryRef.current;
      if (!bm || cancelled) return;
      const pct = Math.round(bm.level * 100);
      setTelemetry({
        supported: true,
        initialized: true,
        level: pct,
        charging: bm.charging,
        chargingTime: bm.chargingTime,
        dischargingTime: bm.dischargingTime,
        source: 'hardware',
        lastUpdated: Date.now(),
      });
    };

    nav
      .getBattery()
      .then((bm) => {
        if (cancelled) return;
        batteryRef.current = bm;
        syncFromBattery();
        bm.addEventListener('levelchange', syncFromBattery);
        bm.addEventListener('chargingchange', syncFromBattery);
        bm.addEventListener('chargingtimechange', syncFromBattery);
        bm.addEventListener('dischargingtimechange', syncFromBattery);
      })
      .catch(() => {
        if (cancelled) return;
        setTelemetry((prev) => ({ ...prev, supported: false, initialized: true, source: 'simulation' }));
        setSimulationMode(true);
      });

    return () => {
      cancelled = true;
      const bm = batteryRef.current;
      if (bm) {
        bm.removeEventListener('levelchange', syncFromBattery);
        bm.removeEventListener('chargingchange', syncFromBattery);
        bm.removeEventListener('chargingtimechange', syncFromBattery);
        bm.removeEventListener('dischargingtimechange', syncFromBattery);
      }
    };
  }, []);

  // Optional auto-simulation timer so users can test the 80% cutoff live
  useEffect(() => {
    if (!simulationMode || !simAutoCharge) return;

    const id = window.setInterval(() => {
      setTelemetry((prev) => {
        if (prev.source !== 'simulation') return prev;
        if (simCutPowerActive && prev.level >= settings.stopLimit) {
          // Simulating hardware stopping charge cleanly at stopLimit
          return {
            ...prev,
            charging: false,
            chargingTime: Infinity,
            lastUpdated: Date.now(),
          };
        }
        const delta = prev.charging ? 1 : -1;
        const nextLevel = clamp(prev.level + delta, 15, 100);
        if (simCutPowerActive && prev.charging && nextLevel >= settings.stopLimit) {
          return {
            ...prev,
            level: settings.stopLimit,
            charging: false,
            chargingTime: Infinity,
            lastUpdated: Date.now(),
          };
        }
        const estChargingTime = nextLevel >= 100 ? 0 : (100 - nextLevel) * 52;
        const estDischargingTime = nextLevel * 210;
        return {
          ...prev,
          level: nextLevel,
          chargingTime: prev.charging ? estChargingTime : Infinity,
          dischargingTime: prev.charging ? Infinity : estDischargingTime,
          lastUpdated: Date.now(),
        };
      });
    }, 900);

    return () => window.clearInterval(id);
  }, [simulationMode, simAutoCharge, simCutPowerActive, settings.stopLimit]);

  // Core charge-limit watcher & alert engine
  useEffect(() => {
    if (!telemetry.initialized) return;

    const source = simulationMode ? 'simulation' : telemetry.source;
    const prevCharging = prevChargingRef.current;
    const prevLevel = prevLevelRef.current;

    if (prevCharging !== null && prevCharging !== telemetry.charging) {
      addLog(
        telemetry.charging ? 'plug-connected' : 'plug-removed',
        telemetry.charging
          ? `Charger connected at ${telemetry.level}%`
          : `Charger disconnected at ${telemetry.level}%`,
        telemetry.level,
        telemetry.charging,
        source
      );
    }

    const reachedLimit = telemetry.charging && telemetry.level >= settings.stopLimit;
    const belowResume = !telemetry.charging || telemetry.level <= settings.resumeLimit;

    if (reachedLimit) {
      if (alertDismissedAtLevel === null || telemetry.level > alertDismissedAtLevel) {
        setLimitAlertActive(true);
      }

      if (!lastLimitNotifiedRef.current) {
        lastLimitNotifiedRef.current = true;
        addLog(
          'limit-reached',
          `Charge limit reached (${telemetry.level}% ≥ ${settings.stopLimit}%). Unplug AC adapter to preserve cell health.`,
          telemetry.level,
          telemetry.charging,
          source
        );

        if (settings.audioAlert) {
          playLimitChime(settings.alertVolume);
        }

        if (settings.desktopNotifications && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('ChargeCap — Limit Reached', {
              body: `Battery reached ${telemetry.level}% (limit ${settings.stopLimit}%). Unplug charger to preserve battery health.`,
              tag: 'chargecap-limit',
            });
          } catch {
            // ignore notification errors in restricted contexts
          }
        }

        if (settings.webhookEnabled && settings.autoTriggerWebhookOnLimit && settings.webhookUrl.trim()) {
          void sendWebhook('limit_reached', telemetry.level);
        }
      }
    } else if (belowResume) {
      setLimitAlertActive(false);
      setAlertDismissedAtLevel(null);
      if (lastLimitNotifiedRef.current && telemetry.level <= settings.resumeLimit && prevLevel !== null && prevLevel > settings.resumeLimit) {
        addLog(
          'resume-band',
          `Charge entered resume band (${telemetry.level}% ≤ ${settings.resumeLimit}%). Ready to recharge.`,
          telemetry.level,
          telemetry.charging,
          source
        );
      }
      lastLimitNotifiedRef.current = false;
    }

    prevChargingRef.current = telemetry.charging;
    prevLevelRef.current = telemetry.level;
  }, [
    telemetry.initialized,
    telemetry.level,
    telemetry.charging,
    telemetry.source,
    simulationMode,
    settings.stopLimit,
    settings.resumeLimit,
    settings.audioAlert,
    settings.alertVolume,
    settings.desktopNotifications,
    settings.webhookEnabled,
    settings.autoTriggerWebhookOnLimit,
    settings.webhookUrl,
    alertDismissedAtLevel,
    addLog,
    sendWebhook,
  ]);

  const activeTelemetry: BatteryTelemetry = simulationMode
    ? { ...telemetry, source: 'simulation' }
    : telemetry;

  const setSimLevel = useCallback((level: number) => {
    const clamped = clamp(Math.round(level), 5, 100);
    setTelemetry((prev) => ({
      ...prev,
      level: clamped,
      source: 'simulation',
      chargingTime: prev.charging ? (100 - clamped) * 52 : Infinity,
      dischargingTime: prev.charging ? Infinity : clamped * 210,
      lastUpdated: Date.now(),
    }));
  }, []);

  const setSimCharging = useCallback((charging: boolean) => {
    setTelemetry((prev) => ({
      ...prev,
      charging,
      source: 'simulation',
      chargingTime: charging ? (100 - prev.level) * 52 : Infinity,
      dischargingTime: charging ? Infinity : prev.level * 210,
      lastUpdated: Date.now(),
    }));
  }, []);

  const toggleSimulationMode = useCallback((enable: boolean) => {
    setSimulationMode(enable);
    setSimAutoCharge(false);
    if (!enable && batteryRef.current) {
      const bm = batteryRef.current;
      setTelemetry({
        supported: true,
        initialized: true,
        level: Math.round(bm.level * 100),
        charging: bm.charging,
        chargingTime: bm.chargingTime,
        dischargingTime: bm.dischargingTime,
        source: 'hardware',
        lastUpdated: Date.now(),
      });
    } else if (enable) {
      setTelemetry((prev) => ({ ...prev, source: 'simulation', lastUpdated: Date.now() }));
    }
  }, []);

  const dismissLimitAlert = useCallback(() => {
    setLimitAlertActive(false);
    setAlertDismissedAtLevel(telemetry.level);
  }, [telemetry.level]);

  const logCurrentSnapshot = useCallback(
    (note?: string) => {
      const source = simulationMode ? 'simulation' : telemetry.source;
      addLog(
        note ? 'note' : 'reading',
        note?.trim() || `Manual snapshot: ${telemetry.level}% (${telemetry.charging ? 'AC Charging' : 'On Battery'})`,
        telemetry.level,
        telemetry.charging,
        source
      );
    },
    [addLog, simulationMode, telemetry.charging, telemetry.level, telemetry.source]
  );

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const testChime = useCallback(() => {
    playLimitChime(settings.alertVolume);
  }, [settings.alertVolume]);

  return {
    settings,
    updateSettings,
    telemetry: activeTelemetry,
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
  };
}
