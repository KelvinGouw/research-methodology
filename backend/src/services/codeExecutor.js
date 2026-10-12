import { exec } from 'child_process';
import { writeFile, unlink, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { existsSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
// Use /tmp in production (writable on Render/Docker), local temp/ in development
const TEMP_DIR = process.env.NODE_ENV === 'production'
  ? '/tmp/research-c-code'
  : join(__dirname, '../../temp');

// Ensure temp directory exists
const ensureTempDir = async () => {
  if (!existsSync(TEMP_DIR)) {
    await mkdir(TEMP_DIR, { recursive: true });
  }
};

/**
 * Compiles and executes C code with given input
 * @param {string} code - C source code
 * @param {string} input - stdin input for the program
 * @param {number} timeoutMs - execution timeout in milliseconds
 * @returns {Promise<{stdout: string, stderr: string, exitCode: number, error: string|null}>}
 */
const executeC = async (code, input, timeoutMs = 5000) => {
  await ensureTempDir();

  const id = uuidv4();
  const srcFile = join(TEMP_DIR, `${id}.c`);
  const exeFile = join(TEMP_DIR, `${id}`);

  try {
    // Write source code to temp file
    await writeFile(srcFile, code, 'utf8');

    // Compile
    const compileResult = await new Promise((resolve) => {
      exec(
        `gcc -o ${exeFile} ${srcFile} -lm`,
        { timeout: 10000 },
        (error, stdout, stderr) => {
          resolve({ error, stdout, stderr });
        }
      );
    });

    if (compileResult.error) {
      return {
        stdout: '',
        stderr: compileResult.stderr || 'Compilation failed',
        exitCode: 1,
        error: 'COMPILE_ERROR',
        compileError: compileResult.stderr,
      };
    }

    // Execute with input
    const execResult = await new Promise((resolve) => {
      const proc = exec(
        exeFile,
        { timeout: timeoutMs },
        (error, stdout, stderr) => {
          resolve({
            error,
            stdout,
            stderr,
            exitCode: error ? error.code || 1 : 0,
          });
        }
      );

      if (input && proc.stdin) {
        proc.stdin.write(input);
        proc.stdin.end();
      }
    });

    if (execResult.error && execResult.error.killed) {
      return {
        stdout: execResult.stdout || '',
        stderr: 'Time limit exceeded',
        exitCode: 1,
        error: 'TIME_LIMIT_EXCEEDED',
      };
    }

    return {
      stdout: execResult.stdout || '',
      stderr: execResult.stderr || '',
      exitCode: execResult.exitCode || 0,
      error: null,
    };
  } finally {
    // Cleanup temp files
    try {
      await unlink(srcFile);
    } catch {}
    try {
      await unlink(exeFile);
    } catch {}
    // Windows exe
    try {
      await unlink(`${exeFile}.exe`);
    } catch {}
  }
};

/**
 * Runs all test cases for a coding task
 * @param {string} code - submitted C code
 * @param {Array} testCases - array of {input, expectedOutput}
 * @returns {Promise<{results: Array, passed: number, total: number, completeness: number}>}
 */
export const runCodingTestCases = async (code, testCases) => {
  const results = [];
  let passed = 0;

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const result = await executeC(code, tc.input);

    const actualOutput = result.stdout.replace(/\r\n/g, '\n');
    const expectedOutput = tc.expectedOutput.replace(/\r\n/g, '\n');
    const isPass = !result.error && actualOutput.trim() === expectedOutput.trim();

    if (isPass) passed++;

    results.push({
      testCaseIndex: i,
      description: tc.description || `Test ${i + 1}`,
      passed: isPass,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: result.stdout,
      error: result.error,
      compileError: result.compileError,
    });
  }

  return {
    results,
    passed,
    total: testCases.length,
    completeness: (passed / testCases.length) * 100,
  };
};

/**
 * Runs debugging task evaluation
 * Checks each bug fix independently, with regression tests
 * M3 rule: a bug is "fixed" if its test passes AND all regression tests still pass
 * 
 * @param {string} code - submitted C code
 * @param {Array} bugTestCases - array of bug-specific test cases
 * @param {Array} regressionTestCases - regression test cases
 * @returns {Promise<{bugsFixed: number, bugResults: Array, regressionPassed: boolean}>}
 */
export const runDebuggingTestCases = async (code, bugTestCases, regressionTestCases) => {
  const bugResults = [];
  let bugsFixed = 0;

  // First, run regression tests
  let regressionPassed = true;
  const regressionResults = [];

  for (const tc of regressionTestCases) {
    const result = await executeC(code, tc.input);
    const actualOutput = result.stdout.replace(/\r\n/g, '\n');
    const expectedOutput = tc.expectedOutput.replace(/\r\n/g, '\n');
    const isPass = !result.error && actualOutput.trim() === expectedOutput.trim();

    if (!isPass) regressionPassed = false;
    regressionResults.push({ input: tc.input, passed: isPass, actualOutput: result.stdout });
  }

  // Then check each bug's test case
  for (const bugTC of bugTestCases) {
    const result = await executeC(code, bugTC.input);
    const actualOutput = result.stdout.replace(/\r\n/g, '\n').trim();
    const expectedOutput = bugTC.expectedOutput.replace(/\r\n/g, '\n').trim();

    let bugPassed = false;
    if (!result.error) {
      if (bugTC.checkLine !== null && bugTC.checkLine !== undefined) {
        // Only check specific line
        const actualLines = actualOutput.split('\n');
        const expectedLines = expectedOutput.split('\n');
        bugPassed = actualLines[bugTC.checkLine]?.trim() === expectedLines[bugTC.checkLine]?.trim();
      } else {
        bugPassed = actualOutput === expectedOutput;
      }
    }

    // M3 Rule: bug is fixed ONLY IF its test passes AND regression tests pass
    const isCounted = bugPassed && regressionPassed;
    if (isCounted) bugsFixed++;

    bugResults.push({
      bugId: bugTC.bugId,
      description: bugTC.description,
      passed: bugPassed,
      countedAsFixed: isCounted,
      input: bugTC.input,
      expectedOutput: bugTC.expectedOutput,
      actualOutput: result.stdout,
      error: result.error,
    });
  }

  return {
    bugsFixed,
    bugResults,
    regressionPassed,
    regressionResults,
  };
};

export default executeC;
