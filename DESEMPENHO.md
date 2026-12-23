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

**A média fica acima de 60 FPS em todos os palcos: a mais baixa é 70, no Pêndulo.** Não é um mínimo absoluto: até 3,6% das imagens demoram mais do que 17,5 ms e a pior demorou 25,1 ms. Os 120 FPS estáveis não foram atingidos, só o Clube e o Café andam lá perto.

Os números variam muito entre corridas (o Pêndulo fez 108 e 70), conforme o calor do Mac e o que está aberto. O MacBook Air não tem ventoinha. Com partilha de ecrã no Discord, os mesmos palcos caíram para 39 a 84 FPS. Fora do teste, a app baixa a resolução sozinha quando não aguenta.

Em corridas anteriores apareceram soluços isolados de 117 a 326 ms (Festival, Arena, Colmeia, Pêndulo). Não se repetiram nesta e a causa não está provada.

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
