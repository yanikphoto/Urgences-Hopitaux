"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getRedirectResult, onAuthStateChanged, type User } from "firebase/auth";
import {
  Crosshair,
  Globe,
  Moon,
  PhoneCall,
  RefreshCw,
  Search,
  Sun,
  User as UserIcon,
  X,
  AlertCircle,
  Clock,
  MapPin,
} from "lucide-react";
import type {
  ErStatusResponse,
  Language,
  RadiusFilter,
  SortMode,
  ThemePreference,
  UserLocation,
} from "@/lib/types";
import { getCopy } from "@/lib/i18n";
import { calculateDistanceKm } from "@/lib/geo";
import { getFirebaseClients } from "@/lib/firebase";
import { loadUserPreferences, saveUserPreferences } from "@/lib/user-preferences";
import { AuthModal } from "./AuthModal";
import { BrandLogo } from "./BrandLogo";
import { Confirm911Modal } from "./Confirm911Modal";
import { HospitalCard } from "./HospitalCard";
import { PwaInstall } from "./PwaInstall";

const RADIUS_OPTIONS: Array<{ value: Exclude<RadiusFilter, null>; labelKey: "radius25" | "radius50" | "radius100" | "radiusOver100" }> = [
  { value: "25", labelKey: "radius25" },
  { value: "50", labelKey: "radius50" },
  { value: "100", labelKey: "radius100" },
  { value: "over100", labelKey: "radiusOver100" },
];

const GPS_OPT_OUT_KEY = "qc_er_gps_opt_out";

export function ErDashboard() {
  const [lang, setLang] = useState<Language>("fr");
  const [theme, setTheme] = useState<ThemePreference>("light");
  // false until the user has picked a mode (or a legacy "system" value was migrated)
  const [themeChosen, setThemeChosen] = useState<boolean>(false);
  const [themeReady, setThemeReady] = useState<boolean>(false);
  const [data, setData] = useState<ErStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [sortMode, setSortMode] = useState<SortMode>("waitTime");
  const [userSelectedSort, setUserSelectedSort] = useState<boolean>(false);
  const [radiusFilter, setRadiusFilter] = useState<RadiusFilter>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [postalInput, setPostalInput] = useState<string>("");
  const [geocoding, setGeocoding] = useState<boolean>(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [savedLocation, setSavedLocation] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [show911Modal, setShow911Modal] = useState<boolean>(false);
  const syncReadyUidRef = useRef<string | null>(null);
  const [prefsRestored, setPrefsRestored] = useState<boolean>(false);
  const hasSavedLocationRef = useRef<boolean>(false);
  const autoLocateDoneRef = useRef<boolean>(false);
  const latestLocalPrefsRef = useRef({
    favoriteIds,
    savedLocation,
    lang,
    theme,
    sortMode,
    radiusFilter,
  });
  latestLocalPrefsRef.current = {
    favoriteIds,
    savedLocation,
    lang,
    theme,
    sortMode,
    radiusFilter,
  };

  const t = getCopy(lang);

  // Restore saved preferences on mount
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem("qc_er_lang");
      if (savedLang === "fr" || savedLang === "en") {
        setLang(savedLang);
      }
      const savedTheme = localStorage.getItem("qc_er_theme");
      const deviceTheme: ThemePreference = window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        setThemeChosen(true);
      } else {
        // No saved choice, or a legacy "system"/"auto" value: follow the device.
        setTheme(deviceTheme);
        if (savedTheme) {
          // Migrate legacy values to the device mode so nobody gets stuck.
          setThemeChosen(true);
          try {
            localStorage.setItem("qc_er_theme", deviceTheme);
          } catch {}
        }
      }
      setThemeReady(true);
      setPrefsRestored(true);
      const savedFavs = localStorage.getItem("qc_er_favorites");
      if (savedFavs) {
        const parsed = JSON.parse(savedFavs);
        if (Array.isArray(parsed)) {
          setFavoriteIds(parsed.filter((x): x is string => typeof x === "string"));
        }
      }
      const savedLocRaw = localStorage.getItem("qc_er_saved_location");
      if (savedLocRaw) {
        const parsedLoc = JSON.parse(savedLocRaw) as {
          lat?: number;
          lng?: number;
          label?: string;
        };
        if (
          typeof parsedLoc.lat === "number" &&
          typeof parsedLoc.lng === "number" &&
          typeof parsedLoc.label === "string"
        ) {
          const locObj = {
            lat: parsedLoc.lat,
            lng: parsedLoc.lng,
            label: parsedLoc.label,
          };
          setSavedLocation(locObj);
          setUserLocation((prev) => prev ?? { ...locObj, isGps: false });
          setSortMode("nearest");
          hasSavedLocationRef.current = true;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Firebase Auth listener + load/sync user preferences from Firestore
  useEffect(() => {
    const { auth } = getFirebaseClients();
    if (!auth) return;

    getRedirectResult(auth).catch(() => {
      // Ignore redirect resolution errors when no pending redirect
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        syncReadyUidRef.current = null;
        return;
      }

      try {
        const cloud = await loadUserPreferences(user.uid);
        const local = latestLocalPrefsRef.current;

        if (cloud) {
          const mergedFavs =
            cloud.favoriteIds && cloud.favoriteIds.length > 0
              ? cloud.favoriteIds
              : local.favoriteIds;

          setFavoriteIds(mergedFavs);
          try {
            localStorage.setItem("qc_er_favorites", JSON.stringify(mergedFavs));
          } catch {
            // Ignore storage errors
          }

          if (cloud.lang === "fr" || cloud.lang === "en") {
            setLang(cloud.lang);
          }
          const cloudTheme = cloud.theme as string | undefined;
          if (cloudTheme === "light" || cloudTheme === "dark") {
            setTheme(cloudTheme);
            setThemeChosen(true);
          } else if (cloudTheme) {
            // Legacy cloud value ("system"): use the device mode.
            setTheme(
              window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
            );
            setThemeChosen(true);
          }
          if (cloud.sortMode === "nearest" || cloud.sortMode === "waitTime") {
            setSortMode(cloud.sortMode);
          }
          if (
            cloud.radiusFilter === "25" ||
            cloud.radiusFilter === "50" ||
            cloud.radiusFilter === "100" ||
            cloud.radiusFilter === "over100" ||
            cloud.radiusFilter === null
          ) {
            setRadiusFilter(cloud.radiusFilter);
          }

          if (cloud.savedLocation) {
            setSavedLocation(cloud.savedLocation);
            try {
              localStorage.setItem(
                "qc_er_saved_location",
                JSON.stringify(cloud.savedLocation)
              );
            } catch {
              // Ignore storage errors
            }
            setUserLocation((prev) =>
              prev?.isGps ? prev : { ...cloud.savedLocation!, isGps: false }
            );
          }

          if (
            (!cloud.favoriteIds || cloud.favoriteIds.length === 0) &&
            local.favoriteIds.length > 0
          ) {
            await saveUserPreferences(user.uid, { favoriteIds: local.favoriteIds });
          }
        } else {
          await saveUserPreferences(user.uid, {
            favoriteIds: local.favoriteIds,
            savedLocation: local.savedLocation,
            lang: local.lang,
            theme: local.theme,
            sortMode: local.sortMode,
            radiusFilter: local.radiusFilter,
          });
        }
      } catch {
        // Keep working with local preferences if Firestore is temporarily unreachable
      } finally {
        syncReadyUidRef.current = user.uid;
      }
    });

    return () => unsubscribe();
  }, []);

  // Push preference changes to Firestore while signed in
  useEffect(() => {
    if (!authUser || syncReadyUidRef.current !== authUser.uid) return;
    saveUserPreferences(authUser.uid, {
      favoriteIds,
      savedLocation,
      lang,
      theme,
      sortMode,
      radiusFilter,
    }).catch(() => {
      // Ignore transient network errors
    });
  }, [authUser, favoriteIds, savedLocation, lang, theme, sortMode, radiusFilter]);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      try {
        localStorage.setItem("qc_er_favorites", JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Apply language to <html>
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("qc_er_lang", lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  // Apply theme. Until the user picks a mode, keep following the device setting.
  useEffect(() => {
    if (!themeReady) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = (isDark: boolean) => {
      document.documentElement.classList.toggle("dark", isDark);
      document
        .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
        .forEach((meta) => {
          meta.removeAttribute("media");
          meta.setAttribute("content", isDark ? "#0F2A32" : "#FBF9F6");
        });
    };

    if (themeChosen) {
      applyTheme(theme === "dark");
      try {
        localStorage.setItem("qc_er_theme", theme);
      } catch {
        // Ignore storage errors
      }
      return;
    }

    const followDevice = () => {
      const deviceTheme: ThemePreference = media.matches ? "dark" : "light";
      setTheme(deviceTheme);
      applyTheme(media.matches);
    };
    followDevice();
    media.addEventListener("change", followDevice);
    return () => media.removeEventListener("change", followDevice);
  }, [theme, themeChosen, themeReady]);

  const fetchLiveStatus = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await fetch("/api/er-status", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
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

  const handleLocateMe = useCallback(
    (explicit = true) => {
      if (explicit) {
        // The user asked for GPS again: forget the saved postal/city location and the session opt-out.
        try {
          sessionStorage.removeItem(GPS_OPT_OUT_KEY);
        } catch {}
        hasSavedLocationRef.current = false;
        setSavedLocation(null);
        try {
          localStorage.removeItem("qc_er_saved_location");
        } catch {}
      }
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setLocationError(getCopy(lang).locationOffHint);
        return;
      }

      setLocating(true);
      setLocationError(null);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: getCopy(lang).locationActiveGps,
            isGps: true,
          });
          if (explicit || !userSelectedSort) {
            setSortMode("nearest");
          }
          setLocating(false);
        },
        () => {
          setLocationError(getCopy(lang).locationOffHint);
          setLocating(false);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    },
    [lang, userSelectedSort]
  );

  // On every open: locate automatically (prompts once if the browser has not decided yet),
  // unless the user chose a postal code/city or turned GPS off during this session.
  useEffect(() => {
    if (!prefsRestored || autoLocateDoneRef.current) return;
    autoLocateDoneRef.current = true;
    if (hasSavedLocationRef.current) return;
    try {
      if (sessionStorage.getItem(GPS_OPT_OUT_KEY) === "1") return;
    } catch {}

    const locate = () => handleLocateMe(false);
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (status.state === "denied") {
            setLocationError(getCopy(lang).locationOffHint);
            return;
          }
          locate();
        })
        .catch(locate);
    } else {
      locate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsRestored]);
  // Silently locate if geolocation permission was already granted previously
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions) return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (status.state === "granted") {
          handleLocateMe(false);
        }
      })
      .catch(() => {
        // Ignore Permissions API unsupported browsers
      });
  }, [handleLocateMe]);

  const handlePostalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = postalInput.trim();
    if (!q) return;

    setGeocoding(true);
    setLocationError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setLocationError(t.locationNotFound);
        return;
      }
      const loc = (await res.json()) as {
        lat: number;
        lng: number;
        label: string;
      };
      const savedObj = {
        lat: loc.lat,
        lng: loc.lng,
        label: loc.label,
      };
      setSavedLocation(savedObj);
      try {
        localStorage.setItem("qc_er_saved_location", JSON.stringify(savedObj));
      } catch {
        // Ignore storage errors
      }
      setUserLocation({
        ...savedObj,
        isGps: false,
      });
      setSortMode("nearest");
      setPostalInput("");
    } catch {
      setLocationError(t.locationNotFound);
    } finally {
      setGeocoding(false);
    }
  };

  const handleSelectSort = (mode: SortMode) => {
    setUserSelectedSort(true);
    setSortMode(mode);
    if (mode === "nearest" && !userLocation && !locating) {
      handleLocateMe();
    }
  };

  const handleSelectRadius = (value: Exclude<RadiusFilter, null>) => {
    const next = radiusFilter === value ? null : value;
    setRadiusFilter(next);
    if (next && !userLocation && !locating) {
      handleLocateMe();
    }
  };

  const toggleTheme = () => {
    // Read the mode actually on screen, so the first tap always flips what the user sees.
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "light" : "dark");
    setThemeChosen(true);
  };

  // Compute distances, apply search & radius filter, and sort
  const filteredHospitals = useMemo(() => {
    if (!data?.hospitals) return [];

    const q = searchQuery.trim().toLowerCase();

    const withDistance = data.hospitals.map((h) => {
      const distanceKm =
        userLocation && h.lat != null && h.lng != null
          ? calculateDistanceKm(userLocation.lat, userLocation.lng, h.lat, h.lng)
          : null;
      return { ...h, distanceKm };
    });

    const filtered = withDistance.filter((h) => {
      if (q) {
        const hay = `${h.name} ${h.address} ${h.region}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (radiusFilter && userLocation) {
        if (h.distanceKm == null) return false;
        if (radiusFilter === "25" && h.distanceKm > 25) return false;
        if (radiusFilter === "50" && h.distanceKm > 50) return false;
        if (radiusFilter === "100" && h.distanceKm > 100) return false;
        if (radiusFilter === "over100" && h.distanceKm <= 100) return false;
      }

      return true;
    });

    const favSet = new Set(favoriteIds);

    filtered.sort((a, b) => {
      const aFav = favSet.has(a.id);
      const bFav = favSet.has(b.id);
      if (aFav !== bFav) return aFav ? -1 : 1;

      if (sortMode === "nearest") {
        if (a.distanceKm != null && b.distanceKm != null) {
          if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
        } else if (a.distanceKm != null) {
          return -1;
        } else if (b.distanceKm != null) {
          return 1;
        }
        // Tie-breaker: wait time (available first)
        if (a.waitMinutes != null && b.waitMinutes != null) {
          return a.waitMinutes - b.waitMinutes;
        }
        if (a.waitMinutes != null) return -1;
        if (b.waitMinutes != null) return 1;
        return a.name.localeCompare(b.name, lang);
      }

      // sortMode === "waitTime": available times ascending, unavailable (null/gray) ALWAYS at end
      if (a.waitMinutes != null && b.waitMinutes != null) {
        if (a.waitMinutes !== b.waitMinutes) return a.waitMinutes - b.waitMinutes;
        if (a.distanceKm != null && b.distanceKm != null) {
          return a.distanceKm - b.distanceKm;
        }
        return a.name.localeCompare(b.name, lang);
      }
      if (a.waitMinutes != null) return -1;
      if (b.waitMinutes != null) return 1;

      if (a.distanceKm != null && b.distanceKm != null) {
        return a.distanceKm - b.distanceKm;
      }
      return a.name.localeCompare(b.name, lang);
    });

    return filtered;
  }, [data, searchQuery, radiusFilter, sortMode, userLocation, lang, favoriteIds]);

  const formattedUpdatedAt = useMemo(() => {
    if (!data?.updatedAt) return "";
    try {
      return new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : "en-CA", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(data.updatedAt));
    } catch {
      return "";
    }
  }, [data?.updatedAt, lang]);

  const themeActionLabel = theme === "dark" ? t.themeSwitchToLight : t.themeSwitchToDark;
  const themeLabel = theme === "dark" ? t.themeDark : t.themeLight;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Sticky Top Bar with 911 Emergency Call Button */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-[var(--text-strong)]">
                {t.appName}
              </h1>
              <p className="hidden sm:block truncate text-xs text-[var(--text-muted)]">
                {t.appSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Switcher */}
            <button
              type="button"
              onClick={() => setLang((l) => (l === "fr" ? "en" : "fr"))}
              aria-label="Switch language"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-strong)] hover:bg-[var(--bg-surface-alt)] transition-colors"
            >
              <Globe className="h-3.5 w-3.5 text-[#0F6E9B] dark:text-[#6BAFB6]" />
              <span>{lang === "fr" ? "EN" : "FR"}</span>
            </button>

            {/* Theme toggle (day / night). Icon shows the current mode. */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeActionLabel}
              title={themeActionLabel}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-strong)] hover:bg-[var(--bg-surface-alt)] transition-colors"
            >
              {/* Driven by the .dark class (set before paint) to avoid any icon flash on load */}
              <Sun className="h-3.5 w-3.5 text-amber-500 dark:hidden" />
              <Moon className="hidden h-3.5 w-3.5 text-[#6BAFB6] dark:block" />
              <span className="hidden sm:inline">{themeLabel}</span>
            </button>

            {/* Family Social Sign-In / Account Button */}
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              aria-label={authUser ? t.account : t.signIn}
              title={authUser ? authUser.displayName || authUser.email || t.account : t.signIn}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                authUser
                  ? "border-[#19A89D]/45 dark:border-[#6BAFB6]/45 bg-[#D6EEF7]/60 dark:bg-[#1C6D75]/45 text-[#0F6E9B] dark:text-[#E2E8F0]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-strong)] hover:bg-[var(--bg-surface-alt)]"
              }`}
            >
              {authUser?.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || t.account}
                  className="h-4.5 w-4.5 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="h-3.5 w-3.5 text-[#0F6E9B] dark:text-[#6BAFB6]" />
              )}
              <span className="hidden sm:inline max-w-[90px] truncate">
                {authUser ? authUser.displayName?.split(" ")[0] || t.account : t.signIn}
              </span>
            </button>

            {/* Direct 911 Button at the top */}
            <button
              type="button"
              onClick={() => setShow911Modal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#B83B3B] dark:bg-[#9E3838] border border-transparent dark:border-[#C24B4B]/40 px-3 text-xs sm:text-sm font-bold text-white/95 shadow-xs hover:bg-[#9E3131] dark:hover:bg-[#8A2F2F] active:scale-[0.98] transition-all"
            >
              <PhoneCall className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">{t.call911Short}</span>
              <span className="hidden sm:inline">{t.call911}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4 pb-12">
        {/* Controls Card: Location, Search, Sort & Radius */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[#F5E6D3] dark:bg-[var(--bg-surface)] p-4 shadow-xs space-y-3.5">
          {/* Location Row: postal code / city, with a small GPS button */}
            <form onSubmit={handlePostalSubmit} className="flex flex-1 gap-1.5">
              <div className="relative flex-1">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={postalInput}
                  onChange={(e) => setPostalInput(e.target.value)}
                  placeholder={t.usePostalPlaceholder}
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-9 pr-10 text-sm text-[var(--text-strong)] placeholder:text-[var(--text-muted)] focus:border-[#0F6E9B] dark:focus:border-[#6BAFB6] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleLocateMe(true)}
                  disabled={locating}
                  aria-label={t.useGps}
                  title={t.useGps}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-surface-alt)] ${
                    userLocation?.isGps
                      ? "text-[#19A89D] dark:text-[#6BAFB6]"
                      : "text-[var(--text-muted)] hover:text-[#0F6E9B] dark:hover:text-[#6BAFB6]"
                  }`}
                >
                  <Crosshair className={`h-4 w-4 ${locating ? "animate-spin" : ""}`} />
                </button>
              </div>
              <button
                type="submit"
                disabled={geocoding || !postalInput.trim()}
                className="h-10 rounded-xl bg-[#0F6E9B] dark:bg-[#2E8E97] px-3.5 text-xs sm:text-sm font-semibold text-white disabled:opacity-45 hover:opacity-95 transition-opacity"
              >
                {geocoding ? t.settingLocation : t.setLocation}
              </button>
            </form>
          {/* Active Location Badge, locating state, or "location off" hint */}
          {(userLocation || locating || locationError) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {userLocation && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D6EEF7]/60 dark:bg-[#1C6D75]/40 px-3 py-1 font-medium text-[#0F6E9B] dark:text-[#6BAFB6]">
                  <MapPin className="h-3.5 w-3.5" />
                  {userLocation.isGps ? (
                    <span>{t.locationActiveGps}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleLocateMe(true)}
                      title={t.useGps}
                      className="underline-offset-2 hover:underline"
                    >
                      {`${t.locationCustom}: ${userLocation.label}`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!userLocation.isGps) {
                        setSavedLocation(null);
                        hasSavedLocationRef.current = false;
                        try {
                          localStorage.removeItem("qc_er_saved_location");
                        } catch {
                          // Ignore storage errors
                        }
                      }
                      if (userLocation.isGps) {
                        try {
                          sessionStorage.setItem(GPS_OPT_OUT_KEY, "1");
                        } catch {}
                      }
                      setUserLocation(null);
                      setRadiusFilter(null);
                      setLocationError(null);
                    }}
                    aria-label={t.clearLocation}
                    className="ml-1 rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              {!userLocation && locating && (
                <p className="inline-flex items-center gap-1.5 text-xs text-[#556273] dark:text-[var(--text-muted)]">
                  <Crosshair className="h-3.5 w-3.5 animate-spin" />
                  {t.locating}
                </p>
              )}
              {locationError && !userLocation && !locating && (
                <p className="inline-flex flex-wrap items-center gap-x-1.5 text-xs text-[#556273] dark:text-[var(--text-muted)]">
                  <span>{locationError}</span>
                  <button
                    type="button"
                    onClick={() => handleLocateMe(true)}
                    className="font-semibold text-[#0F6E9B] underline-offset-2 hover:underline dark:text-[#6BAFB6]"
                  >
                    {t.useGps}
                  </button>
                </p>
              )}
            </div>
          )}
          {/* Hospital / Region Search Filter */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-9 pr-9 text-sm text-[var(--text-strong)] placeholder:text-[var(--text-muted)] focus:border-[#0F6E9B] dark:focus:border-[#6BAFB6] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Sort Mode Toggle: Nearest vs Wait Time */}
          <div className="flex flex-col gap-2.5 pt-0.5">
            <div
              role="group"
              aria-label={t.sortByLabel}
              className="grid w-full grid-cols-2 rounded-xl bg-white dark:bg-[var(--bg-surface-alt)] p-1 border border-[var(--border-subtle)]"
            >
                <button
                  type="button"
                  onClick={() => handleSelectSort("nearest")}
                  className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 min-h-9 py-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                    sortMode === "nearest"
                      ? "bg-[#0F6E9B] dark:bg-[#2E8E97] text-white shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-strong)]"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.sortNearest}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectSort("waitTime")}
                  className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 min-h-9 py-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                    sortMode === "waitTime"
                      ? "bg-[#0F6E9B] dark:bg-[#2E8E97] text-white shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-strong)]"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.sortWaitTime}</span>
                </button>
            </div>

            {/* 4 Distance Radius Filter Options (Default: all 120 shown) */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#556273] dark:text-[var(--text-muted)]">
                {t.radiusLabel}
              </span>
              <div className="grid w-full grid-cols-4 gap-1.5" role="group" aria-label={t.radiusLabel}>
                {RADIUS_OPTIONS.map((opt) => {
                  const active = radiusFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectRadius(opt.value)}
                      className={`inline-flex min-h-9 w-full items-center justify-center whitespace-nowrap rounded-full px-1.5 py-1 text-xs font-semibold border transition-all ${
                        active
                          ? "border-[#19A89D] dark:border-[#6BAFB6] bg-[#19A89D] dark:bg-[#2E8E97] text-white"
                          : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[#19A89D]/60"
                      }`}
                    >
                      {t[opt.labelKey]}
                    </button>
                  );
                })}
              </div>
            </div>

            {radiusFilter && !userLocation && !locating && (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                {t.radiusNeedsLocation}
              </p>
            )}
          </div>
        </section>

        {/* Color Legend & Live Count Bar */}
        <section className="mt-4 flex flex-col gap-2.5 px-1">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span>{t.legendGreen}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span>{t.legendYellow}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              <span>{t.legendRed}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              <span>{t.legendGray}</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <div className="font-semibold text-[var(--text-strong)]">
              {data ? (
                <>
                  {filteredHospitals.length}{" "}
                  {filteredHospitals.length === 1
                    ? t.hospitalShown
                    : t.hospitalsShown}
                  {filteredHospitals.length !== data.totalCount &&
                    ` (${t.ofTotal} ${data.totalCount})`}
                </>
              ) : (
                <span>&nbsp;</span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {formattedUpdatedAt && (
                <span>
                  {t.lastUpdated}: {formattedUpdatedAt}
                </span>
              )}
              <button
                type="button"
                onClick={() => fetchLiveStatus(true)}
                disabled={refreshing || loading}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[#0F6E9B] dark:text-[#6BAFB6] hover:bg-[var(--bg-surface)] disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>{refreshing ? t.refreshing : t.refresh}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Official Quebec.ca Outage Notice (when present) */}
        {data?.sourceNotice && (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-[#F5E6D3]/60 dark:bg-[#3A4B52]/70 p-3.5 text-xs leading-relaxed text-[var(--text-primary)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <p>{data.sourceNotice}</p>
          </div>
        )}

        {/* Non-blocking Refresh Error Banner (when existing data is still shown) */}
        {data && error && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-[var(--bg-surface)] px-4 py-3 text-xs">
            <span className="font-medium text-[var(--text-strong)]">
              {t.errorLoad}
            </span>
            <button
              type="button"
              onClick={() => fetchLiveStatus(true)}
              className="shrink-0 rounded-lg bg-[#0F6E9B] dark:bg-[#2E8E97] px-3 py-1.5 font-semibold text-white"
            >
              {t.retry}
            </button>
          </div>
        )}

        {/* Main Hospital List */}
        <section className="mt-3.5 space-y-3">
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-36 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              ))}
              <p className="text-center text-xs text-[var(--text-muted)] pt-1">
                {t.loading}
              </p>
            </div>
          ) : !data && error ? (
            <div className="rounded-2xl border border-red-500/30 bg-[var(--bg-surface)] p-6 text-center">
              <p className="text-sm font-medium text-[var(--text-strong)]">
                {t.errorLoad}
              </p>
              <button
                type="button"
                onClick={() => fetchLiveStatus(false)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0F6E9B] dark:bg-[#2E8E97] px-4 py-2.5 text-sm font-semibold text-white"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t.retry}</span>
              </button>
            </div>
          ) : filteredHospitals.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-sm text-[var(--text-muted)]">{t.noResults}</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setRadiusFilter(null);
                }}
                className="mt-4 inline-flex items-center rounded-xl bg-[#D6EEF7] dark:bg-[#1C6D75] px-4 py-2 text-xs font-semibold text-[#0F6E9B] dark:text-white"
              >
                {t.clearFilters}
              </button>
            </div>
          ) : (
            filteredHospitals.map((hospital) => (
              <HospitalCard
                key={hospital.id}
                hospital={hospital}
                lang={lang}
                userLocation={userLocation}
                isFavorite={favoriteIds.includes(hospital.id)}
                onToggleFavorite={toggleFavorite}
              />
            ))
          )}
        </section>

        {/* Footer */}
        <footer className="mt-8 border-t border-[var(--border-subtle)] pt-5 text-center text-xs leading-relaxed text-[var(--text-muted)] space-y-1.5">
          <p>{t.disclaimer}</p>
          <p>{t.sourceCredit}</p>
        </footer>
      </main>

      <Confirm911Modal
        open={show911Modal}
        lang={lang}
        onClose={() => setShow911Modal(false)}
      />

      <AuthModal
        open={showAuthModal}
        lang={lang}
        user={authUser}
        onClose={() => setShowAuthModal(false)}
      />

      <PwaInstall lang={lang} />
    </div>
  );
}
