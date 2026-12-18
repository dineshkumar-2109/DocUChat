// The conversation about one document: history, new questions, suggestions.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { fileLabel, fileType, plural, timeAgo } from "./format.js";
import Icon from "./icons.jsx";
import { LogoMark } from "./Logo.jsx";
import Composer from "./Composer.jsx";
import EmptyState from "./EmptyState.jsx";
import Message from "./Message.jsx";

const SUGGESTIONS = [
  "Summarize this document",
  "What are the key findings?",
  "List the important numbers and dates",
  "What risks or open questions are mentioned?",
];

// Messages get a local id so React can track them and the sources panel
// knows which answer is selected.
let nextId = 1;
const withId = (message) => ({ ...message, id: nextId++ });

export default function ChatPanel({ doc, hasDocs, selection, onShowSources, onOpenLibrary, onOpenSources }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [question, setQuestion] = useState("");
  const scrollRef = useRef();
  const inputRef = useRef();

  // Load this document's chat history. (Workspace remounts this component
  // whenever a different document is selected.)
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    setLoading(true);

    api(`/api/documents/${doc.id}/messages`)
      .then(({ messages }) => {
        if (cancelled) return;
        const list = messages.map(withId);
        setMessages(list);
        const lastAnswer = list.findLast((m) => m.role === "assistant" && m.sources?.length);
        if (lastAnswer) onShowSources({ messageId: lastAnswer.id, sources: lastAnswer.sources });
      })
      .catch((err) => !cancelled && setMessages([withId({ role: "error", content: err.message })]))
      .finally(() => !cancelled && setLoading(false));

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);

  // Keep the newest message in view.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, waiting]);

  // Keyboard shortcut: "/" jumps to the question box.
  useEffect(() => {
    function onKey(e) {
      const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function ask(text) {
    const q = text.trim();
    if (!q || waiting) return;

    setQuestion("");
    setMessages((list) => [...list, withId({ role: "user", content: q })]);
    setWaiting(true);
    try {
      const res = await api(`/api/documents/${doc.id}/ask`, { method: "POST", json: { question: q } });
      const reply = withId({ role: "assistant", content: res.answer, sources: res.sources, cached: res.cached });
      setMessages((list) => [...list, reply]);
      if (reply.sources?.length) onShowSources({ messageId: reply.id, sources: reply.sources });
    } catch (err) {
      const text = err.status === 429 ? "You're asking too quickly — wait a moment and try again." : err.message;
      setMessages((list) => [...list, withId({ role: "error", content: text })]);
    } finally {
      setWaiting(false);
    }
  }

  if (!doc) return <EmptyState hasDocs={hasDocs} onOpenLibrary={onOpenLibrary} />;

  const isNew = !loading && messages.length === 0;
  const sourcesCount = selection?.sources?.length || 0;

  return (
    <section className="chat" aria-label={`Chat about ${doc.name}`}>
      <div className="chat-head">
        <span className={`file-badge lg ${fileType(doc.name)}`}>{fileLabel(doc.name)}</span>
        <div className="chat-head-text">
          <h1 title={doc.name}>{doc.name}</h1>
          <p>{plural(doc.chunk_count, "section")} · added {timeAgo(doc.created_at)}</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm hide-xl" onClick={onOpenSources}>
          <Icon name="book" size={16} />
          <span className="btn-text">Sources</span>
          {sourcesCount > 0 && <span className="count">{sourcesCount}</span>}
        </button>
      </div>

      <div className="messages" ref={scrollRef}>
        <div className="messages-inner">
          {loading && <p className="messages-note">Loading conversation…</p>}
          {isNew && (
            <div className="intro">
              <h2>What would you like to know?</h2>
              <p>Ask anything about <strong>{doc.name}</strong>. Answers come only from this document.</p>
            </div>
          )}
          {messages.map((m) => (
            <Message
              key={m.id}
              message={m}
              selected={selection?.messageId === m.id}
              activeRef={selection?.messageId === m.id ? selection.ref : null}
              onCite={(ref) => onShowSources({ messageId: m.id, sources: m.sources, ref }, { open: true })}
            />
          ))}
          {waiting && (
            <div className="msg assistant">
              <span className="msg-avatar"><LogoMark size={28} /></span>
              <div className="msg-body"><span className="typing" aria-label="Thinking"><i /><i /><i /></span></div>
            </div>
          )}
        </div>
      </div>

      <div className="composer-area">
        {isNew && (
          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="suggestion" onClick={() => ask(s)}>{s}</button>
            ))}
          </div>
        )}
        <Composer value={question} onChange={setQuestion} onSend={() => ask(question)} busy={waiting} inputRef={inputRef} />
        <p className="composer-hint">Press Enter to send, Shift + Enter for a new line. Press / to jump here.</p>
      </div>
    </section>
  );
}
