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
 * Compile C code once, returning the path to the executable.
 * Caller is responsible for deleting srcFile and exeFile after use.
 */
const compileC = async (code) => {
  await ensureTempDir();
  const id = uuidv4();
  const srcFile = join(TEMP_DIR, `${id}.c`);
  const exeFile = join(TEMP_DIR, `${id}`);

  await writeFile(srcFile, code, 'utf8');

  const compileResult = await new Promise((resolve) => {
    exec(
      `gcc -o ${exeFile} ${srcFile} -lm`,
      { timeout: 10000 },
      (error, stdout, stderr) => resolve({ error, stdout, stderr })
    );
  });

  if (compileResult.error) {
    // Clean up source immediately on compile error
    try { await unlink(srcFile); } catch {}
    return { srcFile: null, exeFile: null, compileError: compileResult.stderr || 'Compilation failed' };
  }

  return { srcFile, exeFile, compileError: null };
};

/**
 * Run a single test case against an already-compiled executable.
 */
const runTestCase = (exeFile, input, timeoutMs = 5000) => {
  return new Promise((resolve) => {
    const proc = exec(
      exeFile,
      { timeout: timeoutMs },
      (error, stdout, stderr) => {
        if (error?.killed) {
          return resolve({ stdout: stdout || '', stderr: 'Time limit exceeded', exitCode: 1, error: 'TIME_LIMIT_EXCEEDED' });
        }
        resolve({ stdout: stdout || '', stderr: stderr || '', exitCode: error ? error.code || 1 : 0, error: null });
      }
    );
    if (input && proc.stdin) {
      proc.stdin.write(input);
      proc.stdin.end();
    }
  });
};

/**
 * Cleanup compiled files
 */
const cleanupFiles = async (srcFile, exeFile) => {
  for (const f of [srcFile, exeFile, `${exeFile}.exe`]) {
    if (f) try { await unlink(f); } catch {}
  }
};

/**
 * Runs all test cases for a coding task.
 * Compiles once, then runs all test cases in parallel.
 */
export const runCodingTestCases = async (code, testCases) => {
  const { srcFile, exeFile, compileError } = await compileC(code);

  // If compile failed, all tests fail
  if (compileError) {
    return {
      results: testCases.map((tc, i) => ({
        testCaseIndex: i,
        description: tc.description || `Test ${i + 1}`,
        passed: false,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: '',
        error: 'COMPILE_ERROR',
        compileError,
      })),
      passed: 0,
      total: testCases.length,
      completeness: 0,
    };
  }

  // Run all test cases in parallel
  const execResults = await Promise.all(
    testCases.map(tc => runTestCase(exeFile, tc.input))
  );

  await cleanupFiles(srcFile, exeFile);

  let passed = 0;
  const results = testCases.map((tc, i) => {
    const result = execResults[i];
    const actualOutput = result.stdout.replace(/\r\n/g, '\n');
    const expectedOutput = tc.expectedOutput.replace(/\r\n/g, '\n');
    const isPass = !result.error && actualOutput.trim() === expectedOutput.trim();
    if (isPass) passed++;
    return {
      testCaseIndex: i,
      description: tc.description || `Test ${i + 1}`,
      passed: isPass,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: result.stdout,
      error: result.error,
    };
  });

  return { results, passed, total: testCases.length, completeness: (passed / testCases.length) * 100 };
};

/**
 * Runs debugging task evaluation.
 * Compiles once, runs regression + bug tests in parallel.
 */
export const runDebuggingTestCases = async (code, bugTestCases, regressionTestCases) => {
  const { srcFile, exeFile, compileError } = await compileC(code);

  if (compileError) {
    return {
      bugsFixed: 0,
      bugResults: bugTestCases.map(tc => ({
        bugId: tc.bugId,
        description: tc.description,
        passed: false,
        countedAsFixed: false,
        error: 'COMPILE_ERROR',
        compileError,
      })),
      regressionPassed: false,
      regressionResults: regressionTestCases.map(() => ({ passed: false })),
    };
  }

  // Run regression tests and bug tests in parallel
  const [regressionExecs, bugExecs] = await Promise.all([
    Promise.all(regressionTestCases.map(tc => runTestCase(exeFile, tc.input))),
    Promise.all(bugTestCases.map(tc => runTestCase(exeFile, tc.input))),
  ]);

  await cleanupFiles(srcFile, exeFile);

  // Evaluate regression results
  let regressionPassed = true;
  const regressionResults = regressionTestCases.map((tc, i) => {
    const result = regressionExecs[i];
    const actualOutput = result.stdout.replace(/\r\n/g, '\n');
    const expectedOutput = tc.expectedOutput.replace(/\r\n/g, '\n');
    const isPass = !result.error && actualOutput.trim() === expectedOutput.trim();
    if (!isPass) regressionPassed = false;
    return { input: tc.input, passed: isPass, actualOutput: result.stdout };
  });

  // Evaluate bug results
  let bugsFixed = 0;
  const bugResults = bugTestCases.map((bugTC, i) => {
    const result = bugExecs[i];
    const actualOutput = result.stdout.replace(/\r\n/g, '\n').trim();
    const expectedOutput = bugTC.expectedOutput.replace(/\r\n/g, '\n').trim();

    let bugPassed = false;
    if (!result.error) {
      if (bugTC.checkLine !== null && bugTC.checkLine !== undefined) {
        const actualLines = actualOutput.split('\n');
        const expectedLines = expectedOutput.split('\n');
        bugPassed = actualLines[bugTC.checkLine]?.trim() === expectedLines[bugTC.checkLine]?.trim();
      } else {
        bugPassed = actualOutput === expectedOutput;
      }
    }

    const isCounted = bugPassed && regressionPassed;
    if (isCounted) bugsFixed++;

    return {
      bugId: bugTC.bugId,
      description: bugTC.description,
      passed: bugPassed,
      countedAsFixed: isCounted,
      input: bugTC.input,
      expectedOutput: bugTC.expectedOutput,
      actualOutput: result.stdout,
      error: result.error,
    };
  });

  return { bugsFixed, bugResults, regressionPassed, regressionResults };
};

export default runTestCase;
