"""Makes every surface texture and the sky for NICANOR FORCE.

You only need this to change them. The finished files are already in public/assets/textures.
    pip install numpy scipy pillow
    python tools/textures.py

Each surface starts as a height map. The normal map (small bumps), the shading in the colour,
and the roughness all come from it, so light, dirt and wear line up. All textures tile.
"""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'textures')
N = 1024
SUN = np.array([-0.5, 0.5, 0.71]) / np.linalg.norm([-0.5, 0.5, 0.71])  # same as textures.js
rng = np.random.default_rng(7)
Y, X = np.mgrid[0:N, 0:N] / N


def norm(a):
    a = a - a.min()
    return a / a.max()


def fbm(beta=1.8, low=1, high=None, stretch=(1, 1), n=N):
    """Tiling natural noise, 0 to 1. Larger beta = smoother. low / high = features per tile."""
    fy, fx = np.meshgrid(np.fft.fftfreq(n) * n * stretch[0], np.fft.rfftfreq(n) * n * stretch[1], indexing='ij')
    f = np.hypot(fx, fy)
    amp = np.where(f >= low, 1 / np.maximum(f, 1) ** beta, 0)
    if high:
        amp = amp * np.exp(-(f / high) ** 2)
    a = np.fft.irfft2(amp * np.exp(2j * np.pi * rng.random(f.shape)), s=(n, n))
    a = (a - a.mean()) / (a.std() * 5) + .5
    return np.clip(a, 0, 1)


def step(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def cells(count):
    """Tiling random cells: distance to the nearest point, to the edge between two, and the cell number."""
    p = rng.random((count, 2))
    d, i = cKDTree(p, boxsize=1).query(np.stack([Y, X], -1).reshape(-1, 2), k=2, workers=-1)
    return d[:, 0].reshape(N, N), (d[:, 1] - d[:, 0]).reshape(N, N), i[:, 0].reshape(N, N)


def blur(a, s):
    return gaussian_filter(a, s, mode='wrap')


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def shade(color, amount):
    return color * np.asarray(amount)[..., None]


def cavity(h, s=5, k=2.2):
    return np.clip(1 + (h - blur(h, s)) * k, .35, 1.4)


def rust_color():
    return mix(mix((92, 44, 22), (142, 78, 38), fbm(1.4, 4)), (44, 26, 20), step(fbm(1.2, 8), .55, .8))


def save(name, color=None, height=None, bump=0, rough=None, size=N, quality=84):
    def write(kind, a, q, s):
        img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        if s != a.shape[0]:
            img = img.resize((s, s), Image.LANCZOS)
        img.save(os.path.join(OUT, f'{name}{kind}.webp'), quality=q, method=6)
    if color is not None:
        write('', color, quality, size)
    if height is not None:
        dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * bump
        dy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * bump
        l = np.sqrt(dx * dx + dy * dy + 1)
        write('_n', np.stack([-dx / l, -dy / l, 1 / l], -1) * 127.5 + 127.5, 88, size)
    if rough is not None:
        r = np.clip(rough, 0, 1) * 255
        write('_r', np.stack([r * 0 + 255, r, r * 0], -1), 80, size // 2)


def asphalt():
    d, edge, i = cells(17000)
    stone = rng.random(17000)[i]
    pebble = step(edge, .0004, .0042)
    macro = fbm(1.9, 1)
    ridge = np.abs(fbm(1.55, 2, 90) - .5)
    crack = (1 - step(ridge, .0012, .0052)) * step(fbm(2, 1), .5, .6)
    patch = step(fbm(2.2, 1), .6, .62)
    h = pebble * (.45 + .5 * stone) * (1 - patch * .55) + macro * .35 - crack * 1.3
    c = mix((58, 57, 56), (122, 119, 113), pebble * stone ** 1.7)
    c = shade(c, .84 + macro * .34)
    c = mix(c, (52, 52, 53), patch * .6)
    c = mix(c, (24, 23, 22), crack * .9)
    save('asphalt', shade(c, 1), blur(h, .7), 2.4, .78 + .2 * (1 - pebble) - patch * .12)


def concrete():
    macro, fine = fbm(1.8, 1), fbm(1.0, 24)
    d, _, i = cells(2600)
    size = rng.random(2600) ** 5 * .0052
    pore = 1 - step(d, size[i] * .55, size[i] + .0006)
    seam = np.zeros((N, N))
    for a in (X, Y):
        e = np.minimum(a, 1 - a)
        seam = np.maximum(seam, 1 - step(e, .0022, .0055))
    hole = np.zeros((N, N))
    for hx in (.14, .86):
        for hy in (.16, .84):
            hole = np.maximum(hole, 1 - step(np.hypot(X - hx, Y - hy), .011, .0145))
    # Rain streaks run down from the top seam
    streak = step(fbm(1.3, 4, stretch=(14, 1)), .48, .8) * (1 - Y) ** .8
    boards = np.sin(Y * np.pi * 2 * 9) * .5 + .5
    h = macro * .5 + fine * .3 - pore * 1.1 - seam * 1.6 - hole * 2 + (boards > .985) * -.25
    c = mix((134, 131, 124), (182, 178, 168), macro * .7 + fine * .3)
    c = mix(c, (86, 82, 74), streak * .5)
    c = mix(c, (112, 96, 74), step(fbm(2, 1), .62, .85) * .35)
    c = mix(c, (52, 50, 47), np.clip(pore * .7 + seam * .8 + hole * .85, 0, 1))
    save('concrete', c, blur(h, .6), 2.6, .86 + fine * .12 - streak * .12)


def brick():
    rows, cols = 30, 10
    r = np.floor(Y * rows).astype(int)
    u = X * cols + (r % 2) * .5
    k = np.floor(u).astype(int) % cols
    fx, fy = u % 1, (Y * rows) % 1
    wobble = (fbm(1.3, 12) - .5) * .05
    e = np.minimum(np.minimum(fx, 1 - fx) * 2.9, np.minimum(fy, 1 - fy)) + wobble
    face = step(e, .055, .125)
    seed = rng.random((rows, cols))[r, k]
    seed2 = rng.random((rows, cols))[r, k]
    fine, macro = fbm(1.0, 30), fbm(1.9, 1)
    chip = step(fbm(1.4, 10), .7, .78) * face
    h = face * (.75 + seed * .2) + fine * .18 - chip * .35
    c = mix((116, 58, 42), (152, 84, 62), seed)
    c = mix(c, (88, 50, 42), step(seed2, .72, .95) * .8)
    c = mix(c, (168, 118, 92), step(seed2, .0, .12) * .0 + (seed2 < .07) * .5)
    c = shade(c, .82 + fine * .36)
    mortar = shade(np.broadcast_to(np.array((138., 130, 118)), (N, N, 3)), .8 + fine * .35)
    c = mix(mortar, c, face * (1 - chip * .4))
    c = shade(c, cavity(blur(h, .8), 5, .55))
    soot = step(fbm(1.8, 1, stretch=(1, 2.2)), .5, .85)
    c = mix(c, (46, 40, 36), soot * .42)
    lime = step(fbm(1.5, 2, stretch=(6, 1)), .72, .9)
    c = mix(c, (186, 178, 166), lime * .3)
    save('brick', c, blur(h, .8), 5.0, .84 + (1 - face) * .12 - macro * .06)


def ribs(count, flat=.36, slope=.12):
    p = (X * count) % 1
    return step(p, .04, .04 + slope) * (1 - step(p, .04 + slope + flat, .04 + slope * 2 + flat))


def container():
    rib = ribs(8)
    big, fine = fbm(1.7, 1), fbm(1.0, 20)
    corrode = fbm(1.45, 3, stretch=(.8, 1.3))
    low = step(Y, .72, 1.0) * .1
    rust = step(corrode + low + (fine - .5) * .22, .77, .84)
    halo = step(blur(corrode + low, 3), .69, .82)
    runs = step(fbm(1.2, 5, stretch=(16, 1)), .56, .86)
    scratch = step(fbm(1.05, 6, stretch=(1, 26)), .8, .86) * step(fbm(2, 1), .5, .6)
    h = rib * 3.4 + fine * .08 - rust * .16 + (rust * fbm(.8, 40)) * .35
    rough = .5 + big * .16 + rust * .4 + runs * .12
    rc = rust_color()
    for name, base in (('blue', (38, 86, 138)), ('rust', (148, 60, 38)), ('olive', (92, 102, 66))):
        base = np.array(base, float)
        faded = base * .62 + 78
        c = mix(base, faded, np.clip(big * .55 + rib * .14, 0, 1))
        c = shade(c, .9 + fine * .2)
        c = mix(c, (54, 47, 41), runs * .38 + (1 - rib) * .16)
        c = mix(c, (118, 72, 44), halo * .42)
        c = mix(c, (196, 192, 184), scratch * .45)
        c = mix(c, rc, rust * .95)
        save(f'container_{name}', c)
    save('container', None, blur(h, 1.1), 2.6, rough)


def sheet():
    rib = ribs(14, .42, .08)
    big, fine = fbm(1.7, 1), fbm(.9, 16)
    rust = step(fbm(1.5, 2, stretch=(1, 2)) + step(Y, .8, 1) * .09, .7, .82)
    runs = step(fbm(1.2, 6, stretch=(18, 1)), .55, .88)
    h = rib * 2.4 + fine * .06
    c = mix((112, 118, 122), (162, 167, 170), big * .6 + fine * .4)
    c = mix(c, (76, 72, 66), runs * .5)
    c = mix(c, rust_color(), rust * .85)
    save('sheet', c, blur(h, 1), 2.4, .42 + big * .2 + rust * .45)


def wood():
    planks = 6
    p = np.floor(Y * planks).astype(int)
    fy = (Y * planks) % 1
    grain = fbm(1.15, 5, stretch=(1, 22))
    rings = np.sin((fbm(1.7, 2, stretch=(1, 7)) * 26 + p * 2.1) * 2) * .5 + .5
    tone = np.array([.92, 1.05, .86, 1.0, .95, 1.1])[p]
    gap = 1 - step(np.minimum(fy, 1 - fy), .018, .045)
    h = .5 + grain * .4 + rings * .12 - gap * 1.6
    c = shade(mix((120, 84, 50), (178, 136, 88), grain * .7 + rings * .3), tone)
    # Frame boards around the edge, and one diagonal brace
    b = .105
    edge = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y))
    vert = (np.minimum(X, 1 - X) < b) & (np.minimum(Y, 1 - Y) > b)
    horiz = np.minimum(Y, 1 - Y) < b
    brace = (np.abs((X - .5) + (Y - .5)) < .068) & (edge >= b)
    g2 = fbm(1.15, 5, stretch=(22, 1))
    board = np.where(vert, g2, grain)
    frame = vert | horiz | brace
    fc = mix((98, 68, 40), (152, 112, 70), board)
    c = np.where(frame[..., None], fc, c)
    f = blur(frame.astype(float), 1.2)
    h = h * (1 - f) + (1.9 + board * .4) * f
    under = np.clip(blur(frame.astype(float), 9) - frame, 0, 1)
    c = shade(c, 1 - under * .75)
    c = mix(c, (28, 18, 12), gap * (1 - f) * .85)
    seam = np.abs(np.minimum(X, 1 - X) - b) < .0022
    c = mix(c, (30, 20, 13), (seam & (np.minimum(Y, 1 - Y) < b)) * .7)
    for nx in (.05, .95):
        for ny in (.03, .075, .925, .97):
            d = np.hypot(X - nx, Y - ny)
            c = mix(c, (52, 50, 50), 1 - step(d, .0055, .0072))
            h -= (1 - step(d, .006, .008)) * .25
    dirt = step(fbm(1.8, 1), .5, .9)
    c = mix(c, (58, 46, 34), dirt * .4)
    c = shade(c, .86 + fbm(1, 30) * .28)
    save('wood', c, blur(h, .8), 2.2, .74 + grain * .18)


def painted():
    """Neutral painted steel, tinted by each material's own colour."""
    big, fine = fbm(1.7, 1), fbm(1.0, 24)
    chip = step(fbm(1.4, 9), .8, .86)
    runs = step(fbm(1.2, 5, stretch=(14, 1)), .56, .9)
    c = mix((196, 196, 196), (240, 240, 240), big * .6 + fine * .4)
    c = mix(c, (120, 112, 104), runs * .4)
    c = mix(c, (112, 74, 54), chip * .4)
    save('painted', c, blur(fine * .4 - chip * .6 + fbm(.8, 60) * .2, .7), 1.5, .5 + big * .22 + chip * .35, size=512)


def sack():
    t = 64
    wx, wy = np.sin(X * np.pi * 2 * t), np.sin(Y * np.pi * 2 * t)
    weave = np.where(np.sin(X * np.pi * t * 2) * np.sin(Y * np.pi * t * 2) > 0, wx ** 2, wy ** 2)
    big = fbm(1.8, 1)
    h = weave * .5 + fbm(1.6, 2) * 5
    c = shade(mix((128, 112, 82), (178, 160, 122), big), .8 + weave * .28)
    save('sack', mix(c, (78, 66, 50), step(fbm(1.7, 2), .55, .9) * .5), blur(h, .8), 1.8, .94 + 0 * big, size=512)


def camo():
    def shape(low, t, soft=.012):
        return step(fbm(1.75, low, 70, stretch=(1.5, 1)), t, t + soft)
    t = 170
    thread = (np.sin(X * np.pi * 2 * t) * np.sin(Y * np.pi * 2 * t)) * .5 + .5
    fine, big = fbm(1, 40), fbm(1.8, 1)
    a, b, d = shape(3, .54), shape(4, .6), shape(6, .66)
    for name, base, c1, c2, c3 in (
        ('uniform_nf', (134, 130, 104), (90, 100, 72), (62, 58, 44), (172, 166, 138)),
        ('uniform_rt', (112, 88, 66), (74, 56, 44), (42, 36, 34), (142, 116, 90))):
        c = mix(mix(mix(base, c1, a), c2, b), c3, d)
        save(name, shade(c, (.82 + fine * .24) * (.86 + big * .2) * (.9 + thread * .14)), size=N, quality=86)
    save('cloth', None, blur(thread * .5 + fbm(1.7, 3, stretch=(1.6, 1)) * 5, .6), 1.5, None, size=512)


def water():
    save('water', None, fbm(1.5, 3, 60) + fbm(1.7, 2, stretch=(2, 1)) * .8, 26, None, size=512)


# ---------------------------------------------------------------- sky
def sky():
    """Late-afternoon sky as a panorama. Clouds sit on a flat layer, so they shrink toward the horizon."""
    w, h = 4096, 2048
    lon = (np.arange(w) + .5) / w * 2 * np.pi - np.pi
    lat = np.pi / 2 - (np.arange(h) + .5) / h * np.pi
    lon, lat = np.meshgrid(lon, lat)
    d = np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], -1).astype(np.float32)
    up = d[..., 1]
    toward = d @ SUN.astype(np.float32)
    t = np.clip(up, 0, 1)[..., None]
    zenith, mid, low = np.array((.10, .21, .42)), np.array((.36, .50, .68)), np.array((.95, .78, .58))
    air = mid + (zenith - mid) * t ** .55
    air = air + (low - air) * np.exp(-t * 7.5)
    glow = np.clip(toward, 0, 1)[..., None]
    air = air * (1 + .25 * glow ** 3) + np.array((1., .72, .42)) * (.30 * glow ** 8 + .9 * glow ** 60 + 5 * glow ** 2500)

    n = 2048
    puff = fbm(1.62, 2, n=n)
    detail = fbm(1.15, 24, n=n)
    wide = fbm(2.1, 1, n=n)
    density = step(puff * .72 + wide * .38 + detail * .12, .575, .86)
    # Light through the cloud: march a few steps toward the sun across the layer
    sx, sz = SUN[0] / SUN[1], SUN[2] / SUN[1]
    deep = np.zeros((n, n))
    for i in range(1, 9):
        deep += np.roll(density, (int(-sz * i * 5), int(-sx * i * 5)), (0, 1))
    light = np.exp(-deep * .42)

    def lookup(a, x, z):
        fx, fz = (x * n) % n, (z * n) % n
        x0, z0 = np.floor(fx).astype(int), np.floor(fz).astype(int)
        ax, az = fx - x0, fz - z0
        x0 %= n; z0 %= n
        x1, z1 = (x0 + 1) % n, (z0 + 1) % n
        return (a[z0, x0] * (1 - ax) + a[z0, x1] * ax) * (1 - az) + (a[z1, x0] * (1 - ax) + a[z1, x1] * ax) * az
    k = .105 / (np.clip(up, 0, 1) + .085)
    x, z = d[..., 0] * k, d[..., 2] * k
    cover = lookup(density, x, z) * step(up, .015, .16)
    lit = lookup(light, x, z)
    veil = lookup(wide, x * .35 + .3, z * .9)
    bright = np.array((1.12, 1.0, .86)) * (.92 + 1.1 * glow ** 6)
    dark = np.array((.36, .41, .50)) + (low - .42) * np.exp(-t * 9) * .5
    cloud = dark + (bright - dark) * lit[..., None]
    c = air + (np.array((.92, .86, .8)) - air) * (step(veil, .5, .9) * step(up, .0, .3) * .28)[..., None]
    c = c + (cloud - c) * (np.clip(cover, 0, 1) * .94)[..., None]
    haze = np.exp(-np.clip(up, 0, 1) * 15)[..., None] * .75
    c = c + (low * (.9 + .5 * glow ** 3) - c) * haze
    # Below the horizon: soft ground colour, used only for reflections
    ground = np.array((.24, .22, .195))
    c = np.where(up[..., None] < 0, low * .55 + (ground - low * .55) * np.clip(-up[..., None] * 9, 0, 1), c)
    c = c / (1 + np.clip(c - .8, 0, None) * .55)
    srgb = np.clip(c, 0, 1) ** (1 / 2.2) * 255
    img = Image.fromarray(srgb.astype(np.uint8))
    img.save(os.path.join(OUT, 'sky.webp'), quality=86, method=6)
    img.resize((2048, 1024), Image.LANCZOS).save(os.path.join(OUT, 'sky_small.webp'), quality=84, method=6)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for make in (asphalt, concrete, brick, container, sheet, wood, painted, sack, camo, water, sky):
        make()
        print(make.__name__)
