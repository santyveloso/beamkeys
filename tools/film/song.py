"""Estimate a steady beat grid and changes in strong kick activity."""
import argparse
from pathlib import Path
import subprocess
import numpy as np

SR = 48000


def decode(path):
    raw = ['-f', 'f32le', '-ar', str(SR), '-ac', '2'] if path.suffix.lower() == '.f32' else []
    data = subprocess.check_output(['ffmpeg', '-v', 'error', *raw, '-i', str(path),
                                    '-vn', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'])
    return np.frombuffer(data, '<f4')


def grid(x):
    # Measure bass attacks every 5 ms, in batches to bound memory.
    windows = np.lib.stride_tricks.sliding_window_view(x, 1920)[::240]
    win = np.hanning(1920)
    bass = np.concatenate([
        np.linalg.norm(np.fft.rfft(windows[i:i+1024] * win)[:, 2:6], axis=1)
        for i in range(0, len(windows), 1024)])
    flux = np.diff(bass).clip(0)
    if not flux.any():
        raise SystemExit('No bass attacks detected')
    size = max(1200000, len(flux))
    spectrum = abs(np.fft.rfft(flux - flux.mean(), size))
    scale = 12000 / size
    lo, hi = round(80 / scale), round(180 / scale)
    coarse = (lo + np.argmax(spectrum[lo:hi])) * scale

    # Refine the tempo with sharp high-frequency attacks near the kick.
    energy = np.diff(x, n=2)**2
    log = np.log(energy[:len(energy)//48*48].reshape(-1, 48).mean(1) + 1e-9)
    rise = log[3:] - log[:-3]
    beats = np.arange(int((len(log) - 800) * coarse / 60000))
    offsets = np.arange(round(12000 / coarse))
    folded = flux[np.rint(beats[:, None] * 12000 / coarse + offsets).astype(int)].mean(0)
    centre = np.argmax(folded) * 5 + 22
    phases = np.arange(centre - 55, centre + 25)
    scores = []
    for bpm in np.arange(round(coarse * 100) - 10, round(coarse * 100) + 11) / 100:
        times = np.rint(beats[1:, None] * 60000 / bpm + phases - 2).astype(int)
        score = rise[times.clip(0, len(rise)-1)].mean(0)
        scores.append((score.max(), bpm, phases[score.argmax()]))
    _, bpm, phase = max(scores)
    phase %= 60000 / bpm
    return bpm, 0 if min(phase, 60000 / bpm - phase) <= 2 else round(phase)


def changes(x, bpm, phase):
    # Require two strong kicks per four beats to ignore isolated pickups.
    starts = np.arange(phase * 48, len(x) - 4800, SR * 60 / bpm)
    levels = np.array([np.linalg.norm(np.fft.rfft(x[i:i+4800])[3:10])
                       for i in np.rint(starts).astype(int)])
    strong = levels > .5 * np.percentile(levels, 95)
    active = strong[:len(strong)//4*4].reshape(-1, 4).sum(1) >= 2
    for bar in np.flatnonzero(np.diff(active, prepend=False)):
        yield bar * 4, 'in' if active[bar] else 'out'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('audio', type=Path)
    x = decode(parser.parse_args().audio)
    if len(x) < 8 * SR:
        parser.error('Need at least eight seconds of audio')
    bpm, phase = grid(x)
    print(f'Tempo {bpm:.2f} bpm, beat 0 at {phase} ms')
    for beat, state in changes(x, bpm, phase):
        print(f'Beat {beat}: drums {state}')
