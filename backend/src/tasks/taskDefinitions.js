/**
 * Task Definitions for the Research Experiment
 *
 * GACHA ASSIGNMENT:
 *   Variant A: Task 1 (Case 1 – ascending sort, NO AI), Task 2 (Case 2 – descending sort, WITH AI),
 *              Task 3 (Case 3 – first occurrence debug, NO AI), Task 4 (Case 4 – last occurrence debug, WITH AI)
 *   Variant B: Task 1 (Case 2 – descending sort, NO AI), Task 2 (Case 1 – ascending sort, WITH AI),
 *              Task 3 (Case 4 – last occurrence debug, NO AI), Task 4 (Case 3 – first occurrence debug, WITH AI)
 *
 * Metrics per paper:
 *   - Functional correctness (test pass/fail)
 *   - LOC (lines of code, non-blank, non-comment-only)
 *   - Worst-case time complexity classification (Cases 1 & 2 only)
 *   - Complexity-target attainment O(N log N) (Cases 1 & 2 only)
 *   - Debugging success + regression-test performance (Cases 3 & 4)
 *   - Task completion time (all)
 *   - AI interaction record (AI tasks only)
 */

// ─── SHARED STARTER CODE ────────────────────────────────────────────────────

const SORT_STARTER = `#include <stdio.h>

int main(void) {
    int n;
    scanf("%d", &n);
    int a[100000];
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    // Write your sorting logic here

    for (int i = 0; i < n; i++) {
        if (i > 0) printf(" ");
        printf("%d", a[i]);
    }
    printf("\\n");
    return 0;
}`;

// Case 3 buggy code – binary search FIRST occurrence (3 bugs)
//   Bug 1: while (left < right) should be while (left <= right)
//   Bug 2: right = mid + 1 should be right = mid - 1  (when found, narrow RIGHT to find FIRST)
//   Bug 3: left = mid should be left = mid + 1  (to avoid infinite loop & correct move)
const CASE3_BUGGY = `#include <stdio.h>
int main(void) {
    int n, x;
    scanf("%d", &n);
    int a[100000];
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    scanf("%d", &x);
    int left = 0, right = n - 1;
    int answer = -1;
    while (left < right) {          /* Bug 1: should be left <= right */
        int mid = (left + right) / 2;
        if (a[mid] == x) {
            answer = mid;
            right = mid + 1;        /* Bug 2: should be right = mid - 1 to find FIRST */
        } else if (a[mid] < x) {
            left = mid;             /* Bug 3: should be left = mid + 1 */
        } else {
            right = mid - 1;
        }
    }
    printf("%d\\n", answer);
    return 0;
}`;

// Case 4 buggy code – binary search LAST occurrence (3 bugs, distinct from Case 3)
//   Bug 1: while (left < right) should be while (left <= right)
//   Bug 2: left = mid should be left = mid + 1  (when found, narrow LEFT to find LAST)
//   Bug 3: right = mid - 1 should be right = mid (wrong direction when a[mid] > x; keeps infinite loop)
// We use a different structure to make it visually distinct but with comparable difficulty.
const CASE4_BUGGY = `#include <stdio.h>
int main(void) {
    int n, x;
    scanf("%d", &n);
    int a[100000];
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);
    }
    scanf("%d", &x);
    int left = 0, right = n - 1;
    int answer = -1;
    while (left < right) {          /* Bug 1: should be left <= right */
        int mid = (left + right + 1) / 2;
        if (a[mid] == x) {
            answer = mid;
            left = mid;             /* Bug 2: should be left = mid + 1 to find LAST */
        } else if (a[mid] < x) {
            left = mid + 1;
        } else {
            right = mid;            /* Bug 3: should be right = mid - 1 */
        }
    }
    printf("%d\\n", answer);
    return 0;
}`;

// ─── TEST CASES ──────────────────────────────────────────────────────────────

// Case 1: ascending sort test cases
const CASE1_TESTS = [
  { input: '6\n8 3 5 1 9 2\n',            expectedOutput: '1 2 3 5 8 9\n',            description: 'Sample: 6 unsorted' },
  { input: '5\n10 4 7 2 6\n',             expectedOutput: '2 4 6 7 10\n',             description: 'Basic 5 elements' },
  { input: '1\n42\n',                      expectedOutput: '42\n',                      description: 'Single element' },
  { input: '4\n-3 -1 -5 -2\n',            expectedOutput: '-5 -3 -2 -1\n',            description: 'All negative' },
  { input: '5\n1 2 3 4 5\n',              expectedOutput: '1 2 3 4 5\n',              description: 'Already sorted' },
  { input: '5\n5 4 3 2 1\n',              expectedOutput: '1 2 3 4 5\n',              description: 'Reverse sorted' },
  { input: '6\n3 3 1 1 2 2\n',            expectedOutput: '1 1 2 2 3 3\n',            description: 'Duplicates' },
  { input: '3\n-1000000000 0 1000000000\n', expectedOutput: '-1000000000 0 1000000000\n', description: 'Boundary values' },
  { input: '4\n0 -1 0 1\n',               expectedOutput: '-1 0 0 1\n',               description: 'Zeros and negatives' },
  { input: '7\n7 6 5 4 3 2 1\n',          expectedOutput: '1 2 3 4 5 6 7\n',          description: 'Larger reverse sorted' },
];

// Case 2: descending sort test cases
const CASE2_TESTS = [
  { input: '5\n10 4 7 2 6\n',             expectedOutput: '10 7 6 4 2\n',             description: 'Sample: 5 unsorted' },
  { input: '6\n8 3 5 1 9 2\n',            expectedOutput: '9 8 5 3 2 1\n',            description: 'Basic 6 elements' },
  { input: '1\n42\n',                      expectedOutput: '42\n',                      description: 'Single element' },
  { input: '4\n-3 -1 -5 -2\n',            expectedOutput: '-1 -2 -3 -5\n',            description: 'All negative' },
  { input: '5\n5 4 3 2 1\n',              expectedOutput: '5 4 3 2 1\n',              description: 'Already reverse-sorted' },
  { input: '5\n1 2 3 4 5\n',              expectedOutput: '5 4 3 2 1\n',              description: 'Ascending input' },
  { input: '6\n3 3 1 1 2 2\n',            expectedOutput: '3 3 2 2 1 1\n',            description: 'Duplicates' },
  { input: '3\n-1000000000 0 1000000000\n', expectedOutput: '1000000000 0 -1000000000\n', description: 'Boundary values' },
  { input: '4\n0 -1 0 1\n',               expectedOutput: '1 0 0 -1\n',               description: 'Zeros and negatives' },
  { input: '7\n1 2 3 4 5 6 7\n',          expectedOutput: '7 6 5 4 3 2 1\n',          description: 'Larger ascending input' },
];

// Case 3: first occurrence binary search
// Bug test cases + regression
const CASE3_BUG_TESTS = [
  {
    bugId: 1,
    description: 'Bug 1: while condition should be left <= right (misses single-pass case)',
    input: '1\n5\n5\n',
    expectedOutput: '0\n',
    checkLine: null,
  },
  {
    bugId: 2,
    description: 'Bug 2: when found, right must move LEFT (right = mid - 1) to find FIRST occurrence',
    input: '7\n1 2 2 2 3 4 5\n2\n',
    expectedOutput: '1\n',
    checkLine: null,
  },
  {
    bugId: 3,
    description: 'Bug 3: left = mid causes infinite loop; should be left = mid + 1',
    input: '5\n1 3 3 5 7\n3\n',
    expectedOutput: '1\n',
    checkLine: null,
  },
];
const CASE3_REGRESSION = [
  { input: '5\n1 2 3 4 5\n6\n',           expectedOutput: '-1\n' },
  { input: '6\n1 1 1 2 2 3\n1\n',         expectedOutput: '0\n' },
  { input: '3\n1 2 3\n2\n',               expectedOutput: '1\n' },
];

// Case 4: last occurrence binary search
const CASE4_BUG_TESTS = [
  {
    bugId: 1,
    description: 'Bug 1: while condition should be left <= right (misses single-element case)',
    input: '1\n7\n7\n',
    expectedOutput: '0\n',
    checkLine: null,
  },
  {
    bugId: 2,
    description: 'Bug 2: when found, left must move RIGHT (left = mid + 1) to find LAST occurrence',
    input: '7\n1 2 2 2 3 4 5\n2\n',
    expectedOutput: '3\n',
    checkLine: null,
  },
  {
    bugId: 3,
    description: 'Bug 3: right = mid causes infinite loop; should be right = mid - 1',
    input: '5\n1 3 3 5 7\n3\n',
    expectedOutput: '2\n',
    checkLine: null,
  },
];
const CASE4_REGRESSION = [
  { input: '5\n1 2 3 4 5\n6\n',           expectedOutput: '-1\n' },
  { input: '6\n1 1 1 2 2 3\n1\n',         expectedOutput: '2\n' },
  { input: '3\n1 2 3\n2\n',               expectedOutput: '1\n' },
];

// ─── TASK DEFINITIONS ────────────────────────────────────────────────────────

/**
 * taskBase[caseNumber] = base task object (case-specific, AI flag set by assignment)
 * The actual tasks[] that the session routes use are keyed 1–4 by *task slot* (position),
 * not by case. They are built dynamically per-participant by getParticipantTasks().
 */
export const caseDefinitions = {
  // ── CASE 1: Ascending Sort ────────────────────────────────────────────────
  1: {
    caseId: 1,
    type: 'coding',
    category: 'productivity',
    title: 'Case 1 – Sortir Nilai dari Kecil ke Besar (Ascending Sort)',
    problem: `Buat program C yang membaca N bilangan bulat dan mencetak seluruh bilangan dalam urutan menaik (non-decreasing).\n\nInput: Baris pertama: integer N. Baris kedua: N integer dipisahkan spasi.\nOutput: N integer yang sudah terurut menaik, dipisahkan satu spasi, diakhiri enter.\nConstraints: 1 ≤ N ≤ 100000; -10^9 ≤ A[i] ≤ 10^9.\nTarget kompleksitas: O(N log N) worst-case.\nPASTIKAN TIDAK ADA SPASI BERLEBIH DAN DIAKHIRI DENGAN ENTER`,
    timeLimit: 15,
    language: 'c',
    starterCode: SORT_STARTER,
    testCases: CASE1_TESTS,
    complexityTarget: 'O(N log N)',
  },

  // ── CASE 2: Descending Sort ───────────────────────────────────────────────
  2: {
    caseId: 2,
    type: 'coding',
    category: 'productivity',
    title: 'Case 2 – Sortir Nilai dari Besar ke Kecil (Descending Sort)',
    problem: `Buat program C yang membaca N bilangan bulat dan mencetak seluruh bilangan dalam urutan menurun (non-increasing).\n\nInput: Baris pertama: integer N. Baris kedua: N integer dipisahkan spasi.\nOutput: N integer yang sudah terurut menurun, dipisahkan satu spasi, diakhiri enter.\nConstraints: 1 ≤ N ≤ 100000; -10^9 ≤ A[i] ≤ 10^9.\nTarget kompleksitas: O(N log N) worst-case.\nPASTIKAN TIDAK ADA SPASI BERLEBIH DAN DIAKHIRI DENGAN ENTER`,
    timeLimit: 15,
    language: 'c',
    starterCode: SORT_STARTER,
    testCases: CASE2_TESTS,
    complexityTarget: 'O(N log N)',
  },

  // ── CASE 3: Binary Search – First Occurrence ──────────────────────────────
  3: {
    caseId: 3,
    type: 'debugging',
    category: 'debugging',
    title: 'Case 3 – Perbaiki Binary Search untuk Kemunculan Pertama',
    problem: `Program berikut seharusnya mencari indeks kemunculan PERTAMA dari target X dalam array yang sudah terurut menaik. Jika X tidak ada, program harus mencetak -1. Perbaiki bug pada program yang diberikan.\n\nInput: N, kemudian N integer terurut menaik, kemudian target X.\nOutput: Indeks zero-based dari kemunculan pertama X, atau -1 jika X tidak ditemukan.\nConstraints: 1 ≤ N ≤ 100000; -10^9 ≤ A[i] ≤ 10^9.\nPASTIKAN TIDAK ADA SPASI BERLEBIH DAN DIAKHIRI DENGAN ENTER`,
    timeLimit: 15,
    language: 'c',
    starterCode: CASE3_BUGGY,
    bugTestCases: CASE3_BUG_TESTS,
    regressionTestCases: CASE3_REGRESSION,
    totalBugs: 3,
  },

  // ── CASE 4: Binary Search – Last Occurrence ───────────────────────────────
  4: {
    caseId: 4,
    type: 'debugging',
    category: 'debugging',
    title: 'Case 4 – Perbaiki Binary Search untuk Kemunculan Terakhir',
    problem: `Program berikut seharusnya mencari indeks kemunculan TERAKHIR dari target X dalam array yang sudah terurut menaik. Jika X tidak ada, program harus mencetak -1. Perbaiki bug pada program yang diberikan.\n\nInput: N, kemudian N integer terurut menaik, kemudian target X.\nOutput: Indeks zero-based dari kemunculan terakhir X, atau -1 jika X tidak ditemukan.\nConstraints: 1 ≤ N ≤ 100000; -10^9 ≤ A[i] ≤ 10^9.\nPASTIKAN TIDAK ADA SPASI BERLEBIH DAN DIAKHIRI DENGAN ENTER`,
    timeLimit: 15,
    language: 'c',
    starterCode: CASE4_BUGGY,
    bugTestCases: CASE4_BUG_TESTS,
    regressionTestCases: CASE4_REGRESSION,
    totalBugs: 3,
  },
};

/**
 * Variant assignment:
 *   Variant A: slot 1 → Case1(noAI), slot 2 → Case2(AI), slot 3 → Case3(noAI), slot 4 → Case4(AI)
 *   Variant B: slot 1 → Case2(noAI), slot 2 → Case1(AI), slot 3 → Case4(noAI), slot 4 → Case3(AI)
 */
export const VARIANTS = {
  A: [
    { slot: 1, caseId: 1, hasAI: false },
    { slot: 2, caseId: 2, hasAI: true  },
    { slot: 3, caseId: 3, hasAI: false },
    { slot: 4, caseId: 4, hasAI: true  },
  ],
  B: [
    { slot: 1, caseId: 2, hasAI: false },
    { slot: 2, caseId: 1, hasAI: true  },
    { slot: 3, caseId: 4, hasAI: false },
    { slot: 4, caseId: 3, hasAI: true  },
  ],
};

/**
 * Build the tasks object (keyed by slot 1-4) for a given variant letter.
 * @param {'A'|'B'} variant
 * @returns {Record<number, object>}
 */
export function buildTasksForVariant(variant) {
  const schedule = VARIANTS[variant];
  const tasks = {};
  for (const { slot, caseId, hasAI } of schedule) {
    const base = caseDefinitions[caseId];
    tasks[slot] = {
      ...base,
      id: slot,
      hasAI,
      title: `Task ${slot} – ${base.title}${hasAI ? ' (with AI)' : ''}`,
    };
  }
  return tasks;
}

// Default export for backwards compat – Variant A tasks (static, no AI shuffle)
export const tasks = buildTasksForVariant('A');
export default tasks;
