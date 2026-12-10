import { DocCategory, ShelfRecommendation } from '../types/leafledger';

interface CatalogEntry {
  keywords: string[];
  book: ShelfRecommendation;
}

const CATALOG: CatalogEntry[] = [
  {
    keywords: ['ds', 'data structure', 'algorithm', 'dsa', 'tree', 'graph', 'sorting'],
    book: {
      title: 'Data Structures and Algorithm Analysis in C++',
      author: 'Mark Allen Weiss',
      callNumber: 'QA76.73 .W45',
      shelfLocation: 'Rack B2 • Section CS-1',
    },
  },
  {
    keywords: ['dbms', 'database', 'sql', 'normalization', 'relational', 'transaction'],
    book: {
      title: 'Database System Concepts (7th Ed.)',
      author: 'Silberschatz, Korth & Sudarshan',
      callNumber: 'QA76.9.D3 .S56',
      shelfLocation: 'Rack B4 • Section CS-2',
    },
  },
  {
    keywords: ['os', 'operating system', 'process', 'deadlock', 'scheduling', 'kernel'],
    book: {
      title: 'Operating System Concepts (10th Ed.)',
      author: 'Silberschatz, Galvin & Gagne',
      callNumber: 'QA76.76.O63 .S55',
      shelfLocation: 'Rack B3 • Section CS-1',
    },
  },
  {
    keywords: ['cn', 'network', 'tcp', 'ip', 'osi', 'routing', 'socket'],
    book: {
      title: 'Computer Networking: A Top-Down Approach',
      author: 'Kurose & Ross',
      callNumber: 'TK5105.5 .K87',
      shelfLocation: 'Rack C1 • Section CS-3',
    },
  },
  {
    keywords: ['ml', 'machine learning', 'ai', 'neural', 'deep learning', 'python'],
    book: {
      title: 'Hands-On Machine Learning with Scikit-Learn & TensorFlow',
      author: 'Aurélien Géron',
      callNumber: 'Q325.5 .G47',
      shelfLocation: 'Rack D1 • Section AI-DS',
    },
  },
  {
    keywords: ['java', 'oop', 'object oriented', 'spring'],
    book: {
      title: 'Java: The Complete Reference (12th Ed.)',
      author: 'Herbert Schildt',
      callNumber: 'QA76.73.J38 .S34',
      shelfLocation: 'Rack A5 • Section Prog',
    },
  },
  {
    keywords: ['dld', 'digital', 'logic', 'verilog', 'vlsi', 'microprocessor', 'ece'],
    book: {
      title: 'Digital Design (6th Ed.)',
      author: 'M. Morris Mano & Michael D. Ciletti',
      callNumber: 'TK7868.D5 .M36',
      shelfLocation: 'Rack E2 • Section ECE-1',
    },
  },
  {
    keywords: ['jntuk', 'r23', 'r20', 'lab', 'manual', 'record'],
    book: {
      title: 'JNTUK R23 Laboratory Manual & Practical Compendium',
      author: 'PVPSIT Academic Cell',
      callNumber: 'REF-LAB-R23',
      shelfLocation: 'Reference Desk • Bay R1',
    },
  },
  {
    keywords: ['ndli', 'excerpt', 'ieee', 'journal', 'research', 'paper'],
    book: {
      title: 'NDLI Scholarly Research & Citation Handbook',
      author: 'National Digital Library of India',
      callNumber: 'Z699 .N35',
      shelfLocation: 'NDLI Kiosk • Bay N2',
    },
  },
];

const FALLBACK_RECOMMENDATIONS: ShelfRecommendation[] = [
  {
    title: 'Engineering Mathematics & Problem Solving Reference',
    author: 'B.S. Grewal',
    callNumber: 'TA330 .G74',
    shelfLocation: 'Rack A1 • General Engg.',
  },
  {
    title: 'NDLI Club Study & Technical Writing Guide',
    author: 'PVPSIT Central Library',
    callNumber: 'REF-NDLI-01',
    shelfLocation: 'NDLI Kiosk • Bay N1',
  },
];

/**
 * Match up to 2 PVPSIT Central Library shelf recommendations based on
 * filename, optional student label, and document category.
 */
export function getShelfRecommendations(
  fileName: string,
  category: DocCategory,
  studentLabel?: string
): ShelfRecommendation[] {
  const haystack = `${fileName} ${category} ${studentLabel ?? ''}`.toLowerCase();
  const matched: ShelfRecommendation[] = [];

  for (const entry of CATALOG) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      if (!matched.some((m) => m.callNumber === entry.book.callNumber)) {
        matched.push(entry.book);
      }
      if (matched.length === 2) break;
    }
  }

  for (const fallback of FALLBACK_RECOMMENDATIONS) {
    if (matched.length >= 2) break;
    if (!matched.some((m) => m.callNumber === fallback.callNumber)) {
      matched.push(fallback);
    }
  }

  return matched.slice(0, 2);
}
