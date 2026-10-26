'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { registerParticipant } from '@/lib/api';

export default function IdentityPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await registerParticipant(name.trim());
      sessionStorage.setItem('participantId', data.participant.id);
      sessionStorage.setItem('participantName', data.participant.name);
      router.push('/info');
    } catch {
      setError('Failed to connect. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-center">
      <div style={{ width: '100%', maxWidth: '380px' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <h1>Research Experiment</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem', fontSize: '0.875rem' }}>
            AI-Assisted Programming Study Participant Registration
          </p>
        </div>

        <div className="card">
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: '1rem' }}>
              <label
                htmlFor="participant-name"
                style={{ display: 'block', marginBottom: '0.375rem', fontSize: '0.85rem', fontWeight: 500 }}
              >
                Full Name
              </label>
              <input
                className="input"
                type="text"
                id="participant-name"
                placeholder="Enter your full name"
                value={name}
                onChange={e => setName(e.target.value)}
                autoFocus
                required
                disabled={loading}
              />
            </div>

            {/* Consent checkbox */}
            <div style={{ marginBottom: '1rem' }}>
              <label
                htmlFor="consent-checkbox"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.625rem',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  lineHeight: '1.5',
                }}
              >
                <input
                  id="consent-checkbox"
                  type="checkbox"
                  checked={consent}
                  onChange={e => setConsent(e.target.checked)}
                  disabled={loading}
                  style={{ marginTop: '0.15rem', flexShrink: 0, accentColor: 'var(--primary)' }}
                />
                <span>
                  I voluntarily agree to participate in this research study. I understand that
                  my submitted code, task completion time, and interaction data will be collected
                  and used solely for academic research purposes. Data will be stored securely
                  and reported only in anonymised, aggregate form.
                </span>
              </label>
            </div>

            {error && (
              <p style={{ color: 'var(--error)', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
                {error}
              </p>
            )}

            <button
              className="btn btn-primary"
              type="submit"
              id="start-btn"
              disabled={loading || !name.trim() || !consent}
              style={{ width: '100%', justifyContent: 'center' }}
            >
              {loading ? (
                <><span className="spinner" style={{ borderTopColor: 'white' }} /> Registering...</>
              ) : (
                'Continue'
              )}
            </button>
          </form>
        </div>

        <p style={{ marginTop: '0.875rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          Your data is collected anonymously for academic research purposes only.
        </p>
      </div>
    </div>
  );
}
