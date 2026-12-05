import { createHash } from "node:crypto";

/* Meta Conversions API: tells Instagram/Facebook about a purchase from the server, so ads can
   optimise for sales even when the browser blocks the pixel. Inert unless NEXT_PUBLIC_META_PIXEL_ID
   and META_CAPI_TOKEN are set. Shares event_id with the browser Purchase, so Meta counts it once. */

const hash = (value: string | undefined) => (value ? createHash("sha256").update(value.trim().toLowerCase()).digest("hex") : undefined);

export type CapiPurchase = {
  reference: string;
  totalCents: number;
  contentIds: string[];
  numItems: number;
  email: string;
  phone?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  userAgent?: string;
  sourceUrl: string;
  consent: boolean;
};

export async function sendMetaPurchase(purchase: CapiPurchase) {
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const token = process.env.META_CAPI_TOKEN;
  if (!pixel || !token) return { skipped: true };
  const phone = purchase.phone?.replace(/[^\d]/g, "");
  const country = purchase.country && /portugal|^pt$/i.test(purchase.country.trim()) ? "pt" : undefined;
  const user_data = Object.fromEntries(Object.entries({
    em: [hash(purchase.email)],
    ph: phone ? [hash(phone.startsWith("351") || phone.length > 9 ? phone : `351${phone}`)] : undefined,
    ct: purchase.city ? [hash(purchase.city.replace(/\s+/g, ""))] : undefined,
    zp: purchase.postalCode ? [hash(purchase.postalCode.replace(/\s+/g, ""))] : undefined,
    country: country ? [hash(country)] : undefined,
    // Browser identifiers only when the customer accepted marketing cookies.
    fbp: purchase.consent ? purchase.fbp : undefined,
    fbc: purchase.consent ? purchase.fbc : undefined,
    client_ip_address: purchase.consent ? purchase.clientIp : undefined,
    client_user_agent: purchase.consent ? purchase.userAgent : undefined,
  }).filter(([, value]) => value !== undefined && !(Array.isArray(value) && value[0] === undefined)));
  const body = {
    data: [{
      event_name: "Purchase",
      event_time: Math.floor(Date.now() / 1000),
      event_id: purchase.reference,
      action_source: "website",
      event_source_url: purchase.sourceUrl,
      user_data,
      custom_data: { currency: "EUR", value: purchase.totalCents / 100, content_ids: purchase.contentIds, content_type: "product", num_items: purchase.numItems, order_id: purchase.reference },
    }],
    ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}),
  };
  const response = await fetch(`https://graph.facebook.com/v21.0/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Meta CAPI ${response.status}`);
  return { skipped: false };
}
