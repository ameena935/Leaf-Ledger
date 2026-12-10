import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  CompletedLogEntry,
  JobStatus,
  PrintJob,
} from '../types/leafledger';
import {
  formatDisplayDate,
  formatRemainingTime,
  getEffectiveStatus,
} from '../store/useLeafLedgerStore';

interface LibrarianDeskProps {
  jobs: PrintJob[];
  completedLog: CompletedLogEntry[];
  now: number;
  activeDateKey: string;
  todayPrintsCount: number;
  onReleaseAndClear: (jobId: string) => void;
  onRemoveJob: (jobId: string) => void;
  onSimulateNextDay: () => void;
  onResetSampleQueue: () => void;
  getJobBlobUrl: (jobId: string) => string | undefined;
}

type FilterTab = 'all' | JobStatus;

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'released', label: 'Released' },
  { id: 'expired', label: 'Expired' },
];

function matchesTokenOrPin(job: PrintJob, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return false;
  const normalizedTokenQuery = q.startsWith('#') ? q.slice(1) : q;
  const numericQuery = /^\d+$/.test(normalizedTokenQuery)
    ? String(Number(normalizedTokenQuery))
    : null;

  if (job.pin.includes(q)) return true;
  if (job.tokenLabel.toLowerCase().includes(q)) return true;
  if (numericQuery !== null && String(job.tokenNumber) === numericQuery) {
    return true;
  }
  return false;
}

export const LibrarianDesk: React.FC<LibrarianDeskProps> = ({
  jobs,
  completedLog,
  now,
  activeDateKey,
  todayPrintsCount,
  onReleaseAndClear,
  onRemoveJob,
  onSimulateNextDay,
  onResetSampleQueue,
  getJobBlobUrl,
}) => {
  const [pinQuery, setPinQuery] = useState<string>('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [releaseConfirmation, setReleaseConfirmation] = useState<{
    tokenLabel: string;
    pin: string;
    sheetsSaved: number;
  } | null>(null);

  const counts = useMemo(() => {
    const c = { all: 0, active: 0, released: 0, expired: 0 };
    for (const j of jobs) {
      if (!j?.id) continue;
      c.all += 1;
      const s = getEffectiveStatus(j, now);
      c[s] += 1;
    }
    return c;
  }, [jobs, now]);

  const filteredJobs = useMemo(() => {
    const q = pinQuery.trim().toLowerCase();
    const matched = jobs.filter((job) => {
      if (!job?.id) return false;
      const status = getEffectiveStatus(job, now);
      if (activeTab !== 'all' && status !== activeTab) return false;
      if (!q) return true;
      return (
        matchesTokenOrPin(job, q) ||
        job.fileName.toLowerCase().includes(q) ||
        job.studentLabel.toLowerCase().includes(q)
      );
    });

    // Place active print passes at the top of the queue (newest first)
    return matched.sort((a, b) => {
      const statusA = getEffectiveStatus(a, now);
      const statusB = getEffectiveStatus(b, now);
      if (statusA === 'active' && statusB !== 'active') return -1;
      if (statusA !== 'active' && statusB === 'active') return 1;
      return b.createdAt - a.createdAt;
    });
  }, [jobs, now, activeTab, pinQuery]);

  const handleReleaseClick = (job: PrintJob) => {
    if (!job?.id) return;
    onReleaseAndClear(job.id);
    setReleaseConfirmation({
      tokenLabel: job.tokenLabel,
      pin: job.pin,
      sheetsSaved: job.sheetsSaved,
    });
  };

  const handleResetClick = () => {
    setReleaseConfirmation(null);
    onResetSampleQueue();
  };

  const displayDate = formatDisplayDate(activeDateKey);

  return (
    <section className="flex flex-col gap-5">
      {/* Desk Header & Controls */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                Librarian Release Desk
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums">
                <Calendar className="h-3 w-3" />
                Today&apos;s Prints: {todayPrintsCount} • {displayDate}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900">
              Verify Print Passes &amp; Release Jobs
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Look up by daily token (e.g. #01) or 4-digit PIN, preview
              compiled sheets, and release to clear the file from memory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSimulateNextDay}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-slate-600" />
              Simulate Next Day
            </button>
            <button
              type="button"
              onClick={handleResetClick}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-600" />
              Reset Sample Queue
            </button>
          </div>
        </div>

        {releaseConfirmation && (
          <div
            role="status"
            className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Released &amp; Cleared — Token{' '}
                <strong>{releaseConfirmation.tokenLabel}</strong> (PIN{' '}
                <strong className="font-mono tracking-wider">
                  {releaseConfirmation.pin}
                </strong>
                ) marked complete ({releaseConfirmation.sheetsSaved} sheet
                {releaseConfirmation.sheetsSaved === 1 ? '' : 's'} saved).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReleaseConfirmation(null)}
              className="text-[11px] font-semibold text-emerald-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Token / PIN Search & Filter Tabs */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={pinQuery}
              onChange={(e) => setPinQuery(e.target.value)}
              aria-label="Search print queue by token (#04 or 4), 4-digit PIN, roll number, or filename"
              placeholder="Search Token (#01 / 1), 4-digit PIN, roll no, or file..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
            />
          </div>

          <div
            role="group"
            aria-label="Filter print queue by status"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100/90 p-1"
          >
            {FILTER_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}{' '}
                  <span className="ml-0.5 text-[11px] text-slate-500 tabular-nums">
                    ({counts[tab.id]})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Queue List */}
      <div className="flex flex-col gap-3">
        {filteredJobs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-xs">
            <p className="text-xs font-semibold text-slate-700">
              {jobs.length === 0
                ? 'The print queue is currently empty.'
                : 'No print passes match your current Token/PIN search or status filter.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {jobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPinQuery('');
                    setActiveTab('all');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                >
                  Clear Search &amp; Filters
                </button>
              )}
              <button
                type="button"
                onClick={handleResetClick}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Sample Queue
              </button>
            </div>
          </div>
        ) : (
          filteredJobs.map((job) => {
            if (!job?.id) return null;
            const status = getEffectiveStatus(job, now);
            const blobUrl = getJobBlobUrl(job.id);
            const isMatch =
              pinQuery.trim().length > 0 && matchesTokenOrPin(job, pinQuery);

            const statusAccentClass =
              status === 'active'
                ? 'border-l-emerald-500'
                : status === 'expired'
                  ? 'border-l-amber-400'
                  : 'border-l-slate-300';

            return (
              <div
                key={job.id}
                className={`rounded-2xl border border-l-4 p-4 shadow-xs transition-all ${statusAccentClass} ${
                  isMatch
                    ? 'border-emerald-500 bg-emerald-50/30 ring-2 ring-emerald-200'
                    : 'border-slate-200/90 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {/* Token & PIN Badge */}
                    <div className="flex items-center gap-1.5">
                      <div
                        className={`rounded-xl border px-2.5 py-1.5 text-center ${
                          isMatch
                            ? 'border-emerald-400 bg-emerald-50'
                            : 'border-emerald-200 bg-emerald-50/60'
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                          Token
                        </div>
                        <div className="font-mono text-base font-bold tracking-tight text-emerald-700 tabular-nums">
                          {job.tokenLabel}
                        </div>
                      </div>

                      <div
                        className={`rounded-xl border px-2.5 py-1.5 text-center ${
                          isMatch
                            ? 'border-emerald-300 bg-emerald-50'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          PIN
                        </div>
                        <div className="font-mono text-base font-bold tracking-wider text-slate-900 tabular-nums">
                          {job.pin}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">
                          {job.fileName}
                        </h3>
                        {isMatch && (
                          <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                            Match
                          </span>
                        )}
                        {status === 'active' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {formatRemainingTime(job.expiresAt, now)}
                          </span>
                        )}
                        {status === 'released' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            Released
                          </span>
                        )}
                        {status === 'expired' && (
                          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Expired
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {job.studentLabel}
                        </span>
                        <span>•</span>
                        <span>{job.category}</span>
                        <span>•</span>
                        <span>
                          {job.finalSheets} sheet
                          {job.finalSheets === 1 ? '' : 's'} (
                          {job.isTwoUp ? '2-Up' : '1-Up'})
                        </span>
                        <span>•</span>
                        <span className="font-semibold text-emerald-700">
                          {job.sheetsSaved} saved (₹{job.rupeesSaved})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {status === 'active' && (
                      <>
                        {blobUrl && !job.cleared ? (
                          <a
                            href={blobUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Preview PDF
                          </a>
                        ) : (
                          <span
                            title="Sample metadata job or file held in originating tab memory"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-500"
                          >
                            {job.hasInMemoryFile
                              ? 'In originating tab'
                              : 'Sample metadata'}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleReleaseClick(job)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Release &amp; Clear File
                        </button>
                      </>
                    )}

                    {status === 'expired' && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-amber-800">
                          Expired • File cleared
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveJob(job.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                        >
                          Remove
                        </button>
                      </div>
                    )}

                    {status === 'released' && (
                      <span className="text-[11px] font-medium text-slate-500">
                        {job.cleared ? 'File cleared' : 'Completed'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Completed Log */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">Completed Log</h3>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            Metadata only • No retained files
          </span>
        </div>

        {completedLog.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No jobs released yet. Click &ldquo;Release &amp; Clear File&rdquo;
            on an active job above to record completion.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Token</th>
                  <th className="py-2 pr-3 font-semibold">PIN</th>
                  <th className="py-2 pr-3 font-semibold">Document</th>
                  <th className="py-2 pr-3 font-semibold">Sheets Saved</th>
                  <th className="py-2 text-right font-semibold">Released At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {completedLog.map((entry, idx) => {
                  if (!entry) return null;
                  return (
                    <tr
                      key={`${entry.id ?? idx}-${entry.releasedAt}`}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-2.5 pr-3 font-mono font-bold text-emerald-700 tabular-nums">
                        {entry.tokenLabel}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                        {entry.pin}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-700">
                        {entry.fileName}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-emerald-700 tabular-nums">
                        {entry.sheetsSaved} (₹{entry.rupeesSaved})
                      </td>
                      <td className="py-2.5 text-right text-slate-500 tabular-nums">
                        {new Date(entry.releasedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
