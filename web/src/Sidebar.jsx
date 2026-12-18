import { useRef, useState } from "react";
import { api } from "./api.js";
import { useToast } from "./toast.jsx";
import { fileLabel, fileType, plural, timeAgo } from "./format.js";
import Icon from "./icons.jsx";

const STATUS_LABEL = { ready: "Ready", processing: "Indexing", failed: "Failed" };
const MAX_UPLOAD_MB = 10; // matches the server's MAX_UPLOAD_MB default

export default function Sidebar({ open, onClose, docs, loaded, activeId, onSelect, onDelete, onUploaded }) {
  const toast = useToast();
  const inputRef = useRef();
  const [filter, setFilter] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(null);

  async function upload(file) {
    if (!file) return;
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      toast(`That file is larger than ${MAX_UPLOAD_MB} MB. Try a smaller one.`, "error");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setUploading(file.name);
    try {
      const form = new FormData();
      form.append("file", file);
      const doc = await api("/api/documents", { method: "POST", form });
      toast(`“${doc.name}” uploaded — indexing now`);
      onUploaded();
    } catch (err) {
      toast(err.status === 413 ? `That file is larger than ${MAX_UPLOAD_MB} MB.` : err.message, "error");
    } finally {
      setUploading(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const q = filter.trim().toLowerCase();
  const visible = docs.filter((d) => d.name.toLowerCase().includes(q));

  return (
    <aside className={`sidebar drawer-left ${open ? "open" : ""}`} aria-label="Library">
      <div className="drawer-head hide-lg">
        <h2>Library</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close library"><Icon name="close" /></button>
      </div>

      <label
        className={`dropzone ${dragging ? "dragging" : ""} ${uploading ? "busy" : ""}`}
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files[0]); }}
      >
        <input ref={inputRef} type="file" hidden accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" onChange={(e) => upload(e.target.files[0])} />
        <span className="dropzone-icon">{uploading ? <span className="spinner" /> : <Icon name="upload" />}</span>
        <span className="dropzone-text">
          <strong>{uploading ? "Uploading…" : "Upload a document"}</strong>
          <span>{uploading || `PDF, TXT or MD · max ${MAX_UPLOAD_MB} MB`}</span>
        </span>
      </label>

      {docs.length > 0 && (
        <div className="search">
          <Icon name="search" size={16} />
          <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search documents" aria-label="Search documents" />
        </div>
      )}

      <div className="list-head">
        <h2>Documents</h2>
        {docs.length > 0 && <span className="count">{docs.length}</span>}
      </div>

      {docs.length === 0 ? (
        loaded && (
          <div className="list-empty">
            <Icon name="file" size={22} />
            <p>No documents yet.<br />Upload one to get started.</p>
          </div>
        )
      ) : visible.length === 0 ? (
        <p className="list-empty small">No documents match “{filter}”.</p>
      ) : (
        <ul className="doc-list">
          {visible.map((d) => (
            <DocumentItem key={d.id} doc={d} active={d.id === activeId} onSelect={onSelect} onDelete={onDelete} />
          ))}
        </ul>
      )}
    </aside>
  );
}

// One row in the library. Only "ready" documents can be opened.
function DocumentItem({ doc, active, onSelect, onDelete }) {
  const ready = doc.status === "ready";
  const details =
    doc.status === "ready" ? `${plural(doc.chunk_count, "section")} · ${timeAgo(doc.created_at)}`
    : doc.status === "failed" ? doc.error
    : timeAgo(doc.created_at);

  return (
    <li>
      <div
        className={`doc ${active ? "active" : ""} ${ready ? "" : "disabled"}`}
        role="button"
        tabIndex={ready ? 0 : -1}
        aria-disabled={!ready}
        aria-current={active}
        title={doc.status === "failed" ? doc.error : doc.name}
        onClick={() => ready && onSelect(doc.id)}
        onKeyDown={(e) => e.key === "Enter" && ready && onSelect(doc.id)}
      >
        <span className={`file-badge ${fileType(doc.name)}`}>{fileLabel(doc.name)}</span>
        <span className="doc-text">
          <span className="doc-name">{doc.name}</span>
          <span className="doc-meta">
            <span className={`status ${doc.status}`}>{STATUS_LABEL[doc.status]}</span>
            <span className="doc-meta-text">{details}</span>
          </span>
        </span>
        <button
          type="button"
          className="doc-delete"
          aria-label={`Delete ${doc.name}`}
          title="Delete"
          onClick={(e) => { e.stopPropagation(); onDelete(doc); }}
        >
          <Icon name="trash" size={16} />
        </button>
      </div>
    </li>
  );
}
