"""Bake a 360° cloud layer, viewed from below, by integrating through a 3-D density field."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

rng = np.random.default_rng(27)
n = 192
field = np.zeros((n, n, n), 'f')
for freq, weight in [(12, .52), (6, .32), (3, .17), (1.5, .09), (.65, .04)]:
    layer = gaussian_filter(rng.standard_normal(field.shape, dtype='f'), freq, mode='wrap')
    field += layer * (weight / layer.std())

w, h = 3072, 768
a = np.linspace(-np.pi, np.pi, w, dtype='f')[None, :]
image = np.empty((h, w, 3), 'uint8')
for y in range(0, h, 32):
    angle = (1 - np.arange(y, y+32, dtype='f')[:, None] / h) * np.pi/2
    dy = np.sin(angle)
    dx, dz = np.cos(angle) * np.sin(a), np.cos(angle) * np.cos(a)
    sun = np.clip(dx*.18 + dz*.982 + dy*.052, 0, 1)
    sky = np.array([34, 59, 119]) + np.exp(-dy[..., None]*3.7) * [100, 111, 103]
    sky = sky + (sun**6 * np.exp(-dy*5))[..., None] * [178, 52, -34]
    fog = 1 - np.exp(-dy*8)
    trans = np.ones_like(dx)
    light = np.zeros_like(dx)
    for j in range(42):
        t = (j + rng.random(dx.shape, dtype='f'))/42
        dist = (35 + t*20)/(dy+.047)
        dens = map_coordinates(field, [dx*dist, dz*dist, 45+t*26], order=1, mode='grid-wrap')
        dens = np.maximum(0, dens+.23-(t-.5)**2*5)
        alpha = 1-np.exp(-dens*.32/(dy+.16))
        light += trans*alpha*(1-t)**2
        trans *= 1-alpha
    cloud = (1-trans)[..., None] * [52, 54, 98] + light[..., None]*[68, 76, 96]
    cloud += ((sun**5)*light*1.9)[..., None]*[147, 66, 29]
    rgb = sky*(1-((1-trans)*fog)[..., None]) + cloud*fog[..., None]
    image[y:y+32] = np.clip(rgb+rng.normal(0, .65, rgb.shape), 0, 255)
path = Path(__file__).resolve().parents[1]/'public'
path.mkdir(exist_ok=True)
Image.fromarray(image).save(path/'sky.webp', quality=94)
