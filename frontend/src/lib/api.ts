const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export async function registerParticipant(name: string) {
  const res = await fetch(`${API_URL}/api/participants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getParticipant(participantId: string) {
  const res = await fetch(`${API_URL}/api/participants/${participantId}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function startSession(participantId: string, taskNumber: number) {
  const res = await fetch(`${API_URL}/api/sessions/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ participantId, taskNumber }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function submitCode(
  participantId: string,
  taskNumber: number,
  code: string,
  isTimeout = false
) {
  const res = await fetch(`${API_URL}/api/sessions/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ participantId, taskNumber, code, isTimeout }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function sendAIMessage(
  sessionId: string,
  participantId: string,
  taskNumber: number,
  message: string,
  history: { role: string; parts: { text: string }[] }[]
) {
  const res = await fetch(`${API_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, participantId, taskNumber, message, history }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getParticipantSessions(participantId: string) {
  const res = await fetch(`${API_URL}/api/sessions/${participantId}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getSessionInfo(participantId: string) {
  const res = await fetch(`${API_URL}/api/sessions/info/${participantId}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// ── Admin / Researcher endpoints ─────────────────────────────────────────────

function adminHeaders(key?: string): HeadersInit {
  const secret = key || (typeof window !== 'undefined'
    ? sessionStorage.getItem('adminKey') || ''
    : '');
  return secret ? { 'X-Admin-Key': secret } : {};
}

export async function getAdminResults(key?: string) {
  const res = await fetch(`${API_URL}/api/admin/results`, { headers: adminHeaders(key) });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getAdminParticipants(key?: string) {
  const res = await fetch(`${API_URL}/api/admin/participants`, { headers: adminHeaders(key) });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getAdminParticipantDetail(participantId: string, key?: string) {
  const res = await fetch(`${API_URL}/api/admin/participant/${participantId}`, { headers: adminHeaders(key) });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getAdminSummary(key?: string) {
  const res = await fetch(`${API_URL}/api/admin/summary`, { headers: adminHeaders(key) });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
