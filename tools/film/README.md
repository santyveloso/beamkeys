# Fazer um filme

Um filme é uma lista de planos em `tools/takes/<nome>.mjs`. Os planos vêm de `shots.mjs`; vê-os todos com `node tools/film/film.mjs catalogo --sheet`.

1. **Mede a música:** `song.py` dá o tempo e as batidas (ver `SOM.md`).
2. **Escreve a lista.** Copia `tools/takes/teaser.mjs`. Cada linha é `s.nome(batida, duração, cor, opções)`. Qualquer valor do plano pode ser trocado nas opções. Um plano novo que resulte vai para `shots.mjs`.
3. **Rascunho:** `node tools/film/film.mjs <nome>`. Grava só os planos que mudaram, monta e avisa de luz a piscar, imagens repetidas ou pretas, lente demasiado perto de algo e cortes fora da batida.
4. **Revisão:** `node tools/film/review.mjs <nome>` abre em http://127.0.0.1:4195/. As respostas ficam em `.tmp/film/<nome>/notes.json`; lê-as antes de mudar planos.
5. **Final:** `node tools/film/film.mjs <nome> --final` faz o master ProRes 10 bits e a versão leve. `--size 3840x1608` para 4K.

Para ver sem gravar: `--plan` diz o que falta gravar, `--at 9,45` faz imagens soltas em qualidade final, `--sheet` faz uma folha com todos os planos.

## A câmara
`film: CAMERA` liga a lente e a película: círculos de luz cortados nos cantos e com rebordo, luz forte a queimar para branco, véu, grão e cortes já em movimento. A exposição fixa-se em cada plano. Sem `film`, a imagem é a antiga.

## A gravação
- Cada plano fica em `.tmp/film/<nome>/` com uma assinatura do que mostra. Mudar `src/`, `lab.html` ou `tools/oner-page.js` obriga a gravar todos.
- Meio segundo corre às escuras antes de cada plano, por isso um plano gravado sozinho sai como no filme.
- O número de exposições de cada imagem vem do desfoque e do movimento: 12 numa imagem nítida, até 256 numa muito desfocada.
