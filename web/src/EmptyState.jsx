// Shown in the chat area when no document is selected.
import Icon from "./icons.jsx";

export default function EmptyState({ hasDocs, onOpenLibrary }) {
  return (
    <section className="chat chat-empty">
      <div className="empty">
        <span className="empty-icon"><Icon name="file" size={26} /></span>
        <h1>{hasDocs ? "Choose a document" : "Add your first document"}</h1>
        <p>
          {hasDocs
            ? "Select a document from your library to start asking questions."
            : "Upload a PDF, text or Markdown file. It's ready to chat with in a few seconds."}
        </p>
        <ol className="how">
          <li><span>1</span>Upload a document</li>
          <li><span>2</span>Wait until it shows <em className="status ready">Ready</em></li>
          <li><span>3</span>Ask anything about it</li>
        </ol>
        {/* On small screens the library is a drawer, so offer a button to open it. */}
        <button type="button" className="btn btn-primary hide-lg" onClick={onOpenLibrary}>Open library</button>
      </div>
    </section>
  );
}
