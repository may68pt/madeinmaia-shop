"use client";

import Script from "next/script";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { captureAttribution } from "@/lib/attribution";
import { CONSENT_EVENT, consentState, META_PIXEL_ID, metaTrack, setConsent } from "@/lib/meta-pixel";

/* Loads the Meta Pixel only after the visitor accepts marketing cookies (GDPR / CNPD), and records
   which ad or post brought them in. Without NEXT_PUBLIC_META_PIXEL_ID it only does the attribution. */
export function MetaPixel() {
  const pathname = usePathname();
  const [consent, setConsentState] = useState<"granted" | "denied" | null | "unknown">("unknown");

  useEffect(() => {
    const sync = () => setConsentState(consentState());
    const id = window.setTimeout(() => { captureAttribution(); sync(); }, 0);
    window.addEventListener(CONSENT_EVENT, sync);
    return () => { window.clearTimeout(id); window.removeEventListener(CONSENT_EVENT, sync); };
  }, []);

  useEffect(() => {
    if (consent === "granted") metaTrack("PageView");
  }, [pathname, consent]);

  if (!META_PIXEL_ID || pathname?.startsWith("/studio")) return null;
  return (
    <>
      {consent === "granted" && (
        <Script id="meta-pixel" strategy="afterInteractive">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${META_PIXEL_ID.replace(/[^0-9]/g, "")}');fbq('track','PageView');`}</Script>
      )}
      {consent === null && (
        <div role="dialog" aria-label="Cookies" className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-xl border border-white/15 bg-[#111] p-4 text-sm text-white shadow-2xl sm:inset-x-6">
          <p className="leading-relaxed text-white/80">Usamos cookies de marketing (Meta/Instagram) para medir os nossos anúncios e mostrar-te designs de que vais gostar. As estatísticas básicas do site são anónimas. <Link href="/legal/privacidade" className="font-bold underline">Privacidade</Link></p>
          <p className="mt-1 text-xs text-white/50">We use marketing cookies to measure our Instagram ads.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConsent("denied")} className="h-11 border border-white/20 font-black uppercase">Recusar</button>
            <button type="button" onClick={() => setConsent("granted")} className="h-11 bg-[var(--brand)] font-black uppercase">Aceitar</button>
          </div>
        </div>
      )}
    </>
  );
}
