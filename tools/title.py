"""Lights the words of the teaser with the film itself: title.py <film> <masks> <out> <part>. The letters take the light of the lamps behind them, bleed into the haze and are pulled into focus like everything else in the picture."""
import subprocess, sys, numpy as np
film, masks, out, part = sys.argv[1:]; W, H = 1920, 804; BPM = 130
BONE = np.array([.92, .89, .84], np.float32); HAZE = np.array([1, .06, .05], np.float32)
START = {'intro': 28.5, 'drop': 32, 'end': 80}[part]; STOP = {'intro': 31.8, 'drop': 35, 'end': 84.5}[part]
F = lambda b: int(np.ceil(b * 1440 / BPM - 1e-6)); f0, f1 = F(START), F(STOP)
raw = lambda *a: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', *a, '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout, np.uint8)
mask = {n: raw('-i', f'{masks}/{n}.png', '-pix_fmt', 'gray').reshape(H, W).astype(np.float32) / 255 for n in ('intro', 'drop', 'name', 'now')}
fy = np.fft.fftfreq(H + 200)[:, None]; fx = np.fft.rfftfreq(W + 200)[None]
def blur(a, s, sy=None):
    if s < .3: return a
    q = np.pad(a, 100, mode='edge'); g = np.exp(-2 * np.pi ** 2 * ((s * fx) ** 2 + ((sy or s) * fy) ** 2)); return np.fft.irfft2(np.fft.rfft2(q) * g, q.shape)[100:-100, 100:-100].astype(np.float32)
def zoom(a, k, cx=W / 2, cy=H / 2):
    x = (np.arange(W) - cx) / k + cx; y = (np.arange(H) - cy) / k + cy; xi = np.clip(x.astype(int), 0, W - 2); yi = np.clip(y.astype(int), 0, H - 2)
    u = np.clip(x - xi, 0, 1)[None]; v = np.clip(y - yi, 0, 1)[:, None]; p, q = a[yi], a[yi + 1]
    r = (p[:, xi] * (1 - u) + p[:, xi + 1] * u) * (1 - v) + (q[:, xi] * (1 - u) + q[:, xi + 1] * u) * v
    r[(y < 0) | (y > H - 1)] = 0; r[:, (x < 0) | (x > W - 1)] = 0; return r.astype(np.float32)
ease = lambda x: 1 - (1 - min(1, max(0, x))) ** 3
if part == 'drop':
    # Light that leaves the letters and hangs in the haze, away from the lamps above.
    soft = blur(mask['drop'], 2); rays = blur(sum(zoom(soft, 1 + .5 * i / 31, W / 2, 200) * (1 - i / 32) ** 1.6 for i in range(32)) / 12, 3); edge = blur(mask['drop'], 26)
rng = np.random.default_rng(2)
src = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', film, '-vf', f'trim=start_frame={f0}:end_frame={f1},setpts=PTS-STARTPTS', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
dst = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-c:v', 'ffv1', '-pix_fmt', 'bgr0', out], stdin=subprocess.PIPE)
for f in range(f0, f1):
    bg = (np.frombuffer(src.stdout.read(W * H * 3), np.uint8).reshape(H, W, 3).astype(np.float32) / 255) ** 2.2; b = f * BPM / 1440; t = (f - f0) / 24; left = (f1 - f) / 24
    if part == 'intro':
        i, o = ease(t / .6), ease((.32 - left) / .3); add = blur(mask['intro'], 13 * (1 - i) + 11 * o + .55)[..., None] * BONE * (.8 * i * (1 - o))
    elif part == 'drop':
        hot = np.exp(-t * 7); m = zoom(blur(mask['drop'], 20 * np.exp(-t * 16) + .7), 1 + .025 * t / 1.4)[..., None]
        lit = .42 + 3.4 * blur(bg.max(2), 34, 60); beat = np.exp(-6 * (b % 1))
        # The letters stand in the haze: they hide what is behind them, and the beams still pass over.
        add = m * BONE * (1.05 + 2 * hot) * np.clip(lit, 0, 2)[..., None] + (1 - m) * (rays[..., None] * HAZE * (.015 + .34 * np.exp(-t * 3.4)) * (.6 + .4 * beat) + edge[..., None] * HAZE * (.02 + .25 * hot)); bg = bg * (1 - m * .93)
    else:
        a, c = ease((b - 80) / .9), ease((b - 82) / .9); off = 1 - max(0, min(1, (b - 84.2) / .3))
        p = blur(mask['name'], 12 * (1 - a) + .6) * a; q = blur(mask['now'], 11 * (1 - c) + .55) * c if c > 0 else 0 * p
        add = (p[..., None] * BONE * .62 + blur(p, 20)[..., None] * HAZE * .12 + q[..., None] * BONE * .8) * off
    y = np.clip(1 - (1 - np.clip(bg, 0, 1)) * np.exp(-add * 1.15), 0, 1) ** (1 / 2.2)
    y += rng.normal(0, .009, (H, W, 1)) * np.clip(add.max(2, keepdims=True) / .3, 0, 1) + rng.uniform(-.5, .5, (H, W, 1)) / 255
    dst.stdin.write((np.clip(y, 0, 1) * 255 + .5).astype(np.uint8).tobytes())
dst.stdin.close(); dst.wait(); print(part, f0, f1)
