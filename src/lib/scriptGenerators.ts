import { ChargeSettings, GeneratedArtifact } from '../types/battery';

function safeBatName(name: string): string {
  const cleaned = name.trim().replace(/[^A-Za-z0-9_-]/g, '');
  return cleaned || 'BAT0';
}

function safeWebhookUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString().replace(/["'`$\\]/g, '');
  } catch {
    return '';
  }
}

export function generatePrimaryArtifact(settings: ChargeSettings): GeneratedArtifact {
  switch (settings.operatingSystem) {
    case 'linux':
      return generateLinuxArtifact(settings);
    case 'macos':
      return generateMacArtifact(settings);
    case 'windows':
    default:
      return generateWindowsArtifact(settings);
  }
}

export function generateRestoreArtifact(settings: ChargeSettings): GeneratedArtifact {
  const bat = safeBatName(settings.linuxBatteryName);
  switch (settings.operatingSystem) {
    case 'linux':
      return {
        filename: 'chargecap-restore-100.sh',
        language: 'bash',
        title: 'Restore Full 100% Charging (Linux)',
        description: 'Removes the persistent systemd service and resets your firmware cutoff back to 100%.',
        runCommand: 'chmod +x chargecap-restore-100.sh && sudo ./chargecap-restore-100.sh',
        content: `#!/usr/bin/env bash
set -euo pipefail

BAT="${bat}"
BASE="/sys/class/power_supply/\${BAT}"

echo "Restoring full 100% charging on \${BAT}..."

if systemctl list-unit-files | grep -q "chargecap-limit.service"; then
  systemctl disable --now chargecap-limit.service || true
  rm -f /etc/systemd/system/chargecap-limit.service
  systemctl daemon-reload
fi

if [ -f /etc/tlp.d/99-chargecap.conf ]; then
  rm -f /etc/tlp.d/99-chargecap.conf
  if command -v tlp >/dev/null 2>&1; then
    tlp start || true
  fi
fi

if [ -w "\${BASE}/charge_control_end_threshold" ]; then
  echo 100 > "\${BASE}/charge_control_end_threshold"
fi
if [ -w "\${BASE}/charge_control_start_threshold" ]; then
  echo 0 > "\${BASE}/charge_control_start_threshold"
fi

echo "Done. Charging limit removed (restored to 100%)."
`,
      };
    case 'macos':
      return {
        filename: 'chargecap-restore-100.sh',
        language: 'bash',
        title: 'Restore Full 100% Charging (macOS)',
        description: 'Disables the background ChargeCap limiter and lets macOS charge normally to 100%.',
        runCommand: 'chmod +x chargecap-restore-100.sh && ./chargecap-restore-100.sh',
        content: `#!/usr/bin/env bash
set -euo pipefail

PLIST="$HOME/Library/LaunchAgents/com.chargecap.monitor.plist"
if [ -f "$PLIST" ]; then
  launchctl unload "$PLIST" 2>/dev/null || true
  rm -f "$PLIST"
fi

if command -v battery >/dev/null 2>&1; then
  battery maintain stop || true
  echo "Stopped 'battery' CLI charge limit. Your Mac will charge to 100%."
else
  echo "Removed ChargeCap LaunchAgent. Normal 100% charging restored."
fi
`,
      };
    case 'windows':
    default:
      return {
        filename: 'chargecap-restore-100.ps1',
        language: 'powershell',
        title: 'Restore Full 100% Charging (Windows)',
        description: 'Removes the scheduled ChargeCap monitor task and restores vendor defaults when available.',
        runCommand: 'powershell -ExecutionPolicy Bypass -File .\\chargecap-restore-100.ps1',
        content: `# ChargeCap Restore Script (Windows)
# Removes the background monitor task and resets Dell CCTK threshold if present.

$TaskName = "ChargeCap-BatteryMonitor"
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Removed scheduled task: $TaskName"
} else {
  Write-Host "No scheduled task named $TaskName found."
}

$Cctk = "C:\\Program Files (x86)\\Dell\\Command Configure\\X86_64\\cctk.exe"
if (Test-Path $Cctk) {
  Write-Host "Resetting Dell charging mode to Adaptive/Standard..."
  & $Cctk --PrimaryBattChargeCfg=Standard
}

Write-Host "Restore complete. Charging can proceed to 100%."
`,
      };
  }
}

function generateLinuxArtifact(settings: ChargeSettings): GeneratedArtifact {
  const stop = settings.stopLimit;
  const start = Math.min(settings.resumeLimit, stop - 1);
  const bat = safeBatName(settings.linuxBatteryName);

  if (settings.linuxMethod === 'tlp') {
    return {
      filename: '99-chargecap.conf',
      language: 'ini',
      title: `TLP Drop-In Config (${stop}% / ${start}%)`,
      description: 'Persistent firmware threshold config for ThinkPad, ASUS, Huawei, Framework, Dell, and System76 laptops using TLP.',
      runCommand: `sudo cp 99-chargecap.conf /etc/tlp.d/99-chargecap.conf && sudo tlp start`,
      content: `# ChargeCap TLP configuration drop-in
# Install to: /etc/tlp.d/99-chargecap.conf
# Apply with: sudo tlp start
# Verify with: sudo tlp-stat -b

START_CHARGE_THRESH_${bat}=${start}
STOP_CHARGE_THRESH_${bat}=${stop}
`,
    };
  }

  if (settings.linuxMethod === 'oneshot') {
    return {
      filename: 'chargecap-apply.sh',
      language: 'bash',
      title: `Immediate Kernel Cutoff (${stop}% / ${start}%)`,
      description: 'Applies hardware charge stop immediately via Linux sysfs. Reverts after reboot unless installed as a systemd unit.',
      runCommand: 'chmod +x chargecap-apply.sh && sudo ./chargecap-apply.sh',
      content: `#!/usr/bin/env bash
set -euo pipefail

BAT="${bat}"
STOP_LIMIT=${stop}
START_LIMIT=${start}
BASE="/sys/class/power_supply/\${BAT}"

if [ ! -d "$BASE" ]; then
  echo "Battery \${BAT} not found. Available supplies:" >&2
  ls -1 /sys/class/power_supply/
  exit 1
fi

if [ -f "\${BASE}/charge_control_end_threshold" ]; then
  echo "\${STOP_LIMIT}" > "\${BASE}/charge_control_end_threshold"
  echo "Hardware stop limit set to \${STOP_LIMIT}% on \${BAT}."
elif [ -f "\${BASE}/charge_stop_threshold" ]; then
  echo "\${STOP_LIMIT}" > "\${BASE}/charge_stop_threshold"
  echo "Legacy stop limit set to \${STOP_LIMIT}% on \${BAT}."
else
  echo "Error: Kernel driver for \${BAT} does not expose a charge stop threshold." >&2
  exit 1
fi

if [ -f "\${BASE}/charge_control_start_threshold" ]; then
  echo "\${START_LIMIT}" > "\${BASE}/charge_control_start_threshold" || true
  echo "Hardware resume threshold set to \${START_LIMIT}%."
fi
`,
    };
  }

  // Default: persistent systemd service
  return {
    filename: 'chargecap-install-linux.sh',
    language: 'bash',
    title: `Persistent Hardware Limiter (${stop}% / ${start}%)`,
    description: 'Installs a systemd service that sets your laptop Embedded Controller cutoff to stop charging at boot and wake.',
    runCommand: 'chmod +x chargecap-install-linux.sh && sudo ./chargecap-install-linux.sh',
    content: `#!/usr/bin/env bash
# ChargeCap — Persistent Linux Hardware Battery Limit Installer
# Sets Embedded Controller stop limit to ${stop}% (resume at ${start}%)
set -euo pipefail

BAT="${bat}"
STOP_LIMIT=${stop}
START_LIMIT=${start}
BASE="/sys/class/power_supply/\${BAT}"

if [ "$EUID" -ne 0 ]; then
  echo "Please run with sudo: sudo $0" >&2
  exit 1
fi

if [ ! -d "$BASE" ]; then
  echo "Battery \${BAT} not found. Detected power supplies:" >&2
  ls -1 /sys/class/power_supply/
  exit 1
fi

END_FILE=""
START_FILE=""
if [ -f "\${BASE}/charge_control_end_threshold" ]; then
  END_FILE="\${BASE}/charge_control_end_threshold"
elif [ -f "\${BASE}/charge_stop_threshold" ]; then
  END_FILE="\${BASE}/charge_stop_threshold"
fi

if [ -f "\${BASE}/charge_control_start_threshold" ]; then
  START_FILE="\${BASE}/charge_control_start_threshold"
elif [ -f "\${BASE}/charge_start_threshold" ]; then
  START_FILE="\${BASE}/charge_start_threshold"
fi

if [ -z "$END_FILE" ]; then
  echo "Your laptop firmware/kernel driver does not expose a sysfs charge cutoff for \${BAT}." >&2
  echo "Tip: Check if vendor kernel modules (thinkpad_acpi, asus_wmi, dell_smm_hwmon) are loaded." >&2
  exit 1
fi

START_CMD=""
if [ -n "$START_FILE" ]; then
  START_CMD="echo \${START_LIMIT} > \${START_FILE}; "
fi

cat > /etc/systemd/system/chargecap-limit.service <<EOF
[Unit]
Description=ChargeCap Hardware Battery Charge Limit (\${STOP_LIMIT}%)
After=multi-user.target suspend.target hibernate.target hybrid-sleep.target

[Service]
Type=oneshot
ExecStart=/bin/sh -c '\${START_CMD}echo \${STOP_LIMIT} > \${END_FILE}'

[Install]
WantedBy=multi-user.target suspend.target hibernate.target hybrid-sleep.target
EOF

systemctl daemon-reload
systemctl enable --now chargecap-limit.service

echo "Active hardware limit: stop=\$(cat "$END_FILE")%"
[ -n "$START_FILE" ] && echo "Active resume threshold: start=\$(cat "$START_FILE")%"
echo "Installed chargecap-limit.service to persist across reboots and sleep."
`,
  };
}

function generateMacArtifact(settings: ChargeSettings): GeneratedArtifact {
  const stop = settings.stopLimit;
  const start = Math.min(settings.resumeLimit, stop - 1);
  const webhookUrl = safeWebhookUrl(settings.webhookUrl);
  const webhookLine =
    settings.webhookEnabled && webhookUrl
      ? `\n    curl -fsS -X POST -H "Content-Type: application/json" -d '{"event":"limit_reached","level":'"$PCT"',"limit":${stop}}' "${webhookUrl}" >/dev/null 2>&1 || true`
      : '';

  if (settings.macMethod === 'launchd-alert') {
    return {
      filename: 'chargecap-install-mac-alert.sh',
      language: 'bash',
      title: `Background macOS Alert Daemon (${stop}%)`,
      description: 'Lightweight LaunchAgent that checks macOS battery percentage every interval and sends a native notification at the limit (no sudo required).',
      runCommand: 'chmod +x chargecap-install-mac-alert.sh && ./chargecap-install-mac-alert.sh',
      content: `#!/usr/bin/env bash
# ChargeCap — macOS Native Alert LaunchAgent (stops notification spam with hysteresis)
set -euo pipefail

APP_DIR="$HOME/.chargecap"
SCRIPT="$APP_DIR/monitor.sh"
STATE="$APP_DIR/alerted"
PLIST="$HOME/Library/LaunchAgents/com.chargecap.monitor.plist"

mkdir -p "$APP_DIR" "$HOME/Library/LaunchAgents"

cat > "$SCRIPT" <<'EOS'
#!/usr/bin/env bash
STOP_LIMIT=${stop}
RESUME_LIMIT=${start}
STATE="$HOME/.chargecap/alerted"

INFO="$(pmset -g batt)"
PCT="$(echo "$INFO" | grep -Eo '[0-9]+%' | head -n1 | tr -d '%')"
IS_AC="$(echo "$INFO" | grep -q "AC Power" && echo "1" || echo "0")"

[ -z "$PCT" ] && exit 0

if [ "$IS_AC" = "1" ] && [ "$PCT" -ge "$STOP_LIMIT" ]; then
  if [ ! -f "$STATE" ]; then
    osascript -e "display notification \\"Battery reached \${PCT}% (limit \${STOP_LIMIT}%). Unplug charger to preserve health.\\" with title \\"ChargeCap\\" sound name \\"Glass\\""${webhookLine}
    touch "$STATE"
  fi
elif [ "$PCT" -le "$RESUME_LIMIT" ] || [ "$IS_AC" = "0" ]; then
  rm -f "$STATE"
fi
EOS

chmod +x "$SCRIPT"

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.chargecap.monitor</string>
  <key>ProgramArguments</key><array><string>$SCRIPT</string></array>
  <key>StartInterval</key><integer>${settings.pollIntervalSec}</integer>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
EOF

launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
echo "ChargeCap macOS monitor installed (${stop}% limit, checks every ${settings.pollIntervalSec}s)."
`,
    };
  }

  return {
    filename: 'chargecap-install-mac.sh',
    language: 'bash',
    title: `macOS SMC Hardware Cutoff (${stop}%)`,
    description: 'Uses the open-source `battery` CLI to write the charge limit directly to your Mac SMC controller so charging physically stops at your target.',
    runCommand: 'chmod +x chargecap-install-mac.sh && ./chargecap-install-mac.sh',
    content: `#!/usr/bin/env bash
# ChargeCap — macOS Hardware Charge Cutoff Setup (Apple Silicon & Intel)
# Physically pauses charging at ${stop}% via the open-source 'battery' SMC CLI.
set -euo pipefail

STOP_LIMIT=${stop}

if ! command -v battery >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    echo "Installing battery CLI via Homebrew..."
    brew install battery
  else
    echo "Homebrew not found. Install battery CLI with:"
    echo "  curl -s https://raw.githubusercontent.com/actuallymentor/battery/main/setup.sh | bash"
    exit 1
  fi
fi

echo "Applying persistent hardware charge limit: \${STOP_LIMIT}%..."
battery maintain "\${STOP_LIMIT}"

echo "Done. Your Mac will physically stop charging at \${STOP_LIMIT}%."
echo "Check status anytime with: battery status"
echo "Restore 100% anytime with: battery maintain stop"
`,
  };
}

function generateWindowsArtifact(settings: ChargeSettings): GeneratedArtifact {
  const stop = settings.stopLimit;
  const start = Math.min(settings.resumeLimit, stop - 1);
  const webhookUrl = safeWebhookUrl(settings.webhookUrl);
  const webhookBlock =
    settings.webhookEnabled && webhookUrl
      ? `
        try {
          $body = @{ event = "limit_reached"; level = $pct; limit = ${stop} } | ConvertTo-Json
          Invoke-RestMethod -Uri "${webhookUrl}" -Method Post -ContentType "application/json" -Body $body | Out-Null
        } catch { }`
      : '';

  if (settings.windowsVendor === 'dell') {
    return {
      filename: 'chargecap-dell.ps1',
      language: 'powershell',
      title: `Dell Firmware Charge Limit (${stop}% / ${start}%)`,
      description: 'Writes your custom start/stop thresholds directly to Dell BIOS/EC using Dell Command | Configure (cctk.exe).',
      runCommand: 'powershell -ExecutionPolicy Bypass -File .\\chargecap-dell.ps1',
      content: `# ChargeCap — Dell Hardware Charge Limit (Administrator required)
# Requires Dell Command | Configure: https://www.dell.com/support/kbdoc/000178000
$Cctk = "C:\\Program Files (x86)\\Dell\\Command Configure\\X86_64\\cctk.exe"

if (-not (Test-Path $Cctk)) {
  Write-Error "Dell Command | Configure (cctk.exe) not found at $Cctk"
  exit 1
}

Write-Host "Setting Dell BIOS battery charge thresholds: Start=${start}%, Stop=${stop}%..."
& $Cctk --PrimaryBattChargeCfg=Custom:${start}-${stop}

if ($LASTEXITCODE -eq 0) {
  Write-Host "Success. Your Dell laptop firmware will stop charging at ${stop}%."
} else {
  Write-Warning "Command returned exit code $LASTEXITCODE. Ensure PowerShell is running as Administrator."
}
`,
    };
  }

  if (settings.windowsVendor === 'asus') {
    return {
      filename: 'chargecap-asus-limit.ps1',
      language: 'powershell',
      title: `ASUS Hardware Limit Setup (${stop}%)`,
      description: 'Applies ASUS Battery Health Charging threshold using the ASUS System Control WMI interface (with fallback check for G-Helper / MyASUS).',
      runCommand: 'powershell -ExecutionPolicy Bypass -File .\\chargecap-asus-limit.ps1',
      content: `# ChargeCap — ASUS Battery Charge Limit (Administrator recommended)
$TargetLimit = ${stop}

try {
  $wmi = Get-WmiObject -Namespace root\\wmi -Class AsusAtkWmi_WMNB -ErrorAction Stop
  # Device ID 0x00120057 = Battery Health Charging threshold on supported ASUS laptops
  $null = $wmi.DEVS(0x00120057, $TargetLimit)
  Write-Host "ASUS EC charge limit set to $TargetLimit%."
} catch {
  Write-Warning "Direct ASUS WMI write unavailable on this model."
  Write-Host "Recommended native options:"
  Write-Host "  1. Open MyASUS -> Device Settings -> Battery Care Mode (set limit to $TargetLimit%)."
  Write-Host "  2. Or install lightweight open-source G-Helper (winget install seerge.g-helper) and set Charge Limit slider to $TargetLimit%."
}
`,
    };
  }

  if (settings.windowsVendor === 'lenovo') {
    return {
      filename: 'chargecap-lenovo-limit.ps1',
      language: 'powershell',
      title: `Lenovo ThinkPad / IdeaPad Limit (${stop}%)`,
      description: 'Checks Lenovo Vantage Conservation / Charge Threshold settings and installs the ChargeCap alert guard as backup.',
      runCommand: 'powershell -ExecutionPolicy Bypass -File .\\chargecap-lenovo-limit.ps1',
      content: `# ChargeCap — Lenovo Battery Charge Limit Helper
$StopLimit = ${stop}
$StartLimit = ${start}

Write-Host "Lenovo hardware cutoff configuration:"
Write-Host "  ThinkPad: Open Lenovo Vantage -> Device -> Power -> Battery Charge Threshold"
Write-Host "            Set 'Start charging when below' = $StartLimit%"
Write-Host "            Set 'Stop charging at'          = $StopLimit%"
Write-Host "  IdeaPad/Legion: Enable Conservation Mode (~60% or ~80% depending on model)."
Write-Host ""
Write-Host "Installing ChargeCap Windows Task Scheduler guard (checks every ${settings.pollIntervalSec}s)..."

$ScriptDir = "$env:LOCALAPPDATA\\ChargeCap"
New-Item -ItemType Directory -Force -Path $ScriptDir | Out-Null
$MonitorPath = "$ScriptDir\\monitor.ps1"

@'
$StopLimit = ${stop}
$ResumeLimit = ${start}
$StateFile = "$env:LOCALAPPDATA\\ChargeCap\\alerted.flag"

$bat = Get-CimInstance -Namespace root\\cimv2 -ClassName Win32_Battery | Select-Object -First 1
if (-not $bat) { exit 0 }

$pct = [int]$bat.EstimatedChargeRemaining
$charging = ($bat.BatteryStatus -eq 2 -or $bat.BatteryStatus -eq 6 -or $bat.BatteryStatus -eq 7 -or $bat.BatteryStatus -eq 8 -or $bat.BatteryStatus -eq 9)

if ($charging -and $pct -ge $StopLimit) {
  if (-not (Test-Path $StateFile)) {
    [System.Media.SystemSounds]::Exclamation.Play()
    Add-Type -AssemblyName System.Windows.Forms
    $n = New-Object System.Windows.Forms.NotifyIcon
    $n.Icon = [System.Drawing.SystemIcons]::Information
    $n.Visible = $true
    $n.ShowBalloonTip(8000, "ChargeCap — Limit Reached", "Battery is at $pct% (target $StopLimit%). Unplug charger to preserve battery health.", [System.Windows.Forms.ToolTipIcon]::Info)
    Start-Sleep -Seconds 9
    $n.Dispose()${webhookBlock}
    New-Item -ItemType File -Force -Path $StateFile | Out-Null
  }
} elseif (-not $charging -or $pct -le $ResumeLimit) {
  Remove-Item -Force -Path $StateFile -ErrorAction SilentlyContinue
}
'@ | Set-Content -Path $MonitorPath -Encoding UTF8

$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \`"$MonitorPath\`""
$Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Seconds ${Math.max(60, settings.pollIntervalSec)})
Register-ScheduledTask -TaskName "ChargeCap-BatteryMonitor" -Action $Action -Trigger $Trigger -Force | Out-Null
Write-Host "Installed ChargeCap-BatteryMonitor task."
`,
    };
  }

  // Generic / HP Windows script
  return {
    filename: 'chargecap-windows-guard.ps1',
    language: 'powershell',
    title:
      settings.windowsVendor === 'hp'
        ? `HP BIOS Guide + Windows Guard (${stop}%)`
        : `Windows Background Charge Guard (${stop}%)`,
    description:
      settings.windowsVendor === 'hp'
        ? 'Installs a silent Task Scheduler monitor that alerts at your limit (and optionally triggers a smart plug webhook). Pair with HP BIOS Battery Health Manager (80%).'
        : 'Installs a zero-dependency PowerShell background monitor that chimes, notifies, and optionally cuts a smart plug webhook at your exact cutoff.',
    runCommand: 'powershell -ExecutionPolicy Bypass -File .\\chargecap-windows-guard.ps1',
    content: `# ChargeCap — Windows Battery Limit Guard (No third-party apps required)
# Target stop limit: ${stop}% | Resume band: ${start}%
${
  settings.windowsVendor === 'hp'
    ? `# HP Hardware Tip: Reboot -> press F10 (BIOS) -> Configuration -> Battery Health Manager -> "Maximize My Battery Health" (caps charge around 80%).\n`
    : ''
}
$ScriptDir = "$env:LOCALAPPDATA\\ChargeCap"
New-Item -ItemType Directory -Force -Path $ScriptDir | Out-Null
$MonitorPath = "$ScriptDir\\monitor.ps1"

@'
$StopLimit = ${stop}
$ResumeLimit = ${start}
$StateFile = "$env:LOCALAPPDATA\\ChargeCap\\alerted.flag"

$bat = Get-CimInstance -Namespace root\\cimv2 -ClassName Win32_Battery | Select-Object -First 1
if (-not $bat) { exit 0 }

$pct = [int]$bat.EstimatedChargeRemaining
$charging = ($bat.BatteryStatus -eq 2 -or $bat.BatteryStatus -eq 6 -or $bat.BatteryStatus -eq 7 -or $bat.BatteryStatus -eq 8 -or $bat.BatteryStatus -eq 9)

if ($charging -and $pct -ge $StopLimit) {
  if (-not (Test-Path $StateFile)) {
    [System.Media.SystemSounds]::Exclamation.Play()
    Add-Type -AssemblyName System.Windows.Forms
    $n = New-Object System.Windows.Forms.NotifyIcon
    $n.Icon = [System.Drawing.SystemIcons]::Information
    $n.Visible = $true
    $n.ShowBalloonTip(8000, "ChargeCap — Limit Reached", "Battery reached $pct% (limit $StopLimit%). Unplug charger to preserve health.", [System.Windows.Forms.ToolTipIcon]::Info)
    Start-Sleep -Seconds 9
    $n.Dispose()${webhookBlock}
    New-Item -ItemType File -Force -Path $StateFile | Out-Null
  }
} elseif (-not $charging -or $pct -le $ResumeLimit) {
  Remove-Item -Force -Path $StateFile -ErrorAction SilentlyContinue
}
'@ | Set-Content -Path $MonitorPath -Encoding UTF8

$IntervalSec = ${Math.max(60, settings.pollIntervalSec)}
$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \`"$MonitorPath\`""
$Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Seconds $IntervalSec)
Register-ScheduledTask -TaskName "ChargeCap-BatteryMonitor" -Action $Action -Trigger $Trigger -Force | Out-Null

Write-Host "ChargeCap installed. Checks battery every $IntervalSec seconds and alerts at ${stop}%."
Write-Host "To remove later, run chargecap-restore-100.ps1."
`,
  };
}
