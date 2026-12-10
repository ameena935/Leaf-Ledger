# LeafLedger — Central Library Smart Print & Excerpt System

**LeafLedger** is a browser-based smart print and academic excerpt system built for **Prasad V. Potluri Siddhartha Institute of Technology (PVPSIT) Central Library** in association with the **NDLI Club**. It eliminates paper waste at the source, removes USB and shared-PC security risks, connects digital excerpts to physical library shelves, and gives counter staff a fast, verifiable release-and-clear workflow.

**Live Deployment:** [leafledger-eight.vercel.app](https://leafledger-eight.vercel.app)

---

## Why LeafLedger?

Traditional campus print counters suffer from four recurring problems:
1. **Unnecessary Paper Waste:** Students print full multi-page PDFs, blank pages, or single-slide pages without seeing sheet or rupee costs beforehand.
2. **Shared-PC & USB Risks:** Plugging in USB drives or logging into personal accounts on counter computers slows down queues and leaves files behind.
3. **Counter Bottlenecks:** Librarians manually open, configure, and track files while students wait in line.
4. **Zero Impact Visibility:** Neither students nor the library can measure paper or money saved over time.

LeafLedger solves all four directly in the browser—with zero server uploads.

---

## Core Features

### Student Print Pass Portal
- **Client-Side PDF Processing (`pdf-lib`):** Upload any `.pdf` or test instantly with a built-in **16-Page JNTUK R23 Sample PDF** generator—processed 100% locally in the browser.
- **Custom Page Range & Blank-Page Skipping:** Extract exact pages or ranges (`All`, `1-4, 7, 10-12`) with strict input validation and automatic blank-page detection.
- **2-Up Study Layout with Readability Guardrail:** Combines 2 pages onto 1 landscape sheet for slides and notes, while advising **1-Up** for dense text or fine diagrams.
- **Fair-Use Excerpt Protection:** Displays a fair-use notice for large selections (>20 pages) and stamps a subtle `PVPSIT Central Library • Academic Fair-Use Excerpt` footer onto compiled sheets.
- **Upfront Cost & Sheet Savings:** Displays `Original Pages`, `Final Sheets`, `Sheets Saved`, and `₹ Saved` (`₹2.00/sheet` baseline) before creating a pass.
- **Print-to-Shelf Discovery:** Maps filename and subject keywords to **PVPSIT Central Library** reference books and rack numbers (e.g., `DBMS → Rack B4`) with a safe fallback.

### Daily Queue Tokens & Librarian Release Desk
- **Daily Auto-Reset Queue Tokens (`#01, #02, #03...`):** Generates a sequential counter token that resets automatically every calendar day (`YYYY-MM-DD`), paired with a **4-digit Pickup PIN**, scannable **QR Code** (`qrcode.react`), and **15-minute expiry countdown**.
- **Fast Verification & Filtering:** Search passes by daily token (`#01`), 4-digit PIN, roll number, or filename, and filter across `All`, `Active`, `Released`, and `Expired` states.
- **Privacy-First Release & File Clearing:** Clicking **Release & Clear File** revokes active Blob URLs from browser memory, increments cumulative sheet/rupee savings once without double-counting, and logs metadata-only records in the **Completed Log**.
- **Judge & Demo Controls:** Includes **Side-by-Side Demo** mode, **Simulate Next Day** (to demonstrate daily `#01` token rollover), and **Reset Sample Queue**.

---

## Workflow Architecture

```text
[1. Upload / Sample PDF] ──▶ [2. Range, Blank Skip & 2-Up] ──▶ [3. Daily Token #01 + PIN + QR]
                                                                              │
[5. Release, Wipe Blob & Log Savings] ◀── [4. Librarian Lookup & Preview] ◀───┘
