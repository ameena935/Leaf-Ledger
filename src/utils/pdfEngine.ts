import {
  PDFDocument,
  StandardFonts,
  rgb,
  PageSizes,
  PDFArray,
  PDFRawStream,
  decodePDFRawStream,
} from 'pdf-lib';
import { CompiledPdfResult, PdfInspectionResult } from '../types/leafledger';

const FAIR_USE_FOOTER = 'PVPSIT Central Library • Academic Fair-Use Excerpt';
const RUPEES_PER_SHEET = 2;

function toFriendlyPdfError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes('encrypt') || lower.includes('password')) {
    return new Error(
      'This PDF is password-protected or encrypted. Please unlock it before uploading.'
    );
  }
  if (
    lower.includes('no pdf header') ||
    lower.includes('invalid pdf') ||
    lower.includes('failed to parse') ||
    lower.includes('expected')
  ) {
    return new Error(
      'Could not read this file as a valid PDF. Please upload an uncorrupted .pdf document.'
    );
  }
  return new Error(msg || 'An unexpected PDF processing error occurred.');
}

/**
 * Checks whether a PDF page has no meaningful drawing, text, or image operators.
 */
function isPageBlank(doc: PDFDocument, pageIndex: number): boolean {
  try {
    const page = doc.getPage(pageIndex);
    const contents = page.node.Contents();
    if (!contents) return true;

    const streams: PDFRawStream[] = [];
    if (contents instanceof PDFRawStream) {
      streams.push(contents);
    } else if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i++) {
        const item = doc.context.lookup(contents.get(i));
        if (item instanceof PDFRawStream) {
          streams.push(item);
        }
      }
    } else {
      const lookedUp = doc.context.lookup(contents);
      if (lookedUp instanceof PDFRawStream) {
        streams.push(lookedUp);
      }
    }

    if (streams.length === 0) return true;

    let combinedText = '';
    for (const stream of streams) {
      const decodedBytes = decodePDFRawStream(stream).decode();
      combinedText += new TextDecoder('latin1').decode(decodedBytes) + '\n';
    }

    const stripped = combinedText.trim();
    if (stripped.length === 0) return true;

    // Look for text-showing, XObject/image, or path-painting operators
    const hasContentOperator =
      /\b(Tj|TJ|Do|S|s|f|F|f\*|B|B\*|b|b\*|sh)\b/.test(stripped) ||
      /['"]\s*$/m.test(stripped);

    return !hasContentOperator;
  } catch {
    return false;
  }
}

/**
 * Inspects an uploaded or generated PDF buffer for page count and blank pages.
 */
export async function inspectPdf(
  bytes: ArrayBuffer | Uint8Array
): Promise<PdfInspectionResult> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const totalPages = doc.getPageCount();
    const blankPageNumbers: number[] = [];

    for (let i = 0; i < totalPages; i++) {
      if (isPageBlank(doc, i)) {
        blankPageNumbers.push(i + 1);
      }
    }

    return { totalPages, blankPageNumbers };
  } catch (err) {
    throw toFriendlyPdfError(err);
  }
}

export interface CompilePrintOptions {
  sourceBytes: ArrayBuffer | Uint8Array;
  selectedPageNumbers: number[]; // 1-based
  blankPageNumbers: number[]; // 1-based
  skipBlankPages: boolean;
  isTwoUp: boolean;
}

/**
 * Compiles the final print-ready PDF with optional blank-page removal,
 * 2-Up landscape imposition, and academic fair-use footer stamping.
 */
export async function compilePrintPdf(
  options: CompilePrintOptions
): Promise<CompiledPdfResult> {
  try {
    const {
      sourceBytes,
      selectedPageNumbers,
      blankPageNumbers,
      skipBlankPages,
      isTwoUp,
    } = options;

    const blankSet = new Set(blankPageNumbers);
    const keptPages = skipBlankPages
      ? selectedPageNumbers.filter((p) => !blankSet.has(p))
      : [...selectedPageNumbers];

    const blankSkippedCount = selectedPageNumbers.length - keptPages.length;

    if (keptPages.length === 0) {
      throw new Error(
        'All selected pages are blank. Disable "Skip Blank Pages" or choose a different range.'
      );
    }

    const srcDoc = await PDFDocument.load(sourceBytes, {
      ignoreEncryption: false,
    });
    const outDoc = await PDFDocument.create();
    const font = await outDoc.embedFont(StandardFonts.Helvetica);

    if (!isTwoUp) {
      const indices = keptPages.map((p) => p - 1);
      const copiedPages = await outDoc.copyPages(srcDoc, indices);

      for (const page of copiedPages) {
        outDoc.addPage(page);
        const { width } = page.getSize();
        const textWidth = font.widthOfTextAtSize(FAIR_USE_FOOTER, 7.5);
        page.drawText(FAIR_USE_FOOTER, {
          x: Math.max(18, (width - textWidth) / 2),
          y: 12,
          size: 7.5,
          font,
          color: rgb(0.42, 0.48, 0.56),
        });
      }
    } else {
      // Landscape A4: 841.89 x 595.28 pt
      const sheetWidth = PageSizes.A4[1];
      const sheetHeight = PageSizes.A4[0];
      const marginX = 24;
      const topMargin = 24;
      const bottomFooterMargin = 28;
      const gap = 20;
      const slotWidth = (sheetWidth - marginX * 2 - gap) / 2;
      const slotHeight = sheetHeight - topMargin - bottomFooterMargin;

      for (let i = 0; i < keptPages.length; i += 2) {
        const sheet = outDoc.addPage([sheetWidth, sheetHeight]);
        const leftSrcPage = srcDoc.getPage(keptPages[i] - 1);
        const embeddedLeft = await outDoc.embedPage(leftSrcPage);

        const leftScale = Math.min(
          slotWidth / embeddedLeft.width,
          slotHeight / embeddedLeft.height
        );
        const leftDrawW = embeddedLeft.width * leftScale;
        const leftDrawH = embeddedLeft.height * leftScale;
        const leftX = marginX + (slotWidth - leftDrawW) / 2;
        const leftY =
          bottomFooterMargin + (slotHeight - leftDrawH) / 2;

        sheet.drawPage(embeddedLeft, {
          x: leftX,
          y: leftY,
          width: leftDrawW,
          height: leftDrawH,
        });

        // Subtle center fold/divider line
        const centerX = sheetWidth / 2;
        sheet.drawLine({
          start: { x: centerX, y: bottomFooterMargin + 8 },
          end: { x: centerX, y: sheetHeight - topMargin - 8 },
          thickness: 0.5,
          color: rgb(0.84, 0.87, 0.91),
        });

        if (i + 1 < keptPages.length) {
          const rightSrcPage = srcDoc.getPage(keptPages[i + 1] - 1);
          const embeddedRight = await outDoc.embedPage(rightSrcPage);

          const rightScale = Math.min(
            slotWidth / embeddedRight.width,
            slotHeight / embeddedRight.height
          );
          const rightDrawW = embeddedRight.width * rightScale;
          const rightDrawH = embeddedRight.height * rightScale;
          const rightX =
            marginX + slotWidth + gap + (slotWidth - rightDrawW) / 2;
          const rightY =
            bottomFooterMargin + (slotHeight - rightDrawH) / 2;

          sheet.drawPage(embeddedRight, {
            x: rightX,
            y: rightY,
            width: rightDrawW,
            height: rightDrawH,
          });
        }

        const footerWidth = font.widthOfTextAtSize(FAIR_USE_FOOTER, 7.5);
        sheet.drawText(FAIR_USE_FOOTER, {
          x: (sheetWidth - footerWidth) / 2,
          y: 11,
          size: 7.5,
          font,
          color: rgb(0.42, 0.48, 0.56),
        });
      }
    }

    const bytes = await outDoc.save();
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/pdf',
    });
    const blobUrl = URL.createObjectURL(blob);

    const originalSelectedCount = selectedPageNumbers.length;
    const finalSheets = outDoc.getPageCount();
    const sheetsSaved = Math.max(0, originalSelectedCount - finalSheets);
    const rupeesSaved = sheetsSaved * RUPEES_PER_SHEET;

    return {
      bytes,
      blobUrl,
      originalSelectedCount,
      blankSkippedCount,
      finalSheets,
      sheetsSaved,
      rupeesSaved,
    };
  } catch (err) {
    throw toFriendlyPdfError(err);
  }
}

interface SamplePageSpec {
  subject: string;
  unit: string;
  title: string;
  bullets: string[];
  blank?: boolean;
}

const SAMPLE_PAGES: SamplePageSpec[] = [
  {
    subject: 'JNTUK R23 • B.Tech CSE',
    unit: 'Cover Sheet',
    title: 'PVPSIT Central Library — Academic Study Pack',
    bullets: [
      'Prepared in association with NDLI Club, PVPSIT Vijayawada.',
      'Subjects covered: Data Structures, DBMS, Operating Systems, Computer Networks.',
      'Designed for 2-Up study layout and blank-page optimization demos.',
    ],
  },
  {
    subject: 'Data Structures & Algorithms (R23)',
    unit: 'Unit I — Asymptotic Analysis',
    title: 'Time & Space Complexity Foundations',
    bullets: [
      'Big-O (upper bound), Omega (lower bound), and Theta (tight bound) notations.',
      'Master Theorem for divide-and-conquer recurrences: T(n) = aT(n/b) + f(n).',
      'Amortized analysis using aggregate, accounting, and potential methods.',
    ],
  },
  {
    subject: 'Data Structures & Algorithms (R23)',
    unit: 'Unit II — Trees & Graphs',
    title: 'AVL Trees, B-Trees & Graph Traversals',
    bullets: [
      'AVL balance factor in {-1, 0, +1} maintained via LL, RR, LR, RL rotations.',
      'BFS uses a FIFO queue (O(V + E)) for shortest unweighted paths.',
      'DFS uses recursion/stack for topological sorting and cycle detection.',
    ],
  },
  { subject: '', unit: '', title: '', bullets: [], blank: true },
  {
    subject: 'Database Management Systems (R23)',
    unit: 'Unit I — Relational Model',
    title: 'ER Diagrams to Relational Schemas',
    bullets: [
      'Strong vs. weak entity sets, participation constraints, and cardinality ratios.',
      'Primary keys, candidate keys, and referential integrity foreign keys.',
      'Translating generalization/specialization hierarchies into tables.',
    ],
  },
  {
    subject: 'Database Management Systems (R23)',
    unit: 'Unit II — SQL & Relational Algebra',
    title: 'Joins, Grouping & Subqueries',
    bullets: [
      'Selection, projection, natural join, and division in relational algebra.',
      'GROUP BY with HAVING filters aggregated groups after WHERE.',
      'Correlated subqueries vs. EXISTS for membership checks.',
    ],
  },
  {
    subject: 'Database Management Systems (R23)',
    unit: 'Unit III — Normalization',
    title: '1NF, 2NF, 3NF & BCNF Decomposition',
    bullets: [
      'Lossless-join and dependency-preserving decomposition properties.',
      'BCNF eliminates all non-trivial functional dependencies where LHS is not a superkey.',
      '3NF allows prime attributes on the RHS to preserve all dependencies.',
    ],
  },
  {
    subject: 'Database Management Systems (R23)',
    unit: 'Unit IV — Transactions',
    title: 'ACID Properties & Concurrency Control',
    bullets: [
      'Atomicity, Consistency, Isolation, Durability via WAL logging.',
      'Conflict serializability verified with precedence graphs.',
      'Strict Two-Phase Locking (Strict 2PL) prevents cascading aborts.',
    ],
  },
  { subject: '', unit: '', title: '', bullets: [], blank: true },
  {
    subject: 'Operating Systems (R23)',
    unit: 'Unit I — Process Management',
    title: 'CPU Scheduling Algorithms',
    bullets: [
      'FCFS, SJF (optimal average wait time), Round Robin, and Priority scheduling.',
      'Context switch overhead vs. time quantum selection in interactive systems.',
      'Multi-level feedback queues balance responsiveness and throughput.',
    ],
  },
  {
    subject: 'Operating Systems (R23)',
    unit: 'Unit II — Synchronization',
    title: 'Critical Section & Deadlock Handling',
    bullets: [
      'Mutual exclusion, progress, and bounded waiting requirements.',
      'Coffman conditions: Mutual Exclusion, Hold & Wait, No Preemption, Circular Wait.',
      'Banker’s algorithm checks safe sequences before granting resource requests.',
    ],
  },
  {
    subject: 'Operating Systems (R23)',
    unit: 'Unit III — Memory Management',
    title: 'Paging, TLB & Page Replacement',
    bullets: [
      'Translation Lookaside Buffer (TLB) accelerates virtual-to-physical translation.',
      'FIFO (Belady’s anomaly), Optimal, and LRU page replacement policies.',
      'Thrashing mitigated via working-set model and page-fault frequency.',
    ],
  },
  {
    subject: 'Operating Systems (R23)',
    unit: 'Unit IV — File Systems',
    title: 'Allocation & Disk Scheduling',
    bullets: [
      'Contiguous, linked, and indexed (inode) block allocation strategies.',
      'SCAN, C-SCAN, and LOOK minimize disk head seek latency.',
      'Journaling file systems recover metadata consistency after crashes.',
    ],
  },
  { subject: '', unit: '', title: '', bullets: [], blank: true },
  {
    subject: 'Computer Networks (R23)',
    unit: 'Unit I — Protocol Layers',
    title: 'OSI vs. TCP/IP Reference Models',
    bullets: [
      'Physical, Data Link, Network, Transport, and Application responsibilities.',
      'Sliding window protocols: Go-Back-N vs. Selective Repeat.',
      'TCP three-way handshake, flow control, and congestion avoidance (AIMD).',
    ],
  },
  {
    subject: 'JNTUK R23 • Lab & Viva Notes',
    unit: 'Quick Reference',
    title: 'Viva Checklist & Key Formulas',
    bullets: [
      'Little’s Law: L = lambda * W for queuing system analysis.',
      'Amdahl’s Law: Speedup = 1 / ((1 - p) + p / s).',
      'Always verify edge cases: empty inputs, single-node trees, and overflow.',
    ],
  },
];

/**
 * Programmatically generates a 16-page JNTUK R23 sample PDF (with 3 blank
 * separator pages) using pdf-lib so live demos require zero external files.
 */
export async function generateSample16PagePdf(): Promise<Uint8Array> {
  try {
    const doc = await PDFDocument.create();
    const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await doc.embedFont(StandardFonts.Helvetica);

    SAMPLE_PAGES.forEach((spec, idx) => {
      const page = doc.addPage(PageSizes.A4);
      if (spec.blank) {
        // Leave page completely blank (no drawing/text operators)
        return;
      }

      const { width, height } = page.getSize();

      // Header bar
      page.drawRectangle({
        x: 44,
        y: height - 92,
        width: width - 88,
        height: 44,
        color: rgb(0.95, 0.97, 0.99),
        borderColor: rgb(0.82, 0.87, 0.93),
        borderWidth: 1,
      });

      page.drawText(spec.subject, {
        x: 56,
        y: height - 68,
        size: 10.5,
        font: boldFont,
        color: rgb(0.06, 0.14, 0.28),
      });

      page.drawText(`${spec.unit}  •  Page ${idx + 1} of 16`, {
        x: 56,
        y: height - 83,
        size: 9,
        font: regularFont,
        color: rgb(0.35, 0.43, 0.54),
      });

      // Main Title
      page.drawText(spec.title, {
        x: 44,
        y: height - 138,
        size: 18,
        font: boldFont,
        color: rgb(0.07, 0.13, 0.24),
      });

      // Subtle accent line
      page.drawLine({
        start: { x: 44, y: height - 150 },
        end: { x: 180, y: height - 150 },
        thickness: 2,
        color: rgb(0.05, 0.58, 0.43),
      });

      // Bullet points
      let cursorY = height - 190;
      for (const bullet of spec.bullets) {
        page.drawCircle({
          x: 52,
          y: cursorY + 4,
          size: 2.5,
          color: rgb(0.05, 0.58, 0.43),
        });
        page.drawText(bullet, {
          x: 66,
          y: cursorY,
          size: 11.5,
          font: regularFont,
          color: rgb(0.15, 0.2, 0.28),
          maxWidth: width - 110,
        });
        cursorY -= 38;
      }

      // Summary box
      page.drawRectangle({
        x: 44,
        y: 96,
        width: width - 88,
        height: 54,
        color: rgb(0.98, 0.99, 1),
        borderColor: rgb(0.88, 0.91, 0.95),
        borderWidth: 1,
      });

      page.drawText(
        'PVPSIT Central Library • JNTUK R23 Study Reference (Demo Sample Document)',
        {
          x: 56,
          y: 120,
          size: 9.5,
          font: regularFont,
          color: rgb(0.35, 0.42, 0.52),
        }
      );
    });

    return await doc.save();
  } catch (err) {
    throw toFriendlyPdfError(err);
  }
}
