# Créditos e licenças

| Recurso | Origem | Licença |
|---|---|---|
| three.js | https://threejs.org | MIT |
| React | https://react.dev | MIT |
| Zustand | https://github.com/pmndrs/zustand | MIT |
| Vite, Vitest | https://vite.dev, https://vitest.dev | MIT |
| TypeScript, puppeteer-core (só desenvolvimento) | https://www.typescriptlang.org, https://pptr.dev | Apache-2.0 |
| Archivo (`@fontsource-variable/archivo`) | https://github.com/Omnibus-Type/Archivo | OFL-1.1 |
| Curva de cor AgX (aproximação polinomial em GLSL) | Benjamin Wrensch, https://iolite-engine.com/blog_posts/minimal_agx_implementation | MIT, segundo o aviso (© 2024 Missing Deadlines, Benjamin Wrensch) reproduzido em https://gist.github.com/Sam-Izdat/c1f7ea42a778a10754f1aa167ebf7f35. A página original não abriu para confirmar. O aviso segue com a app em `public/licenses.txt` |
| Ambientes, público, motor dos cabos, passos, passe VIP e efeitos (`public/sounds/*.mp3`) | Gerados de raiz com [Sound da OpenAI](https://help.openai.com/en/articles/20001764-generating-sound-in-chatgpt-and-codex), editados e comprimidos para o Beamkeys | [Termos europeus da OpenAI](https://openai.com/policies/eu-terms-of-use/). Os direitos sobre o resultado pertencem ao utilizador na medida permitida por lei. |
| Metrónomo sintetizado | Web Audio no Beamkeys | Próprio |
| Corpos das pessoas (`src/assets/people/*.bin`) | Dois corpos realistas do pacote [Human Base Meshes 1.4.1](https://www.blender.org/download/demo-files/#assets) do Blender Studio, de Dan Ulrich, reduzidos e com esqueleto próprio | CC0 |
| Roupa, cabelo, caras pintadas e acessórios | Modelados e vestidos por simulação de tecido com os scripts em `tools/people/`, no Blender; paletas e combinações em `src/core/wardrobe.ts` | Próprio, MIT |
| Blender 5.3 (só para gerar os modelos) | https://www.blender.org | GPL-3.0; não entra na app |
| Árvores e arbustos (`src/assets/plants/*.bin`) | Island Tree 01 e 02 e Searsia Lucida, do [Poly Haven](https://polyhaven.com), reduzidos a listas de folhas e troncos leves com `tools/plants/pack.py` | CC0 |
| Crosta e rocha (`src/assets/scans/*.webp`) | Coast Land Rocks 01 e Rock Face 03, do [Poly Haven](https://polyhaven.com), reduzidos com `tools/plants/surfaces.py` | CC0 |
| Referências de pessoas | Antigravity e ImageGen, apenas para orientar a modelação, fora do jogo | Uso interno |
| Imagens de conceito | Geradas com o Gemini 4 Neon para orientar o estilo; não entram na app | Uso interno |
| Fotografias da Champagne Pool, Waiotapu | Wikimedia Commons (CC0, CC BY e CC BY-SA), vistas só para acertar cores e formas; não entram na app nem no repositório | Dos respetivos autores |
| Fotografias de The Wave, Coyote Buttes | Wikimedia Commons (CC BY, CC BY-SA e domínio público), vistas só para acertar cores e camadas; não entram na app nem no repositório | Dos respetivos autores |
| Fotografias de palcos | Dadas como inspiração; ficam fora do git e não entram na app | Dos respetivos autores |

Os palcos e os outros modelos 3D, texturas, visuais de ecrã, metrónomo e a música do filme (`tools/score.mjs`) são gerados por código neste projeto.
