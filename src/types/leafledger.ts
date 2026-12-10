export type ViewMode = 'student' | 'librarian' | 'demo';

export type DocCategory =
  | 'Lecture Slides'
  | 'Lab Record'
  | 'NDLI Excerpt'
  | 'Notes';

export type JobStatus = 'active' | 'released' | 'expired';

export interface ShelfRecommendation {
  title: string;
  author: string;
  callNumber: string;
  shelfLocation: string;
}

export interface PrintJob {
  id: string;
  tokenNumber: number;
  tokenLabel: string;
  pin: string;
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
  status: JobStatus;
  createdAt: number;
  expiresAt: number;
  releasedAt?: number;
  cleared: boolean;
  hasInMemoryFile: boolean;
  recommendations: ShelfRecommendation[];
}

export interface CompletedLogEntry {
  id: string;
  tokenNumber: number;
  tokenLabel: string;
  pin: string;
  fileName: string;
  category: DocCategory;
  sheetsSaved: number;
  rupeesSaved: number;
  releasedAt: number;
}

export interface ImpactStats {
  sheetsSaved: number;
  rupeesSaved: number;
}

export interface DailyTokenState {
  date: string; // YYYY-MM-DD
  lastTokenNumber: number;
}

export interface PageRangeParseResult {
  valid: boolean;
  pages: number[]; // 1-based page numbers, sorted & deduplicated
  error?: string;
}

export interface PdfInspectionResult {
  totalPages: number;
  blankPageNumbers: number[]; // 1-based
}

export interface CompiledPdfResult {
  bytes: Uint8Array;
  blobUrl: string;
  originalSelectedCount: number;
  blankSkippedCount: number;
  finalSheets: number;
  sheetsSaved: number;
  rupeesSaved: number;
}
