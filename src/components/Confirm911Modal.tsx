"use client";

import { PhoneCall, X, ShieldAlert } from "lucide-react";
import type { Language } from "@/lib/types";
import { getCopy } from "@/lib/i18n";

interface Confirm911ModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
}

export function Confirm911Modal({ open, lang, onClose }: Confirm911ModalProps) {
  if (!open) return null;
  const t = getCopy(lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-911-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 shadow-2xl transition-transform"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B83B3B]/15 text-[#B83B3B] dark:bg-[#9E3838]/25 dark:text-[#E07A7A]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2
              id="modal-911-title"
              className="text-lg font-bold text-[var(--text-strong)]"
            >
              {t.confirm911Title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === "fr" ? "Fermer" : "Close"}
            className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[var(--text-primary)]">
          {t.confirm911Body}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <a
            href="tel:911"
            onClick={onClose}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#B83B3B] dark:bg-[#9E3838] px-5 py-3.5 text-base font-semibold text-white/95 shadow-sm hover:bg-[#9E3131] dark:hover:bg-[#8A2F2F] active:scale-[0.99] transition-all"
          >
            <PhoneCall className="h-5 w-5" />
            <span>{t.confirm911Action}</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="flex w-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-5 py-3 text-sm font-semibold text-[var(--text-strong)] hover:opacity-90 active:scale-[0.99] transition-all"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
