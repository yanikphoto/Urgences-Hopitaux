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
// iOS hint dismissal lasts for the current browser session only (sessionStorage),
// so the install hint comes back the next time the link is opened.
const IOS_HINT_SESSION_KEY = "qc_er_ios_hint_dismissed_session";
const DISMISS_DAYS = 30;

type Mode = "none" | "android" | "ios" | "ios-inapp";

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent || "";
  const iPadOsDesktopUa = /macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/i.test(ua) || iPadOsDesktopUa;
}

// In-app browsers (Messenger, Facebook, Instagram, WhatsApp, etc.) can't add to the Home Screen.
function isIosInAppBrowser() {
  const ua = navigator.userAgent || "";
  return /FBAN|FBAV|FB_IAB|FBIOS|Instagram|WhatsApp|Messenger|Line\/|Twitter|GSA\/|Snapchat|LinkedInApp|Pinterest|TikTok|Bytedance/i.test(
    ua
  );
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
  const [mode, setMode] = useState<Mode>("none");

  // Register the service worker (production only, to keep dev hot-reload clean).
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((registration) => registration.update())
        .catch(() => {});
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
      let dismissedThisSession = false;
      try {
        dismissedThisSession = sessionStorage.getItem(IOS_HINT_SESSION_KEY) === "1";
      } catch {}
      if (!dismissedThisSession) {
        const next: Mode = isIosInAppBrowser() ? "ios-inapp" : "ios";
        timer = window.setTimeout(() => setMode(next), 800);
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const dismiss = () => {
    try {
      if (mode === "ios" || mode === "ios-inapp") sessionStorage.setItem(IOS_HINT_SESSION_KEY, "1");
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
  const isIosMode = mode === "ios" || mode === "ios-inapp";
  const title = isIosMode ? t.installIosTitle : t.installTitle;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={title}
      className="fixed inset-x-3 z-50 mx-auto max-w-md rounded-3xl border-2 border-[#FFD60A] bg-[#0B1220] p-5 text-white shadow-[0_18px_50px_rgba(0,0,0,0.55)] ring-1 ring-black/30 dark:border-[#0B1220] dark:bg-[#FFD60A] dark:text-[#0B1220] dark:shadow-[0_18px_50px_rgba(0,0,0,0.7)] dark:ring-white/40"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 76px)" }}
    >
      <div className="flex items-start gap-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-14 w-14 shrink-0 rounded-2xl shadow-md" />
        <div className="min-w-0 flex-1">
          <p className="text-xl font-extrabold leading-tight text-white dark:text-[#0B1220]">{title}</p>
          {mode === "ios-inapp" ? (
            <p className="mt-1.5 text-base leading-snug text-slate-200 dark:text-[#1F2937]">{t.installIosInApp}</p>
          ) : mode === "ios" ? (
            <p className="mt-1.5 text-base leading-snug text-slate-200 dark:text-[#1F2937]">
              {t.installIosStep1}{" "}
              <Share className="inline h-5 w-5 -translate-y-0.5 text-[#5EEAD4] dark:text-[#0B1220]" aria-label="Share" />{" "}
              {t.installIosStep2}{" "}
              <SquarePlus className="inline h-5 w-5 -translate-y-0.5 text-[#5EEAD4] dark:text-[#0B1220]" aria-hidden="true" />{" "}
              <strong className="font-extrabold text-white dark:text-[#0B1220]">{t.installIosAction}</strong>.
            </p>
          ) : (
            <p className="mt-1.5 text-base leading-snug text-slate-200 dark:text-[#1F2937]">{t.installBody}</p>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t.close}
          className="-mr-2 -mt-2 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15 dark:text-[#0B1220] dark:hover:bg-black/10"
        >
          <X className="h-6 w-6" />
        </button>
      </div>
      {mode === "android" && (
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={dismiss}
            className="min-h-12 flex-1 rounded-full border-2 border-white/70 px-4 text-lg font-bold text-white hover:bg-white/10 dark:border-[#0B1220] dark:text-[#0B1220] dark:hover:bg-black/10"
          >
            {t.installLater}
          </button>
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#FFD60A] px-4 text-lg font-extrabold text-[#0B1220] shadow-md hover:bg-[#FFE14D] dark:bg-[#0B1220] dark:text-[#FFD60A] dark:hover:bg-[#1E293B]"
          >
            <Download className="h-5 w-5" />
            {t.installAction}
          </button>
        </div>
      )}
    </div>
  );
}
