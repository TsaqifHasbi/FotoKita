"use client";

import { useEffect, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";

interface StudioPopoverProps {
  id: string;
  open: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/**
 * Non-blocking studio settings sheet docked beside the camera stage on desktop
 * and anchored at the bottom on mobile so live filters and pose alignment stay visible.
 */
export default function StudioPopover({
  id,
  open,
  onClose,
  triggerRef,
  title,
  subtitle,
  children,
}: StudioPopoverProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, triggerRef]);

  if (!open) return null;

  const handleClose = () => {
    onClose();
    triggerRef.current?.focus();
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={handleClose}
        className="fixed inset-0 z-40 bg-slate-950/15 lg:bg-transparent"
      />
      <div
        id={id}
        role="dialog"
        aria-modal="false"
        aria-labelledby={`${id}-title`}
        className="fixed inset-x-3 bottom-3 z-50 flex max-h-[75vh] flex-col rounded-2xl border border-slate-300 bg-white shadow-[0_24px_56px_-16px_rgba(15,23,42,0.28)] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[400px] lg:top-20 lg:bottom-auto lg:max-h-[calc(100vh-6rem)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <h2 id={`${id}-title`} className="text-base font-extrabold text-slate-900">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={`Tutup ${title}`}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </>
  );
}
