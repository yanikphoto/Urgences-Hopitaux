"use client";

import { isNativeApp, prefGet, prefSet } from "./native";

export type ProPlan = "annual" | "pass48h";

export interface Entitlement {
  isPro: boolean;
  plan: ProPlan | null;
  expiresAt: string | null;
  source: "preview" | "store" | "restore" | "none";
}

const ENTITLEMENT_KEY = "qc_er_entitlement";
const PREVIEW_KEY = "qc_er_preview_tier";

export const PRODUCT_IDS = {
  annual: "ca.urgencesquebec.pro.annual",
  pass48h: "ca.urgencesquebec.pro.pass48h",
} as const;

function emptyEntitlement(): Entitlement {
  return { isPro: false, plan: null, expiresAt: null, source: "none" };
}

function stillValid(ent: Entitlement): Entitlement {
  if (!ent.isPro) return emptyEntitlement();
  if (ent.expiresAt && Date.parse(ent.expiresAt) <= Date.now()) {
    return emptyEntitlement();
  }
  return ent;
}

export async function readStoredEntitlement(): Promise<Entitlement> {
  try {
    const raw = (await prefGet(ENTITLEMENT_KEY)) || localStorage.getItem(ENTITLEMENT_KEY);
    if (!raw) return emptyEntitlement();
    return stillValid(JSON.parse(raw) as Entitlement);
  } catch {
    return emptyEntitlement();
  }
}

async function writeEntitlement(ent: Entitlement): Promise<void> {
  const raw = JSON.stringify(ent);
  await prefSet(ENTITLEMENT_KEY, raw);
}

export function readPreviewTier(): "free" | "pro" | null {
  try {
    const value = localStorage.getItem(PREVIEW_KEY);
    if (value === "free" || value === "pro") return value;
  } catch {
    // Ignore
  }
  return "free";
}

export function writePreviewTier(tier: "free" | "pro"): void {
  try {
    localStorage.setItem(PREVIEW_KEY, tier);
  } catch {
    // Ignore
  }
}

export function shouldHidePreviewBar(): boolean {
  if (process.env.NEXT_PUBLIC_HIDE_PREVIEW_BAR === "true") return true;
  return isNativeApp();
}

/**
 * Store purchases. Native shells should later swap the body of these
 * functions for RevenueCat / StoreKit / Play Billing. Until store products
 * exist, web preview uses the Free/Pro bar and restore reads the on-device receipt cache.
 */
export async function purchasePlan(plan: ProPlan): Promise<Entitlement> {
  if (!isNativeApp()) {
    throw new Error("store_only");
  }

  // Placeholder until RevenueCat is configured with App Store / Play products.
  // A real native build will replace this with Purchases.purchasePackage(...).
  const expiresAt =
    plan === "pass48h"
      ? new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const ent: Entitlement = { isPro: true, plan, expiresAt, source: "store" };
  await writeEntitlement(ent);
  return ent;
}

export async function restorePurchases(): Promise<Entitlement> {
  const stored = await readStoredEntitlement();
  if (stored.isPro) {
    const restored = { ...stored, source: "restore" as const };
    await writeEntitlement(restored);
    return restored;
  }
  return emptyEntitlement();
}

export async function getActiveEntitlement(previewEnabled: boolean): Promise<Entitlement> {
  if (previewEnabled) {
    const preview = readPreviewTier();
    if (preview === "pro") {
      return { isPro: true, plan: "annual", expiresAt: null, source: "preview" };
    }
    if (preview === "free") {
      return emptyEntitlement();
    }
  }
  return readStoredEntitlement();
}
