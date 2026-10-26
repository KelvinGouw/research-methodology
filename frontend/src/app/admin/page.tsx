'use client';
import { useEffect, useState } from 'react';
import { getAdminResults, getAdminSummary, getAdminParticipants, getAdminParticipantDetail } from '@/lib/api';

interface FlatRow {
  participant_id: string;
  participant_name: string;
  variant: string;
  task_number: number;
  case_id: number;
  task_type: string;
  has_ai: number;
  submitted: number;
  is_timed_out: number;
  completion_time_minutes: number | null;
  tests_passed: number | null;
  tests_total: number | null;
  task_completeness_percent: number | null;
  bugs_fixed: number | null;
  regression_passed: number | null;
  loc: number | null;
  complexity_classification: string | null;
  complexity_target_met: number | null;
  ai_prompt_count: number | null;
}

interface SummaryRow {
  case_id: number;
  task_type: string;
  has_ai: boolean;
  n: number;
  mean_completion_time: number | null;
  sd_completion_time: number | null;
  mean_completeness: number | null;
  mean_bugs_fixed: number | null;
  mean_loc: number | null;
  complexity_met_count: number;
  mean_ai_prompts: number;
}

interface ParticipantRow {
  id: string;
  name: string;
  variant: string;
  created_at: string;
  tasks_submitted: number;
  submitted_tasks: number[];
}

interface SessionDetail {
  id: string;
  task_number: number;
  case_id: number;
  task_type: string;
  has_ai: boolean;
  started_at: string;
  submitted_at: string | null;
  completion_time_minutes: number | null;
  is_timed_out: boolean;
  submitted_code: string | null;
  tests_passed: number | null;
  tests_total: number | null;
  task_completeness: number | null;
  bugs_fixed: number | null;
  regression_passed: boolean | null;
  loc: number | null;
  complexity_classification: string | null;
  complexity_target_met: boolean | null;
  ai_prompt_count: number;
}

interface ParticipantDetail {
  participant: ParticipantRow;
  sessions: SessionDetail[];
}

type Tab = 'overview' | 'participants' | 'flat' | 'summary';

const CASE_NAMES: Record<number, string> = {
  1: 'Case 1 – Ascending Sort',
  2: 'Case 2 – Descending Sort',
  3: 'Case 3 – First Occurrence',
  4: 'Case 4 – Last Occurrence',
};

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [flatData, setFlatData] = useState<FlatRow[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [meta, setMeta] = useState<{ totalParticipants: number; totalRecords: number; variantCounts: { A: number; B: number } } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Code viewer state
  const [selectedParticipant, setSelectedParticipant] = useState<ParticipantDetail | null>(null);
  const [codeViewerOpen, setCodeViewerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeCodeTab, setActiveCodeTab] = useState(1);

  const [adminKey, setAdminKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [needsKey, setNeedsKey] = useState(false);

  const loadData = async (key?: string) => {
    setLoading(true);
    setError('');
    try {
      const [res, sumRes, parRes] = await Promise.all([
        getAdminResults(key),
        getAdminSummary(key),
        getAdminParticipants(key),
      ]);
      setFlatData(res.flatTable || []);
      setMeta({ totalParticipants: res.totalParticipants, totalRecords: res.totalRecords, variantCounts: res.variantCounts });
      setSummary(sumRes.summary || []);
      setParticipants(parRes.participants || []);
      setNeedsKey(false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load admin data';
      if (msg.includes('401') || msg.includes('Unauthorized')) {
        setNeedsKey(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const stored = sessionStorage.getItem('adminKey') || '';
    setAdminKey(stored);
    loadData(stored || undefined);
  }, []);

  const openCodeViewer = async (participantId: string) => {
    setDetailLoading(true);
    setCodeViewerOpen(true);
    setActiveCodeTab(1);
    try {
      const data = await getAdminParticipantDetail(participantId, adminKey || undefined);
      setSelectedParticipant(data);
    } catch {
      setSelectedParticipant(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeCodeViewer = () => {
    setCodeViewerOpen(false);
    setSelectedParticipant(null);
  };

  const exportCSV = () => {
    if (!flatData.length) return;
    const headers = Object.keys(flatData[0]);
    const csv = [
      headers.join(','),
      ...flatData.map(row =>
        headers.map(h => {
          const v = (row as unknown as Record<string, unknown>)[h];
          if (v === null || v === undefined) return '';
          const s = String(v);
          return s.includes(',') ? `"${s}"` : s;
        }).join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `research_data_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: '📊 Overview' },
    { key: 'summary', label: '📈 Aggregate Stats' },
    { key: 'participants', label: '👥 Participants' },
    { key: 'flat', label: '🗃️ Raw Data' },
  ];

  if (loading) {
    return (
      <div style={styles.page}>
        <div style={styles.loadingBox}>
          <span style={styles.spinner} />
          <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>Loading research data…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.page}>
        <div style={{ ...styles.card, borderLeft: '4px solid #ef4444', maxWidth: 480 }}>
          <p style={{ color: '#ef4444', fontWeight: 600 }}>Error</p>
          <p style={{ color: '#94a3b8', fontSize: '0.85rem', marginTop: '0.25rem' }}>{error}</p>
          <button onClick={() => loadData(adminKey || undefined)} style={{ ...styles.exportBtn, marginTop: '1rem' }}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (needsKey) {
    return (
      <div style={{ ...styles.page, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ ...styles.card, maxWidth: 380, width: '100%' }}>
          <h1 style={{ ...styles.title, fontSize: '1.2rem', marginBottom: '0.25rem' }}>🔒 Admin Access</h1>
          <p style={{ color: '#64748b', fontSize: '0.82rem', marginBottom: '1.25rem' }}>
            Enter your admin secret key to access the research dashboard.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sessionStorage.setItem('adminKey', keyInput);
              setAdminKey(keyInput);
              loadData(keyInput);
            }}
          >
            <input
              id="admin-key-input"
              type="password"
              placeholder="Admin secret key"
              value={keyInput}
              onChange={e => setKeyInput(e.target.value)}
              autoFocus
              style={{
                width: '100%', padding: '0.6rem 0.75rem', marginBottom: '0.75rem',
                background: '#0f172a', border: '1px solid #334155', borderRadius: 6,
                color: '#e2e8f0', fontSize: '0.875rem', outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            <button
              id="admin-login-btn"
              type="submit"
              disabled={!keyInput}
              style={{ ...styles.exportBtn, width: '100%', opacity: keyInput ? 1 : 0.5 }}
            >
              Access Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <>
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>Research Admin Dashboard</h1>
          <p style={styles.subtitle}>AI-Assisted Programming Experiment — Researcher View</p>
        </div>
        <button onClick={exportCSV} style={styles.exportBtn} id="export-csv-btn">
          ⬇ Export CSV
        </button>
      </div>

      {/* Tab nav */}
      <div style={styles.tabBar}>
        {tabs.map(t => (
          <button
            key={t.key}
            id={`tab-${t.key}`}
            style={{ ...styles.tabBtn, ...(tab === t.key ? styles.tabActive : {}) }}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Overview ── */}
      {tab === 'overview' && (
        <div>
          {/* Stat cards */}
          <div style={styles.statGrid}>
            <StatCard label="Total Participants" value={meta?.totalParticipants ?? 0} color="#6366f1" />
            <StatCard label="Variant A" value={meta?.variantCounts.A ?? 0} color="#2563eb" />
            <StatCard label="Variant B" value={meta?.variantCounts.B ?? 0} color="#7c3aed" />
            <StatCard label="Task Records" value={meta?.totalRecords ?? 0} color="#0891b2" />
          </div>

          {/* Variant explanation */}
          <div style={{ ...styles.card, marginBottom: '1.25rem' }}>
            <h2 style={styles.cardTitle}>Gacha Assignment — Variants</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '0.75rem' }}>
              <div style={{ padding: '0.75rem', background: '#1e293b', borderRadius: 8, borderLeft: '3px solid #2563eb' }}>
                <p style={{ fontWeight: 700, color: '#93c5fd', marginBottom: '0.5rem' }}>Variant A</p>
                <p style={styles.variantRow}>Task 1: Case 1 (Ascending Sort, <em>No AI</em>)</p>
                <p style={styles.variantRow}>Task 2: Case 2 (Descending Sort, <em>AI</em>)</p>
                <p style={styles.variantRow}>Task 3: Case 3 (First Occurrence, <em>No AI</em>)</p>
                <p style={styles.variantRow}>Task 4: Case 4 (Last Occurrence, <em>AI</em>)</p>
              </div>
              <div style={{ padding: '0.75rem', background: '#1e293b', borderRadius: 8, borderLeft: '3px solid #7c3aed' }}>
                <p style={{ fontWeight: 700, color: '#c4b5fd', marginBottom: '0.5rem' }}>Variant B</p>
                <p style={styles.variantRow}>Task 1: Case 2 (Descending Sort, <em>No AI</em>)</p>
                <p style={styles.variantRow}>Task 2: Case 1 (Ascending Sort, <em>AI</em>)</p>
                <p style={styles.variantRow}>Task 3: Case 4 (Last Occurrence, <em>No AI</em>)</p>
                <p style={styles.variantRow}>Task 4: Case 3 (First Occurrence, <em>AI</em>)</p>
              </div>
            </div>
            <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.75rem' }}>
              Balanced allocation ensures each case appears under both conditions. Participants are randomly assigned at registration.
            </p>
          </div>

          {/* Metrics reference */}
          <div style={styles.card}>
            <h2 style={styles.cardTitle}>Metrics Collected (Paper §3.3)</h2>
            <table style={styles.table}>
              <thead>
                <tr>
                  {['Metric', 'Applies to', 'Definition'].map(h => (
                    <th key={h} style={styles.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ['Functional correctness', 'Cases 1–4', 'Test cases passed / total'],
                  ['LOC', 'Cases 1–4', 'Non-blank, non-comment-only source lines'],
                  ['Complexity classification', 'Cases 1–2', 'Worst-case asymptotic class (O(N log N), O(N²), …)'],
                  ['Complexity-target attainment', 'Cases 1–2', 'Whether O(N log N) target is met'],
                  ['Debugging success', 'Cases 3–4', 'Bugs fixed (max 3) + regression pass'],
                  ['Task completion time', 'Cases 1–4', 'Elapsed time start → submit (minutes)'],
                  ['AI prompt count (M5)', 'AI tasks only', 'Number of messages sent to the AI sidebar'],
                ].map(([m, a, d]) => (
                  <tr key={m} style={styles.tr}>
                    <td style={{ ...styles.td, fontWeight: 600, color: '#e2e8f0' }}>{m}</td>
                    <td style={styles.td}>{a}</td>
                    <td style={styles.td}>{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Aggregate Summary ── */}
      {tab === 'summary' && (
        <div style={styles.card}>
          <h2 style={styles.cardTitle}>Aggregate Statistics by Case × Condition</h2>
          <p style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '1rem' }}>
            Only submitted tasks are included. Grouped by case ID and AI condition.
          </p>
          {summary.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No submitted data yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    {['Case', 'Type', 'Condition', 'N', 'Mean Time (min)', 'SD Time', 'Mean Completeness %', 'Mean Bugs Fixed', 'Mean LOC', 'Complexity Met', 'Mean AI Prompts'].map(h => (
                      <th key={h} style={styles.th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summary.map((row, i) => (
                    <tr key={i} style={styles.tr}>
                      <td style={styles.td}>{CASE_NAMES[row.case_id] ?? `Case ${row.case_id}`}</td>
                      <td style={styles.td}>{row.task_type}</td>
                      <td style={styles.td}>
                        <span style={{
                          padding: '0.15rem 0.5rem', borderRadius: 999, fontSize: '0.72rem',
                          background: row.has_ai ? '#1e3a5f' : '#1e293b',
                          color: row.has_ai ? '#93c5fd' : '#94a3b8',
                          fontWeight: 600,
                        }}>
                          {row.has_ai ? 'AI' : 'No AI'}
                        </span>
                      </td>
                      <td style={{ ...styles.td, textAlign: 'center' }}>{row.n}</td>
                      <td style={styles.td}>{row.mean_completion_time ?? '—'}</td>
                      <td style={styles.td}>{row.sd_completion_time ?? '—'}</td>
                      <td style={styles.td}>{row.mean_completeness ?? '—'}</td>
                      <td style={styles.td}>{row.mean_bugs_fixed ?? '—'}</td>
                      <td style={styles.td}>{row.mean_loc ?? '—'}</td>
                      <td style={styles.td}>{row.task_type === 'coding' ? String(row.complexity_met_count) : '—'}</td>
                      <td style={styles.td}>{row.has_ai ? row.mean_ai_prompts : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Participants ── */}
      {tab === 'participants' && (
        <div style={styles.card}>
          <h2 style={styles.cardTitle}>All Participants ({participants.length})</h2>
          {participants.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No participants yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    {['Name', 'Variant', 'Tasks Submitted', 'Registered At', 'Code'].map(h => (
                      <th key={h} style={styles.th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {participants.map(p => (
                    <tr key={p.id} style={styles.tr}>
                      <td style={{ ...styles.td, fontWeight: 600, color: '#e2e8f0' }}>{p.name}</td>
                      <td style={styles.td}>
                        <span style={{
                          padding: '0.15rem 0.5rem', borderRadius: 999, fontSize: '0.72rem',
                          background: p.variant === 'A' ? '#1e3a5f' : '#2d1b69',
                          color: p.variant === 'A' ? '#93c5fd' : '#c4b5fd',
                          fontWeight: 700,
                        }}>
                          {p.variant}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {[1, 2, 3, 4].map(n => (
                            <span key={n} style={{
                              width: 22, height: 22, borderRadius: 4, fontSize: '0.7rem',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              background: (p.submitted_tasks || []).includes(n) ? '#166534' : '#1e293b',
                              color: (p.submitted_tasks || []).includes(n) ? '#4ade80' : '#475569',
                              fontWeight: 700,
                            }}>
                              {n}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ ...styles.td, fontFamily: 'monospace', fontSize: '0.78rem' }}>
                        {new Date(p.created_at).toLocaleString()}
                      </td>
                      <td style={styles.td}>
                        <button
                          id={`view-code-${p.id}`}
                          onClick={() => openCodeViewer(p.id)}
                          style={{
                            padding: '0.25rem 0.625rem',
                            background: '#1e3a5f',
                            color: '#93c5fd',
                            border: '1px solid #2563eb',
                            borderRadius: 5,
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          📄 View Code
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Raw Flat Table ── */}
      {tab === 'flat' && (
        <div style={styles.card}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <h2 style={{ ...styles.cardTitle, marginBottom: 0 }}>Flat Table — SPSS/Excel Ready ({flatData.length} rows)</h2>
            <button onClick={exportCSV} style={styles.exportBtn} id="export-csv-flat-btn">⬇ CSV</button>
          </div>
          {flatData.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No data yet.</p>
          ) : (
            <div style={{ overflowX: 'auto', fontSize: '0.75rem' }}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    {Object.keys(flatData[0]).map(k => (
                      <th key={k} style={{ ...styles.th, whiteSpace: 'nowrap' }}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {flatData.map((row, i) => (
                    <tr key={i} style={styles.tr}>
                      {Object.values(row).map((v, j) => (
                        <td key={j} style={{ ...styles.td, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                          {v === null || v === undefined ? <span style={{ color: '#475569' }}>null</span> : String(v)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>

    {/* ── Code Viewer Modal ── */}
    {codeViewerOpen && (
      <div
        id="code-viewer-modal"
        onClick={closeCodeViewer}
        style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: '1rem',
        }}
      >
        <div
          onClick={e => e.stopPropagation()}
          style={{
            background: '#0f172a', borderRadius: 12, width: '100%', maxWidth: 860,
            maxHeight: '90vh', display: 'flex', flexDirection: 'column',
            border: '1px solid #1e293b', overflow: 'hidden',
          }}
        >
          {/* Modal header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '1rem 1.25rem', borderBottom: '1px solid #1e293b', flexShrink: 0,
          }}>
            <div>
              <p style={{ fontWeight: 700, color: '#f1f5f9', margin: 0, fontSize: '1rem' }}>
                📄 Submitted Code — {selectedParticipant?.participant.name ?? '…'}
              </p>
              {selectedParticipant && (
                <p style={{ color: '#64748b', fontSize: '0.75rem', margin: '0.15rem 0 0' }}>
                  Variant {selectedParticipant.participant.variant} · Registered {new Date(selectedParticipant.participant.created_at).toLocaleString()}
                </p>
              )}
            </div>
            <button
              id="close-code-viewer-btn"
              onClick={closeCodeViewer}
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '1.25rem', cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>

          {detailLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '3rem', color: '#64748b' }}>
              <span style={styles.spinner} /> Loading code…
            </div>
          ) : !selectedParticipant ? (
            <div style={{ padding: '2rem', color: '#ef4444', textAlign: 'center' }}>Failed to load participant data.</div>
          ) : (
            <>
              {/* Task tabs */}
              <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid #1e293b', flexShrink: 0 }}>
                {[1, 2, 3, 4].map(n => {
                  const sess = selectedParticipant.sessions.find(s => s.task_number === n);
                  const submitted = !!sess?.submitted_at;
                  return (
                    <button
                      key={n}
                      id={`code-tab-${n}`}
                      onClick={() => setActiveCodeTab(n)}
                      style={{
                        flex: 1, padding: '0.6rem', background: 'transparent', border: 'none',
                        borderBottom: activeCodeTab === n ? '2px solid #6366f1' : '2px solid transparent',
                        color: activeCodeTab === n ? '#a5b4fc' : submitted ? '#94a3b8' : '#475569',
                        fontWeight: activeCodeTab === n ? 700 : 500,
                        fontSize: '0.8rem', cursor: 'pointer',
                      }}
                    >
                      Task {n} {submitted ? '✓' : '–'}
                    </button>
                  );
                })}
              </div>

              {/* Code panel */}
              {(() => {
                const sess = selectedParticipant.sessions.find(s => s.task_number === activeCodeTab);
                if (!sess) return (
                  <div style={{ padding: '2rem', color: '#64748b', textAlign: 'center' }}>No session found for Task {activeCodeTab}.</div>
                );
                if (!sess.submitted_at) return (
                  <div style={{ padding: '2rem', color: '#64748b', textAlign: 'center' }}>Task {activeCodeTab} was not submitted yet.</div>
                );
                return (
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    {/* Metrics bar */}
                    <div style={{
                      display: 'flex', gap: '1rem', padding: '0.625rem 1.25rem',
                      background: '#1e293b', flexWrap: 'wrap', flexShrink: 0,
                    }}>
                      {[
                        ['Type', sess.task_type],
                        ['AI', sess.has_ai ? 'Yes' : 'No'],
                        ['LOC', sess.loc ?? '—'],
                        ['Tests', sess.tests_passed != null ? `${sess.tests_passed}/${sess.tests_total}` : '—'],
                        sess.task_type === 'coding'
                          ? ['Complexity', sess.complexity_classification ?? '—']
                          : ['Bugs Fixed', sess.bugs_fixed ?? '—'],
                        ['AI Prompts', sess.ai_prompt_count],
                        ['Time (min)', sess.completion_time_minutes ?? '—'],
                        ['Timed Out', sess.is_timed_out ? 'Yes' : 'No'],
                      ].map(([label, val]) => (
                        <span key={String(label)} style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          <span style={{ color: '#64748b' }}>{label}: </span>
                          <strong style={{ color: '#cbd5e1' }}>{String(val)}</strong>
                        </span>
                      ))}
                    </div>
                    {/* Code block */}
                    <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.25rem' }}>
                      <pre style={{
                        margin: 0, fontFamily: '"Fira Code", "Cascadia Code", monospace',
                        fontSize: '0.8rem', color: '#e2e8f0', lineHeight: '1.6',
                        whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                      }}>
                        {sess.submitted_code || '(no code recorded)'}
                      </pre>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
    )}
  </div>
  </>  
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ ...styles.card, borderTop: `3px solid ${color}`, textAlign: 'center' }}>
      <p style={{ fontSize: '2rem', fontWeight: 800, color, lineHeight: 1 }}>{value}</p>
      <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '0.3rem' }}>{label}</p>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: '#0f172a',
    color: '#e2e8f0',
    padding: '2rem',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  header: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: '1.5rem',
    flexWrap: 'wrap',
    gap: '1rem',
  },
  title: {
    fontSize: '1.5rem',
    fontWeight: 800,
    color: '#f1f5f9',
    margin: 0,
  },
  subtitle: {
    color: '#64748b',
    fontSize: '0.85rem',
    marginTop: '0.25rem',
  },
  exportBtn: {
    padding: '0.5rem 1rem',
    background: '#1d4ed8',
    color: '#fff',
    border: 'none',
    borderRadius: 6,
    fontWeight: 600,
    fontSize: '0.82rem',
    cursor: 'pointer',
  },
  tabBar: {
    display: 'flex',
    gap: '0.25rem',
    marginBottom: '1.25rem',
    borderBottom: '1px solid #1e293b',
    paddingBottom: '0',
  },
  tabBtn: {
    padding: '0.5rem 1rem',
    background: 'transparent',
    color: '#64748b',
    border: 'none',
    borderBottom: '2px solid transparent',
    cursor: 'pointer',
    fontSize: '0.82rem',
    fontWeight: 500,
    borderRadius: '4px 4px 0 0',
    transition: 'color 0.15s',
  },
  tabActive: {
    color: '#6366f1',
    borderBottom: '2px solid #6366f1',
    fontWeight: 700,
  },
  statGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
    gap: '1rem',
    marginBottom: '1.25rem',
  },
  card: {
    background: '#1e293b',
    borderRadius: 10,
    padding: '1.25rem',
    marginBottom: '1rem',
  },
  cardTitle: {
    fontSize: '0.9rem',
    fontWeight: 700,
    color: '#cbd5e1',
    marginBottom: '0.75rem',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.04em',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
  },
  th: {
    textAlign: 'left' as const,
    padding: '0.5rem 0.75rem',
    fontSize: '0.72rem',
    fontWeight: 700,
    color: '#64748b',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    borderBottom: '1px solid #334155',
    whiteSpace: 'nowrap' as const,
  },
  td: {
    padding: '0.5rem 0.75rem',
    fontSize: '0.82rem',
    color: '#94a3b8',
    borderBottom: '1px solid #1e293b',
  },
  tr: {
    transition: 'background 0.1s',
  },
  variantRow: {
    fontSize: '0.78rem',
    color: '#94a3b8',
    marginBottom: '0.2rem',
  },
  loadingBox: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.75rem',
    minHeight: '100vh',
  },
  spinner: {
    display: 'inline-block',
    width: 20,
    height: 20,
    border: '2px solid #334155',
    borderTopColor: '#6366f1',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
};
