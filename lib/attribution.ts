"use client";

/* First-touch campaign attribution (utm_* and Meta's fbclid), kept for 30 days in this browser.
   Sent with the order so Studio shows which ad or post sold each t-shirt, even without the Meta Pixel. */

export type Attribution = { source?: string; medium?: string; campaign?: string; content?: string; fbclid?: string; landing?: string; at?: number };

const KEY = "mim-attribution";
const TTL = 30 * 86_400_000;

export function captureAttribution() {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const fresh: Attribution = {
      source: params.get("utm_source") ?? undefined,
      medium: params.get("utm_medium") ?? undefined,
      campaign: params.get("utm_campaign") ?? undefined,
      content: params.get("utm_content") ?? undefined,
      fbclid: params.get("fbclid") ?? undefined,
    };
    if (!fresh.source && !fresh.fbclid) {
      const referrer = document.referrer ? new URL(document.referrer).hostname : "";
      if (/instagram\.com$/.test(referrer)) fresh.source = "instagram";
      else if (/facebook\.com$/.test(referrer)) fresh.source = "facebook";
      else return;
      fresh.medium = "referral";
    }
    const existing = readAttribution();
    // A paid click (fbclid / utm) always wins over an older organic touch.
    if (existing && !fresh.fbclid && !params.get("utm_source")) return;
    const clean = Object.fromEntries(Object.entries(fresh).filter(([, value]) => value).map(([key, value]) => [key, String(value).slice(0, 120)])) as Attribution;
    window.localStorage.setItem(KEY, JSON.stringify({ ...clean, landing: window.location.pathname.slice(0, 120), at: Date.now() }));
  } catch { /* storage unavailable */ }
}

export function readAttribution(): Attribution | null {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Attribution | null;
    if (!value || !value.at || Date.now() - value.at > TTL) return null;
    return value;
  } catch {
    return null;
  }
}
