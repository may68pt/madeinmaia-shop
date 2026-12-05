"use client";

/* Meta (Instagram/Facebook) Pixel helpers. Inert unless NEXT_PUBLIC_META_PIXEL_ID is set
   AND the visitor accepted marketing cookies in the banner. */

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";
export const CONSENT_KEY = "mim-consent";
export const CONSENT_EVENT = "mim-consent-change";

type Fbq = (...args: unknown[]) => void;

export function consentState(): "granted" | "denied" | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export function setConsent(value: "granted" | "denied") {
  try { window.localStorage.setItem(CONSENT_KEY, value); } catch { /* ignore */ }
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

export function metaTrack(event: string, params: Record<string, unknown> = {}, eventId?: string) {
  if (typeof window === "undefined" || !META_PIXEL_ID || consentState() !== "granted") return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  if (!fbq) return;
  if (eventId) fbq("track", event, params, { eventID: eventId });
  else fbq("track", event, params);
}

/** The _fbp / _fbc cookies, sent with the order so the server-side Purchase matches the browser one. */
export function metaCookies() {
  if (typeof document === "undefined") return {};
  const read = (name: string) => document.cookie.split("; ").find((row) => row.startsWith(`${name}=`))?.split("=")[1];
  return { fbp: read("_fbp"), fbc: read("_fbc") };
}
