import { quebecProvider } from "./qc";
import type { RegionId, RegionProvider } from "./types";

const PROVIDERS: Record<RegionId, RegionProvider> = {
  qc: quebecProvider,
};

export const DEFAULT_REGION: RegionId = "qc";

export function isRegionId(value: string | null | undefined): value is RegionId {
  return value === "qc";
}

export function getRegionProvider(region: string | null | undefined = DEFAULT_REGION): RegionProvider {
  if (isRegionId(region)) return PROVIDERS[region];
  return PROVIDERS[DEFAULT_REGION];
}

export function listRegionProviders(): RegionProvider[] {
  return Object.values(PROVIDERS);
}

export type { RegionId, RegionProvider } from "./types";
