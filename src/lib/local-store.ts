"use client";

export interface SavedPlace {
  id: string;
  kind: "home" | "parents" | "chalet" | "custom";
  label: string;
  lat: number;
  lng: number;
}

export interface SavedDoctor {
  id: string;
  name: string;
  specialty: string;
  phone: string;
  email: string;
}

export interface WaitAlertRule {
  hospitalId: string;
  hospitalName: string;
  thresholdHours: number;
}

const PLACES_KEY = "qc_er_saved_places";
const DOCTORS_KEY = "qc_er_saved_doctors";
const ALERTS_KEY = "qc_er_wait_alerts";
const PUSH_KEY = "qc_er_closure_push";
const CHECKS_KEY = "qc_er_checklist";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export function loadPlaces(): SavedPlace[] {
  const places = readJson<SavedPlace[]>(PLACES_KEY, []);
  return Array.isArray(places) ? places : [];
}

export function savePlaces(places: SavedPlace[]): void {
  writeJson(PLACES_KEY, places);
}

export function loadDoctors(): SavedDoctor[] {
  const doctors = readJson<SavedDoctor[]>(DOCTORS_KEY, []);
  return Array.isArray(doctors) ? doctors : [];
}

export function saveDoctors(doctors: SavedDoctor[]): void {
  writeJson(DOCTORS_KEY, doctors);
}

export function loadWaitAlerts(): WaitAlertRule[] {
  const rules = readJson<WaitAlertRule[]>(ALERTS_KEY, []);
  return Array.isArray(rules) ? rules : [];
}

export function saveWaitAlerts(rules: WaitAlertRule[]): void {
  writeJson(ALERTS_KEY, rules);
}

export function loadClosurePush(): boolean {
  try {
    return localStorage.getItem(PUSH_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveClosurePush(on: boolean): void {
  try {
    localStorage.setItem(PUSH_KEY, on ? "1" : "0");
  } catch {
    // Ignore
  }
}

export function loadChecklist(): boolean[] {
  const checks = readJson<boolean[]>(CHECKS_KEY, [false, false, false, false, false]);
  return Array.isArray(checks) && checks.length === 5 ? checks : [false, false, false, false, false];
}

export function saveChecklist(checks: boolean[]): void {
  writeJson(CHECKS_KEY, checks);
}
