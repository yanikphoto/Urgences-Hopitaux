"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AppTab,
  ErStatusResponse,
  HospitalLiveStatus,
  Language,
  RadiusFilter,
  SortMode,
  SpecialtyTag,
  ThemePreference,
  UserLocation,
} from "@/lib/types";
import { getCopy } from "@/lib/i18n";
import { buildGoogleMapsDirectionsUrl, calculateDistanceKm, formatPhoneHref } from "@/lib/geo";
import {
  loadChecklist,
  loadClosurePush,
  loadDoctors,
  loadPlaces,
  loadWaitAlerts,
  saveChecklist,
  saveClosurePush,
  saveDoctors,
  savePlaces,
  saveWaitAlerts,
  type SavedDoctor,
  type SavedPlace,
  type WaitAlertRule,
} from "@/lib/local-store";
import { getCurrentPosition, hapticLight, notifyLocal, requestPushPermission, shareText, syncStatusBar } from "@/lib/native";
import {
  getActiveEntitlement,
  purchasePlan,
  readPreviewTier,
  restorePurchases,
  shouldHidePreviewBar,
  writePreviewTier,
  type ProPlan,
} from "@/lib/purchases";
import { Confirm911Modal } from "./Confirm911Modal";
import { HospitalCard } from "./HospitalCard";
import { Icon, type IconName } from "./Icons";
import { PwaInstall } from "./PwaInstall";

const RADIUS_OPTIONS: Array<{ value: Exclude<RadiusFilter, null>; labelKey: "radius25" | "radius50" | "radius100" | "radiusOver100" }> = [
  { value: "25", labelKey: "radius25" },
  { value: "50", labelKey: "radius50" },
  { value: "100", labelKey: "radius100" },
  { value: "over100", labelKey: "radiusOver100" },
];

const GPS_OPT_OUT_KEY = "qc_er_gps_opt_out";

type HospitalRow = HospitalLiveStatus & { distanceKm?: number | null; driveMinutes?: number | null };

function formatMinutes(minutes: number | null): string {
  if (minutes == null) return "—";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
}

function pharmacyMapsUrl(hospital: HospitalLiveStatus): string {
  const q =
    hospital.lat != null && hospital.lng != null
      ? `pharmacie 24h @${hospital.lat},${hospital.lng}`
      : `pharmacie 24h ${hospital.address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function ErDashboard() {
  const [lang, setLang] = useState<Language>("fr");
  const [theme, setTheme] = useState<ThemePreference>("light");
  const [themeChosen, setThemeChosen] = useState(false);
  const [themeReady, setThemeReady] = useState(false);
  const [data, setData] = useState<ErStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<AppTab>("er");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [proHighlight, setProHighlight] = useState("");
  const [isPro, setIsPro] = useState(false);
  const [previewHidden, setPreviewHidden] = useState(true);
  const [previewTier, setPreviewTier] = useState<"free" | "pro">("free");
  const [purchaseNote, setPurchaseNote] = useState("");

  const [sortMode, setSortMode] = useState<SortMode>("waitTime");
  const [userSelectedSort, setUserSelectedSort] = useState(false);
  const [radiusFilter, setRadiusFilter] = useState<RadiusFilter>(null);
  const [specFilter, setSpecFilter] = useState<"all" | SpecialtyTag>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [driveMinutes, setDriveMinutes] = useState<Record<string, number>>({});

  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<"off" | "missing" | null>(null);
  const [postalInput, setPostalInput] = useState("");
  const [geocoding, setGeocoding] = useState(false);
  const [savedLocation, setSavedLocation] = useState<{ lat: number; lng: number; label: string } | null>(null);

  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [doctors, setDoctors] = useState<SavedDoctor[]>([]);
  const [alerts, setAlerts] = useState<WaitAlertRule[]>([]);
  const [closurePush, setClosurePush] = useState(false);
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false, false]);
  const [placeDraft, setPlaceDraft] = useState({ kind: "home" as SavedPlace["kind"], label: "", query: "" });
  const [placeMessage, setPlaceMessage] = useState<string | null>(null);
  const [placeSaving, setPlaceSaving] = useState(false);
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [placeEdit, setPlaceEdit] = useState({ label: "", query: "" });
  const [pendingDeletePlaceId, setPendingDeletePlaceId] = useState<string | null>(null);
  const [pendingDeleteDoctorId, setPendingDeleteDoctorId] = useState<string | null>(null);
  const [doctorDraft, setDoctorDraft] = useState({ name: "", specialty: "", phone: "", email: "" });
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [doctorEdit, setDoctorEdit] = useState({ name: "", specialty: "", phone: "", email: "" });

  const [newsItems, setNewsItems] = useState<Array<{ id: string; title: string; summary: string; source: string; url: string | null; kind: string }>>([]);
  const [closureItems, setClosureItems] = useState<typeof newsItems>([]);
  const [newsFallback, setNewsFallback] = useState(false);
  const [history, setHistory] = useState<{ status: string; hourly: Array<number | null>; message: string | null } | null>(null);

  const [show911Modal, setShow911Modal] = useState(false);
  const [prefsRestored, setPrefsRestored] = useState(false);
  const hasSavedLocationRef = useRef(false);
  const autoLocateDoneRef = useRef(false);
  const firedAlertsRef = useRef<Set<string>>(new Set());

  const t = getCopy(lang);

  const lockTap = (key: string) => {
    setTab("pro");
    setSelectedId(null);
    setProHighlight(key);
  };

  const goTab = (next: AppTab) => {
    setTab(next);
    setSelectedId(null);
    if (next !== "pro") setProHighlight("");
    window.scrollTo({ top: 0, left: 0 });
  };

  useEffect(() => {
    try {
      const savedLang = localStorage.getItem("qc_er_lang");
      if (savedLang === "fr" || savedLang === "en") setLang(savedLang);
      const savedTheme = localStorage.getItem("qc_er_theme");
      const deviceTheme: ThemePreference = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        setThemeChosen(true);
      } else {
        setTheme(deviceTheme);
        if (savedTheme) {
          setThemeChosen(true);
          localStorage.setItem("qc_er_theme", deviceTheme);
        }
      }
      setThemeReady(true);
      const savedLocRaw = localStorage.getItem("qc_er_saved_location");
      if (savedLocRaw) {
        const parsedLoc = JSON.parse(savedLocRaw) as { lat?: number; lng?: number; label?: string };
        if (typeof parsedLoc.lat === "number" && typeof parsedLoc.lng === "number" && typeof parsedLoc.label === "string") {
          const locObj = { lat: parsedLoc.lat, lng: parsedLoc.lng, label: parsedLoc.label };
          setSavedLocation(locObj);
          setUserLocation({ ...locObj, isGps: false });
          setSortMode("nearest");
          hasSavedLocationRef.current = true;
        }
      }
      setPlaces(loadPlaces());
      setDoctors(loadDoctors());
      setAlerts(loadWaitAlerts());
      setClosurePush(loadClosurePush());
      setChecks(loadChecklist());
      setPreviewHidden(shouldHidePreviewBar());
      setPreviewTier(readPreviewTier() ?? "free");
    } catch {
      // Ignore storage errors
    }
    setPrefsRestored(true);
  }, []);

  useEffect(() => {
    getActiveEntitlement(!previewHidden).then((ent) => setIsPro(ent.isPro));
  }, [previewHidden, previewTier]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("qc_er_lang", lang);
    } catch {}
  }, [lang]);

  useEffect(() => {
    if (!themeReady) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = (isDark: boolean) => {
      document.documentElement.classList.toggle("dark", isDark);
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
        meta.removeAttribute("media");
        meta.setAttribute("content", isDark ? "#0F2A32" : "#FBF9F6");
      });
      void syncStatusBar(isDark);
    };
    if (themeChosen) {
      applyTheme(theme === "dark");
      try {
        localStorage.setItem("qc_er_theme", theme);
      } catch {}
      return;
    }
    const followDevice = () => {
      setTheme(media.matches ? "dark" : "light");
      applyTheme(media.matches);
    };
    followDevice();
    media.addEventListener("change", followDevice);
    return () => media.removeEventListener("change", followDevice);
  }, [theme, themeChosen, themeReady]);

  const fetchLiveStatus = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/er-status?region=qc", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as ErStatusResponse;
      setData(json);
    } catch {
      setError("fetch_failed");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveStatus(false);
  }, [fetchLiveStatus]);

  useEffect(() => {
    fetch("/api/news?kind=news")
      .then((res) => res.json())
      .then((json) => {
        setNewsItems(json.items || []);
        setNewsFallback(Boolean(json.fallback));
      })
      .catch(() => setNewsFallback(true));
    fetch("/api/news?kind=closures")
      .then((res) => res.json())
      .then((json) => setClosureItems(json.items || []))
      .catch(() => setClosureItems([]));
  }, []);

  const handleLocateMe = useCallback(
    async (explicit = true) => {
      if (explicit) {
        try {
          sessionStorage.removeItem(GPS_OPT_OUT_KEY);
        } catch {}
        hasSavedLocationRef.current = false;
        setSavedLocation(null);
        try {
          localStorage.removeItem("qc_er_saved_location");
        } catch {}
      }
      setLocating(true);
      setLocationError(null);
      const pos = await getCurrentPosition();
      if (!pos) {
        setLocationError("off");
        setLocating(false);
        return;
      }
      setUserLocation({
        lat: pos.lat,
        lng: pos.lng,
        label: getCopy(lang).locationActiveGps,
        isGps: true,
      });
      if (explicit || !userSelectedSort) setSortMode("nearest");
      setLocating(false);
    },
    [lang, userSelectedSort]
  );

  useEffect(() => {
    if (!prefsRestored || autoLocateDoneRef.current) return;
    autoLocateDoneRef.current = true;
    if (hasSavedLocationRef.current) return;
    try {
      if (sessionStorage.getItem(GPS_OPT_OUT_KEY) === "1") return;
    } catch {}
    void handleLocateMe(false);
  }, [prefsRestored, handleLocateMe]);

  useEffect(() => {
    if (!isPro || !userLocation) return;
    const controller = new AbortController();
    fetch(`/api/drive-times?lat=${userLocation.lat}&lng=${userLocation.lng}&region=qc`, {
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((json) => {
        if (json.minutes) setDriveMinutes(json.minutes);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isPro, userLocation]);

  useEffect(() => {
    if (!isPro || !data) return;
    for (const rule of alerts) {
      const hospital = data.hospitals.find((h) => h.id === rule.hospitalId);
      if (!hospital || hospital.waitMinutes == null) continue;
      if (hospital.waitMinutes <= rule.thresholdHours * 60) {
        const key = `${rule.hospitalId}:${rule.thresholdHours}:${hospital.waitMinutes}`;
        if (firedAlertsRef.current.has(key)) continue;
        firedAlertsRef.current.add(key);
        void notifyLocal(
          lang === "fr" ? "Attente en baisse" : "Wait time dropped",
          `${hospital.name}: ${formatMinutes(hospital.waitMinutes)}`
        );
      }
    }
  }, [alerts, data, isPro, lang]);

  const handlePostalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = postalInput.trim();
    if (!q) return;
    setGeocoding(true);
    setLocationError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setLocationError("missing");
        return;
      }
      const loc = (await res.json()) as { lat: number; lng: number; label: string };
      const savedObj = { lat: loc.lat, lng: loc.lng, label: loc.label };
      setSavedLocation(savedObj);
      localStorage.setItem("qc_er_saved_location", JSON.stringify(savedObj));
      setUserLocation({ ...savedObj, isGps: false });
      setSortMode("nearest");
      setPostalInput("");
    } catch {
      setLocationError("missing");
    } finally {
      setGeocoding(false);
    }
  };

  const toggleTheme = () => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "light" : "dark");
    setThemeChosen(true);
  };

  const filteredHospitals = useMemo(() => {
    if (!data?.hospitals) return [];
    const q = searchQuery.trim().toLowerCase();
    const withDistance: HospitalRow[] = data.hospitals.map((h) => {
      const distanceKm =
        userLocation && h.lat != null && h.lng != null
          ? calculateDistanceKm(userLocation.lat, userLocation.lng, h.lat, h.lng)
          : null;
      return { ...h, distanceKm, driveMinutes: driveMinutes[h.id] ?? null };
    });

    const filtered = withDistance.filter((h) => {
      if (q) {
        const hay = `${h.name} ${h.address} ${h.region}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      // 25/50/100 km cap the list. "> 100 km" removes the cap and keeps every hospital,
      // including those closer than 100 km, so Distance sort still starts with the nearest.
      if (radiusFilter && radiusFilter !== "over100" && userLocation) {
        if (h.distanceKm == null) return false;
        if (radiusFilter === "25" && h.distanceKm > 25) return false;
        if (radiusFilter === "50" && h.distanceKm > 50) return false;
        if (radiusFilter === "100" && h.distanceKm > 100) return false;
      }
      if (isPro && specFilter !== "all" && !h.specialties.includes(specFilter)) return false;
      return true;
    });

    const effectiveSort: SortMode = !isPro && sortMode === "totalTime" ? "nearest" : sortMode;
    filtered.sort((a, b) => {
      if (effectiveSort === "nearest") {
        if (a.distanceKm != null && b.distanceKm != null && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
        if (a.distanceKm != null && b.distanceKm == null) return -1;
        if (a.distanceKm == null && b.distanceKm != null) return 1;
      } else if (effectiveSort === "totalTime") {
        const aTotal = a.driveMinutes != null && a.waitMinutes != null ? a.driveMinutes + a.waitMinutes : 99999;
        const bTotal = b.driveMinutes != null && b.waitMinutes != null ? b.driveMinutes + b.waitMinutes : 99999;
        if (aTotal !== bTotal) return aTotal - bTotal;
      } else {
        if (a.waitMinutes != null && b.waitMinutes != null && a.waitMinutes !== b.waitMinutes) return a.waitMinutes - b.waitMinutes;
        if (a.waitMinutes != null && b.waitMinutes == null) return -1;
        if (a.waitMinutes == null && b.waitMinutes != null) return 1;
      }
      return a.name.localeCompare(b.name, lang);
    });
    return filtered;
  }, [data, searchQuery, radiusFilter, sortMode, userLocation, lang, isPro, specFilter, driveMinutes]);

  const selected = selectedId ? filteredHospitals.find((h) => h.id === selectedId) || data?.hospitals.find((h) => h.id === selectedId) || null : null;

  useEffect(() => {
    if (!selectedId || !isPro) {
      setHistory(null);
      return;
    }
    fetch(`/api/snapshots?hospitalId=${encodeURIComponent(selectedId)}`)
      .then((res) => res.json())
      .then((json) => setHistory({ status: json.status, hourly: json.hourly || [], message: json.message }))
      .catch(() => setHistory({ status: "accumulating", hourly: [], message: t.historyWait }));
  }, [selectedId, isPro, t.historyWait]);

  const applyPreview = (tier: "free" | "pro") => {
    writePreviewTier(tier);
    setPreviewTier(tier);
    setIsPro(tier === "pro");
    if (tier === "free" && sortMode === "totalTime") setSortMode("nearest");
    if (tier === "free") setSpecFilter("all");
  };

  const handlePurchase = async (plan: ProPlan) => {
    try {
      const ent = await purchasePlan(plan);
      setIsPro(ent.isPro);
      setPurchaseNote(ent.isPro ? t.proActive : t.storeOnly);
    } catch {
      setPurchaseNote(t.storeOnly);
    }
  };

  const handleRestore = async () => {
    const ent = await restorePurchases();
    setIsPro(ent.isPro || (!previewHidden && previewTier === "pro"));
    setPurchaseNote(ent.isPro ? t.restoreOk : t.restoreNone);
  };

  const presetPlaceLabel = (kind: SavedPlace["kind"]) =>
    kind === "home" ? t.home : kind === "parents" ? t.parents : kind === "chalet" ? t.chalet : t.customPlace;

  const geocodePlace = async (query: string) => {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
    if (!res.ok) return null;
    return (await res.json()) as { lat: number; lng: number; label: string };
  };

  const saveCurrentPlace = async () => {
    const typed = placeDraft.query.trim() || (!userLocation ? placeDraft.label.trim() : "");
    const query = typed;
    setPlaceMessage(null);
    let coords: { lat: number; lng: number } | null = userLocation
      ? { lat: userLocation.lat, lng: userLocation.lng }
      : null;

    if (query) {
      setPlaceSaving(true);
      try {
        const resolved = await geocodePlace(query);
        if (!resolved) {
          setPlaceMessage(t.locationNotFound);
          return;
        }
        coords = { lat: resolved.lat, lng: resolved.lng };
      } catch {
        setPlaceMessage(t.locationNotFound);
        return;
      } finally {
        setPlaceSaving(false);
      }
    }

    if (!coords) {
      setPlaceMessage(t.placeNeedLocation);
      return;
    }

    const label = placeDraft.label.trim() || presetPlaceLabel(placeDraft.kind);
    const next = [
      ...places.filter((p) => p.kind !== placeDraft.kind || placeDraft.kind === "custom"),
      {
        id: `${placeDraft.kind}-${Date.now()}`,
        kind: placeDraft.kind,
        label,
        lat: coords.lat,
        lng: coords.lng,
      },
    ];
    setPlaces(next);
    savePlaces(next);
    setPlaceDraft({ ...placeDraft, label: "", query: "" });
  };

  const savePlaceEdit = async () => {
    if (!editingPlaceId) return;
    const current = places.find((place) => place.id === editingPlaceId);
    if (!current) return;
    const query = placeEdit.query.trim();
    let lat = current.lat;
    let lng = current.lng;
    if (query) {
      setPlaceSaving(true);
      setPlaceMessage(null);
      try {
        const resolved = await geocodePlace(query);
        if (!resolved) {
          setPlaceMessage(t.locationNotFound);
          return;
        }
        lat = resolved.lat;
        lng = resolved.lng;
      } catch {
        setPlaceMessage(t.locationNotFound);
        return;
      } finally {
        setPlaceSaving(false);
      }
    }
    const next = places.map((place) =>
      place.id === editingPlaceId
        ? { ...place, label: placeEdit.label.trim() || place.label, lat, lng }
        : place
    );
    setPlaces(next);
    savePlaces(next);
    setEditingPlaceId(null);
  };

  const deletePlace = (id: string) => {
    const next = places.filter((place) => place.id !== id);
    setPlaces(next);
    savePlaces(next);
    if (editingPlaceId === id) setEditingPlaceId(null);
  };

  const addDoctor = () => {
    if (!doctorDraft.name.trim()) return;
    const next = [
      ...doctors,
      {
        id: `doc-${Date.now()}`,
        name: doctorDraft.name.trim(),
        specialty: doctorDraft.specialty.trim(),
        phone: doctorDraft.phone.trim(),
        email: doctorDraft.email.trim(),
      },
    ];
    setDoctors(next);
    saveDoctors(next);
    setDoctorDraft({ name: "", specialty: "", phone: "", email: "" });
  };

  const startDoctorEdit = (doc: SavedDoctor) => {
    setEditingDoctorId(doc.id);
    setDoctorEdit({
      name: doc.name,
      specialty: doc.specialty,
      phone: doc.phone,
      email: doc.email,
    });
  };

  const saveDoctorEdit = () => {
    if (!editingDoctorId || !doctorEdit.name.trim()) return;
    const next = doctors.map((doc) =>
      doc.id === editingDoctorId
        ? {
            ...doc,
            name: doctorEdit.name.trim(),
            specialty: doctorEdit.specialty.trim(),
            phone: doctorEdit.phone.trim(),
            email: doctorEdit.email.trim(),
          }
        : doc
    );
    setDoctors(next);
    saveDoctors(next);
    setEditingDoctorId(null);
  };

  const deleteDoctor = (id: string) => {
    const next = doctors.filter((doc) => doc.id !== id);
    setDoctors(next);
    saveDoctors(next);
    if (editingDoctorId === id) setEditingDoctorId(null);
  };

  const formattedUpdatedAt = useMemo(() => {
    if (!data?.updatedAt) return "";
    try {
      return new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : "en-CA", { hour: "2-digit", minute: "2-digit" }).format(new Date(data.updatedAt));
    } catch {
      return "";
    }
  }, [data?.updatedAt, lang]);

  const alertMap = useMemo(() => Object.fromEntries(alerts.map((a) => [a.hospitalId, a.thresholdHours])), [alerts]);

  const lockBtn = (label: string, key: string) => (
    <button
      type="button"
      onClick={() => lockTap(key)}
      className="flex min-h-[50px] w-full items-center gap-2.5 rounded-2xl border border-[#FACC15] bg-[#FEF3C7] px-3.5 text-left opacity-85 dark:bg-[rgba(250,204,21,0.22)]"
    >
      <span className="flex-1 text-sm font-bold text-[var(--text-strong)]">{label}</span>
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#FACC15] bg-[#FEF3C7] text-[#1e293b]">
        <Icon name="lock" size={13} color="#1e293b" strokeWidth={2.4} />
      </span>
    </button>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {!previewHidden && (
        <div className="flex items-center justify-center gap-2 border-b border-[var(--border-subtle)] bg-[#F5E6D3] px-3 py-1.5 text-xs font-semibold text-[#556273] dark:bg-[#18292F] dark:text-[#CBD5E1]">
          <span>{t.preview}</span>
          <button
            type="button"
            onClick={() => applyPreview("free")}
            className={`min-h-7 rounded-full px-3 text-xs font-bold ${previewTier === "free" ? "bg-[#0F6E9B] text-white" : "border border-[#C9C1B5] bg-white text-[#334155]"}`}
          >
            {t.free}
          </button>
          <button
            type="button"
            onClick={() => applyPreview("pro")}
            className={`min-h-7 rounded-full px-3 text-xs font-bold ${previewTier === "pro" ? "bg-[#0F6E9B] text-white" : "border border-[#C9C1B5] bg-white text-[#334155]"}`}
          >
            {t.pro}
          </button>
        </div>
      )}

      <header className="sticky top-0 z-50 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] shadow-[0_1px_0_rgba(15,23,42,0.06)] dark:shadow-[0_1px_0_rgba(107,175,182,0.18)] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-1.5 px-3 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-cross.png" alt="Urgences Québec" width={36} height={36} className="h-9 w-9 shrink-0" />
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLang((l) => (l === "fr" ? "en" : "fr"))}
              aria-label={lang === "fr" ? "Langue : Français — changer en anglais" : "Language: English — switch to French"}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-strong)]"
            >
              <Icon name="globe" size={14} color={theme === "dark" ? "#6BAFB6" : "#0F6E9B"} />
              <span>{lang === "fr" ? "FR" : "EN"}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t.themeSwitchToLight : t.themeSwitchToDark}
              className="inline-flex h-9 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5"
            >
              <span className="dark:hidden">
                <Icon name="sun" size={14} color="#F59E0B" />
              </span>
              <span className="hidden dark:block">
                <Icon name="moon" size={14} color="#6BAFB6" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => goTab("help")}
              aria-label="Info-Santé 811"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#19A89D]/45 bg-[#D6EEF7]/60 px-2.5 text-[13px] font-bold text-[#0F6E9B] dark:border-[#6BAFB6]/40 dark:bg-[#1C6D75]/45 dark:text-[#E2E8F0]"
            >
              <Icon name="phone" size={14} />
              811
            </button>
            <button
              type="button"
              onClick={() => setShow911Modal(true)}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#B83B3B] px-2.5 text-[13px] font-bold text-white/95 dark:border dark:border-[#C24B4B]/40 dark:bg-[#9E3838]"
            >
              <Icon name="phone" size={14} />
              911
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-3 pt-3 pb-28">
        {tab === "er" && !selected && (
          <>
            <section className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[#F5E6D3] p-4 shadow-xs dark:bg-[var(--bg-surface)]">
              <div className="flex items-center justify-between gap-2 text-[13px] text-[#556273] dark:text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Icon name="pin" size={14} />
                  {t.near}{" "}
                  <b className="text-[var(--text-strong)]">
                    {userLocation ? (userLocation.isGps ? t.locationActiveGps : userLocation.label) : "Québec"}
                  </b>
                </span>
                {isPro ? (
                  <button type="button" onClick={() => goTab("help")} className="text-[13px] font-bold text-[#0F6E9B] dark:text-[#6BAFB6]">
                    {t.savedPlaces} ›
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => lockTap("places")}
                    className="inline-flex items-center gap-1 rounded-full border border-[#FACC15] bg-[#FEF3C7] px-2 py-0.5 text-xs font-bold text-[#B45309] opacity-85"
                  >
                    <Icon name="lock" size={12} />
                    {t.savedPlaces}
                  </button>
                )}
              </div>

              <form onSubmit={handlePostalSubmit} className="flex gap-1.5">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                    <Icon name="pin" size={16} />
                  </span>
                  <input
                    type="text"
                    value={postalInput}
                    onChange={(e) => setPostalInput(e.target.value)}
                    placeholder={t.usePostalPlaceholder}
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[#FBF9F6] pl-9 pr-10 text-sm text-[var(--text-strong)] dark:bg-[var(--bg-page)]"
                  />
                  <button
                    type="button"
                    onClick={() => handleLocateMe(true)}
                    disabled={locating}
                    aria-label={t.useGps}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--text-muted)]"
                  >
                    <Icon name="locate" size={16} />
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={geocoding || !postalInput.trim()}
                  className="h-10 rounded-xl bg-[#0F6E9B] px-3.5 text-xs font-semibold text-white disabled:opacity-45 dark:bg-[#2E8E97]"
                >
                  {geocoding ? t.settingLocation : t.setLocation}
                </button>
              </form>

              {(locationError || locating) && (
                <p className="text-xs text-[#556273] dark:text-[var(--text-muted)]">
                  {locating ? t.locating : locationError === "missing" ? t.locationNotFound : t.locationOffHint}
                </p>
              )}

              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                  <Icon name="search" size={16} />
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[#FBF9F6] pl-9 pr-3 text-sm text-[var(--text-strong)] dark:bg-[var(--bg-page)]"
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {RADIUS_OPTIONS.map((opt) => {
                  const active = radiusFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        const next = radiusFilter === opt.value ? null : opt.value;
                        setRadiusFilter(next);
                        if (next && !userLocation && !locating) void handleLocateMe(true);
                      }}
                      className={`inline-flex min-h-9 items-center justify-center whitespace-nowrap rounded-full px-1 text-xs font-semibold ${
                        active
                          ? "border border-[#19A89D] bg-[#19A89D] text-white dark:border-[#6BAFB6] dark:bg-[#2E8E97]"
                          : "border border-[var(--border-subtle)] bg-[#FBF9F6] text-[var(--text-primary)] dark:bg-[var(--bg-page)]"
                      }`}
                    >
                      {t[opt.labelKey]}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-white p-1 dark:bg-[var(--bg-surface-alt)]">
                {([
                  ["totalTime", t.sortTotal, "nav"],
                  ["nearest", t.sortNearest, "pin"],
                  ["waitTime", t.sortWaitTime, "clock"],
                ] as Array<[SortMode, string, IconName]>).map(([mode, label, icon]) => {
                  const locked = mode === "totalTime" && !isPro;
                  const reallyActive = locked ? false : sortMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          lockTap("total");
                          return;
                        }
                        setUserSelectedSort(true);
                        setSortMode(mode);
                        if (mode !== "waitTime" && !userLocation && !locating) void handleLocateMe(true);
                      }}
                      className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
                        reallyActive
                          ? "bg-[#0F6E9B] text-white dark:bg-[#2E8E97]"
                          : locked
                            ? "bg-[#FEF3C7] text-[#B45309]"
                            : "text-[var(--text-muted)]"
                      }`}
                    >
                      {locked ? <Icon name="lock" size={13} /> : <Icon name={icon} size={14} />}
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpecFilter("all")}
                  className={`min-h-9 rounded-full px-1 text-xs font-semibold ${
                    (!isPro || specFilter === "all")
                      ? "bg-[#19A89D] text-white"
                      : "border border-[var(--border-subtle)] bg-[#FBF9F6] dark:bg-[var(--bg-page)]"
                  }`}
                >
                  {t.specAll}
                </button>
                {([
                  ["ped", t.specPed, "bg-[#CCFBF1] text-[#0F766E]"],
                  ["trauma", t.specTrauma, "bg-[#FEF3C7] text-[#B45309]"],
                  ["mat", t.specMat, "bg-[#FFE4E6] text-[#BE123C]"],
                ] as Array<[SpecialtyTag, string, string]>).map(([tag, label, tint]) => {
                  const locked = !isPro;
                  const active = isPro && specFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => (locked ? lockTap("spec") : setSpecFilter(tag))}
                      className={`inline-flex min-h-9 items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-1 text-[11px] font-semibold ${
                        active ? "bg-[#19A89D] text-white" : locked ? "bg-[#FEF3C7] text-[#B45309] opacity-85" : tint
                      }`}
                    >
                      {label}
                      {locked && <Icon name="lock" size={11} />}
                    </button>
                  );
                })}
              </div>
              {radiusFilter && !userLocation && !locating && <p className="text-xs text-amber-800 dark:text-amber-300">{t.radiusNeedsLocation}</p>}
            </section>

            <section className="mt-4 flex flex-col gap-2.5 px-1">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#00BC7D]" />{t.legendGreen}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#FFB900]" />{t.legendYellow}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#FB2C36]" />{t.legendRed}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#90A1B9]" />{t.legendGray}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <div className="font-semibold text-[var(--text-strong)]">
                  {data ? `${filteredHospitals.length} ${filteredHospitals.length === 1 ? t.hospitalShown : t.hospitalsShown}` : "\u00a0"}
                </div>
                <div className="flex items-center gap-2.5">
                  {formattedUpdatedAt && <span>{t.lastUpdated}: {formattedUpdatedAt}</span>}
                  <button type="button" onClick={() => fetchLiveStatus(true)} disabled={refreshing || loading} className="font-semibold text-[#0F6E9B] dark:text-[#6BAFB6]">
                    {refreshing ? t.refreshing : t.refresh}
                  </button>
                </div>
              </div>
            </section>

            <section className="mt-3.5 space-y-3">
              {loading ? (
                <p className="pt-6 text-center text-xs text-[var(--text-muted)]">{t.loading}</p>
              ) : !data && error ? (
                <div className="rounded-2xl border border-red-500/30 bg-[var(--bg-surface)] p-6 text-center">
                  <p className="text-sm font-medium">{t.errorLoad}</p>
                  <button type="button" onClick={() => fetchLiveStatus(false)} className="mt-4 rounded-xl bg-[#0F6E9B] px-4 py-2.5 text-sm font-semibold text-white">{t.retry}</button>
                </div>
              ) : filteredHospitals.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
                  <p className="text-sm text-[var(--text-muted)]">{t.noResults}</p>
                </div>
              ) : (
                filteredHospitals.map((hospital) => (
                  <HospitalCard
                    key={hospital.id}
                    hospital={hospital}
                    lang={lang}
                    userLocation={userLocation}
                    isPro={isPro}
                    alertHours={alertMap[hospital.id]}
                    onOpen={(id) => {
                      void hapticLight();
                      setSelectedId(id);
                    }}
                  />
                ))
              )}
            </section>
          </>
        )}

        {tab === "er" && selected && (
          <HospitalDetail
            hospital={selected as HospitalRow}
            lang={lang}
            isPro={isPro}
            userLocation={userLocation}
            alertHours={alertMap[selected.id]}
            history={history}
            onBack={() => setSelectedId(null)}
            onLock={lockTap}
            onSetAlert={(hours) => {
              const next = hours == null
                ? alerts.filter((a) => a.hospitalId !== selected.id)
                : [...alerts.filter((a) => a.hospitalId !== selected.id), { hospitalId: selected.id, hospitalName: selected.name, thresholdHours: hours }];
              setAlerts(next);
              saveWaitAlerts(next);
              if (hours != null) void requestPushPermission();
            }}
          />
        )}

        {tab === "alerts" && (
          <div className="space-y-3">
            <h1 className="px-1 text-xl font-extrabold text-[var(--text-strong)]">{isPro ? t.closures : t.news}</h1>
            {!isPro && lockBtn(t.lockedPush, "push")}
            {isPro && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div>
                  <div className="flex items-center gap-1.5 text-[15px] font-extrabold text-[var(--text-strong)]">
                    <Icon name="bell" size={16} />
                    {t.pushTitle}
                  </div>
                  <p className="text-[13px] text-[var(--text-muted)]">{t.pushDesc}</p>
                  <p className="mt-1 text-xs font-bold text-[#0F6E9B]">{closurePush ? t.pushOn : t.pushOff}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={closurePush}
                  onClick={async () => {
                    const next = !closurePush;
                    if (next) await requestPushPermission();
                    setClosurePush(next);
                    saveClosurePush(next);
                  }}
                  className={`relative h-[30px] w-[52px] rounded-full ${closurePush ? "bg-[#19A89D]" : "bg-[#F5E6D3] dark:bg-[#3A4B52]"}`}
                >
                  <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white ${closurePush ? "left-[25px]" : "left-[3px]"}`} />
                </button>
              </div>
            )}
            {isPro && alerts.length > 0 && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="mb-2 text-sm font-extrabold">{t.alertTitle}</div>
                {alerts.map((rule) => (
                  <div key={rule.hospitalId} className="flex items-center justify-between py-1 text-sm">
                    <span>{rule.hospitalName}</span>
                    <span className="font-bold text-[#0F6E9B]">{"<"} {rule.thresholdHours} h</span>
                  </div>
                ))}
              </div>
            )}
            {(isPro ? closureItems : newsItems).map((item) => (
              <article key={item.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="text-xs font-bold text-[#0F6E9B]">{item.source}</div>
                <h2 className="mt-1 text-base font-bold text-[var(--text-strong)]">{item.title}</h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{item.summary}</p>
                {item.url && (
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-bold text-[#0F6E9B]">
                    {t.open}
                  </a>
                )}
              </article>
            ))}
            {((isPro ? closureItems : newsItems).length === 0 || newsFallback) && (
              <p className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-muted)]">
                {newsFallback ? t.newsFallback : t.nothingNew}
              </p>
            )}
            {!isPro && (
              <div className="space-y-2">
                <h2 className="px-1 text-base font-extrabold">{t.news}</h2>
              </div>
            )}
          </div>
        )}

        {tab === "help" && (
          <div className="space-y-3">
            <h1 className="text-xl font-extrabold text-[var(--text-strong)]">{t.helpTitle}</h1>
            <div className="grid grid-cols-2 gap-2">
              <a href="tel:811" className="flex min-h-[124px] flex-col gap-1 rounded-2xl bg-[#0F6E9B] p-3 text-white">
                <Icon name="phone" size={22} /><div className="text-[15px] font-extrabold">{t.h811}</div>
                <div className="text-xs opacity-90">{t.h811d}</div>
                <div className="mt-auto text-[13px] font-bold">{t.call} · 811</div>
              </a>
              <a href="tel:18004635060" className="flex min-h-[124px] flex-col gap-1 rounded-2xl bg-[#19A89D] p-3 text-white dark:bg-[#1C6D75]">
                <Icon name="alert" size={22} /><div className="text-[15px] font-extrabold">{t.hPoison}</div>
                <div className="text-xs opacity-90">{t.hPoisond}</div>
                <div className="mt-auto text-[13px] font-bold">{t.call} · 1 800 463-5060</div>
              </a>
              <a href="https://www.rvsq.gouv.qc.ca/accueil/index.html" target="_blank" rel="noopener noreferrer" className="flex min-h-[124px] flex-col gap-1 rounded-2xl bg-[#0A4E70] p-3 text-white">
                <Icon name="cross" size={22} /><div className="text-[15px] font-extrabold">{t.hGap}</div>
                <div className="text-xs opacity-90">{t.hGapd}</div>
                <div className="mt-auto text-[13px] font-bold">{t.open} · RVSQ</div>
              </a>
              <button type="button" onClick={() => setShow911Modal(true)} className="flex min-h-[124px] flex-col gap-1 rounded-2xl bg-[#B83B3B] p-3 text-left text-white dark:bg-[#9E3838]">
                <Icon name="phone" size={22} /><div className="text-[15px] font-extrabold">{t.h911}</div>
                <div className="text-xs opacity-90">{t.h911d}</div>
                <div className="mt-auto text-[13px] font-bold">{t.call} · 911</div>
              </button>
            </div>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-base font-extrabold">{t.checkTitle}</h2>
                <span className="text-[13px] font-bold text-[var(--text-muted)]">{checks.filter(Boolean).length} {t.checkOf} 5</span>
              </div>
              {[t.c1, t.c2, t.c3, t.c4, t.c5].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    const next = checks.map((c, j) => (j === i ? !c : c));
                    setChecks(next);
                    saveChecklist(next);
                  }}
                  className={`mb-1.5 flex min-h-[46px] w-full items-center gap-2.5 rounded-xl border px-3 text-left ${checks[i] ? "border-[#19A89D] bg-[#D6EEF7]/60" : "border-[var(--border-subtle)]"}`}
                >
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md border-2 ${checks[i] ? "border-[#19A89D] bg-[#19A89D] text-white" : "border-[#19A89D]"}`}>
                    {checks[i] && <Icon name="check" size={15} />}
                  </span>
                  <span className={`text-[15px] font-semibold ${checks[i] ? "line-through" : ""}`}>{label}</span>
                </button>
              ))}
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h2 className="text-base font-extrabold">{t.triageTitle}</h2>
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">{t.triageDesc}</p>
              {([
                ["P1", t.p1, t.p1d, "#7F1D1D"],
                ["P2", t.p2, t.p2d, "#DC2626"],
                ["P3", t.p3, t.p3d, "#D97706"],
                ["P4", t.p4, t.p4d, "#CA8A04"],
                ["P5", t.p5, t.p5d, "#059669"],
              ] as Array<[string, string, string, string]>).map(([p, name, desc, col]) => (
                <div key={p} className="mt-2 flex gap-2.5">
                  <span className="inline-flex h-[30px] w-9 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold text-white" style={{ background: col }}>{p}</span>
                  <div>
                    <div className="text-sm font-bold">{name}</div>
                    <div className="text-[13px] text-[var(--text-muted)]">{desc}</div>
                  </div>
                </div>
              ))}
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h2 className="text-base font-extrabold">{t.visit}</h2>
              <p className="mt-1 text-sm text-[var(--text-primary)]">{t.visitBody}</p>
            </section>

            {!isPro && lockBtn(t.lockedPlaces, "places")}
            {!isPro && lockBtn(t.lockedDoctors, "doctors")}

            {isPro && (
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <h2 className="text-base font-extrabold">{t.savedPlaces}</h2>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">{t.placesDesc}</p>
                <div className="mt-2 space-y-1.5">
                  {places.map((place) => (
                    <div
                      key={place.id}
                      className="rounded-xl border border-[#D6DEE8] bg-[#F8FAFC] p-3 dark:border-[#6BAFB6]/45 dark:bg-[#2A4A52]"
                    >
                      {editingPlaceId === place.id ? (
                        <div className="grid gap-2">
                          <input value={placeEdit.label} onChange={(e) => setPlaceEdit({ ...placeEdit, label: e.target.value })} placeholder={t.placeLabel} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm" />
                          <input value={placeEdit.query} onChange={(e) => setPlaceEdit({ ...placeEdit, query: e.target.value })} placeholder={t.placeQuery} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm" />
                          <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={() => void savePlaceEdit()} className="h-10 rounded-xl bg-[#0F6E9B] text-sm font-bold text-white dark:bg-[#2E8E97]">{t.savePlace}</button>
                            <button type="button" onClick={() => setEditingPlaceId(null)} className="h-10 rounded-xl border border-[#19A89D] text-sm font-bold text-[#0F6E9B] dark:text-[#6BAFB6]">{t.cancel}</button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setUserLocation({ lat: place.lat, lng: place.lng, label: place.label, isGps: false });
                                setSortMode("nearest");
                                goTab("er");
                              }}
                              className="min-h-[36px] flex-1 text-left font-semibold text-[var(--text-strong)]"
                            >
                              {place.label} ›
                            </button>
                            <div className="flex shrink-0 gap-1.5">
                              <button
                                type="button"
                                aria-label={t.editPlace}
                                title={t.editPlace}
                                onClick={() => {
                                  setEditingPlaceId(place.id);
                                  setPlaceEdit({ label: place.label, query: "" });
                                  setPlaceMessage(null);
                                  setPendingDeletePlaceId(null);
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#D6EEF7] text-[#0F6E9B] dark:bg-[#1C6D75] dark:text-[#E2E8F0]"
                              >
                                <Icon name="pencil" size={15} />
                              </button>
                              <button
                                type="button"
                                aria-label={t.deletePlace}
                                title={t.deletePlace}
                                onClick={() => setPendingDeletePlaceId(place.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FDECEC] text-[#B83B3B] dark:bg-[#9E3838]/35 dark:text-[#FF8A8A]"
                              >
                                <Icon name="trash" size={15} />
                              </button>
                            </div>
                          </div>
                          {pendingDeletePlaceId === place.id && (
                            <div className="mt-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2 dark:border-[#9E3838]/50 dark:bg-[#9E3838]/20">
                              <p className="text-xs font-semibold text-[#9F0712] dark:text-[#FFC9C9]">{t.confirmDeletePlace}</p>
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                <button type="button" onClick={() => { deletePlace(place.id); setPendingDeletePlaceId(null); }} className="h-8 rounded-lg bg-[#B83B3B] text-xs font-bold text-white">{t.confirmDelete}</button>
                                <button type="button" onClick={() => setPendingDeletePlaceId(null)} className="h-8 rounded-lg border border-[var(--border-subtle)] text-xs font-bold">{t.cancel}</button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <select
                    value={placeDraft.kind}
                    onChange={(e) => setPlaceDraft({ ...placeDraft, kind: e.target.value as SavedPlace["kind"] })}
                    className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-sm"
                  >
                    <option value="home">{t.home}</option>
                    <option value="parents">{t.parents}</option>
                    <option value="chalet">{t.chalet}</option>
                    <option value="custom">{t.customPlace}</option>
                  </select>
                  <input
                    value={placeDraft.label}
                    onChange={(e) => setPlaceDraft({ ...placeDraft, label: e.target.value })}
                    placeholder={t.placeLabel}
                    className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm"
                  />
                </div>
                <input
                  value={placeDraft.query}
                  onChange={(e) => setPlaceDraft({ ...placeDraft, query: e.target.value })}
                  placeholder={t.placeQuery}
                  className="mt-2 h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm"
                />
                {placeMessage && <p className="mt-2 text-xs font-semibold text-[#B83B3B] dark:text-[#FF6B6B]">{placeMessage}</p>}
                <button
                  type="button"
                  onClick={() => void saveCurrentPlace()}
                  disabled={placeSaving}
                  className="mt-2 h-10 w-full rounded-xl bg-[#0F6E9B] text-sm font-bold text-white disabled:opacity-70 dark:bg-[#2E8E97]"
                >
                  {placeSaving ? t.placeSaving : t.addPlace}
                </button>
              </section>
            )}

            {isPro && (
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <h2 className="text-base font-extrabold">{t.doctorsTitle}</h2>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">{t.doctorsDesc}</p>
                {doctors.map((doc) => (
                  <div
                    key={doc.id}
                    className="mt-2 rounded-xl border border-[#D6DEE8] bg-[#F8FAFC] p-3 dark:border-[#6BAFB6]/45 dark:bg-[#2A4A52]"
                  >
                    {editingDoctorId === doc.id ? (
                      <div className="grid gap-2">
                        <input value={doctorEdit.name} onChange={(e) => setDoctorEdit({ ...doctorEdit, name: e.target.value })} placeholder={t.doctorName} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm" />
                        <input value={doctorEdit.specialty} onChange={(e) => setDoctorEdit({ ...doctorEdit, specialty: e.target.value })} placeholder={t.doctorSpecialty} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm" />
                        <input value={doctorEdit.phone} onChange={(e) => setDoctorEdit({ ...doctorEdit, phone: e.target.value })} placeholder={t.doctorPhone} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm" />
                        <input value={doctorEdit.email} onChange={(e) => setDoctorEdit({ ...doctorEdit, email: e.target.value })} placeholder={t.doctorEmail} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm" />
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={saveDoctorEdit} className="h-10 rounded-xl bg-[#0F6E9B] text-sm font-bold text-white dark:bg-[#2E8E97]">{t.saveDoctor}</button>
                          <button type="button" onClick={() => setEditingDoctorId(null)} className="h-10 rounded-xl border border-[#19A89D] text-sm font-bold text-[#0F6E9B] dark:text-[#6BAFB6]">{t.cancel}</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--text-strong)]">{doc.name}</div>
                            <div className="text-sm text-[var(--text-muted)]">{doc.specialty}</div>
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              aria-label={t.editDoctor}
                              title={t.editDoctor}
                              onClick={() => {
                                startDoctorEdit(doc);
                                setPendingDeleteDoctorId(null);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#D6EEF7] text-[#0F6E9B] dark:bg-[#1C6D75] dark:text-[#E2E8F0]"
                            >
                              <Icon name="pencil" size={15} />
                            </button>
                            <button
                              type="button"
                              aria-label={t.deleteDoctor}
                              title={t.deleteDoctor}
                              onClick={() => setPendingDeleteDoctorId(doc.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FDECEC] text-[#B83B3B] dark:bg-[#9E3838]/35 dark:text-[#FF8A8A]"
                            >
                              <Icon name="trash" size={15} />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {doc.phone && <a href={formatPhoneHref(doc.phone) || "#"} className="rounded-lg bg-[#0F6E9B] px-3 py-1.5 text-xs font-bold text-white">{t.call}</a>}
                          {doc.email && <a href={`mailto:${doc.email}`} className="rounded-lg border border-[#19A89D] px-3 py-1.5 text-xs font-bold text-[#0F6E9B] dark:text-[#6BAFB6]">{doc.email}</a>}
                        </div>
                        {pendingDeleteDoctorId === doc.id && (
                          <div className="mt-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2 dark:border-[#9E3838]/50 dark:bg-[#9E3838]/20">
                            <p className="text-xs font-semibold text-[#9F0712] dark:text-[#FFC9C9]">{t.confirmDeleteDoctor}</p>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <button type="button" onClick={() => { deleteDoctor(doc.id); setPendingDeleteDoctorId(null); }} className="h-8 rounded-lg bg-[#B83B3B] text-xs font-bold text-white">{t.confirmDelete}</button>
                              <button type="button" onClick={() => setPendingDeleteDoctorId(null)} className="h-8 rounded-lg border border-[var(--border-subtle)] text-xs font-bold">{t.cancel}</button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
                <div className="mt-3 grid gap-2">
                  <input value={doctorDraft.name} onChange={(e) => setDoctorDraft({ ...doctorDraft, name: e.target.value })} placeholder={t.doctorName} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm" />
                  <input value={doctorDraft.specialty} onChange={(e) => setDoctorDraft({ ...doctorDraft, specialty: e.target.value })} placeholder={t.doctorSpecialty} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm" />
                  <input value={doctorDraft.phone} onChange={(e) => setDoctorDraft({ ...doctorDraft, phone: e.target.value })} placeholder={t.doctorPhone} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm" />
                  <input value={doctorDraft.email} onChange={(e) => setDoctorDraft({ ...doctorDraft, email: e.target.value })} placeholder={t.doctorEmail} className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm" />
                  <button type="button" onClick={addDoctor} className="h-10 rounded-xl bg-[#19A89D] text-sm font-bold text-white">{t.addDoctor}</button>
                </div>
              </section>
            )}
          </div>
        )}

        {tab === "pro" && (
          <div className="space-y-3">
            <div className="text-center">
              <div className="mb-1 inline-flex text-[#0F6E9B]"><Icon name="sparkles" size={26} /></div>
              <h1 className="text-[22px] font-extrabold text-[var(--text-strong)]">{t.proTitle}</h1>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{t.proDesc}</p>
            </div>
            {proHighlight && !isPro && (
              <div className="rounded-xl border-[1.5px] border-[#FACC15] bg-[#FEF3C7] px-3 py-2.5 text-sm font-bold text-[#78350F]">
                {proHighlight === "total" ? t.lkTotal : proHighlight === "spec" ? t.lkSpec : proHighlight === "alert" ? t.lkAlert : proHighlight === "chart" ? t.lkChart : proHighlight === "push" ? t.lkPush : proHighlight === "places" ? t.lkPlaces : proHighlight === "doctors" ? t.lkDoctors : proHighlight === "pharm" ? t.lkPharm : proHighlight === "share" ? t.lkShare : t.lkGeneric}
              </div>
            )}
            {isPro && <div className="rounded-xl bg-[#CCFBF1] px-3 py-2.5 text-sm font-bold text-[#0F766E]">{t.proActive}</div>}
            <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
              <div className="grid grid-cols-[1fr_64px_64px] bg-[#19A89D] px-3 py-2.5 text-[13px] font-extrabold text-white dark:bg-[#1C6D75]">
                <span />
                <span className="text-center">{t.free}<br /><span className="font-semibold">{t.freePrice}</span></span>
                <span className="text-center text-[#FEF08A]">{t.pro}<br /><span className="font-semibold">{t.proPrice}</span></span>
              </div>
              {[
                [t.f1, true], [t.f2, true], [t.f3, true], [t.f4, true],
                [t.f5, false], [t.f6, false], [t.f7, false], [t.f8, false], [t.f9, false], [t.f10, false],
              ].map(([label, free]) => (
                <div key={String(label)} className={`grid grid-cols-[1fr_64px_64px] items-center border-t border-[var(--border-subtle)] px-3 py-2.5 ${free ? "bg-[var(--bg-surface)]" : "bg-[#FEF9C3] dark:bg-[rgba(250,204,21,0.14)]"}`}>
                  <span className={`text-sm ${free ? "text-[var(--text-strong)]" : "text-[#713F12] dark:text-[#FEF9C3]"}`}>{label}</span>
                  <span
                    className="flex justify-center text-lg font-extrabold leading-none"
                    style={{ color: free ? "#10B981" : theme === "dark" ? "#FF6B6B" : "#B83B3B" }}
                  >
                    {free ? <Icon name="check" size={16} /> : "—"}
                  </span>
                  <span className="flex justify-center text-[#10B981]"><Icon name="check" size={16} /></span>
                </div>
              ))}
              <div className="flex items-center gap-1 border-t border-[var(--border-subtle)] px-3 py-2 text-xs font-bold text-[#0F6E9B]">
                <Icon name="check" size={13} />{t.noAds}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => handlePurchase("annual")} className="rounded-2xl border-2 border-[#0F6E9B] bg-[var(--bg-surface)] p-3.5 text-center text-[#0F6E9B]">
                <div className="text-[15px] font-extrabold">{t.pro}</div>
                <div className="mt-0.5 text-lg font-extrabold">{t.proPrice}</div>
                <div className="mt-1.5 text-xs font-bold">{t.choose}</div>
              </button>
              <button type="button" onClick={() => handlePurchase("pass48h")} className="rounded-2xl border-2 border-[#19A89D] bg-[var(--bg-surface)] p-3.5 text-center text-[#19A89D]">
                <div className="text-[15px] font-extrabold">{t.pass}</div>
                <div className="mt-0.5 text-lg font-extrabold">{t.passPrice}</div>
                <div className="mt-1.5 text-xs font-bold">{t.once}</div>
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">{t.annualNote}</p>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">{t.passNote}</p>
            <button type="button" onClick={handleRestore} className="h-11 w-full rounded-xl border border-[#19A89D] bg-[#E6F7F5] text-sm font-bold text-[#0F766E] dark:bg-[rgba(45,212,191,0.14)] dark:text-[#5EEAD4]">
              {t.restore}
            </button>
            {purchaseNote && <p className="rounded-xl bg-[#D6EEF7] px-3 py-2 text-center text-sm font-bold text-[#0F6E9B]">{purchaseNote}</p>}
            <div className="flex justify-center gap-4 text-sm font-bold text-[#0F6E9B]">
              <a href="/privacy">{t.privacyLink}</a>
              <a href="/terms">{t.termsLink}</a>
            </div>
          </div>
        )}

        <footer className="mt-8 border-t border-[var(--border-subtle)] pt-5 text-center text-xs leading-relaxed text-[var(--text-muted)]">
          <p>{t.disclaimer}</p>
          <p className="mt-1">{t.sourceCredit}</p>
          <p className="mt-2 flex justify-center gap-3 font-semibold text-[#0F6E9B]">
            <a href="/privacy">{t.privacyLink}</a>
            <a href="/terms">{t.termsLink}</a>
          </p>
        </footer>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-2xl">
          {([
            ["er", t.tabEr, "cross"],
            ["alerts", t.tabAlerts, "bell"],
            ["help", t.tabHelp, "buoy"],
            ["pro", t.tabPro, "sparkles"],
          ] as Array<[AppTab, string, IconName]>).map(([key, label, icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => goTab(key)}
                className={`relative flex min-h-[62px] flex-1 flex-col items-center justify-center gap-0.5 text-xs ${active ? "font-bold text-[#0F6E9B] dark:text-[#6BAFB6]" : "font-medium text-[var(--text-muted)]"}`}
              >
                <span className={`absolute top-0 h-[3px] w-7 rounded-b ${active ? "bg-[#0F6E9B] dark:bg-[#6BAFB6]" : "bg-transparent"}`} />
                <span className={`rounded-full px-3.5 py-0.5 ${active ? "bg-[#D6EEF7]/65 dark:bg-[#1C6D75]/45" : ""}`}>
                  <Icon name={icon} size={20} strokeWidth={active ? 2.1 : 1.8} />
                </span>
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      <Confirm911Modal open={show911Modal} lang={lang} onClose={() => setShow911Modal(false)} />
      <PwaInstall lang={lang} />
    </div>
  );
}

function HospitalDetail({
  hospital,
  lang,
  isPro,
  userLocation,
  alertHours,
  history,
  onBack,
  onLock,
  onSetAlert,
}: {
  hospital: HospitalRow;
  lang: Language;
  isPro: boolean;
  userLocation: UserLocation | null;
  alertHours?: number;
  history: { status: string; hourly: Array<number | null>; message: string | null } | null;
  onBack: () => void;
  onLock: (key: string) => void;
  onSetAlert: (hours: number | null) => void;
}) {
  const t = getCopy(lang);
  const mapsUrl = buildGoogleMapsDirectionsUrl(hospital, userLocation);
  const telHref = formatPhoneHref(hospital.erPhone);
  const total =
    hospital.driveMinutes != null && hospital.waitMinutes != null
      ? hospital.driveMinutes + hospital.waitMinutes
      : null;
  const hourly = history?.hourly ?? [];
  const numeric = hourly.filter((v): v is number => v != null);
  const maxH = numeric.length ? Math.max(...numeric) : 1;
  const minVal = numeric.length ? Math.min(...numeric) : null;
  const minHour = minVal == null ? null : hourly.indexOf(minVal);
  const nowHour = new Date().getHours();

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-[15px] font-bold text-[#0F6E9B]">
        <Icon name="back" size={18} />
        {t.back}
      </button>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h1 className="text-xl font-extrabold text-[var(--text-strong)]">{hospital.name}</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">{hospital.address}</p>
        <p className="mt-2 text-lg font-bold">{hospital.waitDisplay ?? t.waitUnavailable}</p>
        {hospital.stretcherOccupancyPct != null && (
          <p className="mt-1 text-sm">{t.occ} {hospital.stretcherOccupancyPct} %</p>
        )}
      </div>

      {isPro && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center gap-2 text-center">
            <div className="flex-1"><div className="text-xs text-[var(--text-muted)]">{t.drive}</div><div className="text-lg font-bold">{formatMinutes(hospital.driveMinutes ?? null)}</div></div>
            <div>+</div>
            <div className="flex-1"><div className="text-xs text-[var(--text-muted)]">{t.wait}</div><div className="text-lg font-bold">{formatMinutes(hospital.waitMinutes)}</div></div>
            <div>=</div>
            <div className="flex-1 rounded-lg bg-[#D6EEF7] py-1 dark:bg-[#1C6D75]/45"><div className="text-xs font-bold text-[#0F6E9B]">{t.total}</div><div className="text-xl font-extrabold text-[#0F6E9B]">{formatMinutes(total)}</div></div>
          </div>
        </div>
      )}

      <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0F6E9B] font-bold text-white">
        <Icon name="nav" size={17} />{t.directions}
      </a>
      {telHref && (
        <a href={telHref} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-[#19A89D]/45 font-bold text-[#0F6E9B]">
          <Icon name="phone" size={16} />{t.callEr}
        </a>
      )}

      {isPro ? (
        <button
          type="button"
          onClick={async () => {
            const text =
              lang === "fr"
                ? `Je me rends à l'urgence de ${hospital.name}. Adresse : ${hospital.address}. Attente actuelle : ${hospital.waitDisplay ?? t.waitUnavailable}.`
                : `I'm heading to the ER at ${hospital.name}. Address: ${hospital.address}. Current wait: ${hospital.waitDisplay ?? t.waitUnavailable}.`;
            await shareText(t.share, text);
          }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#19A89D]/45 font-bold text-[#0F6E9B]"
        >
          <Icon name="share" size={16} />{t.share}
        </button>
      ) : (
        <button type="button" onClick={() => onLock("share")} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#FACC15] bg-[#FEF3C7] font-bold text-[#B45309] opacity-85">
          <Icon name="lock" size={14} />{t.share}
        </button>
      )}

      {isPro ? (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">{t.alertTitle}</h2>
            <button
              type="button"
              role="switch"
              aria-checked={alertHours != null}
              onClick={() => onSetAlert(alertHours == null ? 3 : null)}
              className={`relative h-[30px] w-[52px] rounded-full ${alertHours != null ? "bg-[#19A89D]" : "bg-[#F5E6D3] dark:bg-[#3A4B52]"}`}
            >
              <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white ${alertHours != null ? "left-[25px]" : "left-[3px]"}`} />
            </button>
          </div>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">{t.alertDesc}</p>
          {alertHours != null && (
            <div className="mt-2 flex gap-1.5">
              {[2, 3, 4].map((n) => (
                <button key={n} type="button" onClick={() => onSetAlert(n)} className={`min-h-9 flex-1 rounded-full text-sm font-semibold ${alertHours === n ? "bg-[#19A89D] text-white" : "border border-[var(--border-subtle)]"}`}>
                  {"<"} {n} h
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <button type="button" onClick={() => onLock("alert")} className="flex min-h-[50px] w-full items-center gap-2 rounded-2xl border border-[#FACC15] bg-[#FEF3C7] px-3 text-left opacity-85">
          <span className="flex-1 text-sm font-bold">{t.ptAlert}</span>
          <Icon name="lock" size={14} />
        </button>
      )}

      {isPro ? (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-base font-extrabold">{t.bestTime}</h2>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">{t.bestDesc}</p>
          {history?.status === "ready" && numeric.length > 0 ? (
            <>
              <svg viewBox="0 0 380 170" width="100%" role="img" aria-label={t.bestTime}>
                {hourly.map((v, hr) => {
                  const bh = v == null ? 0 : (v / maxH) * 120;
                  const x = 8 + hr * 15.4;
                  const isNow = hr === nowHour;
                  return (
                    <g key={hr}>
                      <rect x={x} y={135 - bh} width={11} height={bh} rx={3} fill={isNow ? "#19A89D" : "#0F6E9B"} opacity={isNow ? 1 : 0.55} />
                      {hr % 3 === 0 && <text x={x + 5} y={150} fontSize={10} textAnchor="middle" fill="#64748B">{hr} h</text>}
                    </g>
                  );
                })}
              </svg>
              {minHour != null && minVal != null && (
                <p className="text-sm">{lang === "fr" ? "Plus calme vers" : "Quietest around"} {minHour} h ({formatMinutes(minVal)})</p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-[var(--text-muted)]">{t.historyWait}</p>
          )}
        </section>
      ) : (
        <button type="button" onClick={() => onLock("chart")} className="flex min-h-[50px] w-full items-center gap-2 rounded-2xl border border-[#FACC15] bg-[#FEF3C7] px-3 text-left opacity-85">
          <span className="flex-1 text-sm font-bold">{t.ptChart}</span>
          <Icon name="lock" size={14} />
        </button>
      )}

      {isPro ? (
        <a href={pharmacyMapsUrl(hospital)} target="_blank" rel="noopener noreferrer" className="block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-base font-extrabold">{t.pharmacy}</h2>
          <p className="mt-1 text-sm font-bold text-[#0F6E9B]">{t.pharmacyCta}</p>
        </a>
      ) : (
        <button type="button" onClick={() => onLock("pharm")} className="flex min-h-[50px] w-full items-center gap-2 rounded-2xl border border-[#FACC15] bg-[#FEF3C7] px-3 text-left opacity-85">
          <span className="flex-1 text-sm font-bold">{t.ptPharm}</span>
          <Icon name="lock" size={14} />
        </button>
      )}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="text-base font-extrabold">{t.visit}</h2>
        <p className="mt-1 text-sm">{t.visitBody}</p>
      </section>
    </div>
  );
}
