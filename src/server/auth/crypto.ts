import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const globalForSecret = globalThis as unknown as {
  __motoparcEphemeralSecret?: string;
  __loginAttempts?: Map<string, { count: number; lockedUntil: number }>;
};

export function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET doit être configuré en production (au moins 16 caractères).");
  }
  if (!globalForSecret.__motoparcEphemeralSecret) {
    globalForSecret.__motoparcEphemeralSecret = randomBytes(32).toString("hex");
  }
  return globalForSecret.__motoparcEphemeralSecret;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function dummyPasswordCheck(password: string): void {
  scryptSync(password, "00000000000000000000000000000000", 64);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  /** Empreinte du mot de passe : changer le mot de passe invalide toutes les sessions ouvertes. */
  pv: string;
  exp: number;
}

export function passwordVersion(passwordHash: string): string {
  return createHmac("sha256", getAuthSecret()).update(passwordHash).digest("base64url").slice(0, 22);
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">, ttlSeconds = 30 * 24 * 60 * 60): string {
  const secret = getAuthSecret();
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const secret = getAuthSecret();
    const expectedSig = createHmac("sha256", secret).update(encoded).digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed?.userId || !parsed?.email || !parsed?.pv || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyBearerTokenConstantTime(authHeader: string | null): boolean {
  const expected = process.env.PEER_TOKEN?.trim();
  if (!expected || expected.length < 16 || !authHeader) {
    return false;
  }
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return false;
  const provided = match[1].trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function getAttemptsMap() {
  if (!globalForSecret.__loginAttempts) {
    globalForSecret.__loginAttempts = new Map();
  }
  return globalForSecret.__loginAttempts;
}

const LOCKOUT_STEPS_MS = [30_000, 60_000, 300_000, 900_000];

export function checkLoginRateLimit(keys: string[]): { allowed: boolean; retryAfterSec: number } {
  const map = getAttemptsMap();
  const now = Date.now();
  for (const key of keys) {
    const entry = map.get(key);
    if (entry && entry.lockedUntil > now) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000),
      };
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(keys: string[]): void {
  const map = getAttemptsMap();
  const now = Date.now();
  for (const key of keys) {
    const prev = map.get(key) ?? { count: 0, lockedUntil: 0 };
    const nextCount = prev.count + 1;
    let lockedUntil = prev.lockedUntil;
    if (nextCount >= 5) {
      const stepIdx = Math.min(nextCount - 5, LOCKOUT_STEPS_MS.length - 1);
      lockedUntil = now + LOCKOUT_STEPS_MS[stepIdx];
    }
    map.set(key, { count: nextCount, lockedUntil });
  }
}

export function clearLoginFailures(keys: string[]): void {
  const map = getAttemptsMap();
  for (const key of keys) {
    map.delete(key);
  }
}
