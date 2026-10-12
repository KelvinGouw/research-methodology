'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getParticipantSessions } from '@/lib/api';

interface Session {
  task_number: number;
  task_type: string;
  has_ai: boolean;
  completion_time_minutes: string;
  is_timed_out: boolean;
  task_completeness: string;
  bugs_fixed: number;
  tests_passed: number;
  tests_total: number;
}

export default function CompletePage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [name, setName] = useState('');

  useEffect(() => {
    const participantId = sessionStorage.getItem('participantId');
    const participantName = sessionStorage.getItem('participantName');
    if (!participantId) { router.replace('/'); return; }
    setName(participantName || 'Participant');
    getParticipantSessions(participantId)
      .then(data => setSessions(data.sessions || []))
      .catch(console.error);
  }, [router]);

  const taskLabels: Record<number, string> = {
    1: 'Task 1 — Coding, No AI',
    2: 'Task 2 — Coding, With AI',
    3: 'Task 3 — Debugging, No AI',
    4: 'Task 4 — Debugging, With AI',
  };

  return (
    <div className="page-center" style={{ alignItems: 'flex-start' }}>
      <div style={{ width: '100%', maxWidth: '500px', margin: '2rem auto' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <h1>Experiment Complete</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem', fontSize: '0.875rem' }}>
            Thank you, <strong>{name}</strong>, for participating in this research.
          </p>
        </div>

        {sessions.length > 0 && (
          <div className="card" style={{ marginBottom: '1rem' }}>
            <h3 style={{
              fontSize: '0.75rem',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: 'var(--text-muted)',
              marginBottom: '0.75rem',
            }}>
              Session Summary
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ textAlign: 'left', padding: '0.375rem 0', color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.78rem' }}>Task</th>
                  <th style={{ textAlign: 'right', padding: '0.375rem 0', color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.78rem' }}>Time</th>
                  <th style={{ textAlign: 'right', padding: '0.375rem 0', color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.78rem' }}>Result</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map(s => (
                  <tr key={s.task_number} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '0.5rem 0', fontSize: '0.82rem' }}>
                      {taskLabels[s.task_number]}
                      {s.is_timed_out && (
                        <span style={{ marginLeft: '0.5rem', fontSize: '0.7rem', color: 'var(--warning)' }}>timed out</span>
                      )}
                    </td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}>
                      {parseFloat(s.completion_time_minutes || '0').toFixed(1)} min
                    </td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right', fontSize: '0.8rem' }}>
                      {s.task_type === 'coding'
                        ? `${s.tests_passed}/${s.tests_total} tests`
                        : `${s.bugs_fixed}/3 bugs`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="card" style={{ fontSize: '0.825rem', color: 'var(--text-muted)', lineHeight: '1.7', borderLeft: '3px solid var(--border)' }}>
          <p>Your responses have been recorded. The researcher will use this data for statistical analysis. You may close this browser window.</p>
          <p style={{ marginTop: '0.5rem' }}>If you have any questions about this study, please contact the researcher directly.</p>
        </div>
      </div>
    </div>
  );
}
