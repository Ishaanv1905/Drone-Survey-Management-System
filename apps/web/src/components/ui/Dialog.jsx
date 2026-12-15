import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import { Button } from "./Button";

// Closes on a click outside, for browsers without the `closedby` attribute.
function closeOnBackdropClick(event) {
  const dialog = event.currentTarget;
  if ("closedBy" in HTMLDialogElement.prototype || event.target !== dialog) return;

  const box = dialog.getBoundingClientRect();
  const inside =
    event.clientX >= box.left &&
    event.clientX <= box.right &&
    event.clientY >= box.top &&
    event.clientY <= box.bottom;
  if (!inside) dialog.close();
}

// The browser's own modal dialog: it traps focus, closes on Escape and returns
// focus to the button that opened it. Render it only while it should be open.
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();

  // A layout effect, because focus can only return to the button that opened the
  // dialog if it is closed while still on the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    // The click handler only adds a mouse shortcut. Escape works for everyone.
    <dialog
      ref={ref}
      closedby="any"
      aria-labelledby={titleId}
      onClose={() => {
        // The event arrives late, so check that it was not opened again meanwhile.
        if (!ref.current?.open) onClose();
      }}
      onClick={closeOnBackdropClick}
      className="m-auto w-full max-w-lg rounded-lg bg-surface p-0 text-ink shadow-2xl"
    >
      <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={() => ref.current.close()}
          className="rounded-md p-1.5 text-muted hover:bg-canvas hover:text-ink"
        >
          <X className="size-4" aria-hidden />
        </button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

// `request` is { title, body, action, onConfirm }, or null when nothing is asked.
export function ConfirmDialog({ request, onClose }) {
  if (!request) return null;
  return (
    <Dialog title={request.title} onClose={onClose}>
      <p className="text-sm text-muted">{request.body}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={onClose}>Keep it</Button>
        <Button
          variant="danger"
          onClick={() => {
            request.onConfirm();
            onClose();
          }}
        >
          {request.action}
        </Button>
      </div>
    </Dialog>
  );
}
