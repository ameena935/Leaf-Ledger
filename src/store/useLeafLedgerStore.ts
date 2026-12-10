import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CompletedLogEntry,
  DailyTokenState,
  DocCategory,
  ImpactStats,
  JobStatus,
  PrintJob,
  ShelfRecommendation,
} from '../types/leafledger';

const STORAGE_KEY = 'leafledger_pvpsit_state_v1';
const TOKEN_STORAGE_KEY = 'leafledger_pvpsit_daily_token_v1';
const PASS_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface PersistedState {
  jobs: PrintJob[];
  completedLog: CompletedLogEntry[];
  impactStats: ImpactStats;
}

export function getLocalDateKey(dayOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  return dateObj.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTokenLabel(tokenNumber: number): string {
  return `#${String(tokenNumber).padStart(2, '0')}`;
}

function createSampleJobs(now: number): PrintJob[] {
  return [
    {
      id: 'sample-1',
      tokenNumber: 1,
      tokenLabel: '#01',
      pin: '4821',
      fileName: 'JNTUK_R23_DBMS_Unit3_Normalization.pdf',
      studentLabel: '22501A0542',
      category: 'Lecture Slides',
      originalPages: 14,
      selectedPages: 14,
      blankSkippedCount: 2,
      finalSheets: 6,
      sheetsSaved: 8,
      rupeesSaved: 16,
      isTwoUp: true,
      skipBlankPages: true,
      fairUseNoticeApplied: false,
      status: 'active',
      createdAt: now - 3 * 60 * 1000,
      expiresAt: now + 12 * 60 * 1000,
      cleared: false,
      hasInMemoryFile: false,
      recommendations: [
        {
          title: 'Database System Concepts (7th Ed.)',
          author: 'Silberschatz, Korth & Sudarshan',
          callNumber: 'QA76.9.D3 .S56',
          shelfLocation: 'Rack B4 • Section CS-2',
        },
        {
          title: 'JNTUK R23 Laboratory Manual & Practical Compendium',
          author: 'PVPSIT Academic Cell',
          callNumber: 'REF-LAB-R23',
          shelfLocation: 'Reference Desk • Bay R1',
        },
      ],
    },
    {
      id: 'sample-2',
      tokenNumber: 2,
      tokenLabel: '#02',
      pin: '7390',
      fileName: 'OS_Lab_Record_Scheduling_Algorithms.pdf',
      studentLabel: '22501A0518',
      category: 'Lab Record',
      originalPages: 10,
      selectedPages: 10,
      blankSkippedCount: 1,
      finalSheets: 9,
      sheetsSaved: 1,
      rupeesSaved: 2,
      isTwoUp: false,
      skipBlankPages: true,
      fairUseNoticeApplied: false,
      status: 'active',
      createdAt: now - 6 * 60 * 1000,
      expiresAt: now + 9 * 60 * 1000,
      cleared: false,
      hasInMemoryFile: false,
      recommendations: [
        {
          title: 'Operating System Concepts (10th Ed.)',
          author: 'Silberschatz, Galvin & Gagne',
          callNumber: 'QA76.76.O63 .S55',
          shelfLocation: 'Rack B3 • Section CS-1',
        },
        {
          title: 'JNTUK R23 Laboratory Manual & Practical Compendium',
          author: 'PVPSIT Academic Cell',
          callNumber: 'REF-LAB-R23',
          shelfLocation: 'Reference Desk • Bay R1',
        },
      ],
    },
    {
      id: 'sample-3',
      tokenNumber: 3,
      tokenLabel: '#03',
      pin: '1954',
      fileName: 'NDLI_IEEE_CN_Routing_Excerpt.pdf',
      studentLabel: '22501A1207',
      category: 'NDLI Excerpt',
      originalPages: 24,
      selectedPages: 22,
      blankSkippedCount: 2,
      finalSheets: 10,
      sheetsSaved: 12,
      rupeesSaved: 24,
      isTwoUp: true,
      skipBlankPages: true,
      fairUseNoticeApplied: true,
      status: 'expired',
      createdAt: now - 20 * 60 * 1000,
      expiresAt: now - 5 * 60 * 1000,
      cleared: true,
      hasInMemoryFile: false,
      recommendations: [
        {
          title: 'Computer Networking: A Top-Down Approach',
          author: 'Kurose & Ross',
          callNumber: 'TK5105.5 .K87',
          shelfLocation: 'Rack C1 • Section CS-3',
        },
        {
          title: 'NDLI Scholarly Research & Citation Handbook',
          author: 'National Digital Library of India',
          callNumber: 'Z699 .N35',
          shelfLocation: 'NDLI Kiosk • Bay N2',
        },
      ],
    },
  ];
}

function generateSafeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizePersistedState(raw: unknown): PersistedState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<PersistedState>;
  if (
    !Array.isArray(candidate.jobs) ||
    !Array.isArray(candidate.completedLog) ||
    !candidate.impactStats ||
    typeof candidate.impactStats !== 'object'
  ) {
    return null;
  }

  const jobs: PrintJob[] = candidate.jobs
    .filter(
      (j): j is PrintJob =>
        Boolean(j) && typeof j === 'object' && typeof j.fileName === 'string'
    )
    .map((j, idx) => {
      const tokenNumber =
        typeof j.tokenNumber === 'number' && j.tokenNumber > 0
          ? j.tokenNumber
          : idx + 1;
      const recommendations = Array.isArray(j.recommendations)
        ? j.recommendations.filter(
            (r) => r && typeof r === 'object' && typeof r.callNumber === 'string'
          )
        : [];
      return {
        ...j,
        id:
          typeof j.id === 'string' && j.id.trim().length > 0
            ? j.id
            : generateSafeId('job'),
        tokenNumber,
        tokenLabel:
          typeof j.tokenLabel === 'string' && j.tokenLabel.trim().length > 0
            ? j.tokenLabel
            : formatTokenLabel(tokenNumber),
        pin: typeof j.pin === 'string' && j.pin.length > 0 ? j.pin : '0000',
        recommendations,
      };
    });

  const completedLog: CompletedLogEntry[] = candidate.completedLog
    .filter(
      (c): c is CompletedLogEntry =>
        Boolean(c) && typeof c === 'object' && typeof c.fileName === 'string'
    )
    .map((c, idx) => {
      const tokenNumber =
        typeof c.tokenNumber === 'number' && c.tokenNumber > 0
          ? c.tokenNumber
          : idx + 1;
      return {
        ...c,
        id:
          typeof c.id === 'string' && c.id.trim().length > 0
            ? c.id
            : generateSafeId('log'),
        tokenNumber,
        tokenLabel:
          typeof c.tokenLabel === 'string' && c.tokenLabel.trim().length > 0
            ? c.tokenLabel
            : formatTokenLabel(tokenNumber),
        pin: typeof c.pin === 'string' && c.pin.length > 0 ? c.pin : '0000',
      };
    });

  const sheetsSaved = Number(candidate.impactStats.sheetsSaved);
  const rupeesSaved = Number(candidate.impactStats.rupeesSaved);

  return {
    jobs,
    completedLog,
    impactStats: {
      sheetsSaved: Number.isFinite(sheetsSaved) ? sheetsSaved : 0,
      rupeesSaved: Number.isFinite(rupeesSaved) ? rupeesSaved : 0,
    },
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = normalizePersistedState(JSON.parse(raw));
      if (parsed) return parsed;
    }
  } catch {
    // Fallback to clean sample state
  }
  return {
    jobs: createSampleJobs(Date.now()),
    completedLog: [],
    impactStats: { sheetsSaved: 0, rupeesSaved: 0 },
  };
}

function loadInitialTokenState(): DailyTokenState {
  const todayKey = getLocalDateKey(0);
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyTokenState;
      if (
        typeof parsed.date === 'string' &&
        typeof parsed.lastTokenNumber === 'number'
      ) {
        return parsed;
      }
    }
  } catch {
    // Fallback below
  }
  const initial: DailyTokenState = { date: todayKey, lastTokenNumber: 3 };
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // Ignore storage error
  }
  return initial;
}

export function getEffectiveStatus(job: PrintJob, now: number): JobStatus {
  if (job.status === 'released') return 'released';
  if (job.status === 'expired' || now >= job.expiresAt) return 'expired';
  return 'active';
}

export function formatRemainingTime(expiresAt: number, now: number): string {
  const remainingMs = Math.max(0, expiresAt - now);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface CreatePassInput {
  fileName: string;
  studentLabel: string;
  category: DocCategory;
  originalPages: number;
  selectedPages: number;
  blankSkippedCount: number;
  finalSheets: number;
  sheetsSaved: number;
  rupeesSaved: number;
  isTwoUp: boolean;
  skipBlankPages: boolean;
  fairUseNoticeApplied: boolean;
  blobUrl: string;
  recommendations: ShelfRecommendation[];
}

export function useLeafLedgerStore() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const stateRef = useRef<PersistedState>(state);
  stateRef.current = state;

  const [tokenState, setTokenState] = useState<DailyTokenState>(() =>
    loadInitialTokenState()
  );
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [now, setNow] = useState<number>(() => Date.now());
  const blobRegistryRef = useRef<Map<string, string>>(new Map());

  const activeDateKey = getLocalDateKey(dayOffset);
  const todayPrintsCount =
    tokenState.date === activeDateKey ? tokenState.lastTokenNumber : 0;

  const persistState = useCallback((next: PersistedState) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, []);

  const persistTokenState = useCallback((next: DailyTokenState) => {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, []);

  // 1-second ticker for timestamp-synced countdowns
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Cross-tab sync via storage event
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const normalized = normalizePersistedState(JSON.parse(e.newValue));
          if (normalized) {
            setState(normalized);
          }
        } catch {
          // Ignore malformed storage payload
        }
      }
      if (e.key === TOKEN_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as DailyTokenState;
          if (
            typeof parsed.date === 'string' &&
            typeof parsed.lastTokenNumber === 'number'
          ) {
            setTokenState(parsed);
          }
        } catch {
          // Ignore malformed token payload
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Cleanup any remaining blob URLs on unmount
  useEffect(() => {
    const registry = blobRegistryRef.current;
    return () => {
      registry.forEach((url) => URL.revokeObjectURL(url));
      registry.clear();
    };
  }, []);

  const generateUniquePin = useCallback((existingJobs: PrintJob[]): string => {
    const used = new Set(existingJobs.map((j) => j.pin));
    for (let attempt = 0; attempt < 50; attempt++) {
      const candidate = String(Math.floor(1000 + Math.random() * 9000));
      if (!used.has(candidate)) return candidate;
    }
    return String(Math.floor(1000 + Math.random() * 9000));
  }, []);

  const createPrintPass = useCallback(
    (input: CreatePassInput): PrintJob => {
      const createdAt = Date.now();
      const id = generateSafeId('job');

      // Daily auto-reset token logic
      const currentStored = loadInitialTokenState();
      const baseNumber =
        currentStored.date === activeDateKey
          ? currentStored.lastTokenNumber
          : 0;
      const nextTokenNumber = baseNumber + 1;
      const nextTokenLabel = formatTokenLabel(nextTokenNumber);
      const nextTokenState: DailyTokenState = {
        date: activeDateKey,
        lastTokenNumber: nextTokenNumber,
      };
      setTokenState(nextTokenState);
      persistTokenState(nextTokenState);

      const pin = generateUniquePin(stateRef.current.jobs);
      const createdJob: PrintJob = {
        id,
        tokenNumber: nextTokenNumber,
        tokenLabel: nextTokenLabel,
        pin,
        fileName: input.fileName,
        studentLabel: input.studentLabel.trim() || 'Walk-in Student',
        category: input.category,
        originalPages: input.originalPages,
        selectedPages: input.selectedPages,
        blankSkippedCount: input.blankSkippedCount,
        finalSheets: input.finalSheets,
        sheetsSaved: input.sheetsSaved,
        rupeesSaved: input.rupeesSaved,
        isTwoUp: input.isTwoUp,
        skipBlankPages: input.skipBlankPages,
        fairUseNoticeApplied: input.fairUseNoticeApplied,
        status: 'active',
        createdAt,
        expiresAt: createdAt + PASS_TTL_MS,
        cleared: false,
        hasInMemoryFile: true,
        recommendations: Array.isArray(input.recommendations)
          ? input.recommendations
          : [],
      };

      blobRegistryRef.current.set(id, input.blobUrl);

      setState((prev) => {
        if (prev.jobs.some((j) => j.id === id)) {
          return prev;
        }
        const next: PersistedState = {
          ...prev,
          jobs: [createdJob, ...prev.jobs],
        };
        persistState(next);
        return next;
      });

      return createdJob;
    },
    [activeDateKey, generateUniquePin, persistState, persistTokenState]
  );

  const releaseAndClearJob = useCallback(
    (jobId: string) => {
      if (!jobId) return;
      const releasedAt = Date.now();

      setState((prev) => {
        const target = prev.jobs.find((j) => j?.id === jobId);
        // Guard against missing target or double-counting if already released
        if (!target || !target.id || target.status === 'released') {
          return prev;
        }

        const existingUrl = blobRegistryRef.current.get(jobId);
        if (existingUrl) {
          URL.revokeObjectURL(existingUrl);
          blobRegistryRef.current.delete(jobId);
        }

        const updatedJobs = prev.jobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'released' as const,
                releasedAt,
                cleared: true,
                hasInMemoryFile: false,
              }
            : j
        );

        const logEntry: CompletedLogEntry = {
          id: target.id,
          tokenNumber: target.tokenNumber,
          tokenLabel: target.tokenLabel,
          pin: target.pin,
          fileName: target.fileName,
          category: target.category,
          sheetsSaved: target.sheetsSaved,
          rupeesSaved: target.rupeesSaved,
          releasedAt,
        };

        const next: PersistedState = {
          jobs: updatedJobs,
          completedLog: [logEntry, ...prev.completedLog],
          impactStats: {
            sheetsSaved: prev.impactStats.sheetsSaved + target.sheetsSaved,
            rupeesSaved: prev.impactStats.rupeesSaved + target.rupeesSaved,
          },
        };

        persistState(next);
        return next;
      });
    },
    [persistState]
  );

  const removeJob = useCallback(
    (jobId: string) => {
      if (!jobId) return;
      const existingUrl = blobRegistryRef.current.get(jobId);
      if (existingUrl) {
        URL.revokeObjectURL(existingUrl);
        blobRegistryRef.current.delete(jobId);
      }

      setState((prev) => {
        const next: PersistedState = {
          ...prev,
          jobs: prev.jobs.filter((j) => j?.id && j.id !== jobId),
        };
        persistState(next);
        return next;
      });
    },
    [persistState]
  );

  const simulateNextDay = useCallback(() => {
    setDayOffset((prev) => prev + 1);
  }, []);

  const resetSampleQueue = useCallback(() => {
    blobRegistryRef.current.forEach((url) => URL.revokeObjectURL(url));
    blobRegistryRef.current.clear();

    setDayOffset(0);
    const todayKey = getLocalDateKey(0);
    const resetToken: DailyTokenState = { date: todayKey, lastTokenNumber: 3 };
    setTokenState(resetToken);
    persistTokenState(resetToken);

    const next: PersistedState = {
      jobs: createSampleJobs(Date.now()),
      completedLog: [],
      impactStats: { sheetsSaved: 0, rupeesSaved: 0 },
    };
    setState(next);
    persistState(next);
  }, [persistState, persistTokenState]);

  const getJobBlobUrl = useCallback((jobId: string): string | undefined => {
    return blobRegistryRef.current.get(jobId);
  }, []);

  const activeQueueCount = state.jobs.filter(
    (j) => getEffectiveStatus(j, now) === 'active'
  ).length;

  return {
    jobs: state.jobs,
    completedLog: state.completedLog,
    impactStats: state.impactStats,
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
  };
}
