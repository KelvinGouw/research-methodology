'use client';
import { use, useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Timer from '@/components/Timer';
import AISidebar from '@/components/AISidebar';
import { startSession, submitCode } from '@/lib/api';

const CodeEditor = dynamic(() => import('@/components/CodeEditor'), { ssr: false });

interface TaskConfig {
  taskType: 'coding' | 'debugging';
  hasAI: boolean;
  timeLimit: number;
  starterCode: string;
  title: string;
  caseId: number;
  problem: string;
  pdfUrl: string | null;
}

interface SubmitResult {
  success: boolean;
  metrics: {
    completionTime: number;
    taskCompleteness?: number;
    bugsFixed?: number;
    regressionPassed?: boolean;
    isTimeout: boolean;
    loc?: number;
    complexityClassification?: string;
    complexityTargetMet?: boolean;
    complexityRationale?: string;
  };
  testResults: {
    testCaseIndex?: number;
    description?: string;
    passed: boolean;
    bugId?: number;
  }[];
  testsPassed: number;
  testsTotal: number;
  taskType: string;
}

const TASK_TITLES: Record<number, string> = {
  1: 'Task 1',
  2: 'Task 2',
  3: 'Task 3',
  4: 'Task 4',
};

export default function TaskPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = use(params);
  const taskNumber = parseInt(taskId);
  const router = useRouter();

  const [participantId, setParticipantId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [taskConfig, setTaskConfig] = useState<TaskConfig | null>(null);
  const [code, setCode] = useState('');
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [phase, setPhase] = useState<'loading' | 'running' | 'submitting' | 'done'>('loading');
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState('');
  const [promptCount, setPromptCount] = useState(0);
  const hasSubmitted = useRef(false);

  useEffect(() => {
    const id = sessionStorage.getItem('participantId');
    if (!id) { router.replace('/'); return; }
    setParticipantId(id);
  }, [router]);

  useEffect(() => {
    if (!participantId || phase !== 'loading') return;
    const init = async () => {
      try {
        const data = await startSession(participantId, taskNumber);
        setTaskConfig({
          taskType: data.taskType,
          hasAI: data.hasAI,
          timeLimit: data.timeLimit,
          starterCode: data.starterCode,
          title: data.caseTitle || TASK_TITLES[taskNumber] || `Task ${taskNumber}`,
          caseId: data.caseId,
          problem: data.problem || '',
          pdfUrl: data.pdfUrl || null,
        });
        setCode(data.starterCode);
        setSessionId(data.session.id);
        // Use client-side "now" as the timer start — this fires the moment
        // the task data arrives, so the 15-min countdown is not eaten by
        // network round-trip or DB query time.
        setStartedAt(new Date());
        setPhase('running');
      } catch {
        setError('Failed to load task. Please refresh the page.');
      }
    };
    init();
  }, [participantId, taskNumber, phase]);

  const handleSubmit = useCallback(async (isTimeout = false) => {
    if (hasSubmitted.current || !participantId) return;
    hasSubmitted.current = true;
    setPhase('submitting');
    try {
      const data = await submitCode(participantId, taskNumber, code, isTimeout);
      setResult(data);
      setPhase('done');
    } catch {
      setPhase('done');
      setError('Submission failed. Please contact the researcher.');
    }
  }, [participantId, taskNumber, code]);

  const handleTimeout = useCallback(() => {
    if (!hasSubmitted.current) handleSubmit(true);
  }, [handleSubmit]);

  const nextTask = taskNumber + 1;

  if (phase === 'loading') {
    return (
      <div className="page-center">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', color: 'var(--text-muted)' }}>
          <span className="spinner" style={{ borderTopColor: 'var(--primary)' }} />
          <span>Loading task…</span>
        </div>
      </div>
    );
  }

  if (phase === 'done' && result) {
    return (
      <div className="page-center" style={{ alignItems: 'flex-start' }}>
        <div style={{ width: '100%', maxWidth: '520px', margin: '2rem auto' }}>
          <div style={{ marginBottom: '1.25rem' }}>
            <h1>{result.metrics.isTimeout ? 'Time Limit Reached' : 'Task Submitted'}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.2rem' }}>
              {taskConfig?.title}
            </p>
          </div>

          {/* Metrics */}
          <div className="card" style={{ marginBottom: '0.75rem' }}>
            <h3 style={{ marginBottom: '0.75rem', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>Results</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <tbody>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '0.5rem 0', color: 'var(--text-muted)' }}>
                    {result.taskType === 'debugging' ? 'Time to Fix (M4)' : 'Completion Time (M1)'}
                  </td>
                  <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 600 }}>
                    {result.metrics.completionTime.toFixed(1)} min
                    {result.metrics.isTimeout && <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', color: 'var(--warning)' }}>(timed out)</span>}
                  </td>
                </tr>
                {result.taskType === 'coding' && (
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '0.5rem 0', color: 'var(--text-muted)' }}>Task Completeness (M2)</td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 600 }}>
                      {result.testsPassed}/{result.testsTotal} tests ({result.metrics.taskCompleteness?.toFixed(0)}%)
                    </td>
                  </tr>
                )}
                {result.taskType === 'debugging' && (
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '0.5rem 0', color: 'var(--text-muted)' }}>Bugs Fixed (M3)</td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 600 }}>
                      {result.metrics.bugsFixed ?? 0} / {result.testsTotal}
                      {!result.metrics.regressionPassed && (
                        <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', color: 'var(--error)' }}>(regression fail)</span>
                      )}
                    </td>
                  </tr>
                )}
                {/* LOC */}
                {result.metrics.loc !== undefined && result.metrics.loc !== null && (
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '0.5rem 0', color: 'var(--text-muted)' }}>Lines of Code (LOC)</td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 600 }}>
                      {result.metrics.loc}
                    </td>
                  </tr>
                )}
                {/* Complexity (coding only) */}
                {result.taskType === 'coding' && result.metrics.complexityClassification && (
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '0.5rem 0', color: 'var(--text-muted)' }}>Complexity</td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 600 }}>
                      <span style={{ marginRight: '0.4rem' }}>{result.metrics.complexityClassification}</span>
                      {result.metrics.complexityTargetMet !== undefined && (
                        <span style={{
                          fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: '999px',
                          background: result.metrics.complexityTargetMet ? '#dcfce7' : '#fee2e2',
                          color: result.metrics.complexityTargetMet ? '#166534' : '#991b1b',
                        }}>
                          {result.metrics.complexityTargetMet ? '✓ Target met' : '✗ Target not met'}
                        </span>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Test results */}
          <div className="card" style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ marginBottom: '0.625rem', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
              Test Cases
            </h3>

            {/* Coding task — flat array */}
            {Array.isArray(result.testResults) && result.testResults.map((tc, i) => (
              <div key={i} className="test-result-item">
                <span className={`badge ${tc.passed ? 'pass' : 'fail'}`}>
                  {tc.passed ? '✓' : '✗'}
                </span>
                <span style={{ color: 'var(--text-muted)', flex: 1 }}>
                  {tc.description || `Test ${i + 1}`}
                </span>
                <span style={{ fontSize: '0.75rem', color: tc.passed ? 'var(--success)' : 'var(--error)', fontWeight: 500 }}>
                  {tc.passed ? 'Pass' : 'Fail'}
                </span>
              </div>
            ))}

            {/* Debugging task — { bugResults, regressionResults } */}
            {!Array.isArray(result.testResults) && result.testResults && (() => {
              const { bugResults = [], regressionResults = [] } = result.testResults as {
                bugResults: { bugId: number; description: string; passed: boolean }[];
                regressionResults: { passed: boolean }[];
              };
              return (
                <>
                  <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    Bug Tests
                  </p>
                  {bugResults.map((tc, i) => (
                    <div key={`bug-${i}`} className="test-result-item">
                      <span className={`badge ${tc.passed ? 'pass' : 'fail'}`}>
                        {tc.passed ? '✓' : '✗'}
                      </span>
                      <span style={{ color: 'var(--text-muted)', flex: 1 }}>
                        {tc.description || `Bug ${tc.bugId ?? i + 1}`}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: tc.passed ? 'var(--success)' : 'var(--error)', fontWeight: 500 }}>
                        {tc.passed ? 'Fixed' : 'Not fixed'}
                      </span>
                    </div>
                  ))}

                  {regressionResults.length > 0 && (
                    <>
                      <p style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', margin: '0.75rem 0 0.4rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        Regression Tests
                      </p>
                      {regressionResults.map((tc, i) => (
                        <div key={`reg-${i}`} className="test-result-item">
                          <span className={`badge ${tc.passed ? 'pass' : 'fail'}`}>
                            {tc.passed ? '✓' : '✗'}
                          </span>
                          <span style={{ color: 'var(--text-muted)', flex: 1 }}>
                            Regression Test {i + 1}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: tc.passed ? 'var(--success)' : 'var(--error)', fontWeight: 500 }}>
                            {tc.passed ? 'Pass' : 'Fail'}
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </>
              );
            })()}
          </div>

          {nextTask <= 4 ? (
            <button
              className="btn btn-primary"
              id={`go-task${nextTask}-btn`}
              onClick={() => router.push(`/task/${nextTask}`)}
            >
              Continue to Task {nextTask}
            </button>
          ) : (
            <button
              className="btn btn-success"
              id="finish-btn"
              onClick={() => router.push('/complete')}
            >
              Finish Experiment
            </button>
          )}
        </div>
      </div>
    );
  }

  const hasAI = taskConfig?.hasAI ?? false;

  return (
    <div className={`task-layout ${hasAI ? 'with-ai' : ''}`}>
      {/* Top bar */}
      <div className="topbar">
        <span className="topbar-title">{taskConfig?.title}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          {taskConfig && (
            <Timer
              limitMinutes={taskConfig.timeLimit}
              onTimeout={handleTimeout}
              startedAt={startedAt}
            />
          )}
          <button
            className="btn btn-success"
            id={`submit-btn-${taskNumber}`}
            onClick={() => handleSubmit(false)}
            disabled={phase === 'submitting'}
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}
          >
            {phase === 'submitting' ? (
              <><span className="spinner" style={{ borderTopColor: 'white' }} /> Submitting…</>
            ) : (
              'Submit'
            )}
          </button>
        </div>
      </div>

      {/* Main */}
      <div className="task-main">
        {/* Problem panel */}
        <div className="task-panel">
          <div className="panel-header">Problem Description</div>

          {/* Notices area (AI badge + debugging notice) — always padded */}
          {(hasAI || taskConfig?.taskType === 'debugging') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.625rem 0.75rem', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
              {hasAI && (
                <div style={{
                  padding: '0.4rem 0.65rem',
                  background: '#dbeafe', borderRadius: '6px',
                  fontSize: '0.78rem', color: '#1d4ed8', fontWeight: 500,
                }}>
                  🤖 AI Assistant is available — use the panel on the right
                </div>
              )}
              {taskConfig?.taskType === 'debugging' && (
                <div style={{
                  padding: '0.5rem 0.65rem',
                  border: '1px solid var(--border)',
                  borderLeft: '3px solid var(--warning)',
                  background: 'var(--surface)',
                  fontSize: '0.78rem',
                }}>
                  <p style={{ fontWeight: 600, marginBottom: '0.2rem' }}>Debugging Task</p>
                  <p style={{ color: 'var(--text-muted)', lineHeight: '1.5' }}>
                    The starter code contains 3 bugs. Fix them without rewriting the program entirely.
                    A bug counts as fixed only when its test passes AND regression tests still pass.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Problem content */}
          {taskConfig?.pdfUrl ? (
            <iframe
              src={taskConfig.pdfUrl}
              style={{ flex: 1, width: '100%', border: 'none', minHeight: 0 }}
              title={`Soal ${taskConfig.title}`}
            />
          ) : (
            <div className="panel-content" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', overflowY: 'auto' }}>
              {taskConfig?.problem ? (
                <div style={{ fontSize: '0.82rem', whiteSpace: 'pre-wrap', lineHeight: '1.7', color: 'var(--text)', fontFamily: 'inherit' }}>
                  {taskConfig.problem}
                </div>
              ) : (
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Loading problem statement…
                </p>
              )}
            </div>
          )}
        </div>

        {/* Editor panel */}
        <div className="task-panel" style={{ borderRight: 'none' }}>
          <div className="panel-header">Code Editor — C</div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <CodeEditor
              value={code}
              onChange={setCode}
              readOnly={phase === 'submitting'}
            />
          </div>
        </div>
      </div>

      {/* AI Sidebar */}
      {hasAI && sessionId && participantId && (
        <AISidebar
          sessionId={sessionId}
          participantId={participantId}
          taskNumber={taskNumber}
          promptCount={promptCount}
          onPromptSent={() => setPromptCount(c => c + 1)}
        />
      )}

      {error && (
        <div style={{
          position: 'fixed', bottom: '1rem', left: '50%', transform: 'translateX(-50%)',
          background: '#fff', border: '1px solid var(--error)',
          color: 'var(--error)', padding: '0.625rem 1rem', borderRadius: '4px',
          fontSize: '0.85rem', zIndex: 100,
        }}>
          {error}
        </div>
      )}
    </div>
  );
}
