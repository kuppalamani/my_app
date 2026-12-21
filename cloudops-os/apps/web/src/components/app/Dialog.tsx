"use client";

import { useEffect, useRef } from "react";

/** Layer 4 modal built on <dialog>: focus trap, Escape to close and inert background come from the platform. */
export function Dialog({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dlg-title"
      className={`glass-modal m-auto ${wide ? "w-[min(60rem,calc(100vw-2rem))]" : "w-[min(32rem,calc(100vw-2rem))]"} max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 text-ink backdrop:bg-[rgb(4_7_16/0.7)]`}>
      <div className="p-6">
        <h2 id="dlg-title" className="text-xl font-semibold">{title}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </dialog>
  );
}
