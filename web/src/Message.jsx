// One chat message. Assistant answers turn "[1]"-style citations into
// buttons that open the matching source.
import { useState } from "react";
import { plural } from "./format.js";
import Icon from "./icons.jsx";
import { LogoMark } from "./Logo.jsx";

export default function Message({ message, selected, activeRef, onCite }) {
  const { role, content, sources, cached } = message;

  if (role === "user") {
    return (
      <div className="msg user">
        <div className="msg-body">{content}</div>
      </div>
    );
  }

  if (role === "error") {
    return (
      <div className="msg error">
        <div className="msg-body"><Icon name="alert" size={16} /> {content}</div>
      </div>
    );
  }

  const hasSources = sources?.length > 0;

  return (
    <div className={`msg assistant ${selected ? "selected" : ""}`}>
      <span className="msg-avatar"><LogoMark size={28} /></span>
      <div className="msg-main">
        <div className="msg-body">
          {hasSources ? <WithCitations text={content} activeRef={activeRef} onCite={onCite} /> : content}
        </div>
        <div className="msg-actions">
          {hasSources && (
            <button type="button" className="chip" onClick={() => onCite(sources[0].ref)}>
              <Icon name="book" size={14} /> {plural(sources.length, "source")}
            </button>
          )}
          <CopyButton text={content} />
          {cached && (
            <span className="chip static" title="Answered instantly from a previous identical question">
              <Icon name="bolt" size={14} /> Instant
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// "Revenue grew [1]." → "Revenue grew " + <button>1</button> + "."
function WithCitations({ text, activeRef, onCite }) {
  return text.split(/(\[\d+\])/g).map((part, i) => {
    const match = /^\[(\d+)\]$/.exec(part);
    if (!match) return part;
    const ref = Number(match[1]);
    return (
      <button
        key={i}
        type="button"
        className={`cite ${activeRef === ref ? "on" : ""}`}
        onClick={() => onCite(ref)}
        title={`View source ${ref}`}
      >
        {ref}
      </button>
    );
  });
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // clipboard not available (e.g. insecure context); still show feedback
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button type="button" className="chip" onClick={copy}>
      <Icon name={copied ? "check" : "copy"} size={14} /> {copied ? "Copied" : "Copy"}
    </button>
  );
}
