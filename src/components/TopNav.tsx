import React from 'react';
import {
  BookOpen,
  Columns2,
  IndianRupee,
  Layers,
  Leaf,
  UserCheck,
} from 'lucide-react';
import { ImpactStats, ViewMode } from '../types/leafledger';

interface TopNavProps {
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  impactStats: ImpactStats;
  activeQueueCount: number;
}

const VIEW_MODES: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
  {
    id: 'student',
    label: 'Student View',
    icon: <BookOpen className="h-3.5 w-3.5" />,
  },
  {
    id: 'librarian',
    label: 'Librarian Desk',
    icon: <UserCheck className="h-3.5 w-3.5" />,
  },
  {
    id: 'demo',
    label: 'Side-by-Side Demo',
    icon: <Columns2 className="h-3.5 w-3.5" />,
  },
];

export const TopNav: React.FC<TopNavProps> = ({
  viewMode,
  onChangeViewMode,
  impactStats,
  activeQueueCount,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 shadow-2xs backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Left: Brand */}
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-0 shadow-2xs">
            <img
              src="/pvpsit-logo.png"
              alt="PVPSIT Central Library Logo"
              className="h-full w-full scale-125 object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                PVPSIT Central Library — LeafLedger
              </h1>
            </div>
            <p className="text-xs font-medium text-slate-500">
              Smart Print &amp; Excerpt System • NDLI Club
            </p>
          </div>
        </div>

        {/* Center: Live Summary Stats */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-1.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Leaf className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800/80">
                Sheets Saved
              </div>
              <div className="text-sm font-bold leading-tight text-emerald-800 tabular-nums">
                {impactStats.sheetsSaved}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-1.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <IndianRupee className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800/80">
                Est. Savings (₹)
              </div>
              <div className="text-sm font-bold leading-tight text-emerald-800 tabular-nums">
                ₹{impactStats.rupeesSaved}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-200/70 text-slate-700">
              <Layers className="h-3.5 w-3.5" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Active Queue
              </div>
              <div className="text-sm font-bold leading-tight text-slate-900 tabular-nums">
                {activeQueueCount}
              </div>
            </div>
          </div>
        </div>

        {/* Right: View Modes */}
        <nav
          aria-label="Workspace View Mode"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100/90 p-1"
        >
          {VIEW_MODES.map((mode) => {
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeViewMode(mode.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.icon}
                <span>{mode.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
