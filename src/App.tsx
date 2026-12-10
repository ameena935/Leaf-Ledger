import React, { useState } from 'react';
import { ViewMode } from './types/leafledger';
import { useLeafLedgerStore } from './store/useLeafLedgerStore';
import { TopNav } from './components/TopNav';
import { StudentPortal } from './components/StudentPortal';
import { LibrarianDesk } from './components/LibrarianDesk';

export const App: React.FC = () => {
  const [viewMode, setViewMode] = useState<ViewMode>('demo');
  const {
    jobs,
    completedLog,
    impactStats,
    activeQueueCount,
    activeDateKey,
    todayPrintsCount,
    now,
    createPrintPass,
    releaseAndClearJob,
    removeJob,
    simulateNextDay,
    resetSampleQueue,
    getJobBlobUrl,
  } = useLeafLedgerStore();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        impactStats={impactStats}
        activeQueueCount={activeQueueCount}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {viewMode === 'student' && (
          <div className="mx-auto max-w-3xl">
            <StudentPortal
              now={now}
              onCreatePass={createPrintPass}
              getJobBlobUrl={getJobBlobUrl}
              jobs={jobs}
            />
          </div>
        )}

        {viewMode === 'librarian' && (
          <div className="mx-auto max-w-4xl">
            <LibrarianDesk
              jobs={jobs}
              completedLog={completedLog}
              now={now}
              activeDateKey={activeDateKey}
              todayPrintsCount={todayPrintsCount}
              onReleaseAndClear={releaseAndClearJob}
              onRemoveJob={removeJob}
              onSimulateNextDay={simulateNextDay}
              onResetSampleQueue={resetSampleQueue}
              getJobBlobUrl={getJobBlobUrl}
            />
          </div>
        )}

        {viewMode === 'demo' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
            <StudentPortal
              now={now}
              onCreatePass={createPrintPass}
              getJobBlobUrl={getJobBlobUrl}
              jobs={jobs}
            />
            <LibrarianDesk
              jobs={jobs}
              completedLog={completedLog}
              now={now}
              activeDateKey={activeDateKey}
              todayPrintsCount={todayPrintsCount}
              onReleaseAndClear={releaseAndClearJob}
              onRemoveJob={removeJob}
              onSimulateNextDay={simulateNextDay}
              onResetSampleQueue={resetSampleQueue}
              getJobBlobUrl={getJobBlobUrl}
            />
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
