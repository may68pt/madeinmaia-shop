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
    lead: "A Made in Maia nasceu de um reboot: o de alguém que decidiu que o principal objetivo da vida é ser feliz.",
    turnTitle: "Primeiro a pessoa. Depois o negócio.",
    turn: [
      "O habitual é a pessoa moldar-se a um modelo de negócio que já existe e que nunca para de mudar, como a operação comercial de uma agência de marketing digital.",
      "O Paulo trocou a ordem. Para ser feliz, tinha de construir o modelo de negócio à volta da pessoa.",
    ],
    usual: "O costume: a pessoa encaixa no negócio.",
    ours: "Made in Maia: o negócio cresce à volta da pessoa.",
    paulo: "O Paulo Sá Ferreira vive na Maia desde “sempre”.",
    pauloNote: "Nasceu em 1981. Em 1982, com cerca de seis meses, tornou-se maiato, com os pais e o irmão Pedro, quase três anos mais velho. O “sempre” tem aspas por causa dos dez anos em Inglaterra.",
    homeTitle: "Cresceu num sítio chamado Novo Rumo.",
    home: [
      "A Urbanização Novo Rumo foi um projeto pioneiro de habitação cooperativa. Nos anos a seguir ao 25 de Abril, as pessoas juntavam-se em cooperativas para construir as casas onde iam viver.",
      "Havia eventos da comunidade, e o São João era incrível.",
    ],
    houses: "A cooperativa construiu 297 moradias na Maia. Numa delas cresceu o Paulo.",
    source: "Número de moradias: estudo sobre habitação cooperativa no Grande Porto, Revista da Faculdade de Letras, Universidade do Porto",
    pathTitle: "Começou o 10.º ano quatro vezes, em três escolas.",
    path: [
      { title: "O infantário na Rua de Miguel Bombarda", text: "No Porto, na que é hoje a rua das galerias de arte. Foi lá que aprendeu inglês, muito cedo para a época." },
      { title: "Torrinha e Gomes Teixeira", text: "A primária ali perto, na Torrinha. Depois, a Escola Preparatória Gomes Teixeira." },
      { title: "De volta à Maia", text: "O 6.º ano na Preparatória da Maia. Do 7.º ao 9.º, na escola ao lado, a Secundária da Maia. O primeiro 10.º ano durou dois meses." },
      { title: "INED", text: "Desenho, engenharia e arquitetura. No primeiro ano chumbou, com a cabeça em todo o lado menos na escola. No segundo teve ótimas notas e, mesmo assim, decidiu mudar de curso." },
      { title: "Árvore", text: "Mais um 10.º ano, agora em Artes Gráficas, na Escola Artística e Profissional Árvore. Fez um curso de três anos em quatro. A culpa foi do amor." },
      { title: "XL Ideias", text: "O primeiro trabalho, numa pequena agência de comunicação e branding." },
      { title: "Árvore, outra vez", text: "Um ano depois voltou à escola, à noite, na primeira turma de sempre do curso de autor de produtos multimédia. As aulas acabavam à meia-noite. Foi um ano incrível." },
    ],
    norwichTitle: "Foi ser pai para uma cidade de que nunca tinha ouvido falar.",
    norwich: [
      "Em 2004, o Paulo mudou-se para Norwich, em Inglaterra. O filho, Rodrigo, nasceu lá nesse ano, e foi por ele que o Paulo ficou.",
      "Estudou Games Art and Design na Norwich School of Art and Design, hoje Norwich University of the Arts. Trabalhou em alguns jogos, mas foi com o design gráfico e o webdesign que ganhou a vida.",
    ],
    pedroTitle: "Pedro",
    pedro: [
      "Em 2008, o Paulo perdeu o irmão num acidente de automóvel, em Portugal. Parou o último ano do curso para fazer o luto. Mais tarde voltou e acabou-o.",
      "Com amigos do Pedro fez a Bad Samaritans, uma empresa que queria lançar um jogo, o Smallgodz. Não o conseguiram acabar.",
    ],
    rebootTitle: "Voltou a casa. Veio o trabalho, e depois o reboot.",
    reboot: [
      { title: "Purplematter", text: "Uma empresa com o Miguel, grande amigo dele e do Pedro. Durou até 2016." },
      { title: "euDigital", text: "A seguir, o marketing digital. Ao fim de dois anos, o sócio seguiu o seu caminho e o Paulo ficou com o barco." },
      { title: "Janeiro de 2020", text: "No primeiro dia de trabalho do ano, o Paulo acabou com a equipa. Pouco depois chegou a covid. Continuou com branding, consultoria e formação." },
      { title: "O burnout", text: "Veio depois da covid. Foi durante esse tempo que tudo o resto começou." },
    ],
    bornTitle: "E assim nasceu a Made in Maia.",
    born: [
      "O fascínio pelas t-shirts já vinha de trás: eram uma forma de viver do design e de ter ideias livres. O Paulo comprou uma prensa, aprendeu como a tecnologia funcionava e começou a fazer t-shirts para ele e para os amigos. Um dia montou uma banca e foi vendê-las nas festas da Maia.",
      "O amigo Ferna, artesão e ourives, tinha os dias livres, e os dois passavam muito tempo juntos. O Paulo fez-lhe um site. Entre t-shirts e quimonos, resolveram criar uma marca.",
      "São os dois filhos da Maia e queriam celebrar as coisas fixes da terra. O nome só podia ser este.",
    ],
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
    pauloNote: "He was born in 1981. In 1982, at around six months old, he became a citizen of Maia, with his parents and his brother Pedro, almost three years older. The quotation marks are for the ten years in England.",
    homeTitle: "He grew up in a place called New Direction.",
    home: [
      "In Portuguese, Novo Rumo. Urbanização Novo Rumo was a pioneering cooperative housing project. In the years after the 1974 revolution, people joined together in cooperatives to build the homes they would live in.",
      "There were community events, and São João was awesome.",
    ],
    houses: "The cooperative built 297 houses in Maia. Paulo grew up in one of them.",
    source: "Number of houses: study of cooperative housing in Greater Porto, Revista da Faculdade de Letras, University of Porto",
    pathTitle: "He started year 10 four times, in three schools.",
    path: [
      { title: "Nursery on Rua de Miguel Bombarda", text: "In Porto, on what is now the art gallery street. He learned English there, very early for the time." },
      { title: "Torrinha and Gomes Teixeira", text: "Primary school close by, at Torrinha. Then Escola Preparatória Gomes Teixeira." },
      { title: "Back to Maia", text: "Year 6 at Escola Preparatória da Maia. Years 7 to 9 at the school next door, Escola Secundária da Maia. The first year 10 lasted two months." },
      { title: "INED", text: "Drawing, engineering and architecture. He failed the first year, with his head everywhere but in school. The second time he got really good grades, and still decided to change course." },
      { title: "Árvore", text: "Another year 10, now in Graphic Arts, at Escola Artística e Profissional Árvore. He did a three-year course in four. Blame love." },
      { title: "XL Ideias", text: "The first job, at a small communication and branding agency." },
      { title: "Árvore, again", text: "A year later he went back to school at night, in the first ever class of the multimedia products author course. Lessons ended at midnight. It was an amazing year." },
    ],
    norwichTitle: "He became a father in a city he had never heard of.",
    norwich: [
      "In 2004, Paulo moved to Norwich, in England. His son Rodrigo was born there that year, and Rodrigo is why he stayed.",
      "He studied Games Art and Design at Norwich School of Art and Design, now Norwich University of the Arts. He worked on a few games, but graphic design and web design are how he made a living.",
    ],
    pedroTitle: "Pedro",
    pedro: [
      "In 2008, Paulo lost his brother in a car accident in Portugal. He stopped his final year to grieve. Later he went back and finished it.",
      "With Pedro's friends he made Bad Samaritans, a company that set out to release a game called Smallgodz. They never managed to finish it.",
    ],
    rebootTitle: "He came home. Work followed, and then the reboot.",
    reboot: [
      { title: "Purplematter", text: "A company with Miguel, a great friend of his and of Pedro's. It lasted until 2016." },
      { title: "euDigital", text: "Next came digital marketing. After two years his business partner went his own way, and Paulo kept the ship." },
      { title: "January 2020", text: "On the first working day of the year, Paulo let the whole team go. Covid arrived soon after. He carried on with branding, consulting and training." },
      { title: "Burnout", text: "It came after covid. That is when everything else began." },
    ],
    bornTitle: "And so Made in Maia was born.",
    born: [
      "The fascination with T-shirts went back years: they were a way to make a living from design and keep ideas free. Paulo bought a heat press, learned how the technology worked and started making T-shirts for himself and his friends. One day he set up a stall and went to sell them at Maia's town festivities.",
      "His friend Ferna, a craftsman and goldsmith, had his days free, and the two spent a lot of time together. Paulo built him a website. Between T-shirts and kimonos, they decided to start a brand.",
      "Both are sons of Maia, and they wanted to celebrate the cool things about the place. It could only have this name.",
    ],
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

/** One small house for each of the 297 the cooperative built in Maia. The orange one stands for Paulo's. */
function Houses({ label }: { label: string }) {
  return <svg viewBox="0 0 810 352" role="img" aria-label={label} className="w-full">
    {Array.from({ length: 297 }, (_, index) => <path key={index} transform={`translate(${(index % 27) * 30 + 4} ${Math.floor(index / 27) * 32 + 4})`} d="M11 0 22 10V24H0V10Z" fill={index === 154 ? "var(--brand)" : "var(--foreground)"} />)}
  </svg>;
}

const STUDY_URL = "https://ler.letras.up.pt/uploads/ficheiros/1589.pdf";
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
        <p className="mt-8 max-w-[48ch] text-xl leading-snug sm:text-2xl">{copy.pauloNote}</p>
      </div>
    </section>

    <section className="mx-auto max-w-[1440px] px-5 py-20 lg:px-10 lg:py-32">
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
        <h2 className={`${HEADING} max-w-[14ch] text-4xl leading-none sm:text-6xl`}>{copy.homeTitle}</h2>
        <div className="grid max-w-[60ch] content-start gap-5 text-lg leading-relaxed text-white/75 sm:text-xl">{copy.home.map((text) => <p key={text}>{text}</p>)}</div>
      </div>
      <figure className="mt-14 lg:mt-20"><Houses label={copy.houses} /><figcaption className="mt-6 text-lg font-semibold">{copy.houses}<a href={STUDY_URL} target="_blank" rel="noopener noreferrer" className={`mt-2 block max-w-[70ch] text-sm font-normal text-white/60 underline underline-offset-4 hover:text-white ${FOCUS}`}>{copy.source}</a></figcaption></figure>
    </section>

    <section className="bg-[var(--accent-brand)] text-[var(--ink)]">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-20 lg:grid-cols-2 lg:gap-16 lg:px-10 lg:py-28">
        <h2 className={`${HEADING} max-w-[12ch] self-start text-[clamp(2.5rem,6vw,5.5rem)] leading-none lg:sticky lg:top-32`}>{copy.pathTitle}</h2>
        <ol className="grid gap-9">{copy.path.map((step) => <li key={step.title}><h3 className="text-2xl font-black tracking-[-.03em]">{step.title}</h3><p className="mt-2 max-w-[52ch] text-lg leading-relaxed">{step.text}</p></li>)}</ol>
      </div>
    </section>

    <section className="mx-auto max-w-[1440px] px-5 py-20 lg:px-10 lg:py-32">
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
        <h2 className={`${HEADING} max-w-[16ch] text-4xl leading-none sm:text-6xl`}>{copy.norwichTitle}</h2>
        <div className="grid max-w-[60ch] content-start gap-5 text-lg leading-relaxed text-white/75 sm:text-xl">{copy.norwich.map((text) => <p key={text}>{text}</p>)}</div>
      </div>
      <div className="mt-20 max-w-[60ch] lg:ml-[calc(50%+2rem)] lg:mt-28">
        <h3 className="text-2xl font-semibold">{copy.pedroTitle}</h3>
        <div className="mt-4 grid gap-5 text-lg leading-relaxed text-white/75 sm:text-xl">{copy.pedro.map((text) => <p key={text}>{text}</p>)}</div>
      </div>
    </section>

    <section className="bg-[var(--foreground)] text-[var(--ink)]">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-20 lg:grid-cols-2 lg:gap-16 lg:px-10 lg:py-28">
        <h2 className={`${HEADING} max-w-[14ch] self-start text-4xl leading-none sm:text-6xl`}>{copy.rebootTitle}</h2>
        <ol className="grid gap-9">{copy.reboot.map((step) => <li key={step.title}><h3 className="text-2xl font-black tracking-[-.03em]">{step.title}</h3><p className="mt-2 max-w-[52ch] text-lg leading-relaxed">{step.text}</p></li>)}</ol>
      </div>
    </section>

    <section className="bg-[var(--accent-brand)] text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px] px-5 py-20 lg:px-10 lg:py-32">
        <h2 className={`${HEADING} max-w-[12ch] text-[clamp(2.8rem,9vw,8rem)] leading-[.98]`}>{copy.bornTitle}</h2>
        <div className="mt-12 grid max-w-[62ch] gap-6 text-lg leading-relaxed sm:text-xl lg:mt-16">{copy.born.map((text) => <p key={text}>{text}</p>)}</div>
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
