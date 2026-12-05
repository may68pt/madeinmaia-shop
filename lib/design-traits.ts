/**
 * Design traits: the "DNA" of each design, used by the swipe engine (what to show next)
 * and by Design BI (why people love a design).
 *
 * Every trait belongs to one facet. Designs get automatic traits from their name until
 * someone edits them in Studio → Design BI → Traits; after that the saved list wins.
 * Pure module (no "@/..." imports) so node tests can load it directly.
 */

export type TraitFacet = "theme" | "format" | "tone" | "language" | "colour";
export type TraitDef = { id: string; label: string; facet: TraitFacet };

export const TRAITS: TraitDef[] = [
  // Theme — what the design is about
  { id: "cats", label: "Gatos", facet: "theme" },
  { id: "animals", label: "Animais", facet: "theme" },
  { id: "portugal", label: "Portugal / Porto", facet: "theme" },
  { id: "maia", label: "Maia local", facet: "theme" },
  { id: "pop-culture", label: "Pop culture", facet: "theme" },
  { id: "music", label: "Música", facet: "theme" },
  { id: "gaming", label: "Gaming / retro", facet: "theme" },
  { id: "space", label: "Espaço / sci-fi", facet: "theme" },
  { id: "zombies", label: "Zombies / dark", facet: "theme" },
  { id: "food-drink", label: "Comida & bebida", facet: "theme" },
  { id: "family", label: "Família", facet: "theme" },
  { id: "christmas", label: "Natal", facet: "theme" },
  { id: "art", label: "Arte / paródia", facet: "theme" },
  { id: "urban", label: "Skate / motos / urbano", facet: "theme" },
  { id: "fantasy", label: "Fantasia", facet: "theme" },
  // Format — how it is drawn
  { id: "jar", label: "Série jarro", facet: "format" },
  { id: "typography", label: "Tipografia / frase", facet: "format" },
  { id: "illustration", label: "Ilustração", facet: "format" },
  { id: "badge", label: "Selo / logo", facet: "format" },
  // Tone
  { id: "funny", label: "Humor", facet: "tone" },
  { id: "cute", label: "Fofo", facet: "tone" },
  { id: "edgy", label: "Irreverente", facet: "tone" },
  // Language of any text on it
  { id: "lang-pt", label: "Texto PT", facet: "language" },
  { id: "lang-en", label: "Texto EN", facet: "language" },
  // Colour
  { id: "mono", label: "Monocromático", facet: "colour" },
  { id: "colourful", label: "A cores", facet: "colour" },
];

export const TRAIT_IDS = new Set(TRAITS.map((trait) => trait.id));
export const TRAIT_LABEL: Record<string, string> = Object.fromEntries(TRAITS.map((trait) => [trait.id, trait.label]));
export const TRAIT_FACET: Record<string, TraitFacet> = Object.fromEntries(TRAITS.map((trait) => [trait.id, trait.facet]));
export const FACET_LABEL: Record<TraitFacet, string> = { theme: "Tema", format: "Formato", tone: "Tom", language: "Língua", colour: "Cor" };

const RULES: Array<[RegExp, string[]]> = [
  [/\b(gat[oa]s?|cat|cats|kitten|kittens|miau|catmas|catu|wintergato|gatoshi)\b/i, ["cats", "animals"]],
  [/\b(pug|panda|racoon|gorila|gorilla|sapo|leao|leão|buldog|bulldog|unicorn|fish|sardines?|dragon|medusa|k9|cao|cão|caonishi|patito|ape|apenborough|spider)\b/i, ["animals"]],
  [/\b(porto|portugal|port|sardines?|descobrimentos|lidador|vinho|bottle|picos|ourtrun)\b/i, ["portugal"]],
  [/\b(maia|maiato|maiask8|fcmaiask8|lidador|arco club|madeinmaia)\b/i, ["maia"]],
  [/\b(groot|luffy|naruto|sasuke|hulk|lara croft|startrek|star trek|daft punk|dont panic|lego|barbies?|indiana jones|eddie|heroi|herois|heróis|super homens|cookie monster|freddy|bowie|cobain|marley|michael jackson|mercury|mincraft|minecraft|nintendo|pinoquio|alice|el camino|picasso)\b/i, ["pop-culture"]],
  [/\b(music|musica|música|rock|band|drummer|bohemian|daft punk|bowie|cobain|marley|mercury|michael jackson|blonknroll|eddie|caocerto)\b/i, ["music"]],
  [/\b(game|gameboy|arcade|nintendo|switch|mincraft|minecraft|retro|start|lara croft|bumper|outrun|ourtrun)\b/i, ["gaming"]],
  [/\b(space|espaco|espaço|alien|ufo|robots?|bot|cyberpunk|ciberpunk|startrek|troidzoid|piramide digital|port awakens|free space|steampunk|streampunk|fossil)\b/i, ["space"]],
  [/\b(zombie|skull|semente negra|jarhead|dark)\b/i, ["zombies"]],
  [/\b(pizza|cocktails?|hamburger|icream|ice ?cream|cookie|gigerbread|gingerbread|vinho|drunk|ovo|espuma|pickle|alho|agua|água|bottle|isqueiro)\b/i, ["food-drink"]],
  [/\b(family|uncle|aunt|dad|mother|kid|mom|mum)\b/i, ["family"]],
  [/\b(natal|christmas|catmas|santa|wintergato|gigerbread|gingerbread)\b/i, ["christmas"]],
  [/\b(picasso|olho|intemporalidade|paixoes|paixões|arvore|árvore|esquecimento|where is my face|beijo)\b/i, ["art"]],
  [/\b(skate|sk8|biker|cars|camino|surfing|triciclo|bumper)\b/i, ["urban"]],
  [/\b(knight|kinght|templario|templário|dragon|unicorn|magia|zen|guardiao|guardião|guardia|medusa|angel|ceus|céus)\b/i, ["fantasy"]],
  [/\b(jar|jarro|frasco|engarrafada|engarradada|copo)\b/i, ["jar"]],
  [/\b(idk|idgaf|tbh|am i drunk|cool (uncle|aunt|dad|kid|family)|first questions|attitude|code|scan here|dont panic|social club|atendimento|make europe|skate or die|mega)\b/i, ["typography", "funny"]],
  [/\b(selo|club|arco|lidador|isqueiro|air maia)\b/i, ["badge"]],
  [/\b(drunk|idgaf|zombie|skull|attitude|panic|stake or die|mega)\b/i, ["edgy"]],
  [/\b(kitten|kittens|angel|patito|cute|cool cat|icream kittens|panda)\b/i, ["cute"]],
];

const PT_WORDS = /\b(de|do|da|dos|das|no|na|em|ao|com|gato|gatos|jarro|frasco|natal|selo|espaco|espaço|musica|música|alegria|agua|água|vida|sapo|leao|leão|isqueiro|atendimento|prioritario|arvore|nuvem|olimpias|paixoes|semente|negra|bilhete|caldeirao)\b/i;
const EN_WORDS = /\b(the|and|of|my|is|first|questions|later|big|small|social|club|cool|space|cat|cats|kitten|start|game|save|world|dont|panic|free|attitude|drunk|code|family|uncle|aunt|dad|kid|mother|where|face|summer|rock|band|one|man|old|skool|scan|here)\b/i;

/** Best-guess traits from the design's name and the monochrome flag. */
export function autoTraits(name: string, monochrome = false): string[] {
  const found = new Set<string>();
  const text = name.normalize("NFC");
  for (const [pattern, traits] of RULES) if (pattern.test(text)) traits.forEach((trait) => found.add(trait));
  if (!found.has("typography")) found.add("illustration");
  if (found.has("typography") || found.has("badge")) {
    if (PT_WORDS.test(text)) found.add("lang-pt");
    if (EN_WORDS.test(text)) found.add("lang-en");
  }
  found.add(monochrome ? "mono" : "colourful");
  return [...found].filter((trait) => TRAIT_IDS.has(trait));
}

/** Saved traits win; otherwise the automatic guess. `auto` tells the UI which one is showing. */
export function resolveTraits(saved: unknown, name: string, monochrome = false): { traits: string[]; auto: boolean } {
  const list = Array.isArray(saved) ? saved.filter((trait): trait is string => typeof trait === "string" && TRAIT_IDS.has(trait)) : [];
  return list.length ? { traits: [...new Set(list)], auto: false } : { traits: autoTraits(name, monochrome), auto: true };
}

export function sanitizeTraits(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((trait): trait is string => typeof trait === "string" && TRAIT_IDS.has(trait)))].slice(0, 16) : [];
}

/** Subject + format traits: what the swipe engine uses for warm-up variety and "not the same theme twice". */
export function themesOf(traits: string[]): string[] {
  return traits.filter((trait) => TRAIT_FACET[trait] === "theme" || TRAIT_FACET[trait] === "format");
}

/** Traits worth telling a customer about in "your style" (not colour or language). */
export function isTasteTrait(trait: string): boolean {
  const facet = TRAIT_FACET[trait];
  return facet === "theme" || facet === "format" || facet === "tone";
}
