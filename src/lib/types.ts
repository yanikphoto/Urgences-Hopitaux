export type Language = "fr" | "en";
export type ThemePreference = "light" | "dark";
export type SortMode = "nearest" | "waitTime" | "totalTime";
export type RadiusFilter = "25" | "50" | "100" | "over100" | null;
export type WaitCategory = "green" | "yellow" | "red" | "gray";
export type SpecialtyTag = "ped" | "trauma" | "mat";
export type AppTab = "er" | "alerts" | "help" | "pro";

export interface PermanentHospital {
  id: string;
  nofiche: string;
  name: string;
  address: string;
  region: string;
  ficheUrl: string;
  lat: number | null;
  lng: number | null;
  erPhone: string | null;
  erPhoneDisplay: string | null;
  erPhoneExtension: string | null;
  mainPhone: string | null;
  mainPhoneDisplay: string | null;
  phoneSource: "er" | "main" | "none" | "error";
  lastVerifiedAt: string;
  specialties: SpecialtyTag[];
}

export interface HospitalLiveStatus {
  id: string;
  nofiche: string;
  name: string;
  address: string;
  region: string;
  ficheUrl: string;
  lat: number | null;
  lng: number | null;
  erPhone: string | null;
  erPhoneDisplay: string | null;
  erPhoneExtension: string | null;
  phoneSource: "er" | "main" | "none" | "error";
  lastVerifiedAt: string;
  specialties: SpecialtyTag[];
  waitMinutes: number | null;
  waitDisplay: string | null;
  waitCategory: WaitCategory;
  peopleWaitingDoctor: number | null;
  totalPatientsInEr: number | null;
  stretcherOccupancyPct: number | null;
  avgWaitingRoomStay: string | null;
  avgStretcherStay: string | null;
}

export interface ErStatusResponse {
  region: string;
  updatedAt: string;
  sourceNotice: string | null;
  totalCount: number;
  phoneVerificationDue: boolean;
  hospitals: HospitalLiveStatus[];
}

export interface UserLocation {
  lat: number;
  lng: number;
  label: string;
  isGps: boolean;
}

export interface UserPreferencesDoc {
  favoriteIds: string[];
  savedLocation: {
    lat: number;
    lng: number;
    label: string;
  } | null;
  lang: Language;
  theme: ThemePreference;
  sortMode: SortMode;
  radiusFilter: RadiusFilter;
  updatedAt: string;
}
