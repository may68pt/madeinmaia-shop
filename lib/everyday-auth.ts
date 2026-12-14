/* Every Day — private access. A device that typed the hive key (EVERYDAY_KEY) gets an httpOnly cookie
   holding HMAC(key, label). Changing EVERYDAY_KEY on Render logs every device out.
   Web Crypto only, so it works in the proxy and in route handlers alike. */
export const ED_COOKIE = "ed_auth";
export const ED_NOINDEX = "noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate, noai, noimageai";

let memo: { key: string; tok: string } | null = null;
export async function everydayToken(key = process.env.EVERYDAY_KEY ?? ""): Promise<string> {
  if (!key) return "";
  if (memo && memo.key === key) return memo.tok;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("everyday-auth-v1")));
  const tok = Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
  memo = { key, tok };
  return tok;
}
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length || !a.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function everydayCookieOk(value: string | undefined): Promise<boolean> {
  const tok = await everydayToken();
  return !!tok && !!value && sameText(value, tok);
}
