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

  // Full markdown renderer: bold, italic, headings, lists, inline code, code blocks
  const renderMarkdown = (text: string) => {
    const lines = text.split('\n');
    const elements: React.ReactNode[] = [];
    let i = 0;

    const inlineRender = (line: string, key: string | number): React.ReactNode => {
      // Split by code blocks, bold, italic
      const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
      const parts = line.split(regex);
      return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={`${key}-${idx}`} style={{ color: 'var(--text)', fontWeight: 700 }}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return <em key={`${key}-${idx}`} style={{ color: 'var(--text-muted)' }}>{part.slice(1, -1)}</em>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code key={`${key}-${idx}`} style={{
              background: 'rgba(99,102,241,0.15)',
              border: '1px solid rgba(99,102,241,0.3)',
              color: '#93c5fd',
              padding: '0.1rem 0.35rem',
              borderRadius: '3px',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '0.73rem',
            }}>{part.slice(1, -1)}</code>
          );
        }
        return <span key={`${key}-${idx}`}>{part}</span>;
      });
    };

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      if (line.startsWith('```')) {
        const lang = line.slice(3).trim();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        elements.push(
          <div key={i} style={{ position: 'relative', margin: '0.5rem 0' }}>
            {lang && (
              <span style={{
                position: 'absolute', top: '0.35rem', right: '0.5rem',
                fontSize: '0.65rem', color: '#6366f1', fontFamily: 'JetBrains Mono, monospace',
                textTransform: 'uppercase', letterSpacing: '0.05em',
              }}>{lang}</span>
            )}
            <pre style={{
              background: '#0d1117',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              padding: '0.75rem',
              overflowX: 'auto',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '0.72rem',
              lineHeight: 1.6,
              color: '#e2e4ed',
              margin: 0,
            }}><code>{codeLines.join('\n')}</code></pre>
          </div>
        );
        i++;
        continue;
      }

      // Heading H1-H3
      const headingMatch = line.match(/^(#{1,3})\s+(.+)/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const sizes = ['0.95rem', '0.88rem', '0.82rem'];
        elements.push(
          <p key={i} style={{
            fontWeight: 700,
            fontSize: sizes[level - 1],
            color: '#a5b4fc',
            margin: '0.5rem 0 0.2rem',
            borderBottom: level === 1 ? '1px solid var(--border)' : 'none',
            paddingBottom: level === 1 ? '0.2rem' : 0,
          }}>
            {inlineRender(headingMatch[2], i)}
          </p>
        );
        i++;
        continue;
      }

      // Bullet list
      if (/^[-*]\s/.test(line)) {
        const listItems: string[] = [];
        while (i < lines.length && /^[-*]\s/.test(lines[i])) {
          listItems.push(lines[i].replace(/^[-*]\s/, ''));
          i++;
        }
        elements.push(
          <ul key={i} style={{ paddingLeft: '1.1rem', margin: '0.3rem 0', listStyleType: 'disc' }}>
            {listItems.map((item, idx) => (
              <li key={idx} style={{ marginBottom: '0.15rem', fontSize: '0.8rem', lineHeight: 1.55 }}>
                {inlineRender(item, `li-${idx}`)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      // Numbered list
      if (/^\d+\.\s/.test(line)) {
        const listItems: string[] = [];
        while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
          listItems.push(lines[i].replace(/^\d+\.\s/, ''));
          i++;
        }
        elements.push(
          <ol key={i} style={{ paddingLeft: '1.2rem', margin: '0.3rem 0' }}>
            {listItems.map((item, idx) => (
              <li key={idx} style={{ marginBottom: '0.15rem', fontSize: '0.8rem', lineHeight: 1.55 }}>
                {inlineRender(item, `ol-${idx}`)}
              </li>
            ))}
          </ol>
        );
        continue;
      }

      // Blank line
      if (line.trim() === '') {
        elements.push(<div key={i} style={{ height: '0.35rem' }} />);
        i++;
        continue;
      }

      // Normal paragraph line
      elements.push(
        <p key={i} style={{ margin: 0, fontSize: '0.8rem', lineHeight: 1.6 }}>
          {inlineRender(line, i)}
        </p>
      );
      i++;
    }

    return <>{elements}</>;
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
            {renderMarkdown(msg.text)}
          </div>
        ))}
        {loading && (
          <div className="chat-msg ai" style={{ color: 'var(--text-muted)', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span className="spinner" style={{ width: 12, height: 12, borderWidth: 1.5, borderTopColor: 'var(--primary)' }} />
            Thinking…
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
