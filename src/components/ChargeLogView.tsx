import { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { ChargeLogEntry, LogEventType } from '../types/battery';
import { downloadTextFile, formatDateTime, sanitizeCsvCell } from '../lib/batteryModel';

interface ChargeLogViewProps {
  logs: ChargeLogEntry[];
  onLogSnapshot: (note?: string) => void;
  onClearLogs: () => void;
}

type LogFilter = 'all' | 'alerts' | 'power' | 'notes';

const EVENT_LABELS: Record<LogEventType, string> = {
  'limit-reached': 'Limit Reached',
  'resume-band': 'Resume Band',
  'plug-connected': 'AC Connected',
  'plug-removed': 'AC Removed',
  reading: 'Snapshot',
  webhook: 'Webhook',
  note: 'Note',
};

export function ChargeLogView({ logs, onLogSnapshot, onClearLogs }: ChargeLogViewProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [noteText, setNoteText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    return logs.filter((entry) => {
      if (filter === 'alerts') return entry.type === 'limit-reached' || entry.type === 'resume-band' || entry.type === 'webhook';
      if (filter === 'power') return entry.type === 'plug-connected' || entry.type === 'plug-removed';
      if (filter === 'notes') return entry.type === 'note' || entry.type === 'reading';
      return true;
    });
  }, [logs, filter]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    onLogSnapshot(noteText.trim() || undefined);
    setNoteText('');
  };

  const handleExportCsv = () => {
    const header = ['Timestamp', 'Event', 'Level (%)', 'Charging', 'Source', 'Message'].join(',');
    const rows = logs.map((l) =>
      [
        sanitizeCsvCell(new Date(l.timestamp).toISOString()),
        sanitizeCsvCell(EVENT_LABELS[l.type]),
        sanitizeCsvCell(l.level),
        sanitizeCsvCell(l.charging ? 'Yes' : 'No'),
        sanitizeCsvCell(l.source),
        sanitizeCsvCell(l.message),
      ].join(',')
    );
    downloadTextFile('chargecap-log.csv', [header, ...rows].join('\n'));
  };

  const filterTabs: Array<{ id: LogFilter; label: string }> = [
    { id: 'all', label: 'All Events' },
    { id: 'alerts', label: 'Limit Alerts' },
    { id: 'power', label: 'Plug Events' },
    { id: 'notes', label: 'Snapshots' },
  ];

  return (
    <div className="space-y-5">
      {/* Record Snapshot / Note Bar */}
      <form
        onSubmit={handleAddNote}
        className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c] p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
      >
        <input
          type="text"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Add an optional note (e.g. calibrated BIOS threshold to 80%)…"
          className="flex-1 px-3.5 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Log Reading
        </button>
      </form>

      {/* Log Table Panel */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10141c]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-md">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>

            {logs.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            )}

            {confirmClear && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onClearLogs();
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1 font-medium text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 px-5 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No charge events recorded yet</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Events appear automatically when your laptop connects, disconnects, or hits your {filter === 'alerts' ? 'cutoff limit' : 'thresholds'}. Saved locally on this device.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5 font-medium whitespace-nowrap">Timestamp</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Event</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">Level</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Source</th>
                  <th className="py-2.5 px-5 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-5 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(entry.timestamp)}
                    </td>
                    <td
                      className={`py-3 px-4 font-medium whitespace-nowrap ${
                        entry.type === 'limit-reached'
                          ? 'text-amber-700 dark:text-amber-400'
                          : entry.type === 'resume-band'
                            ? 'text-teal-800 dark:text-teal-300'
                            : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {EVENT_LABELS[entry.type]}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {entry.level}%
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {entry.source === 'hardware' ? 'Battery API' : 'Simulation'}
                    </td>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300">{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
