# Desempenho

Apple M5 (8 núcleos de GPU), 16 GB, Chrome com GPU real, qualidade alta, 2560×1440, palco cheio, seis teclas carregadas (Q, Y, D, X, C, V: movimento duplo, chase, túnel de laser, chamas e CO₂). Medido em 2026-12-23, com o Mac em uso.

## O que se vê no ecrã
`node tools/fps-window.mjs`: janela real, sem som e em segundo plano, num ecrã de 120 Hz. 9 segundos por palco.

| Palco | FPS médios | Mediana | 5% piores | Pior | Imagens acima de 17,5 ms |
|---|---|---|---|---|---|
| Festival | 90 | 8,4 ms | 16,7 ms | 17,4 ms | 0% |
| Arena | 69 | 16,6 ms | 16,8 ms | 25,7 ms | 2,4% |
| Clube | 111 | 8,3 ms | 16,6 ms | 17,6 ms | 0,1% |

**A meta de 60 FPS a 2560×1440 está cumprida.** Os 120 FPS estáveis não: o clube anda perto, a arena não. Numa corrida anterior houve um soluço isolado de 317 ms no festival e outro de 117 ms na arena; não se repetiram e a causa não está provada.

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
