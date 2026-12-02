"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ArrowRight, Heart, RotateCcw, ShoppingBag, Sparkles, ThumbsDown } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { isTasteTrait, TRAIT_LABEL } from "@/lib/design-traits";
import { emptySession, pickNext, recordSwipe, seededRng, styleProfile, type DeckCard, type PickReason, type SessionState, type SwipeAction } from "@/lib/swipe-engine";

type Mode = "online" | "stall";
type Phase = "attract" | "swipe" | "ask" | "result";
type SailDirection = "left" | "right" | "up";
type Lang = "pt" | "en";
type Profile = { audience?: "local" | "portugal" | "tourist"; buyingFor?: "me" | "gift"; ageBand?: "u18" | "18-29" | "30-44" | "45+" };
type PendingSwipe = { slug: string; action: SwipeAction; dwellMs: number; position: number; pickedBy: PickReason };

const SAIL_MS = 340;
const X_THRESHOLD = 110;
const Y_THRESHOLD = 120;
const ASK_AFTER = 5;
const ROUND = { stall: 15, online: 20 } as const;
const STALL_IDLE_MS = 45_000;
const FALLBACK_IMAGE = "/products/white-shirt-1.jpg";

const COPY = {
  pt: {
    attractTitle: "Qual é o teu estilo?",
    attractBody: "Enquanto esperas pela tua t-shirt, avalia os nossos designs. Desliza para a direita se adoras, para a esquerda se não é para ti.",
    start: "Começar",
    love: "Adoro", skip: "Passo", want: "Quero!",
    hint: "Direita adoro · esquerda passo · cima quero. Anónimo, sem dados pessoais.",
    forYou: "Para ti", fresh: "Novidade",
    askTitle: "3 toques rápidos?", askBody: "Ajuda-nos a perceber quem gosta de quê. É opcional e anónimo.",
    from: "De onde és?", local: "Maia / Porto", portugal: "Resto de Portugal", tourist: "Estrangeiro",
    for: "É para…", me: "Mim", gift: "Oferta",
    age: "Idade", skipAsk: "Saltar", done: "Continuar",
    wantTitle: "Boa escolha!", wantBody: (code: string) => `Diz-nos o código ${code} na banca e preparamos já.`,
    resultTitle: "O teu estilo", persona: { easy: "Apaixonas-te fácil", picky: "Exigente — e ainda bem", balanced: "Gosto apurado" },
    lovedTitle: "Os teus favoritos", noLoves: "Nada te conquistou ainda — vamos a mais uma ronda?",
    keepGoing: "Mais designs", nextCustomer: "Próximo cliente", showCounter: "Mostra estes códigos na banca",
    allSeen: "Viste todos os designs!", progress: (n: number, total: number) => `${n} / ${total}`,
    empty: "Sem designs disponíveis.",
  },
  en: {
    attractTitle: "What's your style?",
    attractBody: "While your t-shirt is being made, rate our designs. Swipe right if you love it, left if it's not for you.",
    start: "Start",
    love: "Love it", skip: "Skip", want: "Want it!",
    hint: "Right to love · left to skip · up to want. Anonymous, no personal data.",
    forYou: "For you", fresh: "Just in",
    askTitle: "3 quick taps?", askBody: "Helps us learn who likes what. Optional and anonymous.",
    from: "Where are you from?", local: "Maia / Porto", portugal: "Elsewhere in Portugal", tourist: "Abroad",
    for: "It's for…", me: "Me", gift: "A gift",
    age: "Age", skipAsk: "Skip", done: "Continue",
    wantTitle: "Great pick!", wantBody: (code: string) => `Tell us code ${code} at the stall and we'll print it for you.`,
    resultTitle: "Your style", persona: { easy: "You fall in love easily", picky: "Picky — in a good way", balanced: "Refined taste" },
    lovedTitle: "Your favourites", noLoves: "Nothing won you over yet — one more round?",
    keepGoing: "More designs", nextCustomer: "Next customer", showCounter: "Show these codes at the stall",
    allSeen: "You've seen every design!", progress: (n: number, total: number) => `${n} / ${total}`,
    empty: "No designs available.",
  },
} as const;

const TRAIT_EN: Record<string, string> = {
  cats: "Cats", animals: "Animals", portugal: "Portugal / Porto", maia: "Local Maia", "pop-culture": "Pop culture", music: "Music",
  gaming: "Gaming / retro", space: "Space / sci-fi", zombies: "Zombies / dark", "food-drink": "Food & drink", family: "Family",
  christmas: "Christmas", art: "Art / parody", urban: "Skate / bikes / urban", fantasy: "Fantasy", jar: "The jar series",
  typography: "Type & slogans", illustration: "Illustration", badge: "Badges & logos", funny: "Humour", cute: "Cute", edgy: "Edgy",
};

function uuid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
}

function storedId(storage: Storage | undefined, key: string) {
  try {
    const existing = storage?.getItem(key);
    if (existing) return existing;
    const value = uuid();
    storage?.setItem(key, value);
    return value;
  } catch {
    return uuid();
  }
}

export function DesignSwipe({ deck, mode }: { deck: DeckCard[]; mode: Mode }) {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>("pt");
  const t = COPY[lang];
  const [phase, setPhase] = useState<Phase>(mode === "stall" ? "attract" : "swipe");
  const [session, setSession] = useState<SessionState>(emptySession);
  const [current, setCurrent] = useState<{ card: DeckCard; reason: PickReason } | null>(null);
  const [profile, setProfile] = useState<Profile>({});
  const [asked, setAsked] = useState(false);
  const [roundStart, setRoundStart] = useState(0);
  const [wantToast, setWantToast] = useState<string | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [sailing, setSailing] = useState<SailDirection | null>(null);

  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const shownAt = useRef(0);
  const ids = useRef({ visitor: "", session: "" });
  const pending = useRef<PendingSwipe[]>([]);
  const profileSent = useRef(false);
  const flushTimer = useRef<number | undefined>(undefined);
  const lastTouch = useRef(0);
  const flushRef = useRef<() => void>(() => {});

  /* ---------- identity: online = one visitor; stall = every customer is a fresh round ---------- */
  const newRound = useCallback(() => {
    ids.current.session = uuid();
    try { if (mode === "online") sessionStorage.setItem("mim-swipe-session", ids.current.session); } catch { /* private mode */ }
  }, [mode]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      ids.current.visitor = storedId(window.localStorage, "mim-feedback-id");
      if (mode === "online") {
        ids.current.session = storedId(window.sessionStorage, "mim-swipe-session");
        if (!navigator.language.toLowerCase().startsWith("pt")) setLang("en");
      } else newRound();
      lastTouch.current = Date.now();
    }, 0);
    return () => window.clearTimeout(id);
  }, [mode, newRound]);

  /* ---------- logging ---------- */
  const flush = useCallback((withProfile?: Profile) => {
    if (flushTimer.current !== undefined) { window.clearTimeout(flushTimer.current); flushTimer.current = undefined; }
    const sendProfile = withProfile && Object.keys(withProfile).length && !profileSent.current;
    if (!pending.current.length && !sendProfile) return;
    if (!ids.current.visitor || !ids.current.session) return;
    const swipes = pending.current.splice(0, 25);
    if (sendProfile) profileSent.current = true;
    const body = JSON.stringify({ sessionId: ids.current.session, visitorId: ids.current.visitor, context: mode, swipes, ...(sendProfile ? { profile: withProfile } : {}) });
    void fetch("/api/swipe", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body }).catch(() => {
      if (pending.current.length < 100) pending.current.unshift(...swipes);
    });
    if (pending.current.length) flushTimer.current = window.setTimeout(() => flushRef.current(), 1500);
  }, [mode]);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); flush(); };
  }, [flush]);

  /* ---------- deck flow ---------- */
  const preload = useCallback((state: SessionState, card: DeckCard) => {
    for (const action of ["love", "skip"] as const) {
      const guess = pickNext(deck, recordSwipe(state, card, action, 1500), seededRng(state.seen.length + 7));
      if (guess?.card.imageKey) { const img = new window.Image(); img.src = guess.card.imageKey; }
    }
  }, [deck]);

  const showNext = useCallback((state: SessionState) => {
    const next = pickNext(deck, state);
    setCurrent(next);
    shownAt.current = performance.now();
    if (next) preload(state, next.card);
    return next;
  }, [deck, preload]);

  useEffect(() => {
    if (phase !== "swipe" || current || !deck.length) return;
    const id = window.setTimeout(() => { if (!showNext(session)) setPhase("result"); }, 0);
    return () => window.clearTimeout(id);
  }, [phase, current, deck.length, session, showNext]);

  const resetForNextCustomer = useCallback(() => {
    flush();
    newRound();
    profileSent.current = false;
    setSession(emptySession());
    setCurrent(null);
    setProfile({});
    setAsked(false);
    setRoundStart(0);
    setWantToast(null);
    setLang("pt");
    setPhase("attract");
  }, [flush, newRound]);

  /* Stall: an idle tablet goes back to the attract screen for the next customer. */
  useEffect(() => {
    if (mode !== "stall") return;
    const touch = () => { lastTouch.current = Date.now(); };
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    const timer = window.setInterval(() => {
      if (phase !== "attract" && Date.now() - lastTouch.current > STALL_IDLE_MS) resetForNextCustomer();
    }, 5000);
    return () => { window.removeEventListener("pointerdown", touch); window.removeEventListener("keydown", touch); window.clearInterval(timer); };
  }, [mode, phase, resetForNextCustomer]);

  /* Stall: keep the screen awake. */
  useEffect(() => {
    if (mode !== "stall" || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const request = () => { (navigator as Navigator & { wakeLock: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock.request("screen").then((value) => { lock = value; }).catch(() => {}); };
    request();
    const onVisible = () => { if (document.visibilityState === "visible") request(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); void lock?.release().catch(() => {}); };
  }, [mode]);

  const decide = useCallback((action: SwipeAction) => {
    if (!current) return;
    const dwellMs = Math.round(performance.now() - shownAt.current);
    const nextState = recordSwipe(session, current.card, action, dwellMs);
    pending.current.push({ slug: current.card.slug, action, dwellMs, position: nextState.history.length, pickedBy: current.reason });
    if (pending.current.length >= 4) flush();
    else if (flushTimer.current === undefined) flushTimer.current = window.setTimeout(() => flush(), 3000);
    setSession(nextState);
    setDrag({ x: 0, y: 0 });
    setSailing(null);
    const rated = nextState.history.length;
    if (!asked && rated === ASK_AFTER) { setAsked(true); setCurrent(null); setPhase("ask"); return; }
    if (rated - roundStart >= ROUND[mode]) { setCurrent(null); flush(); setPhase("result"); return; }
    if (!showNext(nextState)) { flush(); setPhase("result"); }
  }, [current, session, asked, roundStart, mode, flush, showNext]);

  const sail = useCallback((direction: SailDirection) => {
    if (!current || sailing || phase !== "swipe") return;
    setSailing(direction);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => {
      if (direction === "up") {
        const card = current.card;
        decide("want");
        if (mode === "online") { flush(); router.push(`/designs/${card.slug}`); return; }
        setWantToast(card.code || card.name);
        window.setTimeout(() => setWantToast(null), 2600);
        return;
      }
      decide(direction === "right" ? "love" : "skip");
    }, reduce ? 0 : SAIL_MS);
  }, [current, sailing, phase, decide, mode, flush, router]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      if (event.key === "ArrowRight") { event.preventDefault(); sail("right"); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); sail("left"); }
      else if (event.key === "ArrowUp") { event.preventDefault(); sail("up"); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sail]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (sailing || event.button !== 0) return;
    start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== event.pointerId) return;
    setDrag({ x: event.clientX - start.current.x, y: Math.min(0, event.clientY - start.current.y) });
  }
  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.id !== event.pointerId) return;
    start.current = null;
    setDragging(false);
    if (drag.y < -Y_THRESHOLD && Math.abs(drag.y) > Math.abs(drag.x)) sail("up");
    else if (drag.x > X_THRESHOLD) sail("right");
    else if (drag.x < -X_THRESHOLD) sail("left");
    else setDrag({ x: 0, y: 0 });
  }

  const traitName = (trait: string) => (lang === "en" ? TRAIT_EN[trait] : TRAIT_LABEL[trait]) ?? trait;
  const langToggle = (
    <div className="flex gap-1 text-xs font-black uppercase">
      {(["pt", "en"] as const).map((value) => (
        <button key={value} type="button" onClick={() => setLang(value)} className={`px-2 py-1 ${lang === value ? "bg-white text-black" : "text-white/60"}`} aria-pressed={lang === value}>{value}</button>
      ))}
    </div>
  );

  if (!deck.length) return <p className="p-10 text-center">{t.empty}</p>;

  /* ---------- attract screen (stall) ---------- */
  if (phase === "attract") {
    return (
      <div role="button" tabIndex={0} onClick={() => { lastTouch.current = Date.now(); setPhase("swipe"); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setPhase("swipe"); } }} className="flex min-h-[100svh] w-full cursor-pointer flex-col items-center justify-center gap-8 px-6 text-center">
        <BrandLogo className="h-28 w-auto" />
        <div className="relative mx-auto aspect-square w-[min(70vw,360px)]">
          {deck.slice(0, 3).map((card, index) => (
            <div key={card.slug} className="absolute inset-0 border border-white/15 bg-[#eee9df] shadow-2xl" style={{ transform: `rotate(${(index - 1) * 7}deg) translateY(${index * 4}px)` }}>
              <Image src={card.imageKey || FALLBACK_IMAGE} alt="" fill unoptimized sizes="360px" className="object-contain p-[10%]" />
            </div>
          ))}
        </div>
        <div className="max-w-md">
          <h1 className="text-4xl font-black uppercase tracking-[-.04em]">{COPY.pt.attractTitle}</h1>
          <p className="mt-1 text-lg font-black uppercase text-white/50">{COPY.en.attractTitle}</p>
          <p className="mt-4 text-white/65">{COPY.pt.attractBody}</p>
        </div>
        <span className="flex h-16 items-center gap-3 bg-[var(--brand)] px-10 text-xl font-black uppercase">{COPY.pt.start} / {COPY.en.start}<ArrowRight /></span>
      </div>
    );
  }

  /* ---------- quick profile (optional) ---------- */
  if (phase === "ask") {
    const option = <K extends keyof Profile>(key: K, value: NonNullable<Profile[K]>, label: string) => (
      <button key={String(value)} type="button" onClick={() => setProfile((old) => ({ ...old, [key]: old[key] === value ? undefined : value }))}
        className={`min-h-12 border px-3 py-2 text-sm font-black uppercase ${profile[key] === value ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-white/20 bg-white/5"}`}>{label}</button>
    );
    const finish = (save: boolean) => {
      const clean = save ? Object.fromEntries(Object.entries(profile).filter(([, value]) => value)) as Profile : {};
      if (save) flush(clean);
      setPhase("swipe");
    };
    return (
      <div className="mx-auto flex min-h-[calc(100svh-6rem)] max-w-xl flex-col justify-center gap-6 px-4 py-8">
        <div className="flex items-start justify-between gap-4"><div><h2 className="text-3xl font-black uppercase">{t.askTitle}</h2><p className="mt-2 text-white/60">{t.askBody}</p></div>{langToggle}</div>
        <fieldset><legend className="mb-2 text-xs font-black uppercase text-white/50">{t.from}</legend><div className="grid grid-cols-3 gap-2">{option("audience", "local", t.local)}{option("audience", "portugal", t.portugal)}{option("audience", "tourist", t.tourist)}</div></fieldset>
        <fieldset><legend className="mb-2 text-xs font-black uppercase text-white/50">{t.for}</legend><div className="grid grid-cols-2 gap-2">{option("buyingFor", "me", t.me)}{option("buyingFor", "gift", t.gift)}</div></fieldset>
        <fieldset><legend className="mb-2 text-xs font-black uppercase text-white/50">{t.age}</legend><div className="grid grid-cols-4 gap-2">{option("ageBand", "u18", "<18")}{option("ageBand", "18-29", "18–29")}{option("ageBand", "30-44", "30–44")}{option("ageBand", "45+", "45+")}</div></fieldset>
        <div className="grid grid-cols-2 gap-3"><button type="button" onClick={() => finish(false)} className="h-14 border border-white/20 font-black uppercase">{t.skipAsk}</button><button type="button" onClick={() => finish(true)} className="h-14 bg-[var(--brand)] font-black uppercase">{t.done}</button></div>
      </div>
    );
  }

  /* ---------- result: "your style" ---------- */
  if (phase === "result") {
    const style = styleProfile(session, isTasteTrait);
    const loved = style.loved.map((slug) => deck.find((card) => card.slug === slug)).filter((card): card is DeckCard => Boolean(card)).slice(-9).reverse();
    const allSeen = session.seen.length >= deck.length;
    return (
      <div className="mx-auto flex min-h-[calc(100svh-6rem)] max-w-xl flex-col gap-6 px-4 py-8">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs font-black uppercase tracking-[.16em] text-[var(--brand)]">{t.resultTitle}</p><h2 className="mt-2 text-4xl font-black uppercase tracking-[-.04em]">{t.persona[style.persona]}</h2></div>
          {langToggle}
        </div>
        {style.top.length > 0 && <div className="flex flex-wrap gap-2">{style.top.map((trait) => <span key={trait} className="flex items-center gap-1 bg-white px-3 py-2 text-sm font-black uppercase text-black"><Sparkles className="size-4" />{traitName(trait)}</span>)}</div>}
        <section>
          <h3 className="mb-3 text-xs font-black uppercase text-white/50">{t.lovedTitle}</h3>
          {loved.length ? (
            <div className="grid grid-cols-3 gap-2">{loved.map((card) => (
              <div key={card.slug} className="border border-white/10 bg-[#eee9df]">
                <div className="relative aspect-square"><Image src={card.imageKey || FALLBACK_IMAGE} alt={card.name} fill unoptimized sizes="180px" className="object-contain p-[10%]" /></div>
                <p className="bg-[var(--surface)] px-2 py-1 text-center font-mono text-[11px] font-bold text-white">{card.code || card.name}</p>
              </div>
            ))}</div>
          ) : <p className="text-white/60">{t.noLoves}</p>}
          {mode === "stall" && loved.length > 0 && <p className="mt-3 text-sm font-bold text-white/70">{t.showCounter}</p>}
        </section>
        {allSeen && <p className="text-sm font-bold text-white/60">{t.allSeen}</p>}
        <div className="mt-auto grid gap-3 sm:grid-cols-2">
          {!allSeen && <button type="button" onClick={() => { setRoundStart(session.history.length); setPhase("swipe"); }} className="flex h-16 items-center justify-center gap-2 bg-[var(--brand)] font-black uppercase"><Heart />{t.keepGoing}</button>}
          {mode === "stall" && <button type="button" onClick={resetForNextCustomer} className="flex h-16 items-center justify-center gap-2 border border-white/20 font-black uppercase"><RotateCcw />{t.nextCustomer}</button>}
        </div>
      </div>
    );
  }

  /* ---------- swiping ---------- */
  const product = current?.card;
  if (!product) return <div className="min-h-[60svh]" />;
  const width = typeof window !== "undefined" ? window.innerWidth : 800;
  const height = typeof window !== "undefined" ? window.innerHeight : 900;
  let x = drag.x, y = drag.y, rotate = drag.x / 14;
  if (sailing === "right") { x = width * 1.2; y = drag.y - 40; rotate = 28; }
  if (sailing === "left") { x = -width * 1.2; y = drag.y - 40; rotate = -28; }
  if (sailing === "up") { x = drag.x; y = -height * 1.1; rotate = drag.x / 14; }
  const loveOpacity = sailing === "right" ? 1 : Math.max(0, Math.min(1, drag.x / X_THRESHOLD));
  const skipOpacity = sailing === "left" ? 1 : Math.max(0, Math.min(1, -drag.x / X_THRESHOLD));
  const wantOpacity = sailing === "up" ? 1 : Math.max(0, Math.min(1, -drag.y / Y_THRESHOLD)) * (Math.abs(drag.y) > Math.abs(drag.x) ? 1 : 0.3);
  const progress = Math.min(1, Math.max(Math.abs(x) / X_THRESHOLD, Math.abs(y) / Y_THRESHOLD));
  const inRound = session.history.length - roundStart;
  const chip = current.reason === "match" ? t.forYou : current.reason === "discover" ? t.fresh : null;

  return (
    <div className="mx-auto flex min-h-[calc(100svh-6rem)] max-w-xl flex-col justify-center overflow-x-clip px-4 py-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="h-1.5 flex-1 bg-white/10" aria-label={t.progress(inRound, ROUND[mode])}><div className="h-full bg-[var(--brand)] transition-all" style={{ width: `${(inRound / ROUND[mode]) * 100}%` }} /></div>
        <span className="font-mono text-xs text-white/50">{t.progress(inRound, ROUND[mode])}</span>
        {langToggle}
      </div>
      <div className="relative">
        <div aria-hidden className="absolute inset-0 border border-white/15 bg-[#e4dfd4] transition-transform duration-200" style={{ transform: `scale(${0.94 + 0.06 * progress})` }} />
        <div
          key={`${product.slug}-${session.history.length}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className="relative z-10 cursor-grab touch-none select-none active:cursor-grabbing motion-reduce:transition-none"
          style={{ transform: `translate3d(${x}px,${y}px,0) rotate(${rotate}deg)`, transition: dragging ? "none" : `transform ${SAIL_MS}ms cubic-bezier(.2,.7,.3,1)` }}
        >
          <div className="relative aspect-square overflow-hidden border border-white/15 bg-[#eee9df]">
            <Image src={product.imageKey || FALLBACK_IMAGE} alt={product.name} fill priority sizes="(max-width:640px) 92vw, 576px" unoptimized draggable={false} className="pointer-events-none object-contain p-[9%]" />
            {chip && <span className="pointer-events-none absolute right-3 top-3 flex items-center gap-1 bg-black px-2 py-1 text-[11px] font-black uppercase text-white"><Sparkles className="size-3" />{chip}</span>}
            <span aria-hidden className="pointer-events-none absolute left-5 top-6 -rotate-12 border-4 border-[var(--brand)] px-3 py-1 text-3xl font-black uppercase text-[var(--brand)]" style={{ opacity: loveOpacity }}>{t.love}</span>
            <span aria-hidden className="pointer-events-none absolute right-5 top-6 rotate-12 border-4 border-black/70 px-3 py-1 text-3xl font-black uppercase text-black/70" style={{ opacity: skipOpacity }}>{t.skip}</span>
            <span aria-hidden className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 border-4 border-black bg-white px-3 py-1 text-3xl font-black uppercase text-black" style={{ opacity: wantOpacity }}>{t.want}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-x border-b border-white/15 bg-[var(--surface)] p-4">
            <div className="min-w-0"><h1 className="truncate text-xl font-black uppercase">{product.name}</h1>{product.code && <p className="font-mono text-xs text-white/45">{product.code}</p>}</div>
            {mode === "online"
              ? <Link href={`/designs/${product.slug}`} onPointerDown={(event) => event.stopPropagation()} onClick={() => { decide("want"); flush(); }} className="grid size-11 shrink-0 place-items-center bg-white text-black" aria-label={`${t.want} ${product.name}`}><ShoppingBag /></Link>
              : <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={() => sail("up")} className="grid size-11 shrink-0 place-items-center bg-white text-black" aria-label={`${t.want} ${product.name}`}><ShoppingBag /></button>}
          </div>
        </div>
        {wantToast && (
          <div role="status" className="absolute inset-x-4 top-1/3 z-30 border-4 border-black bg-white p-5 text-center text-black shadow-2xl">
            <p className="text-2xl font-black uppercase">{t.wantTitle}</p>
            <p className="mt-2 font-bold">{t.wantBody(wantToast)}</p>
          </div>
        )}
      </div>
      <div className="relative z-20 mt-5 grid grid-cols-[1fr_auto_1fr] gap-3">
        <button disabled={!!sailing} onClick={() => sail("left")} className="flex h-16 items-center justify-center gap-2 border border-white/20 bg-white/5 font-black uppercase hover:bg-white/10"><ThumbsDown />{t.skip}</button>
        <button disabled={!!sailing} onClick={() => sail("up")} className="flex h-16 items-center justify-center gap-2 border border-white/20 bg-white px-4 font-black uppercase text-black hover:brightness-95" aria-label={t.want}><ShoppingBag /><span className="max-sm:hidden">{t.want}</span></button>
        <button disabled={!!sailing} onClick={() => sail("right")} className="flex h-16 items-center justify-center gap-2 bg-[var(--brand)] font-black uppercase text-white hover:brightness-110"><Heart />{t.love}</button>
      </div>
      <p className="mt-4 text-center text-xs text-white/45">{t.hint}</p>
    </div>
  );
}
