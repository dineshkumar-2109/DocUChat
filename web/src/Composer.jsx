// The question box. Grows with its text; Enter sends, Shift+Enter adds a line.
import { useLayoutEffect } from "react";
import Icon from "./icons.jsx";

const MAX_HEIGHT = 180;

export default function Composer({ value, onChange, onSend, busy, inputRef }) {
  // Resize to fit the text, up to MAX_HEIGHT (then scroll).
  useLayoutEffect(() => {
    const box = inputRef.current;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, MAX_HEIGHT)}px`;
    box.style.overflowY = box.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
  }, [value, inputRef]);

  function onKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  }

  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); onSend(); }}>
      <textarea
        ref={inputRef}
        rows={1}
        maxLength={2000}
        value={value}
        placeholder="Ask about this document…"
        aria-label="Question"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <button type="submit" className="send" disabled={!value.trim() || busy} aria-label="Send question">
        <Icon name="send" size={18} />
      </button>
    </form>
  );
}
