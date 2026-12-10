import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Printer,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DocCategory, PrintJob } from '../types/leafledger';
import { parsePageRange } from '../utils/pageRange';
import {
  compilePrintPdf,
  generateSample16PagePdf,
  inspectPdf,
} from '../utils/pdfEngine';
import { getShelfRecommendations } from '../data/shelfCatalog';
import {
  CreatePassInput,
  formatRemainingTime,
  getEffectiveStatus,
} from '../store/useLeafLedgerStore';

interface StudentPortalProps {
  now: number;
  onCreatePass: (input: CreatePassInput) => PrintJob;
  getJobBlobUrl: (jobId: string) => string | undefined;
  jobs: PrintJob[];
}

const CATEGORIES: DocCategory[] = [
  'Lecture Slides',
  'Lab Record',
  'NDLI Excerpt',
  'Notes',
];

const RUPEES_PER_SHEET = 2;

export const StudentPortal: React.FC<StudentPortalProps> = ({
  now,
  onCreatePass,
  getJobBlobUrl,
  jobs,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const receiptCardRef = useRef<HTMLDivElement | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [blankPageNumbers, setBlankPageNumbers] = useState<number[]>([]);

  const [studentLabel, setStudentLabel] = useState<string>('');
  const [category, setCategory] = useState<DocCategory>('Lecture Slides');
  const [pageRangeInput, setPageRangeInput] = useState<string>('All');
  const [isTwoUp, setIsTwoUp] = useState<boolean>(true);
  const [skipBlankPages, setSkipBlankPages] = useState<boolean>(true);

  const [isLoadingDoc, setIsLoadingDoc] = useState<boolean>(false);
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [activePassId, setActivePassId] = useState<string | null>(null);
  const [justCreatedPassId, setJustCreatedPassId] = useState<string | null>(
    null
  );

  const activePass = useMemo(() => {
    if (!activePassId) return null;
    return jobs.find((j) => Boolean(j?.id) && j.id === activePassId) ?? null;
  }, [jobs, activePassId]);

  // Clear stale activePassId if the referenced job is removed or queue is reset
  useEffect(() => {
    if (activePassId && !activePass) {
      setActivePassId(null);
      setJustCreatedPassId(null);
    }
  }, [activePassId, activePass]);

  useEffect(() => {
    if (
      !justCreatedPassId ||
      !activePass ||
      activePass.id !== justCreatedPassId
    ) {
      return;
    }
    const frameId = window.requestAnimationFrame(() => {
      const el = receiptCardRef.current;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        el.focus({ preventScroll: true });
      }
    });
    const timerId = window.setTimeout(() => {
      setJustCreatedPassId(null);
    }, 5000);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
    };
  }, [justCreatedPassId, activePass]);

  const handleFileBytes = async (name: string, bytes: Uint8Array) => {
    setIsLoadingDoc(true);
    setDocError(null);
    setActivePassId(null);

    try {
      const inspection = await inspectPdf(bytes);
      setFileName(name);
      setSourceBytes(bytes);
      setTotalPages(inspection.totalPages);
      setBlankPageNumbers(inspection.blankPageNumbers);
      setPageRangeInput('All');
    } catch (err) {
      setSourceBytes(null);
      setTotalPages(0);
      setBlankPageNumbers([]);
      setFileName('');
      setDocError(
        err instanceof Error ? err.message : 'Unable to load PDF document.'
      );
    } finally {
      setIsLoadingDoc(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      file.type &&
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setDocError('Only .pdf files are supported.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      await handleFileBytes(file.name, new Uint8Array(buffer));
    } catch {
      setDocError('Failed to read the selected file from disk.');
    } finally {
      e.target.value = '';
    }
  };

  const handleLoadSample = async () => {
    setIsLoadingDoc(true);
    setDocError(null);
    try {
      const sampleBytes = await generateSample16PagePdf();
      await handleFileBytes('JNTUK_R23_CSE_Study_Pack_16p.pdf', sampleBytes);
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : 'Could not generate sample PDF.'
      );
      setIsLoadingDoc(false);
    }
  };

  const rangeResult = useMemo(() => {
    if (!sourceBytes || totalPages === 0) {
      return { valid: false, pages: [] as number[], error: undefined };
    }
    return parsePageRange(pageRangeInput, totalPages);
  }, [sourceBytes, totalPages, pageRangeInput]);

  const previewMetrics = useMemo(() => {
    if (!rangeResult.valid || rangeResult.pages.length === 0) {
      return null;
    }
    const blankSet = new Set(blankPageNumbers);
    const keptPages = skipBlankPages
      ? rangeResult.pages.filter((p) => !blankSet.has(p))
      : rangeResult.pages;
    const blankSkippedCount = rangeResult.pages.length - keptPages.length;
    const finalSheets = isTwoUp
      ? Math.ceil(keptPages.length / 2)
      : keptPages.length;
    const sheetsSaved = Math.max(0, rangeResult.pages.length - finalSheets);
    const rupeesSaved = sheetsSaved * RUPEES_PER_SHEET;

    return {
      originalSelectedCount: rangeResult.pages.length,
      keptCount: keptPages.length,
      blankSkippedCount,
      finalSheets,
      sheetsSaved,
      rupeesSaved,
      fairUseExceeded: rangeResult.pages.length > 20,
    };
  }, [rangeResult, blankPageNumbers, skipBlankPages, isTwoUp]);

  const handleCreatePass = async () => {
    if (!sourceBytes || !rangeResult.valid || !previewMetrics) return;
    if (previewMetrics.keptCount === 0) {
      setDocError(
        'All selected pages are blank. Disable "Skip Blank Pages" or adjust the page range.'
      );
      return;
    }

    setIsCompiling(true);
    setDocError(null);

    try {
      const compiled = await compilePrintPdf({
        sourceBytes,
        selectedPageNumbers: rangeResult.pages,
        blankPageNumbers,
        skipBlankPages,
        isTwoUp,
      });

      const recommendations = getShelfRecommendations(
        fileName,
        category,
        studentLabel
      );

      const created = onCreatePass({
        fileName,
        studentLabel,
        category,
        originalPages: totalPages,
        selectedPages: compiled.originalSelectedCount,
        blankSkippedCount: compiled.blankSkippedCount,
        finalSheets: compiled.finalSheets,
        sheetsSaved: compiled.sheetsSaved,
        rupeesSaved: compiled.rupeesSaved,
        isTwoUp,
        skipBlankPages,
        fairUseNoticeApplied: compiled.originalSelectedCount > 20,
        blobUrl: compiled.blobUrl,
        recommendations,
      });

      if (created?.id) {
        setActivePassId(created.id);
        setJustCreatedPassId(created.id);
      }
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : 'Failed to compile print pass.'
      );
    } finally {
      setIsCompiling(false);
    }
  };

  const activePassStatus = activePass
    ? getEffectiveStatus(activePass, now)
    : null;
  const activePassBlobUrl = activePass?.id
    ? getJobBlobUrl(activePass.id)
    : undefined;

  return (
    <section className="flex flex-col gap-5">
      {/* Step 1: Document Source */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              <Printer className="h-3.5 w-3.5" />
              Student Print Pass Portal
            </span>
            <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900">
              Prepare &amp; Optimize PDF for Library Printing
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Processed locally in your browser—no USB drives or shared-PC logins
              required.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLoadSample}
            disabled={isLoadingDoc}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isLoadingDoc ? 'Loading PDF...' : 'Load Sample 16-Page PDF'}
          </button>
        </div>

        {/* File Upload Dropzone */}
        <div className="mt-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            aria-label="Upload PDF document"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoadingDoc}
            className={`group flex w-full items-center justify-between rounded-xl border border-dashed px-4 py-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${
              sourceBytes
                ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/70'
                : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-100/70'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  sourceBytes
                    ? 'border-emerald-200 bg-white text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-600 group-hover:text-slate-900'
                }`}
              >
                {sourceBytes ? (
                  <FileText className="h-5 w-5" />
                ) : (
                  <Upload className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {fileName || 'Upload a .pdf document'}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {sourceBytes ? (
                    <>
                      <span className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                        {totalPages} pages loaded
                      </span>
                      <span className="inline-flex items-center rounded-md bg-emerald-100/70 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        {blankPageNumbers.length} blank page
                        {blankPageNumbers.length === 1 ? '' : 's'} detected
                      </span>
                    </>
                  ) : (
                    <span>
                      Click to browse local PDFs, or use the 16-page JNTUK R23
                      sample
                    </span>
                  )}
                </div>
              </div>
            </div>
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors group-hover:border-slate-300">
              {sourceBytes ? 'Change PDF' : 'Browse'}
            </span>
          </button>
        </div>

        {docError && (
          <div
            role="alert"
            className="mt-3.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="flex-1">
                <p className="font-semibold">{docError}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    disabled={isLoadingDoc}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                  >
                    <Sparkles className="h-3 w-3" />
                    Load Sample 16-Page PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isLoadingDoc}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-800 transition-colors hover:bg-red-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
                  >
                    Choose Another File
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step 2: Controls & Optimization Preview */}
      {sourceBytes && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Print &amp; Excerpt Settings
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              ₹2.00 / sheet baseline
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="student-label"
                className="block text-xs font-semibold text-slate-700"
              >
                Student Roll No / Label (Optional)
              </label>
              <input
                id="student-label"
                type="text"
                value={studentLabel}
                onChange={(e) => setStudentLabel(e.target.value)}
                placeholder="e.g. 22501A0542"
                maxLength={32}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
              />
            </div>

            <div>
              <label
                htmlFor="doc-category"
                className="block text-xs font-semibold text-slate-700"
              >
                Document Category
              </label>
              <select
                id="doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocCategory)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus-visible:border-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Page Range */}
          <div className="mt-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="page-range"
                className="block text-xs font-semibold text-slate-700"
              >
                Page Range (1–{totalPages})
              </label>
              <button
                type="button"
                onClick={() => setPageRangeInput('All')}
                className="text-xs font-semibold text-emerald-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
              >
                Reset to All
              </button>
            </div>
            <input
              id="page-range"
              type="text"
              value={pageRangeInput}
              onChange={(e) => setPageRangeInput(e.target.value)}
              aria-invalid={Boolean(rangeResult.error)}
              aria-describedby={
                rangeResult.error ? 'page-range-error' : undefined
              }
              placeholder="All, or e.g. 1-8, 11"
              className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
                rangeResult.error
                  ? 'border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500'
                  : 'border-slate-300 focus-visible:border-emerald-600 focus-visible:ring-emerald-600'
              }`}
            />
            {rangeResult.error && (
              <p
                id="page-range-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-red-600"
              >
                {rangeResult.error}
              </p>
            )}
          </div>

          {/* Toggles */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
                isTwoUp
                  ? 'border-emerald-300 bg-emerald-50/50'
                  : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'
              }`}
            >
              <input
                type="checkbox"
                checked={isTwoUp}
                onChange={(e) => setIsTwoUp(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Layers className="h-3.5 w-3.5 text-emerald-700" />
                  2-Up Study Layout
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                  Best for slides &amp; notes; keep 1-Up for dense text or
                  diagrams.
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
                skipBlankPages
                  ? 'border-emerald-300 bg-emerald-50/50'
                  : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'
              }`}
            >
              <input
                type="checkbox"
                checked={skipBlankPages}
                onChange={(e) => setSkipBlankPages(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <FileText className="h-3.5 w-3.5 text-emerald-700" />
                  Skip Blank Pages
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                  {blankPageNumbers.length > 0
                    ? `Removes ${blankPageNumbers.length} blank page${
                        blankPageNumbers.length === 1 ? '' : 's'
                      } (${blankPageNumbers.join(', ')}).`
                    : 'Automatically excludes empty separator pages.'}
                </p>
              </div>
            </label>
          </div>

          {/* Fair-Use Excerpt Guardrail (>20 pages) */}
          {previewMetrics?.fairUseExceeded && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <span className="font-semibold">
                  Academic Fair-Use Notice (&gt;20 pages selected):
                </span>{' '}
                Ensure this excerpt complies with PVPSIT Library &amp; NDLI
                academic fair-use guidelines. Compiled sheets are stamped with
                the library excerpt footer.
              </div>
            </div>
          )}

          {/* Optimization Preview Bar */}
          {previewMetrics ? (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    Original Pages
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                    {previewMetrics.originalSelectedCount}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2.5">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <span>Final Sheets</span>
                    <ArrowRight className="h-3 w-3 text-emerald-600" />
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                    {previewMetrics.finalSheets}
                  </div>
                </div>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-emerald-800">
                    Sheets Saved
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                    {previewMetrics.sheetsSaved} sheet
                    {previewMetrics.sheetsSaved === 1 ? '' : 's'} saved
                  </div>
                </div>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-emerald-800">
                    ₹ Saved (₹2/sheet)
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                    ₹{previewMetrics.rupeesSaved}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200/70 pt-3">
                <span className="text-[11px] text-slate-600">
                  Footer stamped:{' '}
                  <em className="font-medium text-slate-700">
                    PVPSIT Central Library • Academic Fair-Use Excerpt
                  </em>
                </span>
                <button
                  type="button"
                  onClick={handleCreatePass}
                  disabled={isCompiling || previewMetrics.keptCount === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {isCompiling ? 'Compiling PDF...' : 'Create Print Pass'}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <span className="text-xs text-slate-600">
                Enter a valid page range above to preview sheet savings and
                create your print pass.
              </span>
              <button
                type="button"
                disabled
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-slate-300 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                <Printer className="h-3.5 w-3.5" />
                Create Print Pass
              </button>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Ticket-Style Print Pass Receipt */}
      {activePass && (
        <div
          ref={receiptCardRef}
          tabIndex={-1}
          className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition-all focus:outline-none ${
            justCreatedPassId === activePass.id
              ? 'border-emerald-500 ring-2 ring-emerald-200'
              : 'border-slate-200/90'
          }`}
        >
          {/* Top Accent Strip */}
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-slate-800" />

          <div className="p-5 sm:p-6">
            {activePassStatus === 'active' && (
              <div
                role="status"
                className="mb-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Print Pass Created —{' '}
                  <strong className="font-semibold">
                    Token {activePass.tokenLabel}
                  </strong>{' '}
                  • PIN{' '}
                  <strong className="font-mono tracking-wider">
                    {activePass.pin}
                  </strong>{' '}
                  is ready for counter pickup.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    Print Pass Ready
                  </span>
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  {activePass.fileName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activePass.studentLabel} • {activePass.category} •{' '}
                  {activePass.finalSheets} sheet
                  {activePass.finalSheets === 1 ? '' : 's'} (
                  {activePass.sheetsSaved} saved)
                </p>
              </div>

              <div className="flex items-center gap-2">
                {activePassStatus === 'active' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    Expires in {formatRemainingTime(activePass.expiresAt, now)}
                  </span>
                ) : activePassStatus === 'released' ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    Released &amp; Cleared
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                    Expired
                  </span>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              {/* Token, PIN & QR */}
              <div className="flex items-center gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs">
                  <QRCodeSVG
                    value={`PVPSIT-LEAFLEDGER:${activePass.tokenLabel}:PIN-${activePass.pin}:${activePass.finalSheets}S`}
                    size={88}
                    level="M"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                        Daily Token
                      </div>
                      <div className="font-mono text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
                        {activePass.tokenLabel}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Pickup PIN
                      </div>
                      <div className="font-mono text-2xl font-bold tracking-widest text-slate-900 tabular-nums">
                        {activePass.pin}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Call Token {activePass.tokenLabel} and verify PIN{' '}
                    {activePass.pin} at the PVPSIT Librarian Desk.
                  </p>
                </div>
              </div>

              {/* Preview & Print/Download Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {activePassBlobUrl && !activePass.cleared ? (
                  <>
                    <a
                      href={activePassBlobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Preview PDF
                    </a>
                    <a
                      href={activePassBlobUrl}
                      download={`LeafLedger_${activePass.pin}_${activePass.fileName}`}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Print / Download PDF
                    </a>
                  </>
                ) : (
                  <span className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500">
                    File cleared from memory
                  </span>
                )}
              </div>
            </div>

            {/* PVPSIT Shelf Recommendations */}
            <div className="mt-5 border-t border-dashed border-slate-200 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <BookMarked className="h-3.5 w-3.5 text-emerald-700" />
                PVPSIT Library Shelf Recommendations
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(activePass.recommendations ?? []).map((rec, idx) => (
                  <div
                    key={`${rec.callNumber}-${idx}`}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="text-xs font-semibold text-slate-900">
                      {rec.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {rec.author}
                    </div>
                    <div className="mt-2 inline-flex flex-wrap items-center gap-2 text-[11px] font-medium">
                      <span className="rounded-md bg-emerald-100/80 px-2 py-0.5 font-mono font-semibold text-emerald-900">
                        {rec.callNumber}
                      </span>
                      <span className="text-slate-600">
                        {rec.shelfLocation}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
