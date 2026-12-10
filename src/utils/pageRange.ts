import { PageRangeParseResult } from '../types/leafledger';

/**
 * Parses a page range string such as "All", "1-8", or "1-4, 7, 10-12"
 * against a document's total page count (1-based).
 */
export function parsePageRange(
  input: string,
  totalPages: number
): PageRangeParseResult {
  if (totalPages <= 0) {
    return { valid: false, pages: [], error: 'Document has no pages.' };
  }

  const trimmed = input.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') {
    return {
      valid: true,
      pages: Array.from({ length: totalPages }, (_, i) => i + 1),
    };
  }

  const tokens = trimmed.split(',').map((t) => t.trim());
  if (tokens.some((t) => t === '')) {
    return {
      valid: false,
      pages: [],
      error: 'Remove trailing or empty commas (e.g. use "1-4, 7").',
    };
  }

  const pageSet = new Set<number>();

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const page = Number(token);
      if (page < 1 || page > totalPages) {
        return {
          valid: false,
          pages: [],
          error: `Page ${page} is out of range (valid: 1–${totalPages}).`,
        };
      }
      pageSet.add(page);
      continue;
    }

    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);

      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          valid: false,
          pages: [],
          error: `Range "${token}" is out of range (valid: 1–${totalPages}).`,
        };
      }

      if (start > end) {
        return {
          valid: false,
          pages: [],
          error: `Range "${token}" is reversed. Use "${end}-${start}" instead.`,
        };
      }

      for (let p = start; p <= end; p++) {
        pageSet.add(p);
      }
      continue;
    }

    return {
      valid: false,
      pages: [],
      error: `Invalid entry "${token}". Use "All", single pages ("7"), or ranges ("1-8, 10").`,
    };
  }

  const pages = Array.from(pageSet).sort((a, b) => a - b);
  if (pages.length === 0) {
    return {
      valid: false,
      pages: [],
      error: 'Select at least one page.',
    };
  }

  return { valid: true, pages };
}
