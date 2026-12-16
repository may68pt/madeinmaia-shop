"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { useLocale } from "@/components/locale-provider";
import { StoreHeader } from "@/components/store-header";
import type { NavigationItem } from "@/lib/site-navigation";

// Story copy. Portuguese (pt-PT) is the original; every other language falls back to English.
const COPY = {
  pt: {
    title: "Um negócio à medida de uma pessoa.",
    lead: "A Made in Maia nasceu do recomeço de alguém que decidiu que o principal objetivo da vida é ser feliz.",
    turnTitle: "Primeiro a pessoa. Depois o negócio.",
    turn: [
      "O habitual é a pessoa moldar-se a um modelo de negócio que já existe e que nunca para de mudar, como a operação comercial de uma agência de marketing digital.",
      "O Paulo trocou a ordem. Para ser feliz, tinha de construir o modelo de negócio à volta da pessoa.",
    ],
    usual: "O costume: a pessoa encaixa no negócio.",
    ours: "Made in Maia: o negócio cresce à volta da pessoa.",
    paulo: "O Paulo Sá Ferreira vive na Maia desde “sempre”.",
    pauloNote: "Mais precisamente, desde 1982.",
    todayTitle: "O que fazemos",
    today: [
      { title: "Peças com ideias", text: "T-shirts, long sleeves, hoodies e totes com designs originais, cheios de referências e humor local." },
      { title: "Feitas na Maia", text: "Desenhamos e imprimimos na Maia, em pequenas séries." },
      { title: "Uma label que abre histórias", text: "Cada peça traz uma Link Label. Sempre que a abres, aparece uma história, imagem ou vídeo diferente." },
    ],
    visit: "Também estamos no Porto, no Mercado Ferreira Borges / Hard Club, dentro do River Market.",
    shop: "Ver os designs",
    label: "Experimentar a Link Label",
  },
  en: {
    title: "A business cut to fit one person.",
    lead: "Made in Maia began with the reboot of someone who decided that the main goal in life is to be happy.",
    turnTitle: "The person first. Then the business.",
    turn: [
      "Usually, a person gets shaped to fit a business model that already exists and never stops changing, like the commercial operation of a digital marketing agency.",
      "Paulo swapped the order. To be happy, he had to build the business model around the person.",
    ],
    usual: "The usual way: the person fits into the business.",
    ours: "Made in Maia: the business grows around the person.",
    paulo: "Paulo Sá Ferreira has “always” lived in Maia.",
    pauloNote: "Since 1982, to be precise.",
    todayTitle: "What we make",
    today: [
      { title: "Pieces with ideas", text: "T-shirts, long sleeves, hoodies and totes with original designs, full of local references and humour." },
      { title: "Made in Maia, literally", text: "We design and print in Maia, in small runs." },
      { title: "A label that opens stories", text: "Every piece carries a Link Label. Each time you open it, you get a different story, image or video." },
    ],
    visit: "You can also find us in Porto, at Mercado Ferreira Borges / Hard Club, inside River Market.",
    shop: "See the designs",
    label: "Try the Link Label",
  },
};

const PERSON = "M200 92a42 42 0 1 1 0 84a42 42 0 1 1 0-84ZM112 330v-54a66 66 0 0 1 66-66h44a66 66 0 0 1 66 66v54Z";

/** The person is squeezed into a fixed box: whatever does not fit is cut off. */
function UsualWay({ label }: { label: string }) {
  return <svg viewBox="0 70 400 280" role="img" aria-label={label} className="w-full">
    <defs><clipPath id="mim-story-box"><rect x="150" y="112" width="100" height="196" /></clipPath></defs>
    <path d={PERSON} fill="none" stroke="currentColor" strokeOpacity=".4" strokeWidth="2" strokeDasharray="5 7" />
    <path d={PERSON} fill="var(--foreground)" clipPath="url(#mim-story-box)" />
    <rect x="150" y="112" width="100" height="196" fill="none" stroke="var(--brand)" strokeWidth="12" />
  </svg>;
}

/** The same person, whole, with the business drawn as outlines that follow their shape. */
function OurWay({ label }: { label: string }) {
  const rings = [148, 124, 100, 76, 52, 28];
  return <svg viewBox="0 0 400 420" role="img" aria-label={label} className="w-full">
    {rings.map((width, index) => <path key={width} d={PERSON} fill="none" strokeLinejoin="round" strokeWidth={width} stroke={index % 2 ? "var(--paper)" : "var(--accent-brand)"} />)}
    <path d={PERSON} fill="var(--foreground)" />
  </svg>;
}

const HEADING = "text-balance font-black uppercase tracking-[-.05em]";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current";

export function BrandStory({ navigation }: { navigation: NavigationItem[] }) {
  const { locale, strings } = useLocale();
  const copy = locale === "pt" ? COPY.pt : COPY.en;
  return <main id="mim-brand-story" className="storefront-dark min-h-screen overflow-x-clip bg-[var(--paper)] text-[var(--foreground)]">
    <StoreHeader navigation={navigation} />

    <section className="bg-[var(--accent-brand)] text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] px-5 pb-12 pt-16 sm:pb-16 sm:pt-24 lg:px-10 lg:pb-20 lg:pt-32">
        <h1 className={`${HEADING} max-w-[12ch] text-[clamp(3.1rem,11vw,9.5rem)] leading-[.98]`}>{copy.title}</h1>
        <p className="mt-10 max-w-[34ch] text-xl font-medium leading-snug sm:text-2xl lg:mt-16 lg:text-3xl">{copy.lead}</p>
      </div>
    </section>

    <section className="mx-auto max-w-[1440px] px-5 py-20 lg:px-10 lg:py-32">
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
        <h2 className={`${HEADING} max-w-[14ch] text-4xl leading-none sm:text-6xl`}>{copy.turnTitle}</h2>
        <div className="grid max-w-[60ch] gap-5 text-lg leading-relaxed text-white/75 sm:text-xl">{copy.turn.map((text) => <p key={text}>{text}</p>)}</div>
      </div>
      <div className="mt-16 grid items-end gap-12 sm:grid-cols-2 sm:gap-8 lg:mt-24 lg:gap-16">
        <figure><div className="mx-auto max-w-md"><UsualWay label={copy.usual} /></div><figcaption className="mx-auto mt-5 max-w-md text-lg font-semibold text-white/75">{copy.usual}</figcaption></figure>
        <figure><div className="mx-auto max-w-md"><OurWay label={copy.ours} /></div><figcaption className="mx-auto mt-5 max-w-md text-lg font-semibold">{copy.ours}</figcaption></figure>
      </div>
    </section>

    <section className="bg-[var(--foreground)] text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] px-5 py-20 lg:px-10 lg:py-28">
        <h2 className={`${HEADING} max-w-[18ch] text-[clamp(2.5rem,7vw,6rem)] leading-none`}>{copy.paulo}</h2>
        <p className="mt-6 text-xl sm:text-2xl">{copy.pauloNote}</p>
      </div>
    </section>

    <section className="mx-auto max-w-[1440px] px-5 py-20 lg:px-10 lg:py-28">
      <h2 className={`${HEADING} text-4xl leading-none sm:text-6xl`}>{copy.todayTitle}</h2>
      <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8 lg:gap-16">{copy.today.map((item) => <div key={item.title}><h3 className="text-2xl font-black tracking-[-.03em]">{item.title}</h3><p className="mt-3 max-w-[45ch] text-lg leading-relaxed text-white/70">{item.text}</p></div>)}</div>
      <p className="mt-14 max-w-[60ch] text-lg leading-relaxed text-white/70">{copy.visit}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/loja" className={`bg-[var(--accent-brand)] px-7 py-4 text-center font-black text-[var(--ink)] focus-visible:outline-white ${FOCUS}`}>{copy.shop}</Link>
        <Link href="/linklabel" className={`border border-white/30 px-7 py-4 text-center font-black hover:bg-white/10 ${FOCUS}`}>{copy.label}</Link>
      </div>
    </section>

    <footer className="mim-site-footer border-t border-white/10 px-5 pb-24 pt-10 lg:px-10"><div className="mx-auto flex max-w-[1440px] flex-col gap-6 sm:flex-row sm:items-center sm:justify-between"><Link href="/loja" aria-label="Made in Maia"><BrandLogo className="h-20 w-auto" /></Link><nav className="flex flex-wrap gap-5 text-sm text-white/65"><Link href="/legal/terms">{strings.terms}</Link><Link href="/legal/privacy">{strings.privacy}</Link><Link href="/legal/returns">{strings.returns}</Link></nav></div></footer>
  </main>;
}
