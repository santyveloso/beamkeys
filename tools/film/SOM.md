# Som e títulos do teaser

Corre os exemplos na raiz do projeto, com FFmpeg, Node e o Python do Blender com NumPy.
```bash
py="$(ls -d /Applications/Blender.app/Contents/Resources/*/python/bin/python3* | head -1)"
```

## Medir a música
`song.py` estima o andamento entre 80 e 180 BPM e a posição da batida zero em milissegundos.
Deteta entradas e saídas pelo bombo forte em compassos de quatro tempos. Pode falhar com bateria leve.
Aceita áudio que o FFmpeg consiga ler. Para `.f32` assume estéreo intercalado a 48 kHz, float32 little-endian.
```bash
nice -n 10 "$py" -IB tools/film/song.py .tmp/teaser/song-c.f32
```

## Reutilizar os efeitos
`sound.py` trabalha com matrizes NumPy de duas colunas a 48 kHz. Inclui travagem do disco,
corte de graves, motor de velocidade variável, pancada, reverberação, cauda, RMS e controlo de picos.
```bash
nice -n 10 "$py" -IB -c 'import sys; sys.path.insert(0,"tools/film"); import sound; print(sound.rms(sound.hall()))'
```

## Misturar o teaser
`mix-teaser.py` cria um WAV estéreo de 16 bits com som para os 20 fotogramas iniciais a preto.
A pasta opcional das fontes é `.tmp/teaser` por omissão. Guarda os quatro ficheiros fora do Git.
`song-c.f32` é a música C, `pendulum.f32` o motor, `shaft.f32` o ambiente do poço
e `door.f32` a porta usada nas pancadas. Os scripts não indicam os originais das conversões.
```bash
nice -n 10 "$py" -IB tools/film/mix-teaser.py .tmp/mistura.wav .tmp/teaser
```

## Juntar imagem, títulos e som
`words.sh` recebe 953 fotogramas a 1920 × 804 e 24 fps, sem o preto inicial.
Gera e ilumina os títulos em `.tmp/film/words/`. As entradas no topo do script contam desde o início do filme sem preto.
Acrescenta 20 fotogramas a preto e grava MP4 com H.264 e AAC ou MOV com ProRes 422 HQ de 10 bits e PCM.
```bash
nice -n 10 tools/film/words.sh .tmp/teaser/v3.mp4 .tmp/mistura.wav .tmp/teaser-com-titulos.mp4
```
