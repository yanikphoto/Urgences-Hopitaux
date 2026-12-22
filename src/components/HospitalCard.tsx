"use client";

import type { HospitalLiveStatus, Language, SpecialtyTag, UserLocation, WaitCategory } from "@/lib/types";
import { getCopy } from "@/lib/i18n";
import { buildGoogleMapsDirectionsUrl, formatPhoneHref } from "@/lib/geo";
import { Icon } from "./Icons";

interface HospitalCardProps {
  hospital: HospitalLiveStatus & { distanceKm?: number | null; driveMinutes?: number | null };
  lang: Language;
  userLocation: UserLocation | null;
  isPro: boolean;
  alertHours?: number;
  onOpen: (id: string) => void;
}

const CATEGORY_STYLES: Record<
  WaitCategory,
  { bar: string; cardTint: string; cardBorder: string; badgeBg: string; badgeText: string; badgeBorder: string; dot: string }
> = {
  green: {
    bar: "bg-[#00BC7D] dark:bg-[#00D492]",
    cardTint: "bg-[rgba(0,189,123,0.12)] dark:bg-[rgba(0,188,128,0.15)]",
    cardBorder: "border-[rgba(0,187,124,0.25)] dark:border-[rgba(0,211,143,0.25)]",
    badgeBg: "bg-[rgba(0,188,128,0.15)] dark:bg-[rgba(0,187,123,0.22)]",
    badgeText: "text-[#006045] dark:text-[#A4F4CF]",
    badgeBorder: "border-[rgba(0,189,126,0.35)] dark:border-[rgba(0,212,146,0.35)]",
    dot: "bg-[#00BC7D]",
  },
  yellow: {
    bar: "bg-[#FFB900]",
    cardTint: "bg-[rgba(255,188,0,0.15)]",
    cardBorder: "border-[rgba(252,152,0,0.30)] dark:border-[rgba(255,188,0,0.30)]",
    badgeBg: "bg-[rgba(255,187,0,0.22)]",
    badgeText: "text-[#7B3306] dark:text-[#FEE685]",
    badgeBorder: "border-[rgba(252,152,0,0.40)] dark:border-[rgba(255,185,0,0.40)]",
    dot: "bg-[#FFB900]",
  },
  red: {
    bar: "bg-[#FB2C36] dark:bg-[#FF6467]",
    cardTint: "bg-[rgba(255,41,58,0.12)] dark:bg-[rgba(248,47,54,0.15)]",
    cardBorder: "border-[rgba(251,44,56,0.25)] dark:border-[rgba(255,100,104,0.25)]",
    badgeBg: "bg-[rgba(249,44,56,0.16)] dark:bg-[rgba(250,46,55,0.22)]",
    badgeText: "text-[#9F0712] dark:text-[#FFC9C9]",
    badgeBorder: "border-[rgba(252,43,54,0.35)] dark:border-[rgba(255,100,103,0.35)]",
    dot: "bg-[#FB2C36]",
  },
  gray: {
    bar: "bg-[#90A1B9] dark:bg-[#62748E]",
    cardTint: "bg-[rgba(98,118,137,0.10)] dark:bg-[rgba(148,165,181,0.12)]",
    cardBorder: "border-[rgba(143,159,183,0.25)] dark:border-[rgba(100,116,143,0.25)]",
    badgeBg: "bg-[rgba(99,115,140,0.12)] dark:bg-[rgba(144,161,183,0.18)]",
    badgeText: "text-[#314158] dark:text-[#E2E8F0]",
    badgeBorder: "border-[rgba(143,160,186,0.35)] dark:border-[rgba(97,115,143,0.35)]",
    dot: "bg-[#90A1B9]",
  },
};

const SPEC_STYLES: Record<SpecialtyTag, string> = {
  ped: "bg-[#CCFBF1] text-[#0F766E] dark:bg-[rgba(45,212,191,0.22)] dark:text-[#5EEAD4]",
  trauma: "bg-[#FEF3C7] text-[#B45309] dark:bg-[rgba(251,191,36,0.22)] dark:text-[#FCD34D]",
  mat: "bg-[#FFE4E6] text-[#BE123C] dark:bg-[rgba(251,113,133,0.22)] dark:text-[#FDA4AF]",
};

function formatMinutes(minutes: number | null, lang: Language): string {
  if (minutes == null) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

export function HospitalCard({
  hospital,
  lang,
  userLocation,
  isPro,
  alertHours,
  onOpen,
}: HospitalCardProps) {
  const t = getCopy(lang);
  const styles = CATEGORY_STYLES[hospital.waitCategory];
  const mapsUrl = buildGoogleMapsDirectionsUrl(hospital, userLocation);
  const telHref = formatPhoneHref(hospital.erPhone);
  const specLabel = (tag: SpecialtyTag) =>
    tag === "ped" ? t.specPed : tag === "trauma" ? t.specTrauma : t.specMat;
  const total =
    hospital.driveMinutes != null && hospital.waitMinutes != null
      ? hospital.driveMinutes + hospital.waitMinutes
      : null;

  return (
    <article
      className={`relative overflow-hidden rounded-2xl border bg-[var(--bg-surface)] shadow-xs ${styles.cardBorder}`}
    >
      <div className={`pointer-events-none absolute inset-0 ${styles.cardTint}`} aria-hidden="true" />
      <div className={`absolute inset-y-0 left-0 w-1.5 ${styles.bar}`} aria-hidden="true" />

      <div className="relative z-10 p-4 pl-5">
        <button type="button" onClick={() => onOpen(hospital.id)} className="w-full text-left">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold leading-snug text-[var(--text-strong)]">{hospital.name}</h3>
              <div className="mt-1 flex items-center gap-1 text-xs text-[var(--text-muted)]">
                <Icon name="pin" size={13} />
                <span>{hospital.address}</span>
              </div>
              {hospital.distanceKm != null && (
                <div className="mt-1.5 inline-flex items-center rounded-full bg-[#D6EEF7]/65 px-2.5 py-0.5 text-xs font-semibold text-[#0F6E9B] dark:bg-[#1C6D75]/45 dark:text-[#6BAFB6]">
                  {hospital.distanceKm.toFixed(1)} {t.kmUnit}
                </div>
              )}
              {isPro && alertHours != null && (
                <div className="mt-1.5 flex items-center gap-1 text-xs font-bold text-[#0F6E9B] dark:text-[#6BAFB6]">
                  <Icon name="bell" size={13} />
                  {t.alertActive} {"<"} {alertHours} h
                </div>
              )}
            </div>
            <div className={`shrink-0 rounded-2xl border px-3 py-2 text-right ${styles.badgeBg} ${styles.badgeBorder}`}>
              <div className="flex items-center justify-end gap-1.5">
                <span className={`h-2 w-2 rounded-full ${styles.dot}`} />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t.wait}</span>
              </div>
              <div className={`mt-0.5 flex items-center justify-end gap-1 text-base font-bold tabular-nums ${styles.badgeText}`}>
                <Icon name="clock" size={16} />
                <span>{hospital.waitDisplay ?? t.waitUnavailable}</span>
              </div>
            </div>
          </div>
        </button>

        {isPro && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/70 px-2.5 py-2 dark:bg-[#0F2A32]/45">
            <div className="flex-1 text-center">
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">{t.drive}</div>
              <div className="text-[15px] font-bold text-[var(--text-strong)]">
                {hospital.driveMinutes != null ? formatMinutes(hospital.driveMinutes, lang) : "—"}
              </div>
            </div>
            <div className="font-bold text-[var(--text-muted)]">+</div>
            <div className="flex-1 text-center">
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">{t.wait}</div>
              <div className={`text-[15px] font-bold ${styles.badgeText}`}>
                {hospital.waitMinutes != null ? formatMinutes(hospital.waitMinutes, lang) : "—"}
              </div>
            </div>
            <div className="font-bold text-[var(--text-muted)]">=</div>
            <div className="flex-[1.2] rounded-lg bg-[var(--bg-surface)] px-1 py-0.5 text-center">
              <div className="text-[11px] font-bold text-[#0F6E9B] dark:text-[#6BAFB6]">{t.total}</div>
              <div className="text-[17px] font-extrabold text-[#0F6E9B] dark:text-[#6BAFB6]">
                {total != null ? formatMinutes(total, lang) : "—"}
              </div>
            </div>
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {hospital.stretcherOccupancyPct != null && (
            <span className="rounded-full bg-[#D6EEF7] px-2 py-0.5 text-xs font-semibold text-[#0F6E9B] dark:bg-[#1C6D75]/45 dark:text-[#6BAFB6]">
              {t.occ} {hospital.stretcherOccupancyPct} %
            </span>
          )}
          {isPro &&
            hospital.specialties.map((tag) => (
              <span key={tag} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${SPEC_STYLES[tag]}`}>
                {specLabel(tag)}
              </span>
            ))}
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F6E9B] px-3 py-2.5 text-xs font-semibold text-white dark:bg-[#2E8E97]"
          >
            <Icon name="nav" size={16} />
            <span>{t.directions}</span>
          </a>
          {telHref ? (
            <a
              href={telHref}
              className="flex min-h-[44px] flex-col items-center justify-center rounded-xl border border-[#19A89D]/45 bg-white/75 px-3 py-2 text-center text-[#0F6E9B] dark:border-[#6BAFB6]/40 dark:bg-[#0F2A32]/60 dark:text-[#E2E8F0]"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <Icon name="phone" size={16} />
                <span>{hospital.phoneSource === "er" ? t.callEr : t.callMain}</span>
              </span>
              {hospital.erPhoneDisplay && (
                <span className="text-[11px] opacity-80 tabular-nums">
                  {hospital.erPhoneDisplay}
                  {hospital.erPhoneExtension ? ` (${t.ext} ${hospital.erPhoneExtension})` : ""}
                </span>
              )}
            </a>
          ) : (
            <div className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]">
              <Icon name="phone" size={16} />
              <span>{t.phoneUnavailable}</span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpen(hospital.id)}
          className="mt-2 text-[13px] font-bold text-[#0F6E9B] dark:text-[#6BAFB6]"
        >
          {t.detailsShow} ›
        </button>
      </div>
    </article>
  );
}
