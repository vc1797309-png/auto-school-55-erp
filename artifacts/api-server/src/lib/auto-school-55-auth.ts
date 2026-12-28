import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

const staffCookieName = "auto_school_55_staff";
const cadetCookieName = "auto_school_55_cadet";
const sessionHours = 8;

type SessionPayload =
  | { kind: "staff"; expiresAt: number }
  | { kind: "cadet"; cadetId: string; expiresAt: number };

function hmac(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function safeEqualText(left: string, right: string): boolean {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

function sessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

function cookieHeader(name: string, value: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=${value}; Path=/api/auto-school-55; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function readCookie(req: Request, name: string): string | null {
  const cookieHeaderValue = req.headers.cookie;
  if (!cookieHeaderValue) return null;
  for (const segment of cookieHeaderValue.split(";")) {
    const [key, ...valueParts] = segment.trim().split("=");
    if (key === name) return valueParts.join("=") || null;
  }
  return null;
}

function issueSession(payload: SessionPayload): string {
  const secret = sessionSecret();
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${hmac(encoded, secret)}`;
}

function readSession(req: Request, name: string): SessionPayload | null {
  const secret = sessionSecret();
  const value = readCookie(req, name);
  if (!secret || !value) return null;

  const [encoded, signature, extra] = value.split(".");
  if (!encoded || !signature || extra) return null;
  if (!safeEqualText(signature, hmac(encoded, secret))) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!payload || payload.expiresAt <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function staffSessionFromRequest(req: Request): { expiresAt: string } | null {
  const payload = readSession(req, staffCookieName);
  if (!payload || payload.kind !== "staff") return null;
  return { expiresAt: new Date(payload.expiresAt).toISOString() };
}

export function cadetIdFromRequest(req: Request): string | null {
  return cadetSessionFromRequest(req)?.cadetId ?? null;
}

export function cadetSessionFromRequest(req: Request): { cadetId: string; expiresAt: string } | null {
  const payload = readSession(req, cadetCookieName);
  if (!payload || payload.kind !== "cadet") return null;
  return {
    cadetId: payload.cadetId,
    expiresAt: new Date(payload.expiresAt).toISOString(),
  };
}

export function createStaffCookie(): { value: string; expiresAt: string; header: string } {
  const expiresAt = Date.now() + sessionHours * 60 * 60 * 1000;
  const value = issueSession({ kind: "staff", expiresAt });
  return {
    value,
    expiresAt: new Date(expiresAt).toISOString(),
    header: cookieHeader(staffCookieName, value, sessionHours * 60 * 60),
  };
}

export function createCadetCookie(cadetId: string): { value: string; expiresAt: string; header: string } {
  const expiresAt = Date.now() + sessionHours * 60 * 60 * 1000;
  const value = issueSession({ kind: "cadet", cadetId, expiresAt });
  return {
    value,
    expiresAt: new Date(expiresAt).toISOString(),
    header: cookieHeader(cadetCookieName, value, sessionHours * 60 * 60),
  };
}

export function clearStaffCookie(): string {
  return cookieHeader(staffCookieName, "", 0);
}

export function clearCadetCookie(): string {
  return cookieHeader(cadetCookieName, "", 0);
}

export function verifyStaffPassword(provided: string): boolean {
  const configured = process.env.ADMIN_PASSWORD;
  return Boolean(configured && safeEqualText(provided, configured));
}

export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 24 * 60 * 60,
): { userId: string; chatId: string } | null {
  const values = new URLSearchParams(initData);
  const receivedHash = values.get("hash");
  const authDate = Number(values.get("auth_date"));
  const userText = values.get("user");
  if (!receivedHash || !userText || !Number.isFinite(authDate)) return null;
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (age < -60 || age > maxAgeSeconds) return null;

  const dataCheckString = [...values.entries()]
    .filter(([key]) => key !== "hash")
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expectedHash = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  if (!safeEqualText(receivedHash.toLowerCase(), expectedHash)) return null;

  try {
    const user = JSON.parse(userText) as { id?: unknown };
    if ((typeof user.id !== "number" && typeof user.id !== "string") || !/^\d+$/.test(String(user.id))) {
      return null;
    }
    const userId = String(user.id);
    return { userId, chatId: userId };
  } catch {
    return null;
  }
}

export function createCadetConfirmationCode(cadetId: string, slotId: string, qrSecret: string): {
  token: string;
  expiresAt: string;
} {
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const payload = `${cadetId}.${slotId}.${expiresAt}.${randomBytes(8).toString("base64url")}`;
  const token = `${payload}.${hmac(payload, qrSecret)}`;
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

export function verifyCadetConfirmationCode(
  token: string,
  cadetId: string,
  slotId: string,
  qrSecret: string,
): boolean {
  const [tokenCadetId, tokenSlotId, rawExpiry, nonce, signature, extra] = token.split(".");
  if (!tokenCadetId || !tokenSlotId || !rawExpiry || !nonce || !signature || extra) return false;
  const expiresAt = Number(rawExpiry);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const payload = `${tokenCadetId}.${tokenSlotId}.${rawExpiry}.${nonce}`;
  return (
    tokenCadetId === cadetId &&
    tokenSlotId === slotId &&
    safeEqualText(signature, hmac(payload, qrSecret))
  );
}
