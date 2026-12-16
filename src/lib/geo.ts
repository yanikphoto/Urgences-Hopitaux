import type { UserLocation } from "./types";

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

export function buildGoogleMapsDirectionsUrl(
  hospital: {
    name: string;
    address: string;
    lat: number | null;
    lng: number | null;
  },
  userLocation: UserLocation | null
): string {
  const params = new URLSearchParams({ api: "1" });
  if (hospital.lat != null && hospital.lng != null) {
    params.set("destination", `${hospital.lat},${hospital.lng}`);
  } else {
    params.set("destination", `${hospital.name}, ${hospital.address}, QC`);
  }

  // Only pass explicit origin when user entered a manual postal code/city;
  // when using GPS, omitting origin lets Google/Apple Maps use live device GPS.
  if (userLocation && !userLocation.isGps) {
    params.set("origin", `${userLocation.lat},${userLocation.lng}`);
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function formatPhoneHref(phone: string | null): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  return cleaned ? `tel:${cleaned}` : null;
}
