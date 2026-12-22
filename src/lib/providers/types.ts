import type { ErStatusResponse, PermanentHospital } from "@/lib/types";

export type RegionId = "qc";

export interface RegionProvider {
  id: RegionId;
  country: "CA" | "US";
  label: { fr: string; en: string };
  hospitals: PermanentHospital[];
  fetchLiveStatus: () => Promise<ErStatusResponse>;
}
