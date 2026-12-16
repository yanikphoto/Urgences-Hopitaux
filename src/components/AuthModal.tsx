"use client";

import { useState } from "react";
import {
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { LogOut, UserCheck, X } from "lucide-react";
import type { Language } from "@/lib/types";
import { getCopy } from "@/lib/i18n";
import {
  createSocialProvider,
  getFirebaseClients,
  isFirebaseConfigured,
  type SocialProviderId,
} from "@/lib/firebase";

interface AuthModalProps {
  open: boolean;
  lang: Language;
  user: User | null;
  onClose: () => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.971h-1.514c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z"
      />
    </svg>
  );
}

function XIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4.5 w-4.5 shrink-0 fill-current"
      aria-hidden="true"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function AuthModal({ open, lang, user, onClose }: AuthModalProps) {
  const [busyProvider, setBusyProvider] = useState<SocialProviderId | "signout" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;
  const t = getCopy(lang);

  const handleSocialLogin = async (providerId: SocialProviderId) => {
    const { auth } = getFirebaseClients();
    if (!auth) {
      setErrorMsg(t.authNotConfigured);
      return;
    }

    setBusyProvider(providerId);
    setErrorMsg(null);
    const provider = createSocialProvider(providerId);

    try {
      await signInWithPopup(auth, provider);
      onClose();
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";

      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch {
          setErrorMsg(t.authPopupBlocked);
        }
      } else if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setErrorMsg(t.authErrorGeneric);
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSignOut = async () => {
    const { auth } = getFirebaseClients();
    if (!auth) return;
    setBusyProvider("signout");
    setErrorMsg(null);
    try {
      await signOut(auth);
      onClose();
    } catch {
      setErrorMsg(t.authErrorGeneric);
    } finally {
      setBusyProvider(null);
    }
  };

  const initials = (user?.displayName || user?.email || "U")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="auth-modal-title"
              className="text-lg font-bold text-[var(--text-strong)]"
            >
              {user ? t.account : t.authModalTitle}
            </h2>
            {!user && (
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {t.authModalSubtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {user ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5">
              {user.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.photoURL}
                  alt={user.displayName || "User avatar"}
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0F6E9B] dark:bg-[#2E8E97] text-sm font-bold text-white">
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t.authSignedInAs}
                </div>
                <div className="truncate text-sm font-bold text-[var(--text-strong)]">
                  {user.displayName || user.email || t.account}
                </div>
                {user.email && user.displayName && (
                  <div className="truncate text-xs text-[var(--text-muted)]">
                    {user.email}
                  </div>
                )}
              </div>
              <UserCheck className="h-5 w-5 shrink-0 text-[#19A89D] dark:text-[#6BAFB6]" />
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {t.authSyncedNote}
            </p>

            {errorMsg && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              disabled={busyProvider === "signout"}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-5 py-3 text-sm font-semibold text-[var(--text-strong)] hover:opacity-90 disabled:opacity-50 transition-all"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.signOut}</span>
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            {!isFirebaseConfigured && (
              <div className="rounded-2xl border border-amber-500/30 bg-[#F5E6D3]/60 dark:bg-[#3A4B52]/70 p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                {t.authNotConfigured}
              </div>
            )}

            <button
              type="button"
              onClick={() => handleSocialLogin("google")}
              disabled={busyProvider !== null || !isFirebaseConfigured}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-sm font-semibold text-[var(--text-strong)] hover:bg-[var(--bg-surface-alt)] disabled:opacity-50 transition-colors"
            >
              <GoogleIcon />
              <span>{t.continueGoogle}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSocialLogin("facebook")}
              disabled={busyProvider !== null || !isFirebaseConfigured}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-sm font-semibold text-[var(--text-strong)] hover:bg-[var(--bg-surface-alt)] disabled:opacity-50 transition-colors"
            >
              <FacebookIcon />
              <span>{t.continueFacebook}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSocialLogin("x")}
              disabled={busyProvider !== null || !isFirebaseConfigured}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-sm font-semibold text-[var(--text-strong)] hover:bg-[var(--bg-surface-alt)] disabled:opacity-50 transition-colors"
            >
              <XIcon />
              <span>{t.continueX}</span>
            </button>

            {errorMsg && (
              <p className="pt-1 text-xs font-medium text-red-600 dark:text-red-400">
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
