import crypto from "crypto";

// The passcode lives only in Vercel (Settings > Environment Variables) as
// ASSISTANT_PASSCODE. Changing it signs every device out.
export const MIN_PASSCODE_LENGTH = 10;
const COOKIE = "mmd_assistant";
const MAX_AGE = 60 * 60 * 24 * 180; // 180 days

let cached = { passcode: null, key: null };

function getPasscode() {
  const passcode = (process.env.ASSISTANT_PASSCODE || "").trim();
  return passcode.length >= MIN_PASSCODE_LENGTH ? passcode : null;
}

export function passcodeReady() {
  return getPasscode() !== null;
}

function derive(passcode) {
  return crypto.scryptSync(passcode, "mmd-bot-assistant", 32);
}

function getKey() {
  const passcode = getPasscode();
  if (!passcode) return null;
  if (cached.passcode !== passcode) cached = { passcode, key: derive(passcode) };
  return cached.key;
}

function sign(value, key) {
  return crypto.createHmac("sha256", key).update(value).digest("hex");
}

function safeEqual(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function checkPasscode(attempt) {
  const key = getKey();
  if (!key || typeof attempt !== "string" || attempt.length > 200) return false;
  return crypto.timingSafeEqual(derive(attempt.trim()), key);
}

// No passcode set means nobody gets in, never everybody.
export function isSignedIn(req) {
  const key = getKey();
  const token = req.cookies?.[COOKIE];
  if (!key || !token) return false;
  const [expires, signature] = token.split(".");
  if (!/^\d+$/.test(expires) || !signature) return false;
  if (Number(expires) < Date.now()) return false;
  return safeEqual(signature, sign(expires, key));
}

function cookie(value, maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function signedInCookie() {
  const expires = String(Date.now() + MAX_AGE * 1000);
  return cookie(`${expires}.${sign(expires, getKey())}`, MAX_AGE);
}

export function signedOutCookie() {
  return cookie("", 0);
}

// mmd-bot-web and mmd-bot-client are both built from this code.
// The client address only ever shows the client bot.
export function isClientSite(req) {
  return (req.headers.host || "").toLowerCase().startsWith("mmd-bot-client");
}
