# O mundo do Beamkeys

Uma cidade à noite que se explora a pé, cheia de sítios de música que não se parecem uns com os outros. Em cada um há uma mesa de luzes: sentas-te e tocas o espetáculo.

## Como se usa
- Três modos: **Explorar** (andar), **Tocar** (o teclado é o instrumento) e **Editar**.
- Em Explorar, WASD anda e o rato olha. As mesmas teclas são luzes em Tocar, por isso os modos nunca se misturam: `E` senta na mesa de luzes, `Esc` levanta.
- Portas ligam os sítios. O menu de palcos continua a existir para ir direto.
- Quem abre a app pela primeira vez continua a ver o espetáculo automático. Explorar é um convite, não um obstáculo.

## Regras de desenho
1. Cada sítio tem uma silhueta que se reconhece a preto e branco.
2. Cada sítio tem uma ideia de luz só dele, visível sem carregar em nada.
3. A escala muda muito: de uma cave para 40 pessoas a um sítio impossível.
4. A entrada conta a história: um café banal, uma porta de armazém, um elevador.
5. Nada de copiar palcos reais. As fotos servem para perceber o princípio.

## Como se constrói
Só um sítio está carregado de cada vez, para manter 60 FPS. A rua é um sítio como os outros, com portas. Atravessar uma porta escurece, troca o sítio e volta a abrir.

## Sítios
Primeiras ideias. A lista atual está em `src/stages/index.ts` e inclui também Dunas, Lago de Sal, Champagne Pool, The Wave e Pink Lagoon.

| Sítio | Ideia de luz | Como se chega |
|---|---|---|
| Rua | Néons e montras; daqui saem as portas | só a pé |
| Café | Um café banal que esconde uma cave | só a pé |
| Festival | Sete costelas de luz sobre o público | porta |
| Arena | Três anéis inclinados | porta |
| Clube | Lasers a um metro da cabeça | porta |
| Laço | Uma fita com três voltas e feixes em ampulheta | porta |
| Colmeia | Blocos de losangos e chuva de feixes finos | porta |
| Cave | Techno para poucas pessoas, por baixo do café | pelo café |
| Armazém | House num armazém | porta |
| Pêndulo | Fantasia: massas penduradas que balançam | porta |
| O Poço | Fantasia: olhar para cima dentro de um poço de anéis | pela cave |
| Estilhaços | Fantasia: cristais no vazio | pelo armazém |
| 8 Ball | Vinte fitas de tecido do DJ para o público, em guinchos | porta |
| Paperbark | Tenda de panos em anel, ao pôr do sol | porta |
| Vime | Chama de vime num desfiladeiro | porta |
| Hélice | Uma fita de tubos LED por cima do público | porta |

As pessoas, os objetos e os palcos são inspirados em fotos, não cópias.
