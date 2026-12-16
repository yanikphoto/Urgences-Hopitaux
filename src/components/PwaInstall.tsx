"use client";

import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import type { Language } from "@/lib/types";
import { getCopy } from "@/lib/i18n";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const DISMISS_KEY = "qc_er_install_dismissed_at";
const IOS_HINT_KEY = "qc_er_ios_hint_seen";
const DISMISS_DAYS = 30;

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function PwaInstall({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<"none" | "android" | "ios">("none");

  // Register the service worker (production only, to keep dev hot-reload clean).
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  useEffect(() => {
    if (isStandalone()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      if (!recentlyDismissed()) setMode("android");
    };
    const onInstalled = () => {
      setDeferred(null);
      setMode("none");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    let timer: number | undefined;
    if (isIos()) {
      let seen = false;
      try {
        seen = localStorage.getItem(IOS_HINT_KEY) === "1";
      } catch {}
      if (!seen) timer = window.setTimeout(() => setMode("ios"), 2500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const dismiss = () => {
    try {
      if (mode === "ios") localStorage.setItem(IOS_HINT_KEY, "1");
      else localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
    setMode("none");
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    setDeferred(null);
    setMode("none");
    if (choice?.outcome === "dismissed") {
      try {
        localStorage.setItem(DISMISS_KEY, String(Date.now()));
      } catch {}
    }
  };

  if (mode === "none") return null;
  const title = mode === "ios" ? t.installIosTitle : t.installTitle;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={title}
      className="fixed inset-x-3 z-50 mx-auto max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text-strong)]">{title}</p>
          {mode === "ios" ? (
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {t.installIosStep1}{" "}
              <Share className="inline h-4 w-4 -translate-y-0.5 text-[var(--accent-primary)]" aria-label="Share" />{" "}
              {t.installIosStep2}{" "}
              <SquarePlus className="inline h-4 w-4 -translate-y-0.5 text-[var(--accent-primary)]" aria-hidden="true" />{" "}
              <strong className="text-[var(--text-primary)]">{t.installIosAction}</strong>.
            </p>
          ) : (
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{t.installBody}</p>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t.close}
          className="-m-1 rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {mode === "android" && (
        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="rounded-full px-4 py-2 text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)]"
          >
            {t.installLater}
          </button>
          <button
            type="button"
            onClick={install}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white shadow-sm"
          >
            <Download className="h-4 w-4" />
            {t.installAction}
          </button>
        </div>
      )}
    </div>
  );
}
