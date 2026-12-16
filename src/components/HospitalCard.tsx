"use client";

import { useState } from "react";
import {
  MapPin,
  Navigation,
  Phone,
  ChevronDown,
  ChevronUp,
  Clock,
  Star,
} from "lucide-react";
import type { HospitalLiveStatus, Language, UserLocation, WaitCategory } from "@/lib/types";
import { getCopy } from "@/lib/i18n";
import { buildGoogleMapsDirectionsUrl, formatPhoneHref } from "@/lib/geo";

interface HospitalCardProps {
  hospital: HospitalLiveStatus & { distanceKm?: number | null };
  lang: Language;
  userLocation: UserLocation | null;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
}

const CATEGORY_STYLES: Record<
  WaitCategory,
  {
    bar: string;
    cardTint: string;
    cardBorder: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    dot: string;
  }
> = {
  green: {
    bar: "bg-emerald-500 dark:bg-emerald-400",
    cardTint: "bg-emerald-500/12 dark:bg-emerald-500/15",
    cardBorder: "border-emerald-500/25 dark:border-emerald-400/25",
    badgeBg: "bg-emerald-500/15 dark:bg-emerald-500/22",
    badgeText: "text-emerald-800 dark:text-emerald-200",
    badgeBorder: "border-emerald-500/35 dark:border-emerald-400/35",
    dot: "bg-emerald-500",
  },
  yellow: {
    bar: "bg-amber-400 dark:bg-amber-400",
    cardTint: "bg-amber-400/15 dark:bg-amber-400/15",
    cardBorder: "border-amber-500/30 dark:border-amber-400/30",
    badgeBg: "bg-amber-400/22 dark:bg-amber-400/22",
    badgeText: "text-amber-900 dark:text-amber-200",
    badgeBorder: "border-amber-500/40 dark:border-amber-400/40",
    dot: "bg-amber-400",
  },
  red: {
    bar: "bg-red-500 dark:bg-red-400",
    cardTint: "bg-red-500/12 dark:bg-red-500/15",
    cardBorder: "border-red-500/25 dark:border-red-400/25",
    badgeBg: "bg-red-500/16 dark:bg-red-500/22",
    badgeText: "text-red-800 dark:text-red-200",
    badgeBorder: "border-red-500/35 dark:border-red-400/35",
    dot: "bg-red-500",
  },
  gray: {
    bar: "bg-slate-400 dark:bg-slate-500",
    cardTint: "bg-slate-500/10 dark:bg-slate-400/12",
    cardBorder: "border-slate-400/25 dark:border-slate-500/25",
    badgeBg: "bg-slate-500/12 dark:bg-slate-400/18",
    badgeText: "text-slate-700 dark:text-slate-200",
    badgeBorder: "border-slate-400/35 dark:border-slate-500/35",
    dot: "bg-slate-400",
  },
};

export function HospitalCard({
  hospital,
  lang,
  userLocation,
  isFavorite,
  onToggleFavorite,
}: HospitalCardProps) {
  const [expanded, setExpanded] = useState(false);
  const t = getCopy(lang);
  const styles = CATEGORY_STYLES[hospital.waitCategory];
  const mapsUrl = buildGoogleMapsDirectionsUrl(hospital, userLocation);
  const telHref = formatPhoneHref(hospital.erPhone);

  const hasDetails =
    hospital.peopleWaitingDoctor != null ||
    hospital.totalPatientsInEr != null ||
    hospital.stretcherOccupancyPct != null ||
    hospital.avgWaitingRoomStay != null ||
    hospital.avgStretcherStay != null;

  return (
    <article
      className={`relative overflow-hidden rounded-2xl border bg-[var(--bg-surface)] shadow-xs transition-shadow hover:shadow-md ${
        styles.cardBorder
      } ${
        isFavorite
          ? "ring-1 ring-amber-400/60 dark:ring-amber-400/45"
          : ""
      }`}
    >
      {/* Full-card status tint (12–15% opacity) */}
      <div
        className={`pointer-events-none absolute inset-0 ${styles.cardTint}`}
        aria-hidden="true"
      />

      {/* Left color-coded status accent bar */}
      <div
        className={`absolute inset-y-0 left-0 w-1.5 ${styles.bar}`}
        aria-hidden="true"
      />

      <div className="relative z-10 p-4 pl-5">
        {/* Header: Hospital name + Star favorite + Wait time badge */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-1.5">
              <h3 className="text-[15px] sm:text-base font-bold leading-snug text-[var(--text-strong)]">
                {hospital.name}
              </h3>
              <button
                type="button"
                onClick={() => onToggleFavorite(hospital.id)}
                aria-label={isFavorite ? t.favoriteRemove : t.favoriteAdd}
                aria-pressed={isFavorite}
                title={isFavorite ? t.favoriteRemove : t.favoriteAdd}
                className="mt-0.5 shrink-0 rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] transition-colors"
              >
                <Star
                  className={`h-4 w-4 transition-colors ${
                    isFavorite
                      ? "fill-amber-400 text-amber-500 dark:fill-amber-400 dark:text-amber-400"
                      : "text-[var(--text-muted)] hover:text-amber-500"
                  }`}
                />
              </button>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 opacity-75" />
                <span>{hospital.address}</span>
              </span>
              {hospital.region && (
                <span className="opacity-75">· {hospital.region}</span>
              )}
            </div>

            {hospital.distanceKm != null && (
              <div className="mt-1.5 inline-flex items-center rounded-full bg-[var(--bg-tint-blue)]/65 dark:bg-[#1C6D75]/45 px-2.5 py-0.5 text-xs font-semibold text-[#0F6E9B] dark:text-[#6BAFB6]">
                {hospital.distanceKm.toFixed(1)} {t.kmUnit}
              </div>
            )}
          </div>

          {/* Wait Time Pill */}
          <div
            className={`shrink-0 rounded-2xl border px-3 py-2 text-right ${styles.badgeBg} ${styles.badgeBorder}`}
          >
            <div className="flex items-center justify-end gap-1.5">
              <span className={`h-2 w-2 rounded-full ${styles.dot}`} />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === "fr" ? "Attente" : "Wait"}
              </span>
            </div>
            <div
              className={`mt-0.5 flex items-center justify-end gap-1 text-base sm:text-lg font-bold tabular-nums ${styles.badgeText}`}
            >
              <Clock className="h-4 w-4 shrink-0 opacity-80" />
              <span>
                {hospital.waitDisplay ?? t.waitUnavailable}
              </span>
            </div>
          </div>
        </div>

        {/* Action buttons: Maps Directions & Call ER */}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F6E9B] dark:bg-[#2E8E97] px-3 py-2.5 text-xs sm:text-sm font-semibold text-white hover:opacity-95 active:scale-[0.99] transition-all"
          >
            <Navigation className="h-4 w-4 shrink-0" />
            <span>{t.directions}</span>
          </a>

          {telHref ? (
            <a
              href={telHref}
              className="flex min-h-[44px] flex-col items-center justify-center rounded-xl border border-[#19A89D]/45 dark:border-[#6BAFB6]/40 bg-white/75 dark:bg-[#0F2A32]/60 px-3 py-2 text-center text-[#0F6E9B] dark:text-[#E2E8F0] hover:bg-white/95 dark:hover:bg-[#0F2A32]/85 active:scale-[0.99] transition-all"
            >
              <span className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
                <Phone className="h-4 w-4 shrink-0" />
                <span>
                  {hospital.phoneSource === "er" ? t.callEr : t.callMain}
                </span>
              </span>
              {hospital.erPhoneDisplay && (
                <span className="text-[11px] opacity-80 tabular-nums">
                  {hospital.erPhoneDisplay}
                  {hospital.erPhoneExtension
                    ? ` (${t.ext} ${hospital.erPhoneExtension})`
                    : ""}
                </span>
              )}
            </a>
          ) : (
            <div className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]">
              <Phone className="h-4 w-4 shrink-0 opacity-60" />
              <span>{t.phoneUnavailable}</span>
            </div>
          )}
        </div>

        {/* Optional expandable occupancy/capacity details */}
        {hasDetails && (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-strong)] transition-colors"
            >
              <span>{expanded ? t.detailsHide : t.detailsShow}</span>
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {expanded && (
              <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-surface-alt)] p-3 text-xs">
                {hospital.peopleWaitingDoctor != null && (
                  <div>
                    <div className="text-[var(--text-muted)]">
                      {t.peopleWaiting}
                    </div>
                    <div className="mt-0.5 font-semibold text-[var(--text-strong)] tabular-nums">
                      {hospital.peopleWaitingDoctor}
                    </div>
                  </div>
                )}
                {hospital.totalPatientsInEr != null && (
                  <div>
                    <div className="text-[var(--text-muted)]">{t.totalInEr}</div>
                    <div className="mt-0.5 font-semibold text-[var(--text-strong)] tabular-nums">
                      {hospital.totalPatientsInEr}
                    </div>
                  </div>
                )}
                {hospital.stretcherOccupancyPct != null && (
                  <div>
                    <div className="text-[var(--text-muted)]">
                      {t.stretcherOccupancy}
                    </div>
                    <div className="mt-0.5 font-semibold text-[var(--text-strong)] tabular-nums">
                      {hospital.stretcherOccupancyPct}%
                    </div>
                  </div>
                )}
                {hospital.avgWaitingRoomStay && (
                  <div>
                    <div className="text-[var(--text-muted)]">
                      {t.avgWaitingRoom}
                    </div>
                    <div className="mt-0.5 font-semibold text-[var(--text-strong)] tabular-nums">
                      {hospital.avgWaitingRoomStay}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
