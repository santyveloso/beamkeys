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
- [x] 2. Fatia perfeita
- [x] 3. Instrumento: teclado, mistura, ritmo, gravação, limite de strobe
- [x] 4. Palco festival completo
- [x] 5. Editor de teclas e de palco, ficheiros
- [x] 6. Arena e clube
- [ ] 7. Polimento e CV: otimização medida, vídeo, README, case study, guia de entrevista

## Próximo passo
Fechar as medições em `DESEMPENHO.md`, testar o que falta (quantize, tap, seleção com o rato, imagem e vídeo nos ecrãs, aviso de epilepsia, línguas, janelas pequenas) e fazer os documentos do CV.

## Ligado a este projeto
`~/Projects/Tecnico-Luzes`: modelo local que ouve a música e escreve gravações (`Take`) para o Beamkeys. É outro agente, trabalha num clone e não escreve aqui.
