"use client";

import { getMeta, setMeta } from "@/src/lib/db";

export interface LocalAuthProfile {
  mode: "server" | "local";
  email: string;
  name: string;
  serverSessionActive: boolean;
}

export interface PinConfig {
  hashHex: string;
  saltHex: string;
}

const PIN_LOCK_STEPS_MS = [30_000, 120_000, 300_000, 900_000];
const UNLOCK_STORAGE_KEY = "motoparc_unlocked";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function hashPinPBKDF2(
  pin: string,
  existingSaltHex?: string
): Promise<PinConfig> {
  const enc = new TextEncoder();
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 100_000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );

  return {
    hashHex: bytesToHex(new Uint8Array(derivedBits)),
    saltHex: bytesToHex(saltBytes),
  };
}

export async function verifyPinPBKDF2(
  pin: string,
  config: PinConfig
): Promise<boolean> {
  const derived = await hashPinPBKDF2(pin, config.saltHex);
  if (derived.hashHex.length !== config.hashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < derived.hashHex.length; i++) {
    diff |= derived.hashHex.charCodeAt(i) ^ config.hashHex.charCodeAt(i);
  }
  return diff === 0;
}

export interface ClientAuthSnapshot {
  profile: LocalAuthProfile | null;
  hasPin: boolean;
  unlocked: boolean;
  lockedUntil: number;
  attempts: number;
}

export async function getClientAuthSnapshot(): Promise<ClientAuthSnapshot> {
  const [profile, pinConfig, lockedUntil, attempts] = await Promise.all([
    getMeta<LocalAuthProfile | null>("authProfile", null),
    getMeta<PinConfig | null>("pinConfig", null),
    getMeta<number>("pinLockedUntil", 0),
    getMeta<number>("pinAttempts", 0),
  ]);

  const unlocked =
    typeof window !== "undefined" &&
    window.sessionStorage.getItem(UNLOCK_STORAGE_KEY) === "1" &&
    Boolean(profile);

  return {
    profile,
    hasPin: Boolean(pinConfig),
    unlocked,
    lockedUntil,
    attempts,
  };
}

export function setSessionUnlockedFlag(unlocked: boolean): void {
  if (typeof window === "undefined") return;
  if (unlocked) {
    window.sessionStorage.setItem(UNLOCK_STORAGE_KEY, "1");
  } else {
    window.sessionStorage.removeItem(UNLOCK_STORAGE_KEY);
  }
  window.dispatchEvent(new Event("motoparc-auth-changed"));
}

export async function saveServerLoginProfile(user: {
  email: string;
  name: string;
}): Promise<void> {
  await setMeta<LocalAuthProfile>("authProfile", {
    mode: "server",
    email: user.email,
    name: user.name,
    serverSessionActive: true,
  });
  setSessionUnlockedFlag(true);
}

export async function enableLocalOfflineMode(
  ownerName: string,
  pin: string
): Promise<void> {
  const pinConfig = await hashPinPBKDF2(pin);
  await setMeta("pinConfig", pinConfig);
  await setMeta("pinAttempts", 0);
  await setMeta("pinLockedUntil", 0);
  await setMeta<LocalAuthProfile>("authProfile", {
    mode: "local",
    email: "proprietaire@local",
    name: ownerName.trim() || "Propriétaire",
    serverSessionActive: false,
  });
  setSessionUnlockedFlag(true);
}

export async function setupOrUpdatePin(pin: string): Promise<void> {
  const pinConfig = await hashPinPBKDF2(pin);
  await setMeta("pinConfig", pinConfig);
  await setMeta("pinAttempts", 0);
  await setMeta("pinLockedUntil", 0);
}

export async function unlockWithPin(pin: string): Promise<{
  ok: boolean;
  error?: string;
  lockedSeconds?: number;
}> {
  const lockedUntil = await getMeta<number>("pinLockedUntil", 0);
  const now = Date.now();
  if (lockedUntil > now) {
    const sec = Math.ceil((lockedUntil - now) / 1000);
    return {
      ok: false,
      lockedSeconds: sec,
      error: `Trop d'erreurs. Patientez ${sec} secondes.`,
    };
  }

  const pinConfig = await getMeta<PinConfig | null>("pinConfig", null);
  if (!pinConfig) {
    return {
      ok: false,
      error: "Aucun code PIN configuré. Reconnectez-vous.",
    };
  }

  const valid = await verifyPinPBKDF2(pin, pinConfig);
  if (valid) {
    await setMeta("pinAttempts", 0);
    await setMeta("pinLockedUntil", 0);
    setSessionUnlockedFlag(true);
    return { ok: true };
  }

  const attempts = (await getMeta<number>("pinAttempts", 0)) + 1;
  await setMeta("pinAttempts", attempts);

  if (attempts >= 5) {
    const step = Math.min(attempts - 5, PIN_LOCK_STEPS_MS.length - 1);
    const nextLock = now + PIN_LOCK_STEPS_MS[step];
    await setMeta("pinLockedUntil", nextLock);
    const sec = Math.ceil(PIN_LOCK_STEPS_MS[step] / 1000);
    return {
      ok: false,
      lockedSeconds: sec,
      error: `Code PIN incorrect. Accès bloqué ${sec} secondes.`,
    };
  }

  const remaining = 5 - attempts;
  return {
    ok: false,
    error: `Code PIN incorrect (${remaining} tentative${remaining > 1 ? "s" : ""} restante${remaining > 1 ? "s" : ""}).`,
  };
}

export async function isSyncAuthenticated(): Promise<boolean> {
  const profile = await getMeta<LocalAuthProfile | null>("authProfile", null);
  return Boolean(profile && profile.mode === "server" && profile.serverSessionActive);
}

export async function markServerSessionExpired(): Promise<void> {
  const profile = await getMeta<LocalAuthProfile | null>("authProfile", null);
  if (profile && profile.serverSessionActive) {
    await setMeta<LocalAuthProfile>("authProfile", {
      ...profile,
      serverSessionActive: false,
    });
  }
}

export async function logoutAndLock(): Promise<void> {
  try {
    if (typeof navigator === "undefined" || navigator.onLine) {
      await fetch("/api/auth/logout", { method: "POST" });
    }
  } catch {
    // Hors ligne : déconnexion locale sécurisée tout en gardant les données locales
  }

  const profile = await getMeta<LocalAuthProfile | null>("authProfile", null);
  if (profile) {
    await setMeta<LocalAuthProfile>("authProfile", {
      ...profile,
      serverSessionActive: false,
    });
  }
  setSessionUnlockedFlag(false);
}
