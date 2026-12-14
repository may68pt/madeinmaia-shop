"use client";

import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/analytics";

// Made in Maia WhatsApp (international format, digits only).
const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "351939608879";

// Pages where the floating button would get in the way (back office, full-screen apps/games,
// pages that already have their own bottom-right button).
const HIDDEN_PREFIXES = [
  "/studio",
  "/linklabel",
  "/maker",
  "/everydaylife-app",
  "/mimbo-the-good-stuff-machine",
  "/charm-bar-selector",
  "/swipe",
];

export function WhatsAppButton() {
  const pathname = usePathname() || "/";
  if (HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return null;

  const onProduct = pathname.startsWith("/designs/") || pathname.startsWith("/produto/");
  const pageUrl = `https://madeinmaia.pt${pathname}`;
  const message = onProduct
    ? `Olá Made in Maia! Tenho uma pergunta sobre este design: ${pageUrl}`
    : "Olá Made in Maia! Tenho uma pergunta.";
  const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Fala connosco no WhatsApp"
      title="Fala connosco no WhatsApp"
      onClick={() => trackEvent("outbound_click", { metadata: { target: "whatsapp", path: pathname } })}
      className="mim-whatsapp-button fixed bottom-4 right-4 z-40 inline-flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_10px_30px_rgba(0,0,0,.45)] transition hover:scale-105 hover:bg-[#1ebe5b] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#25D366] sm:bottom-6 sm:right-6 sm:size-16"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-8 sm:size-9" fill="currentColor">
        <path d="M16.004 3C8.837 3 3.004 8.832 3.004 16c0 2.291.6 4.53 1.737 6.5L3 29l6.68-1.712A12.95 12.95 0 0 0 16.004 29C23.17 29 29 23.168 29 16S23.17 3 16.004 3Zm0 23.63c-1.98 0-3.92-.532-5.61-1.538l-.402-.24-3.964 1.016 1.058-3.865-.262-.414a10.58 10.58 0 0 1-1.63-5.589c0-5.862 4.77-10.63 10.632-10.63 5.86 0 10.628 4.768 10.628 10.63 0 5.861-4.768 10.63-10.45 10.63Zm5.83-7.96c-.32-.16-1.89-.932-2.183-1.039-.293-.107-.506-.16-.72.16-.213.32-.826 1.039-1.013 1.252-.186.213-.373.24-.693.08-.32-.16-1.35-.498-2.572-1.588-.95-.848-1.592-1.895-1.779-2.215-.186-.32-.02-.493.14-.652.144-.143.32-.373.48-.56.16-.186.213-.32.32-.533.107-.213.053-.4-.027-.56-.08-.16-.72-1.734-.986-2.374-.26-.623-.523-.539-.72-.549l-.613-.01c-.213 0-.56.08-.853.4-.293.32-1.12 1.094-1.12 2.668 0 1.574 1.146 3.094 1.306 3.308.16.213 2.256 3.444 5.466 4.83.764.33 1.36.527 1.825.674.767.244 1.465.21 2.017.127.615-.092 1.89-.773 2.157-1.519.267-.746.267-1.386.187-1.52-.08-.133-.293-.213-.613-.373Z" />
      </svg>
    </a>
  );
}
