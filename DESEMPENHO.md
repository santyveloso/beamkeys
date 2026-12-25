# Desempenho

Apple M5 (8 núcleos de GPU), 16 GB, Chrome com GPU real, qualidade alta, 2560×1440, palco cheio, seis teclas carregadas (Q, Y, D, X, C, V: movimento duplo, chase, túnel de laser, chamas e CO₂). Medido em 2026-12-23, com o Mac em uso.

## O que se vê no ecrã
`node tools/fps-window.mjs 6`: janela real, sem som e em segundo plano, num ecrã de 120 Hz. 6 segundos por palco. Versão final, 23 de dezembro de 2026.

| Palco | FPS médios | Mediana | 5% piores | Pior | Imagens acima de 17,5 ms | Corrida anterior |
|---|---|---|---|---|---|---|
| Pêndulo | 70 | 16,6 ms | 16,8 ms | 24,9 ms | 3,6% | 108,5 |
| Arena | 75,6 | 16,6 ms | 16,8 ms | 25,1 ms | 2,2% | 99,3 |
| 8 Ball | 76,8 | 16,6 ms | 16,8 ms | 24,9 ms | 1,3% | 81,1 |
| Laço | 77,1 | 16,6 ms | 16,8 ms | 18,7 ms | 2,6% | 117,3 |
| Colmeia | 81,3 | 8,5 ms | 16,7 ms | 25,1 ms | 2,5% | 113,7 |
| Armazém | 81,3 | 8,5 ms | 16,8 ms | 23,3 ms | 2,5% | 118 |
| Cave | 82,3 | 8,4 ms | 16,8 ms | 18,7 ms | 2,4% | 120 |
| Estilhaços | 89,4 | 8,4 ms | 16,7 ms | 18,6 ms | 0,9% | 115,3 |
| Festival | 94,3 | 8,4 ms | 16,7 ms | 18,6 ms | 0,7% | 113,5 |
| Paperbark | 95,7 | 8,4 ms | 16,7 ms | 25,1 ms | 0,2% | 63,1 |
| Vime | 103 | 8,3 ms | 16,7 ms | 17,3 ms | 0% | 63,6 |
| Hélice | 103,5 | 8,3 ms | 16,7 ms | 18,3 ms | 0,2% | inválida |
| O Poço | 106,2 | 8,3 ms | 16,7 ms | 18,7 ms | 0,3% | 80,9 |
| Rua (a pé) | 112,3 | 8,3 ms | 16,6 ms | 18,3 ms | 0,1% | 103,2 |
| Clube | 119,3 | 8,3 ms | 8,6 ms | 16,9 ms | 0% | 120 |
| Café (a pé) | 119,3 | 8,3 ms | 8,4 ms | 16,7 ms | 0% | 99,3 |

**Nesta corrida, a média ficou acima de 60 FPS em todos os palcos: a mais baixa foi 70, no Pêndulo.** Não é um mínimo absoluto: até 3,6% das imagens demoram mais do que 17,5 ms e a pior demorou 25,1 ms. Os 120 FPS estáveis não foram atingidos, só o Clube e o Café andam lá perto.

Os números variam muito entre corridas (o Pêndulo fez 108 e 70), conforme o calor do Mac e o que está aberto. O MacBook Air não tem ventoinha. Com partilha de ecrã noutra app, os mesmos palcos caíram para 39 a 84 FPS. Fora do teste, a app baixa a resolução sozinha quando não aguenta.

Em corridas anteriores apareceram soluços isolados de 117 a 326 ms (Festival, Arena, Colmeia, Pêndulo). Não se repetiram nesta e a causa não está provada.

## Os 60 FPS são estáveis?
15 segundos seguidos por palco, 2560×1440, seis teclas, resolução fixa. "Pior segundo" é o menor número de imagens em qualquer segundo; a 60 Hz, 59 é o normal deste contador. Nesta sessão o ecrã alternou entre 60 e 120 Hz; o valor da coluna é o que se deduz da mediana.

Corrida com os 14 palcos:

| Palco | Ecrã | FPS médios | Pior segundo | Imagens com mais de 25,5 ms | Pior imagem | Nota |
|---|---|---|---|---|---|---|
| Pêndulo | 60 Hz | 60 | 59 | 0 de 900 | 17,7 ms | |
| Arena | 60 Hz | 58,5 | 52 | 23 de 877 | 34,2 ms | |
| 8 Ball | 60 Hz | 60 | 59 | 0 de 900 | 17,7 ms | |
| Laço | 60 Hz | 57,7 | 49 | 34 de 866 | 34,3 ms | |
| Colmeia | 60 Hz | 60 | 59 | 0 de 899 | 17,7 ms | |
| Armazém | 60 Hz | 58,2 | 49 | 27 de 872 | 34,2 ms | |
| Cave | 120 Hz | 98,5 | 42 | 8 de 1476 | 286,4 ms | |
| Estilhaços | 120 Hz | 120 | 119 | 0 de 1799 | 9,4 ms | |
| Festival | 120 Hz | 94,4 | 84 | 0 de 1417 | 17,5 ms | |
| Paperbark | 120 Hz | 89,3 | 80 | 0 de 1340 | 17,6 ms | |
| Vime | 120 Hz | 97,7 | 94 | 1 de 1466 | 33,3 ms | |
| Hélice | 120 Hz | 93 | 79 | 0 de 1397 | 17,6 ms | |
| O Poço | 120 Hz | 91,4 | 78 | 0 de 1370 | 17,6 ms | |
| Clube | 120 Hz | 118,1 | 102 | 0 de 1771 | 17,6 ms | |

Repetições a 120 Hz dos que falharam:

| Palco | Ecrã | FPS médios | Pior segundo | Imagens com mais de 25,5 ms | Pior imagem | Nota |
|---|---|---|---|---|---|---|
| Arena | 120 Hz | 82,2 | 55 | 1 de 1234 | 325 ms | |
| Laço | 120 Hz | 91,9 | 89 | 0 de 1378 | 17,6 ms | |
| Armazém | 120 Hz | 119,5 | 113 | 0 de 1793 | 16,8 ms | |
| Cave | 120 Hz | 110,1 | 92 | 0 de 1651 | 17,7 ms | |
| Armazém | 120 Hz | 117,1 | 103 | 0 de 1756 | 17,5 ms | |
| Laço | 120 Hz | 84,4 | 43 | 2 de 1266 | 458,3 ms | inválida, teclas soltas a meio |
| Arena | 120 Hz | 108,7 | 91 | 0 de 1631 | 25 ms | inválida, teclas soltas a meio |
| Cave | 120 Hz | 91,2 | 84 | 0 de 1368 | 17,6 ms | inválida, teclas soltas a meio |

Modo normal da app, em que ela escolhe a resolução:

| Palco | Ecrã | FPS médios | Pior segundo | Imagens com mais de 25,5 ms | Pior imagem | Nota |
|---|---|---|---|---|---|---|
| Arena | 120 Hz | 60,1 | 38 | 12 de 899 | 49,9 ms | |
| Laço | 120 Hz | 71,9 | 62 | 0 de 1079 | 25 ms | |
| Armazém | 120 Hz | 98 | 82 | 0 de 1469 | 16,8 ms | |

**Conclusão: 60 FPS estáveis não estão provados em todos os palcos.** Dez dos 14 aguentaram os 15 segundos com zero ou uma imagem atrasada. A Arena, o Laço, o Armazém e a Cave falharam pelo menos uma vez: de 8 a 34 imagens atrasadas. Na repetição válida, o Laço, o Armazém e a Cave não atrasaram nenhuma; a Arena teve um soluço de 325 ms. No modo normal a Arena também quebrou no início (38 imagens no pior segundo).

O custo de desenhar cada imagem, medido à parte, foi 14,3 ms na Arena, 10,8 no Laço e 8,4 no Armazém, com 16,7 ms disponíveis a 60 FPS. A Arena tem pouca folga. Outras apps usavam entre 13 e 31% da placa gráfica durante as medições. Podem explicar parte das falhas, mas isso não está provado.

## Alívio dos palcos pesados
Depois destas corridas cortei trabalho que não se vê: vértices repetidos nos modelos, fumo e fogo no reflexo do chão, luz de ecrãs virados para o outro lado e ruído calculado em fumo tapado. A imagem ficou igual na comparação lado a lado.

`node tools/ab.mjs`, versões alternadas, mediana por imagem: Arena 13,6 → 11,8 ms, Laço 10,6 → 9,5 ms (só com os dois primeiros cortes); Armazém 11,4 → 10,3 ms, Cave 10,5 → 9,8 ms (com todos). Na segunda ronda a mesma versão antiga da Arena passou de 13,6 para 29,5 ms sem mudar nada no código: o que está aberto no Mac pode duplicar os tempos.

A app também passou a reagir mais depressa. Se 12 das últimas 60 imagens atrasam, desenha com menos 20% dos pixels, e volta a subir quando fica calmo (`src/core/quality.ts`). Ignora soluços isolados.

Uma corrida dos 14 palcos feita com um jogo a abrir (outras apps com 42 a 55% da placa gráfica) deu 46 a 118 FPS e não conta como prova.

## Depois do alívio
23 de dezembro de 2026, 23h, ecrã a 120 Hz, resolução fixa, 15 segundos por palco, os 14 seguidos:

| Palco | FPS médios | Pior segundo | Imagens com mais de 25,5 ms | Pior imagem | Nota |
|---|---|---|---|---|---|
| Pêndulo | 120 | 119 | 0 de 1800 | 9,4 ms | |
| Arena | 102,1 | 91 | 0 de 1531 | 17,3 ms | |
| 8 Ball | 71,4 | 61 | 0 de 1071 | 25 ms | |
| Laço | 89,3 | 77 | 0 de 1340 | 17,7 ms | |
| Colmeia | 99 | 86 | 0 de 1484 | 17,7 ms | |
| Armazém | 94,8 | 82 | 0 de 1420 | 17,5 ms | |
| Cave | 90,6 | 70 | 0 de 1359 | 17,6 ms | |
| Estilhaços | 111,2 | 89 | 0 de 1668 | 17,7 ms | |
| Festival | 77,9 | 68 | 0 de 1169 | 17,7 ms | |
| Paperbark | 52,5 | 39 | 25 de 788 | 34,1 ms | |
| Vime | 42,8 | 29 | 78 de 642 | 67,5 ms | |
| Hélice | 45,6 | 38 | 29 de 684 | 34 ms | |
| O Poço | 47,9 | 33 | 34 de 718 | 41,8 ms | |
| Clube | 69,4 | 48 | 14 de 1041 | 317,6 ms | teclas soltas a meio |

Os nove primeiros não atrasaram nenhuma imagem. Os últimos cinco quebraram; no fim da corrida outra app estava a 154% do processador. Repetidos um a um, com pausas:

| Palco | FPS médios | Pior segundo | Imagens com mais de 25,5 ms | Pior imagem | Nota |
|---|---|---|---|---|---|
| Vime | 106,3 | 100 | 0 de 1594 | 24,9 ms | |
| O Poço | 115,8 | 111 | 0 de 1736 | 16,8 ms | |
| Hélice | 105,7 | 101 | 0 de 1586 | 17,5 ms | |
| Paperbark | 81,7 | 71 | 1 de 1226 | 33,8 ms | |
| Clube | 119,4 | 110 | 0 de 1791 | 16,7 ms | |
| 8 Ball | 71,7 | 55 | 2 de 1075 | 41,6 ms | |

**Conclusão: cada um dos 14 palcos tem uma corrida de 15 segundos, já depois do alívio, com zero ou uma imagem atrasada.** Isto não prova 60 FPS numa sessão longa: não se sabe se a quebra da corrida seguida veio dessa app ou do calor, e o teste de três minutos não chegou ao fim. O 8 Ball é o que tem menos folga (na repetição atrasou duas).

O controlo de resolução foi corrigido depois de descer sem necessidade ao trocar de palco. A correção passa nos testes unitários, mas ainda não foi medida na app.

## Tecido
Passo da simulação no processador, mediana: 8 Ball 1,6 ms (9 618 pontos), Paperbark 1,0 ms (7 462), Vime 0,2 ms (1 092).

## Antes e depois da otimização
`node tools/ab.mjs`: as duas versões alternadas no mesmo browser, por isso sofrem a mesma interferência. Mediana por imagem, com espera pela GPU.

| Palco | Antes | Depois | Ganho |
|---|---|---|---|
| Festival | 24,7 ms | 19,7 ms | 20% |
| Arena | 30,0 ms | 24,2 ms | 19% |
| Clube | 16,7 ms | 12,4 ms | 26% |

Estes tempos são mais altos do que os do ecrã porque aqui se espera que a GPU acabe cada imagem antes de começar a seguinte. Servem para comparar versões, não para dizer FPS.

CPU: 0,7 a 2 ms por imagem.

## O que mudou
- Uma só passagem com antisserrilhado para o palco, o público e os brilhos.
- Névoa dos lasers a meia resolução, com os feixes.
- Grelha de luzes mais apertada: cada píxel avalia menos luzes.
- Reflexos sem as paredes da arena, que não se viam.

## O que custa
Antisserrilhado com 2 amostras em vez de 4: as linhas finas das treliças ficam ligeiramente mais partidas, só visível com zoom de 2×.

## Pessoas novas (24 de dezembro de 2026)
1920×1080, corridas alternadas no mesmo Mac com outras apps abertas. Tempo até a placa gráfica acabar cada imagem, mediana de cada corrida. Antes: `4c2dfed`. Depois: `7f2703a`.

| Situação | Antes | Depois |
|---|---|---|
| `node tools/perf.mjs festival 1920 1080 crowd` | 12,2 e 16,0 ms | 9,8 e 13,0 ms |
| `node tools/perf.mjs salt 1920 1080 crowd` | 7,8 e 16,4 ms | 7,7 e 16,8 ms |

Uma terceira ronda ficou de fora porque outros testes começaram a meio e mediram 22 a 67 ms dos dois lados.

No meio do público do Festival, de dia, com 3 teclas, medido a 25 de dezembro com o Mac livre, três corridas de cada (`4c2dfed` contra `5f2fa04`): parado, a mediana passou de 5,2 para 6,5 ms; a andar, de 5,1 para 6,5 ms, e as imagens mais lentas (p95) de 5,6 para 11 ms. Quem está a menos de 4,2 m tem agora 10 000 a 15 000 triângulos e esqueleto, em vez de cerca de 4 000.

Os modelos pesam 4,96 MB e são pedidos depois de o palco aparecer.
