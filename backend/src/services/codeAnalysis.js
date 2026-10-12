/**
 * Code Analysis Utilities
 * Implements metric computations defined in the research paper (§3.3):
 *   - LOC: non-blank, non-comment-only lines
 *   - Complexity classification for sorting submissions (Cases 1 & 2)
 */

/**
 * Count Lines of Code (LOC) per paper definition:
 * "Number of non-blank source lines; exclude blank and comment-only lines;
 *  count a line containing code and an inline comment once."
 * @param {string} code - C source code
 * @returns {number} LOC count
 */
export function countLOC(code) {
  const lines = code.split('\n');
  let loc = 0;
  let inBlockComment = false;

  for (let raw of lines) {
    const line = raw.trim();

    // Track block comments
    if (inBlockComment) {
      if (line.includes('*/')) {
        inBlockComment = false;
        // Check if there's code AFTER the closing */
        const afterClose = line.slice(line.indexOf('*/') + 2).trim();
        if (afterClose.length > 0 && !afterClose.startsWith('//')) {
          loc++;
        }
      }
      // Inside block comment – skip
      continue;
    }

    // Empty line
    if (line.length === 0) continue;

    // Line-only comment
    if (line.startsWith('//')) continue;

    // Block comment starts (and possibly ends) on this line
    if (line.startsWith('/*')) {
      if (!line.includes('*/')) {
        inBlockComment = true;
      } else {
        // Single-line block comment /* ... */
        const afterClose = line.slice(line.indexOf('*/') + 2).trim();
        if (afterClose.length > 0 && !afterClose.startsWith('//')) loc++;
      }
      continue;
    }

    // Line has code (may also have inline // or /* comment – counts as one LOC)
    loc++;
  }

  return loc;
}

/**
 * Classify the worst-case time complexity of a submitted C sorting program.
 *
 * Heuristic analysis based on code patterns. This is an automated approximation;
 * the paper notes that a human reviewer should also document rationale.
 *
 * Detected categories:
 *   'O(N log N)' – merge sort, heap sort, qsort, __gnu_pb_ds, etc.
 *   'O(N^2)'     – nested loops with N-scale bounds (bubble, selection, insertion)
 *   'O(N)'       – counting sort / radix sort patterns
 *   'O(N log N) (stdlib)' – use of C qsort()
 *   'unknown'    – cannot classify
 *
 * @param {string} code
 * @returns {{ classification: string, targetMet: boolean, rationale: string }}
 */
export function classifyComplexity(code) {
  const c = code.toLowerCase();

  // Stdlib qsort – O(N log N) typically
  if (/\bqsort\s*\(/.test(c)) {
    return {
      classification: 'O(N log N)',
      targetMet: true,
      rationale: 'Uses stdlib qsort() — O(N log N) average, O(N^2) worst-case for some implementations; classified as O(N log N) per common standard library guarantee.',
    };
  }

  // Counting sort or radix sort indicators
  if (/count\s*\[/.test(c) && /\+\+/.test(c)) {
    return {
      classification: 'O(N)',
      targetMet: true, // O(N) is better than O(N log N) – target met
      rationale: 'Contains count array with increment pattern — likely counting sort O(N+K).',
    };
  }

  // Merge sort indicators
  if (/merge\s*\(/.test(c) || /mergesort/.test(c) || /merge_sort/.test(c)) {
    return {
      classification: 'O(N log N)',
      targetMet: true,
      rationale: 'Uses merge sort pattern — O(N log N) worst-case.',
    };
  }

  // Heap sort indicators
  if (/heapify/.test(c) || /heapsort/.test(c) || /heap_sort/.test(c) || /build.*heap/.test(c)) {
    return {
      classification: 'O(N log N)',
      targetMet: true,
      rationale: 'Uses heap sort pattern — O(N log N) worst-case.',
    };
  }

  // Quick sort indicators (explicit recursive quicksort)
  if (/quicksort/.test(c) || /quick_sort/.test(c) || (/partition/.test(c) && /pivot/.test(c))) {
    return {
      classification: 'O(N log N)',
      targetMet: true,
      rationale: 'Uses quicksort pattern — O(N log N) average, O(N^2) worst-case; classified by dominant pattern.',
    };
  }

  // Detect nested loops – likely O(N^2)
  // Look for two for/while loops, inner indexed similarly
  const forCount = (c.match(/\bfor\s*\(/g) || []).length;
  const whileCount = (c.match(/\bwhile\s*\(/g) || []).length;
  const totalLoops = forCount + whileCount;

  if (totalLoops >= 4) {
    // Could be merge sort's multiple loops – check for recursive call
    if (/\w+\s*\(.*,\s*mid/.test(c) || /\w+\s*\(.*left.*right/.test(c)) {
      return {
        classification: 'O(N log N)',
        targetMet: true,
        rationale: 'Multiple loops with divide-and-conquer recursion pattern detected — O(N log N).',
      };
    }
    return {
      classification: 'O(N^2)',
      targetMet: false,
      rationale: `Multiple nested loops detected (${totalLoops} total) without recognized O(N log N) pattern.`,
    };
  }

  if (totalLoops === 2 || totalLoops === 3) {
    // Check if second loop is nested or sequential
    // Heuristic: if there's a j variable inside a for-i loop -> O(N^2)
    if (/for\s*\([^)]*\bi\b[^)]*\)[\s\S]{0,200}for\s*\([^)]*\bj\b/.test(c)) {
      return {
        classification: 'O(N^2)',
        targetMet: false,
        rationale: 'Nested for-i / for-j loop pattern detected — likely O(N^2) (bubble/selection/insertion sort).',
      };
    }
    // Two sequential loops – might be merge-sort's merge step
    return {
      classification: 'O(N log N)',
      targetMet: true,
      rationale: 'Two/three sequential loops without clear nesting — classified as O(N log N) tentatively; manual review recommended.',
    };
  }

  if (totalLoops === 1) {
    return {
      classification: 'O(N)',
      targetMet: true,
      rationale: 'Single loop detected — O(N); meets target.',
    };
  }

  return {
    classification: 'unknown',
    targetMet: false,
    rationale: 'Could not determine complexity automatically; manual review required.',
  };
}
