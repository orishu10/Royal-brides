"use client";

import { useEffect, useRef } from "react";

/**
 * Accessible modal, built on the native <dialog>: the browser keeps keyboard focus inside and handles Escape.
 * Render it only while it should be open. When it closes, focus returns to where it was before.
 * `labelledBy` / `describedBy` are the ids of the title / text inside, read out when the modal opens.
 */
export function Modal(props: {
  labelledBy: string;
  describedBy?: string;
  onClose: () => void;
  closeOnBackdrop?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const openedFrom = useRef<Element | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      openedFrom.current = document.activeElement;
      dialog.showModal();
    }
    return () => {
      if (openedFrom.current instanceof HTMLElement) openedFrom.current.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={props.labelledBy}
      aria-describedby={props.describedBy}
      onClose={props.onClose}
      onClick={(e) => {
        if (props.closeOnBackdrop && e.target === e.currentTarget) props.onClose();
      }}
      className={`fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-ink backdrop:bg-ink/40 open:flex ${props.className ?? ""}`}
    >
      {props.children}
    </dialog>
  );
}
