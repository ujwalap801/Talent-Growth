import { useId, useRef, type ReactNode } from 'react';

export function DetailDialog({ title, trigger, children, disabled = false }: { title: string; trigger: string; children: ReactNode; disabled?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  return <>
    <button type="button" disabled={disabled} className="mt-2 min-h-11 font-bold text-brand underline disabled:opacity-60" onClick={() => dialog.current?.showModal()}>{trigger}</button>
    <dialog ref={dialog} aria-labelledby={heading} className="detail-dialog">
      <header className="mb-5 flex items-start justify-between gap-4 border-b border-line pb-4">
        <h2 id={heading} className="break-words font-display text-3xl font-semibold">{title}</h2>
        <form method="dialog"><button className="rounded-lg border border-line px-3 py-2" aria-label="Close details">Close</button></form>
      </header>
      {children}
    </dialog>
  </>;
}
