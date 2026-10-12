'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSessionInfo } from '@/lib/api';

interface TaskScheduleEntry {
  slot: number;
  caseId: number;
  type: string;
  hasAI: boolean;
  title: string;
  timeLimit: number;
}

export default function InfoPage() {
  const router = useRouter();
  const [schedule, setSchedule] = useState<TaskScheduleEntry[]>([]);
  const [variant, setVariant] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = sessionStorage.getItem('participantId');
    if (!id) { router.replace('/'); return; }

    getSessionInfo(id)
      .then(data => {
        setVariant(data.variant);
        setSchedule(data.schedule || []);
      })
      .catch(() => {
        // Fallback: show static schedule
        setSchedule([]);
      })
      .finally(() => setLoading(false));
  }, [router]);

  // Map case type to display badge
  const typeBadge = (type: string, hasAI: boolean) => {
    if (type === 'coding') return hasAI ? 'Coding · AI' : 'Coding · No AI';
    return hasAI ? 'Debugging · AI' : 'Debugging · No AI';
  };

  const stepClass: Record<number, string> = {
    1: 'step-1', 2: 'step-2', 3: 'step-3', 4: 'step-4',
  };

  const taskMetric = (entry: TaskScheduleEntry) => {
    if (entry.type === 'coding') {
      return entry.hasAI
        ? 'Recorded: completeness, LOC, complexity, AI prompts (M5)'
        : 'Recorded: completeness, LOC, complexity';
    }
    return entry.hasAI
      ? 'Recorded: bugs fixed, regression, LOC, AI prompts (M5)'
      : 'Recorded: bugs fixed, regression, LOC';
  };

  const taskDesc = (entry: TaskScheduleEntry) => {
    const caseNames: Record<number, string> = {
      1: 'Sort integers in ascending order (non-decreasing). Target: O(N log N).',
      2: 'Sort integers in descending order (non-increasing). Target: O(N log N).',
      3: 'Fix bugs in a binary search program that finds the FIRST occurrence of a target.',
      4: 'Fix bugs in a binary search program that finds the LAST occurrence of a target.',
    };
    const ai = entry.hasAI ? ' An AI assistant is available.' : ' No AI assistant.';
    return (caseNames[entry.caseId] || '') + ai;
  };

  return (
    <div className="page-center" style={{ alignItems: 'flex-start' }}>
      <div style={{ width: '100%', maxWidth: '620px', margin: '2rem auto' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <h1>Experiment Overview</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem', fontSize: '0.875rem' }}>
            You will complete 4 tasks in order. Each task has a 15-minute time limit.
          </p>
        </div>

        {/* Variant badge */}
        {variant && !loading && (
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            marginBottom: '1rem', padding: '0.4rem 0.875rem',
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: '999px', fontSize: '0.8rem',
          }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: variant === 'A' ? '#2563eb' : '#7c3aed', display: 'inline-block' }} />
            <span style={{ color: 'var(--text-muted)' }}>Assignment group:</span>
            <strong>Variant {variant}</strong>
          </div>
        )}

        {/* Task schedule */}
        <div className="card" style={{ marginBottom: '1rem' }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', color: 'var(--text-muted)', padding: '1rem 0' }}>
              <span className="spinner" style={{ borderTopColor: 'var(--primary)' }} />
              <span>Loading your task schedule…</span>
            </div>
          ) : schedule.length > 0 ? (
            schedule.map(entry => (
              <div key={entry.slot} className={`task-step ${stepClass[entry.slot]}`}>
                <div className="step-number">{entry.slot}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                    <h3>Task {entry.slot} — Case {entry.caseId}</h3>
                    <span style={{
                      fontSize: '0.7rem', padding: '0.15rem 0.5rem',
                      borderRadius: '999px',
                      background: entry.hasAI ? '#dbeafe' : '#f3f4f6',
                      color: entry.hasAI ? '#1d4ed8' : '#6b7280',
                      fontWeight: 600,
                    }}>
                      {typeBadge(entry.type, entry.hasAI)}
                    </span>
                    <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      {entry.timeLimit} min
                    </span>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                    {taskDesc(entry)}
                  </p>
                  <p style={{ fontSize: '0.73rem', color: '#2563eb' }}>
                    {taskMetric(entry)}
                  </p>
                </div>
              </div>
            ))
          ) : (
            // Fallback static view
            [
              { num: 1, cls: 'step-1', title: 'Task 1 — Coding', type: 'Coding · 15 min', desc: 'Write a C sorting program from scratch.', metric: 'Recorded: completeness, LOC, complexity' },
              { num: 2, cls: 'step-2', title: 'Task 2 — Coding', type: 'Coding · 15 min', desc: 'Write another C sorting program. Condition may include AI.', metric: 'Recorded: completeness, LOC, complexity, AI prompts' },
              { num: 3, cls: 'step-3', title: 'Task 3 — Debugging', type: 'Debugging · 15 min', desc: 'Fix bugs in a binary search C program.', metric: 'Recorded: bugs fixed, regression, LOC' },
              { num: 4, cls: 'step-4', title: 'Task 4 — Debugging', type: 'Debugging · 15 min', desc: 'Fix bugs in another binary search C program. Condition may include AI.', metric: 'Recorded: bugs fixed, regression, LOC, AI prompts' },
            ].map(task => (
              <div key={task.num} className={`task-step ${task.cls}`}>
                <div className="step-number">{task.num}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginBottom: '0.25rem' }}>
                    <h3>{task.title}</h3>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{task.type}</span>
                  </div>
                  <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>{task.desc}</p>
                  <p style={{ fontSize: '0.75rem', color: '#2563eb' }}>{task.metric}</p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Rules */}
        <div className="card" style={{ marginBottom: '1rem', fontSize: '0.825rem' }}>
          <h3 style={{ marginBottom: '0.625rem' }}>Rules</h3>
          <ul style={{ paddingLeft: '1.25rem', color: 'var(--text-muted)', lineHeight: '1.9' }}>
            <li>The timer starts when you open a task. It cannot be paused.</li>
            <li>If time runs out, your current code is submitted automatically.</li>
            <li>All code must be written in C.</li>
            <li>For coding tasks: your solution must meet the O(N log N) worst-case complexity target.</li>
            <li>For debugging tasks: a bug is only counted as fixed if your change does not break other parts of the program (regression check).</li>
            <li>Complete all tasks in order: Task 1 → 2 → 3 → 4.</li>
            <li>In AI tasks: you may use the AI assistant as much or as little as you like.</li>
          </ul>
        </div>

        <button
          id="go-task1-btn"
          className="btn btn-primary"
          onClick={() => router.push('/task/1')}
          disabled={loading}
        >
          {loading ? 'Loading…' : 'Start Task 1'}
        </button>
      </div>
    </div>
  );
}
