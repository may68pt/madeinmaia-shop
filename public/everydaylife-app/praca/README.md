# Colmeia (palco de jogo)

`praca.js` desenha uma casa na árvore com potes de vidro: um só mundo vertical que se percorre a deslizar. Cada função vive num **pote** de 70×100 px nativos (7 por 10).

O mundo tem 180 px nativos de largura (o cenário é desenhado em 360, para ecrãs largos). Cada andar sobe `PASSO` = 66 px (meio pote): os ímpares à esquerda do tronco, os pares à direita, por isso nunca há dois potes ao mesmo nível. A escada dá a volta ao tronco: `movel` é o lance da esquerda para a direita (mexe-se com `gira`), `volta` é o que passa por trás. Ordem de desenho: degraus, pessoas na escada, corrimão da escada, elevador, pessoas nas varandas, corrimão das varandas. O jardim (`horta`) ocupa o chão todo e o Super Pote (`potao`, 102×146) fica sob as raízes (`raizes`). A ordem, de cima para baixo, está em `ORDEM`; `arruma()` distribui tudo a partir do jardim.

## Juntar uma função nova
Um pote = uma entrada. Entra por baixo de "Em obras" e a árvore cresce; placa, mapa, avisos, banner e ‹ › aparecem sozinhos.
```js
PRACA.lugar({ id:'x', z:'copa', n:'NOME', d:'O que faz', c:'#cor-guia', // z: copa, casa ou raizes
  view: () => html,              // ecrã de dentro (ou `abre: () => {}`; com `modal: true` abre por cima)
  st: () => ({ s:'normal', badge:'', msg:'', pr:0 }), // pr > 0 entra nos avisos; pr >= 4 faz o pote brilhar
  info: () => ['42%', 'Viagem'], // segunda linha da placa
  draw(P, s, f) {},              // o interior: x 14–83, y −14…58, linha do chão em y 44
  atras(P, x, y, f, s, t) {},    // o que sai por trás do pote (opcional)
  fora(P, x, y, f, s, t) {},     // o que está por fora; (x, y) = canto do pote, t = 0…1 enquanto se toca
  icon(P) {} });                 // 16×16
```
`porta: false` tira a porta. `mestre(P, x, y, f, chapeu)` desenha a abelha anfitriã (salta e acena quando se toca). O Paulo e a Luna andam sozinhos (`rota`), perto da parte da árvore que está à vista, e entram nos potes.

## Pôr a arte final
Guardar os PNG aqui e indicá-los em `art.json`. O que faltar continua desenhado por código.
```json
{ "fundos":  { "arvore": { "day": "…", "night": "…" }, "corrimao": { "day": "…" } },
  "lugares": { "shop": { "normal": { "src": "loja_normal.png", "frames": 3, "ms": 250 }, "entregar": { "src": "loja_entregar.png" } } },
  "banners": { "shop": "loja_banner.png" }, "icones": { "shop": "loja_icone.png" } }
```
Tamanhos nativos: interior do pote 70×100 por frame (a app recorta o vidro e põe brilho, tampa e porta), banner 160×58, ícone 16×16. O fundo depende do número de andares: deixar para o fim.
Ids e estados: `tree` normal/ramo · `wheel` · `shop` normal/entregar · `goals` normal/novo · `decide` normal/encher/cheio · `log` · `toca` normal/assalto/cheia · `garden` normal/colheita/sede · `pote` normal/cheio · `r_films` `r_wall` `r_vault` `r_apps` `r_obra`.

## Títulos (`letreiros.js`)
Todos os nomes usam o mesmo alfabeto em pixel (12 px de altura, traço de 3). Cada função veste-o à sua maneira em `S`: `f` cor da letra, `h` contorno colorido, `e` profundidade, `luz` reflexo a passar, `pulo` letras desalinhadas, `folga` espaço à direita, `fim` enfeites. Um pote novo sem estilo recebe um a partir da sua cor. Carrega antes de `praca.js`.

## A gruta e o Bad Samaritan
`entrada` (a rocha no chão), `caverna` (túnel, esconderijo e escada até à Toca) e `malandro` (ele). Só aparecem quando a Toca existe. Os 10 loops vêm de `public/ponte/art/bs-loops.png`, feitos por `scripts/bad_samaritan_loops.py` a partir dos sprites do jogo; o mesmo script grava a folha `idle_loops` na pasta de sprites do jogo. A tabela `BS` (linha e duração de cada frame) tem de bater certo com o JSON.

## Escolher vários talhões (`jardim-multi.js`)
Arrastar faz a caixa, toque duplo junta, toque num escolhido larga. Um toque simples num talhão abre a folha de sempre (com 0,28 s de espera, para distinguir do toque duplo).
