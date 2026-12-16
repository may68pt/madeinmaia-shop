/* A Ponte — the Bad Samaritan's lines for raids on Every Day (pt-PT).
   emo = a portrait in public/ponte/art (p_<emo>). {alvo} {qtd} {nome} are filled in by lib/ponte.ts. */
export type Fala = { emo: string; t: string };

export const FALAS: Record<string, Fala[]> = {
  chegada: [
    { emo: "smug", t: "Bela colmeia. Era pena se faltasse qualquer coisa." },
    { emo: "grin", t: "Não te levantes. Eu sirvo-me." },
    { emo: "suspicious", t: "Ninguém acordado? Ótimo." },
    { emo: "inhale", t: "Cheira a mel. E a descuido." },
  ],
  mel: [
    { emo: "laugh", t: "{qtd}🍯 d{alvo}. Imposto do fumo. Não passo recibo." },
    { emo: "grin", t: "{qtd}🍯? Para mim? Não precisavas." },
    { emo: "smoke_ring", t: "O mel d{alvo} fica-me tão bem. {qtd}🍯 para a toca." },
  ],
  peca: [
    { emo: "grin", t: "{nome}? Fica-me melhor. Admite." },
    { emo: "smug", t: "Levo {nome} d{alvo}. Empréstimo. Sem prazo." },
  ],
  deco: [
    { emo: "smug", t: "{nome} precisa de mais fumo. Levo para casa." },
    { emo: "grin", t: "O palco tinha coisas a mais. {nome}, por exemplo." },
  ],
  ambos: [
    { emo: "grin", t: "Paulo, Luna… dividir é amor. Eu divido: fico com tudo." },
  ],
  tissot: [
    { emo: "grin", t: "Gato bonito. Fica comigo até me apanharem." },
    { emo: "shy", t: "Ele ronrona. Eu não sabia que isto fazia isso." },
  ],
  desafio: [
    { emo: "smoke_ring", t: "Queres de volta? Apanha-me, se conseguires." },
    { emo: "suspicious", t: "Tens {horas}h. Depois vai tudo para a toca." },
  ],
  fantasma: [
    { emo: "smug", t: "O meu fumo lembra-se da tua melhor corrida. Bate-a e pago juros a dobrar." },
  ],
  vitoria: [
    { emo: "sheepish", t: "Pronto, pronto. Leva. E diz ao gato que fui simpático." },
    { emo: "annoyed", t: "Hoje ganhaste. Amanhã volto com mais fome." },
    { emo: "cough", t: "Cof… está bem. Fica com os juros também." },
  ],
  vitoria_tissot: [
    { emo: "dizzy", t: "Leva o bicho. Arranhou-me o fumo todo." },
  ],
  toca: [
    { emo: "smug", t: "Acabou o tempo. Está na minha toca. Vem buscar, se tiveres coragem." },
  ],
  tissot_volta: [
    { emo: "dizzy", t: "Toma lá o gato. Fugiu sozinho e arranhou-me o fumo todo." },
  ],
  contra: [
    { emo: "shock", t: "Na MINHA toca? Que falta de educação." },
    { emo: "startled", t: "Isto é tudo emprestado, ok? EMPRESTADO." },
  ],
  contra_vitoria: [
    { emo: "overload", t: "Levaram a toca inteira. Vou ter de recomeçar do zero." },
  ],
  contra_derrota: [
    { emo: "laugh", t: "Obrigado pela visita. E pelo mel da entrada." },
  ],
};

/* level id → how it is called in a line */
export const NIVEIS: Record<string, string> = {
  bancas: "As Bancas", mercado: "Hard Club", infante: "Rua do Infante", flores: "Rua das Flores",
  bairrose: "Bairro da Sé", ruaclerigos: "Rua dos Clérigos", verdades: "Escadas das Verdades", cais: "Cais da Ribeira",
  boavista: "Avenida da Boavista", metro: "Linha do Metro", tuneis: "Túneis do Mercado",
};
/* which levels he hides each kind of loot in */
export const NIVEL_POR: Record<string, string[]> = {
  mel: ["bancas", "mercado", "infante"],
  peca: ["flores", "bairrose", "ruaclerigos", "verdades"],
  deco: ["cais", "boavista"],
  tissot: ["metro"],
  contra: ["tuneis"],
};
