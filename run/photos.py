"""Draws the twelve product pictures of the demo shop: big files, as they come from a camera.

Usage: python3 run/photos.py <folder>      (needs Pillow and numpy)
Nothing is photographed. Each pot is a turned shape, drawn slice by slice from the foot to the rim.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

W, H = 1200, 900            # drawn at half size, then doubled and given camera grain
TILT = np.radians(24)
LIGHT = np.array([-0.52, 0.62, 0.59]); LIGHT /= np.linalg.norm(LIGHT)
HALF = LIGHT + np.array([0, np.sin(TILT), np.cos(TILT)]); HALF /= np.linalg.norm(HALF)

# name: (profile from foot to rim as height:radius, height, glaze below, glaze above, where they meet, handle, wall colour)
C = dict(cream=(232, 222, 203), sand=(206, 180, 146), rust=(166, 84, 48), moss=(98, 116, 82), sea=(70, 118, 128), night=(44, 58, 84), rose=(200, 146, 134), coal=(58, 56, 58), honey=(204, 150, 70), sky=(150, 178, 190), white=(240, 236, 228), clay=(186, 122, 88))
POTS = {
    'morning-mug':    ([(0, 118), (.08, 128), (.5, 134), (1, 136)], 250, 'clay', 'cream', .30, True, (214, 208, 198)),
    'harbour-mug':    ([(0, 104), (.1, 128), (.55, 140), (1, 124)], 236, 'sand', 'sea', .36, True, (222, 214, 200)),
    'night-mug':      ([(0, 126), (.06, 134), (.9, 124), (1, 128)], 264, 'clay', 'night', .16, True, (206, 206, 204)),
    'soup-bowl':      ([(0, 92), (.1, 98), (.45, 196), (.8, 232), (1, 238)], 176, 'sand', 'moss', .30, False, (224, 216, 204)),
    'serving-bowl':   ([(0, 110), (.08, 116), (.5, 262), (1, 312)], 190, 'clay', 'white', .22, False, (208, 212, 208)),
    'rice-bowl':      ([(0, 70), (.12, 74), (.5, 146), (1, 176)], 168, 'coal', 'rose', .26, False, (226, 220, 212)),
    'dinner-plate':   ([(0, 200), (.25, 206), (.55, 330), (1, 392)], 62, 'sand', 'sky', .35, False, (216, 208, 196)),
    'breakfast-plate': ([(0, 160), (.25, 166), (.55, 262), (1, 316)], 56, 'clay', 'honey', .35, False, (210, 210, 206)),
    'tapas-plate':    ([(0, 120), (.25, 126), (.55, 192), (1, 236)], 52, 'coal', 'cream', .35, False, (222, 212, 200)),
    'bottle-vase':    ([(0, 96), (.05, 104), (.32, 150), (.58, 112), (.72, 48), (.92, 40), (1, 54)], 470, 'sand', 'rust', .24, False, (214, 212, 204)),
    'round-vase':     ([(0, 90), (.06, 100), (.42, 208), (.78, 160), (.92, 92), (1, 100)], 392, 'clay', 'sea', .20, False, (224, 216, 206)),
    'tall-vase':      ([(0, 104), (.05, 110), (.5, 126), (.85, 104), (1, 122)], 486, 'coal', 'moss', .14, False, (212, 208, 200)),
}


def smooth(points, n):
    h, r = np.array(points, float).T
    t = np.linspace(0, 1, n)
    out = np.interp(t, h, r)
    k = np.hanning(max(5, n // 9) | 1); k /= k.sum()
    pad = len(k) // 2
    return np.convolve(np.pad(out, pad, mode='edge'), k, 'valid')


def draw(job):
    name, folder = job
    points, height, low, high, meet, handle, wall = POTS[name]
    rng = np.random.default_rng(sum(map(ord, name)))
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    cx, foot = W / 2 - (28 if handle else 0), 0.74 * H + (30 if height > 300 else 0)
    # wall and table
    img = np.empty((H, W, 3)); wall = np.array(wall, float); table = wall * np.array([.90, .86, .80])
    light = 1.06 - 0.22 * ((xx / W - .25) ** 2 + (yy / H - .2) ** 2)
    edge = 1 / (1 + np.exp(-(yy - .56 * H) / 10))[..., None]
    img[:] = (wall * (1 - edge) + table * edge) * light[..., None]
    # soft shadow, away from the light
    r = smooth(points, height)
    sq = np.sin(TILT)
    shade = np.exp(-(((xx - cx - 70) / (r.max() * 1.25)) ** 2 + ((yy - foot - 6) / (r.max() * sq * 1.15)) ** 2) ** 1.6)
    img *= (1 - .42 * shade)[..., None]
    if handle:
        hx, hy, R, thick = cx + 132, foot - height * .56 * np.cos(TILT), 74, 17
        d = np.hypot((xx - hx) / .86, (yy - hy) / 1.12); inside = np.abs(d - R) < thick
        n = (d - R) / thick; up = (hy - yy) / (R + thick)
        s = .56 + .36 * np.clip(np.sqrt(np.clip(1 - n ** 2, 0, 1)) * .8 + up * .35, 0, 1)
        img[inside] = (np.array(C[high]) * s[..., None])[inside]
    slope = np.gradient(r)
    speck = rng.random((height, 720)) ** 26
    wave = meet * height + 7 * np.sin(np.linspace(0, 6 * np.pi, 720)) + 4 * np.sin(np.linspace(0, 22 * np.pi, 720) + 1)
    c_low, c_high = np.array(C[low], float), np.array(C[high], float)
    for i in range(height):
        ry = r[i]; y0 = foot - i * np.cos(TILT)
        t, b = int(y0 - ry * sq - 1), int(y0 + ry * sq + 2); a, z = int(cx - ry - 1), int(cx + ry + 2)
        X, Y = xx[t:b, a:z], yy[t:b, a:z]
        u, v = (X - cx) / ry, (Y - y0) / (ry * sq)
        m = u ** 2 + v ** 2 <= 1
        phi = np.arctan2(np.sqrt(np.clip(1 - u ** 2, 0, 1)), u)
        nx, nz, ny = np.cos(phi), np.sin(phi), -slope[i]
        ln = np.sqrt(nx ** 2 + nz ** 2 + ny ** 2)
        dif = np.clip((nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / ln, 0, 1)
        spec = np.clip((nx * HALF[0] + ny * HALF[1] + nz * HALF[2]) / ln, 0, 1) ** 46
        k = (phi / np.pi * 719).astype(int)
        upper = i > wave[k]
        col = np.where(upper[..., None], c_high, c_low)
        lum = .40 + .66 * dif - .10 * (1 - i / height)
        col = col * lum[..., None] * (1 - .45 * speck[i][k])[..., None] + (90 * spec * np.where(upper, 1, .25))[..., None]
        part = img[t:b, a:z]; part[m] = col[m]
    # the inside: a rim, then a darker bowl that catches light on the far right
    y0 = foot - (height - 1) * np.cos(TILT); R = r[-1]
    u, v = (xx - cx) / R, (yy - y0) / (R * sq); d = np.hypot(u, v)
    rim = (d <= 1) & (d > 1 - min(.12, 11 / R)); hole = d <= 1 - min(.12, 11 / R)
    img[rim] = np.clip(c_high * (.93 + .16 * -u[..., None]), 0, 255)[rim]
    depth = .97 if height < 100 else (.74 if height < 200 else .42)
    inner = c_high * (depth * (.62 + .24 * u + .16 * -v + .22 * d ** 3))[..., None]
    if height < 100: inner *= (1 - .05 * np.cos(d * 46))[..., None]          # the turning marks of a plate
    img[hole] = np.clip(inner, 0, 255)[hole]
    big = Image.fromarray(np.clip(img, 0, 255).astype('uint8')).resize((2400, 1800), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.7))
    grain = rng.normal(0, 5.2, (1800, 2400, 1)) + rng.normal(0, 1.6, (1800, 2400, 3))
    out = Path(folder) / f'{name}.jpg'
    Image.fromarray(np.clip(np.asarray(big, float) + grain, 0, 255).astype('uint8')).save(out, quality=94, subsampling=0)
    return name, out.stat().st_size


if __name__ == '__main__':
    folder = Path(sys.argv[1]); folder.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor() as ex:
        sizes = dict(ex.map(draw, [(n, folder) for n in POTS]))
    print(len(sizes), 'pictures,', round(sum(sizes.values()) / 1e6, 1), 'MB together, the largest', round(max(sizes.values()) / 1e6, 1), 'MB')
