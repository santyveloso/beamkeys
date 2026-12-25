"""Stereo effects for 48 kHz floating-point arrays."""
import numpy as np

SR = 48000


def fade(x, attack, release):
    """Apply linear fades in seconds to a copy."""
    y = x.copy()
    a, z = (min(len(y), int(t * SR)) for t in (attack, release))
    if a:
        y[:a] *= np.linspace(0, 1, a)[:, None]
    if z:
        y[-z:] *= np.linspace(1, 0, z)[:, None]
    return y


def sample(x, positions):
    """Interpolate between neighbouring stereo frames."""
    k = positions.astype(int)
    f = (positions - k)[:, None]
    return x[k] * (1 - f) + x[k + 1] * f


def brake(x, start, duration, power=1.25):
    """Slow a record to rest, with start and duration in seconds."""
    n = int(duration * SR)
    u = np.arange(n) / n
    rate = (1 - u)**power
    y = sample(x, start * SR + np.cumsum(rate) - rate[0])
    return y * np.minimum(1, (1 - u) * 6)[:, None]**.5


def thin(x, cutoff=260.):
    """Roll off the bass below cutoff in Hz."""
    n = 1 << (len(x) - 1).bit_length()
    f = np.fft.rfftfreq(n, 1 / SR)[:, None]
    return np.fft.irfft(np.fft.rfft(x, n, axis=0) * (f**2 / (f**2 + cutoff**2)), n, axis=0)[:len(x)]


def rms(x):
    """Measure linear RMS across both channels."""
    return np.sqrt((x**2).mean())


def motor(recording, shaft, speed):
    """Drive a loop, shaft noise and rumble with one speed per frame."""
    n = len(speed)
    width = min(n, 4000)
    v = np.convolve(speed, np.ones(width) / width, 'same')
    src = recording[3000:-3000]
    overlap = min(SR // 4, len(src) // 2)
    if overlap < 2:
        raise ValueError('Motor recording too short')
    loop = src[:-overlap].copy()
    loop[:overlap] *= np.linspace(0, 1, overlap)[:, None]**.5
    loop[:overlap] += src[-overlap:] * np.linspace(1, 0, overlap)[:, None]**.5
    m = sample(loop, np.cumsum(.72 + .3 * v) % (len(loop) - 1)) * v[:, None]**.7
    noise = np.random.default_rng(5).standard_normal(n)
    f = np.fft.rfftfreq(n, 1 / SR)
    rum = np.fft.irfft(np.fft.rfft(noise) * np.exp(-((f - 62) / 16)**2), n)
    rum /= rms(rum)
    return m / (rms(m) or 1) * .13 + shaft[:n] / (rms(shaft[:n]) or 1) * .02 + (rum * v * .18)[:, None]


def clunk(x, rate=.55):
    """Slow an impact, shape its spectrum and add a falling thump."""
    y = sample(x, np.arange(0, len(x) - 1, rate))
    y /= np.abs(y).max() or 1
    f = np.fft.rfftfreq(len(y), 1 / SR)[:, None]
    eq = 1 + .6 * np.exp(-((f - 82) / 30)**2) - .29 * np.exp(-((f - 3000) / 900)**2)
    y = np.fft.irfft(np.fft.rfft(y, axis=0) * eq, len(y), axis=0)
    t = np.arange(min(len(y), SR // 2)) / SR
    thump = np.sin(2 * np.pi * (46 * t + 22 * (1 - np.exp(-t * 18)) / 18)) * np.exp(-t * 9)
    y[:len(t)] += .85 * thump[:, None]
    return y


def hall(seconds=3, decay=2.3):
    """Make a repeatable stereo impulse response."""
    t = np.arange(int(seconds * SR)) / SR
    return np.random.default_rng(3).standard_normal((len(t), 2)) * np.exp(-t * decay)[:, None]


def reverb(x, ir, wet=.5):
    """Mix in dark reflections at a fraction of each channel's RMS."""
    n = 1 << (len(x) + len(ir) - 2).bit_length()
    f = np.fft.rfftfreq(n, 1 / SR)
    y = x.copy()
    for c in (0, 1):
        h = np.fft.rfft(ir[:, c], n) * (1 / (1 + (f / 1800)**2))
        w = np.fft.irfft(np.fft.rfft(x[:, c], n) * h, n)[:len(x)]
        y[:, c] += w * (wet * rms(x[:, c]) / (rms(w) or 1))
    return y


def tail(src, ir, gain, length):
    """Keep only reflections after a cut, matching the first 100 ms to source RMS."""
    src = fade(src, .3, .01)
    n = max(1 << 19, 1 << (len(src) + len(ir) - 2).bit_length())
    y = np.zeros((length, 2))
    for c in (0, 1):
        w = np.fft.irfft(np.fft.rfft(src[:, c], n) * np.fft.rfft(ir[:, c], n), n)
        part = w[len(src):len(src) + length]
        y[:len(part), c] = part
    return y * (gain * rms(src) / (rms(y[:SR // 10]) or 1))


def loudness(x, ceiling=.89, gain=.97):
    """Attenuate peaks above the ceiling and apply final gain."""
    peak = np.abs(x).max()
    return x * (ceiling / peak if peak > ceiling else 1) * gain
