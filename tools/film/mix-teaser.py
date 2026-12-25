"""Mix the Pendulum teaser from stereo float32 recordings."""
import argparse
from pathlib import Path
import sys
import wave
import numpy as np

# Blender's isolated Python excludes the script directory.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sound
from sound import SR

B = 60 / 130
PRE = int(20 / 24 * SR)


def frame(beat):
    return round(beat * B * SR)


def add(track, start, clip, gain=1):
    n = min(len(clip), len(track) - start)
    track[start:start+n] += clip[:n] * gain


def mix(folder):
    def load(name):
        path = folder / (name + '.f32')
        if not path.is_file():
            raise SystemExit(f'Missing source: {path}')
        return np.fromfile(path, '<f4').reshape(-1, 2).astype(float)

    song, motor, shaft, door = map(load, ('song-c', 'pendulum', 'shaft', 'door'))
    out = np.zeros((int(86 * B * SR), 2))

    def cut(a, b):
        return song[int(a * B * SR):int(b * B * SR)]

    start = int(256 * B * SR)
    pre = sound.fade(song[start-PRE:start], .05, 0)
    add(out, 0, cut(256, 279.45), .8)
    add(out, frame(23.45), sound.brake(song, 279.45 * B, (280.95 - 279.45) * B, 1.2), .8)
    add(out, frame(32), sound.fade(cut(280, 328), .004, .001), .8)
    ending = cut(327, 334)
    ending[:] = sound.thin(ending)
    add(out, frame(80), cut(328, 331.5), .85)
    add(out, frame(83.5), sound.brake(song, 331.5 * B, (332.7 - 331.5) * B, .8), .85)

    # Follow the two swings between the stops.
    n = frame(32) - frame(24)
    t = np.arange(n) / SR / B + 24
    down = np.sin(np.pi * np.clip((t - 24.4) / 3.8, 0, 1))
    up = np.sin(np.pi * np.clip((t - 27.7) / 3.7, 0, 1))
    speed = np.where(t < 24.6, 0, np.where(t < 28, down, up))
    ir = sound.hall()
    machine = np.zeros((n + len(ir), 2))
    machine[:n] = sound.motor(motor, shaft[SR:], speed)
    hit = sound.clunk(door)
    for beat, gain in ((24.35, .4), (31.35, .62)):
        add(machine, frame(beat) - frame(24), hit, gain)
    machine = .56 * np.tanh(sound.reverb(machine, ir) / .7)
    add(out, frame(24), sound.fade(machine[:n], .01, .17))
    for beat, gain in ((80, .3), (84.5, .75)):
        add(out, frame(beat), hit, gain)
    for beat, src, gain in ((24.7, cut(278, 279.45), .16), (84.6, cut(329, 330.5), .12)):
        rest = out[frame(beat):]
        rest += sound.tail(src, ir, gain, len(rest))

    out[-frame(.6):] *= np.linspace(1, 0, frame(.6))[:, None]
    return sound.loudness(np.r_[pre * .8, out])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', help='WAV path or - for stdout')
    parser.add_argument('folder', type=Path, nargs='?', default=Path('.tmp/teaser'))
    args = parser.parse_args()
    audio = mix(args.folder)
    with wave.open(sys.stdout.buffer if args.output == '-' else args.output, 'wb') as wav:
        wav.setparams((2, 2, SR, 0, 'NONE', ''))
        wav.writeframes((np.clip(audio, -1, 1) * 32767).astype('<i2').tobytes())
