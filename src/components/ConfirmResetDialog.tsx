import { useEffect, useId, useRef } from "react";
import { closeModalDialog, openModalDialog } from "../lib/dialog";

type ConfirmResetDialogProps = {
  open: boolean;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Native modal <dialog> for destructive progress resets.
 * Focuses the safe Cancel action first and clears returnValue on close.
 */
export function ConfirmResetDialog({
  open,
  message,
  onConfirm,
  onCancel,
}: ConfirmResetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      openModalDialog(dialog);
    } else {
      closeModalDialog(dialog);
    }
  }, [open]);

  function handleClose() {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const action = dialog.returnValue;
    dialog.returnValue = "";

    if (action === "confirm") {
      onConfirm();
    } else {
      onCancel();
    }
  }

  function closeWithValue(value: "cancel" | "confirm") {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (typeof dialog.close === "function") {
      dialog.close(value);
      return;
    }

    dialog.returnValue = value;
    closeModalDialog(dialog);
    handleClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="app-dialog m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl p-6 shadow-xl"
    >
      <h1
        id={titleId}
        className="m-0 font-display text-xl font-semibold tracking-[-0.02em] text-ink"
      >
        Reset study progress?
      </h1>
      <p className="mt-2 mb-5 text-sm leading-relaxed text-muted">{message}</p>
      <div className="flex justify-end gap-2.5">
        <button
          type="button"
          autoFocus
          onClick={() => closeWithValue("cancel")}
          className="rounded-xl border border-edge bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-accent"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => closeWithValue("confirm")}
          className="rounded-xl border border-danger bg-danger px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          Reset
        </button>
      </div>
    </dialog>
  );
}
