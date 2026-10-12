'use client';
import { useState, useRef, useEffect } from 'react';
import { sendAIMessage } from '@/lib/api';

interface Message {
  role: 'user' | 'ai';
  text: string;
}

interface AISidebarProps {
  sessionId: string;
  participantId: string;
  taskNumber: number;
  promptCount: number;
  onPromptSent: () => void;
}

export default function AISidebar({
  sessionId,
  participantId,
  taskNumber,
  promptCount,
  onPromptSent,
}: AISidebarProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'ai',
      text: 'AI assistant is ready. Ask anything about C programming, errors, or debugging.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<{ role: string; parts: { text: string }[] }[]>([]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setLoading(true);
    try {
      const data = await sendAIMessage(
        sessionId, participantId, taskNumber, userMsg, historyRef.current
      );
      historyRef.current = [
        ...historyRef.current,
        { role: 'user', parts: [{ text: userMsg }] },
        { role: 'model', parts: [{ text: data.response }] },
      ];
      setMessages(prev => [...prev, { role: 'ai', text: data.response }]);
      onPromptSent();
    } catch (err: unknown) {
      let errMsg = 'Could not get a response. Try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          if (parsed.error) errMsg = parsed.error;
          else errMsg = err.message;
        } catch {
          errMsg = err.message;
        }
      }
      setMessages(prev => [...prev, { role: 'ai', text: `⚠️ Error: ${errMsg}` }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  // Minimal code block rendering
  const renderText = (text: string) => {
    const parts = text.split(/(```[\s\S]*?```|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const code = part.slice(3, -3).replace(/^[a-z]+\n/, '');
        return <pre key={i}><code>{code}</code></pre>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={i} style={{
            background: 'var(--surface2)',
            border: '1px solid var(--border)',
            color: '#93c5fd',
            padding: '0.1rem 0.35rem',
            borderRadius: '3px',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '0.75rem',
          }}>
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div className="ai-sidebar">
      <div className="ai-sidebar-header">
        <span className="ai-badge">AI</span>
        <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Gemini Assistant</span>
        <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          {promptCount} prompt{promptCount !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="chat-messages" id="chat-messages">
        {messages.map((msg, i) => (
          <div key={i} className={`chat-msg ${msg.role}`}>
            {renderText(msg.text)}
          </div>
        ))}
        {loading && (
          <div className="chat-msg ai" style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
            Thinking...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-area">
        <textarea
          className="chat-input"
          id="chat-input"
          placeholder="Ask a question (Enter to send, Shift+Enter for newline)"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
          rows={1}
        />
        <button
          className="btn btn-primary"
          id="chat-send-btn"
          onClick={send}
          disabled={loading || !input.trim()}
          style={{ padding: '0.4rem 0.625rem', alignSelf: 'flex-end', fontSize: '0.8rem' }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
