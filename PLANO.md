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
- [x] 7. Mundo a pé: rua, café, cave, armazém, palcos de fantasia, tecido simulado, 14 palcos
- [x] 8. Polimento e CV: medições, filme, README, case study, guia de entrevista

## Próximo passo
Filme com música aprovado pelo Santy a 23 de dezembro de 2026.

Falta para fechar a missão: medir três minutos seguidos na Arena e o ajuste automático de resolução (só com o ok do Santy e o Mac livre), e o Santy testar seis teclas no teclado físico.

Melhorias opcionais, por ordem de valor: Estilhaços com faces que apanham luz, folga na Arena para 60 FPS sem falhas, pessoas melhores de perto, medir noutro computador. Publicar só com a palavra do Santy.

## Ligado a este projeto
`~/Projects/Tecnico-Luzes`: modelo local que ouve a música e escreve gravações (`Take`) para o Beamkeys. É outro agente, trabalha num clone e não escreve aqui.
