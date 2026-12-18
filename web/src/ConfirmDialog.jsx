// A modal "are you sure?" dialog, built on the browser's <dialog> element
// (handles focus, Esc to close and the backdrop for us).
import { useEffect, useRef } from "react";

export default function ConfirmDialog({ title, message, confirmLabel = "Confirm", onConfirm, onCancel }) {
  const dialogRef = useRef();

  useEffect(() => {
    dialogRef.current.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      onClose={onCancel} // Esc key
      onClick={(e) => e.target === dialogRef.current && onCancel()} // click on the backdrop
    >
      <h2>{title}</h2>
      <p>{message}</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} autoFocus>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
