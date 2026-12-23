# Plano do Beamkeys

Missão completa: `PROMPT-BEAMKEYS.md` (pasta do agente OpenBot). Este ficheiro diz o que está feito e o que vem a seguir.

## Decisões
- **Motor:** three.js com WebGL2 e GLSL próprio. No protótipo (128 cones, 2560×1440, M5): GLSL 6,8 ms, WebGL2 por TSL 7,1 ms, WebGPU 7,0 ms, com a mesma imagem. O custo de GPU é igual, o GLSL gasta metade do CPU e abre em mais browsers.
- **Estilo:** "Catedral de Costelas", sete costelas de truss sobre o público. Céu preto, lentes que queimam, fumo irregular, público recortado pela luz. Ver `referencias/`.
- **Feixes:** cones com integral fechado do 1/z², em meia resolução, cortados pela profundidade.
- **Luz:** textura com todas as luzes e grelha no chão; cada píxel só avalia as luzes da sua célula. Sem luzes do three.js.
- **Modelos por código:** o Blender já não está instalado neste Mac (só ficou o atalho do Homebrew).

## Fases
- [x] 1. Direção: antigo estudado, referências, protótipo, decisões
- [ ] 2. Fatia perfeita
- [ ] 3. Instrumento
- [ ] 4. Palco 1 completo
- [ ] 5. Editor
- [ ] 6. Palcos 2 e 3
- [ ] 7. Polimento e CV

## Próximo passo
Fase 2: motor de imagem com 12 projetores e 6 teclas, comparado lado a lado com o antigo.
