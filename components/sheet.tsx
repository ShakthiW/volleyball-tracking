"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { DialogLink, useCloseOnBack } from "./nav";
import { Button, IconButton } from "./ui";

/**
 * A bottom sheet built on the native <dialog>: the browser traps focus inside, Escape and the back gesture close it,
 * and focus returns to the control that opened it.
 */
export function Sheet({ title, onClose, children, description }: { title: string; onClose: () => void; children: ReactNode; description?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useCloseOnBack(onClose);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="sheet m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-surface p-0 text-ink backdrop:bg-black/55 sm:mx-auto sm:mb-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="sheet-title" className="font-display text-2xl font-bold leading-tight">{title}</h2>
            {description && <div className="mt-1 text-sm text-muted">{description}</div>}
          </div>
          <IconButton icon="close" label="Close" onClick={onClose} className="-mr-2 -mt-1" />
        </div>
        {children}
      </div>
    </dialog>
  );
}

export type Action = { label: string; icon: IconName; onSelect?: () => void; href?: string; download?: boolean; danger?: boolean; hint?: string };

/** The actions for one item (a match, a team), as a list in a bottom sheet. */
export function ActionSheet({ title, description, actions, onClose }: { title: string; description?: ReactNode; actions: Action[]; onClose: () => void }) {
  const row = (danger?: boolean) =>
    `flex min-h-13 w-full items-center gap-3 rounded-lg px-3 py-2 text-left font-semibold transition-colors duration-150 ${danger ? "text-opp active:bg-opp/10" : "active:bg-bg"}`;
  return (
    <Sheet title={title} description={description} onClose={onClose}>
      <ul className="-mx-1 space-y-0.5">
        {actions.map((a) => {
          const inner = (
            <>
              <Icon name={a.icon} size={22} className={a.danger ? "" : "text-muted"} />
              <span className="min-w-0 flex-1">
                <span className="block">{a.label}</span>
                {a.hint && <span className="block text-xs font-normal text-muted">{a.hint}</span>}
              </span>
            </>
          );
          return (
            <li key={a.label}>
              {a.href ? (
                a.download ? (
                  <a href={a.href} download className={row(a.danger)} onClick={onClose}>{inner}</a>
                ) : (
                  <DialogLink href={a.href} className={row(a.danger)} onClick={onClose}>{inner}</DialogLink>
                )
              ) : (
                <button className={row(a.danger)} onClick={a.onSelect}>{inner}</button>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

/** Asks before something that cannot be undone. The confirm button names the action, never just "OK". */
export function ConfirmSheet({ title, children, confirm, onConfirm, onClose, pending }: { title: string; children: ReactNode; confirm: string; onConfirm: () => void; onClose: () => void; pending?: boolean }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="text-muted">{children}</div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={onClose} autoFocus>Cancel</Button>
        <Button variant="danger" icon="trash" loading={pending} onClick={onConfirm}>{confirm}</Button>
      </div>
    </Sheet>
  );
}
