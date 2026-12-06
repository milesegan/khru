/**
 * Opens a native <dialog> as a modal, falling back to setting the `open`
 * attribute in test environments (such as jsdom) that lack `showModal()`.
 */
export function openModalDialog(dialog: HTMLDialogElement) {
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) {
      dialog.showModal();
    }
    return;
  }

  dialog.setAttribute("open", "");
}

export function closeModalDialog(dialog: HTMLDialogElement) {
  if (typeof dialog.close === "function") {
    if (dialog.open) {
      dialog.close();
    }
    return;
  }

  dialog.removeAttribute("open");
}

/**
 * Safari fallback for `<dialog closedby="any">`.
 * Requires both pointerdown and pointerup outside the dialog box so text
 * selection drags ending on the backdrop never accidentally dismiss the dialog.
 */
export function attachLightDismissFallback(
  dialog: HTMLDialogElement,
  onDismiss: () => void,
): () => void {
  if (
    typeof HTMLDialogElement !== "undefined" &&
    "closedBy" in HTMLDialogElement.prototype
  ) {
    return () => {};
  }

  const isOutside = (event: PointerEvent) => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  let pressedOutside = false;

  const handlePointerDown = (event: PointerEvent) => {
    pressedOutside = isOutside(event);
  };

  const handlePointerUp = (event: PointerEvent) => {
    if (pressedOutside && isOutside(event)) {
      closeModalDialog(dialog);
      onDismiss();
    }
    pressedOutside = false;
  };

  dialog.addEventListener("pointerdown", handlePointerDown);
  dialog.addEventListener("pointerup", handlePointerUp);

  return () => {
    dialog.removeEventListener("pointerdown", handlePointerDown);
    dialog.removeEventListener("pointerup", handlePointerUp);
  };
}
