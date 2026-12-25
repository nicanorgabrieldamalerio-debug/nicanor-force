"""Sculpts the NICANOR FORCE soldier and first-person arms, and writes them as .glb files.

You only need this to change the models. The finished files are already in public/assets/models.
    pip install numpy scipy scikit-image fast-simplification pygltflib
    python tools/sculpt.py

Each body part is a simple shape (capsule, ellipsoid, rounded box) tied to one bone. The shapes
melt together into one surface, and each vertex follows the bones whose shapes are closest.
Units are metres, y is up, and the model faces -z.
"""
import os
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
import fast_simplification
import pygltflib as gl

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'models')

BONES = {  # name: (parent, position)
    'hips': (None, (0, .98, 0)), 'spine': ('hips', (0, 1.10, 0)), 'chest': ('spine', (0, 1.27, 0)),
    'neck': ('chest', (0, 1.50, .01)), 'head': ('neck', (0, 1.59, 0)),
}
for s, x in (('L', -1), ('R', 1)):
    BONES.update({
        f'arm{s}': ('chest', (.205 * x, 1.45, 0)), f'fore{s}': (f'arm{s}', (.386 * x, 1.228, 0)),
        f'hand{s}': (f'fore{s}', (.553 * x, 1.029, 0)),
        f'thigh{s}': ('hips', (.098 * x, .93, 0)), f'shin{s}': (f'thigh{s}', (.113 * x, .51, -.01)),
        f'foot{s}': (f'shin{s}', (.12 * x, .09, .015)),
    })
NAMES = list(BONES)
V = lambda *a: np.array(a, float)


# ---------------------------------------------------------------- shapes
def capsule(a, b, r1, r2=None):
    a, b, r2 = V(*a), V(*b), r1 if r2 is None else r2
    def f(p):
        pa, ba = p - a, b - a
        h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
        return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (r1 + (r2 - r1) * h)
    return f


def ellipsoid(c, r):
    c, r = V(*c), V(*r)
    def f(p):
        q = p - c
        k0, k1 = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / r ** 2, axis=-1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f


def box(c, half, r, rot=(0, 0, 0)):
    c, half = V(*c), V(*half)
    (cx, cy, cz), (sx, sy, sz) = np.cos(rot), np.sin(rot)
    m = np.array([[cy * cz, -cy * sz, sy], [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
                  [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy]])
    def f(p):
        q = np.abs((p - c) @ m) - half + r
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    return f


def cut(f, g):
    return lambda p: np.maximum(f(p), -g(p))


def smooth_min(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


class Group:
    """Shapes that share a material. blend = how far neighbouring shapes melt together."""
    def __init__(self, name, blend, tris, wrinkle=0.0):
        self.name, self.blend, self.tris, self.wrinkle, self.parts = name, blend, tris, wrinkle, []

    def add(self, bone, f, color=(1, 1, 1), k=None):
        self.parts.append((bone, f, color, self.blend if k is None else k))

    def both(self, bone, make, color=(1, 1, 1), k=None):
        for s, x in (('L', -1), ('R', 1)):
            self.add(bone + s, make(x), color, k)

    def sdf(self, p):
        d = None
        for _, f, _, k in self.parts:
            e = f(p)
            d = e if d is None else smooth_min(d, e, k)
        return d


# ---------------------------------------------------------------- surface
def noise_volume(shape, sigma, seed):
    n = gaussian_filter(np.random.default_rng(seed).standard_normal(shape), sigma)
    return n / np.abs(n).max()


def build(group, everything, lo, hi, voxel, uv_scale):
    axes = [np.arange(a, b, voxel) for a, b in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float32)
    d = group.sdf(grid)
    if group.wrinkle:  # folds in the cloth: longer around the limb than along it
        n = noise_volume(d.shape, (3.2, 1.5, 3.2), 3) + .5 * noise_volume(d.shape, (1.6, 1.2, 1.6), 5)
        d = d + n * group.wrinkle
    v, f, _, _ = marching_cubes(d, 0, spacing=(voxel,) * 3)
    v = (v + lo).astype(np.float32)
    f = f[:, ::-1]
    if len(f) > group.tris:
        v, f = fast_simplification.simplify(v, f.astype(np.int32), target_count=group.tris, agg=4)

    # Normals and shading from the shape itself, so they stay smooth after simplifying
    face_n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    for i in range(3):
        np.add.at(n, f[:, i], face_n)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    if (group.sdf(v + n * voxel) < 0).mean() > .5:
        f, n = f[:, ::-1], -n

    shade = np.zeros(len(v))
    for step, weight in ((.015, .30), (.035, .25), (.07, .25), (.12, .20)):
        near = np.min([g.sdf(v + n * step) for g in everything], axis=0)
        shade += weight * np.clip(near / step, 0, 1)
    shade = .28 + .72 * shade ** .8

    dist = np.stack([part[1](v) for part in group.parts], 1)
    color = np.array([p[2] for p in group.parts])[dist.argmin(1)] * shade[:, None]

    bones = np.full((len(v), len(NAMES)), 9.0)
    for i, part in enumerate(group.parts):
        if part[0] in NAMES:
            b = NAMES.index(part[0])
            bones[:, b] = np.minimum(bones[:, b], dist[:, i])
    w = np.exp(-(bones - bones.min(1, keepdims=True)) / .022)
    top = np.argsort(-w, 1)[:, :4]
    weights = np.take_along_axis(w, top, 1)
    weights /= weights.sum(1, keepdims=True)

    # Box-projected texture coordinates. Vertices are split where the projection changes.
    fn = np.abs(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))
    fn[:, 1] *= .6
    axis = fn.argmax(1)
    keys = f.astype(np.int64) * 3 + axis[:, None]
    unique, index = np.unique(keys, return_inverse=True)
    src, ax = unique // 3, unique % 3
    p = v[src]
    uv = np.where((ax == 0)[:, None], p[:, [2, 1]], np.where((ax == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) / uv_scale
    return dict(name=group.name, v=p, n=n[src], uv=uv, c=color[src], j=top[src], w=weights[src], f=index.reshape(-1, 3))


def write(path, meshes, skinned):
    g, blob = gl.GLTF2(asset=gl.Asset(version='2.0', generator='NICANOR FORCE sculpt.py')), bytearray()

    def accessor(a, dtype, kind, target=None, normalized=False, bounds=False):
        data = np.ascontiguousarray(a, dtype=dtype)
        while len(blob) % 4:
            blob.append(0)
        g.bufferViews.append(gl.BufferView(buffer=0, byteOffset=len(blob), byteLength=data.nbytes, target=target))
        blob.extend(data.tobytes())
        component = {np.dtype('f4'): 5126, np.dtype('u2'): 5123, np.dtype('u1'): 5121}[data.dtype]
        extra = dict(min=data.min(0).tolist(), max=data.max(0).tolist()) if bounds else {}
        g.accessors.append(gl.Accessor(bufferView=len(g.bufferViews) - 1, componentType=component, count=data.shape[0] if kind != 'SCALAR' else data.size,
                                       type=kind, normalized=normalized, **extra))
        return len(g.accessors) - 1

    roots = []
    if skinned:
        world = {k: np.array(b[1], float) for k, b in BONES.items()}
        for name, (parent, pos) in BONES.items():
            local = world[name] - (world[parent] if parent else 0)
            kids = [NAMES.index(k) for k, b in BONES.items() if b[0] == name]
            g.nodes.append(gl.Node(name=name, translation=local.tolist(), children=kids or None))
        inverse = np.tile(np.eye(4), (len(NAMES), 1, 1))
        for i, name in enumerate(NAMES):
            inverse[i, 3, :3] = -world[name]  # column-major
        ibm = accessor(inverse.reshape(-1, 16), 'f4', 'MAT4')
        g.skins.append(gl.Skin(joints=list(range(len(NAMES))), inverseBindMatrices=ibm, skeleton=0))
        roots.append(0)

    for i, m in enumerate(meshes):
        g.materials.append(gl.Material(name=m['name']))
        attrs = gl.Attributes(
            POSITION=accessor(m['v'], 'f4', 'VEC3', 34962, bounds=True), NORMAL=accessor(m['n'], 'f4', 'VEC3', 34962),
            TEXCOORD_0=accessor(m['uv'], 'f4', 'VEC2', 34962),
            COLOR_0=accessor(np.c_[np.clip(m['c'], 0, 1), np.ones(len(m['c']))] * 255, 'u1', 'VEC4', 34962, True))
        if skinned:
            attrs.JOINTS_0 = accessor(m['j'], 'u1', 'VEC4', 34962)
            q = np.round(m['w'] * 255).astype(int)
            q[:, 0] += 255 - q.sum(1)
            attrs.WEIGHTS_0 = accessor(q, 'u1', 'VEC4', 34962, True)
        idx = accessor(m['f'].ravel(), 'u2', 'SCALAR', 34963)
        g.meshes.append(gl.Mesh(name=m['name'], primitives=[gl.Primitive(attributes=attrs, indices=idx, material=i)]))
        g.nodes.append(gl.Node(name=m['name'], mesh=i, skin=0 if skinned else None))
        roots.append(len(g.nodes) - 1)
    g.scenes, g.scene = [gl.Scene(nodes=roots)], 0
    g.buffers = [gl.Buffer(byteLength=len(blob))]
    g.set_binary_blob(bytes(blob))
    g.save_binary(path)
    print(os.path.basename(path), sum(len(m['f']) for m in meshes), 'triangles', os.path.getsize(path) // 1024, 'KB')


# ---------------------------------------------------------------- the soldier
def soldier():
    TAN, STRAP, DARK, BLACK = (.62, .6, .52), (.5, .48, .42), (.2, .2, .2), (.1, .1, .11)
    cloth = Group('cloth', .05, 5200, wrinkle=.006)
    cloth.add('chest', box((0, 1.33, 0), (.168, .155, .102), .085))
    cloth.add('chest', capsule((-.165, 1.452, .005), (.165, 1.452, .005), .068))
    cloth.add('spine', box((0, 1.13, 0), (.148, .13, .098), .08))
    cloth.add('hips', box((0, .965, .008), (.16, .09, .112), .08))
    cloth.add('neck', capsule((0, 1.46, .012), (0, 1.535, .002), .064, .06))
    cloth.both('thigh', lambda x: capsule((.092 * x, .93, 0), (.112 * x, .53, -.006), .098, .069))
    cloth.both('thigh', lambda x: box((.178 * x, .71, .005), (.022, .075, .058), .012), k=.015)
    cloth.both('shin', lambda x: capsule((.113 * x, .51, -.006), (.12 * x, .17, .016), .067, .058))
    cloth.both('shin', lambda x: ellipsoid((.116 * x, .38, .03), (.058, .12, .056)))
    cloth.both('arm', lambda x: capsule((.2 * x, 1.445, 0), (.386 * x, 1.228, 0), .069, .053), k=.06)
    cloth.both('fore', lambda x: capsule((.386 * x, 1.228, 0), (.535 * x, 1.05, 0), .053, .041))

    kit = Group('kit', .006, 7600)
    kit.add('chest', box((0, 1.325, -.112), (.138, .148, .03), .02, (.05, 0, 0)), TAN)
    kit.add('chest', box((0, 1.325, .112), (.138, .155, .028), .02), TAN)
    kit.add('chest', box((0, 1.205, 0), (.184, .062, .13), .07), TAN)
    for x in (-1, 1):
        kit.add('chest', capsule((.092 * x, 1.45, -.112), (.1 * x, 1.528, -.03), .021), STRAP)
        kit.add('chest', capsule((.1 * x, 1.528, -.03), (.1 * x, 1.52, .05), .021), STRAP)
        kit.add('chest', capsule((.1 * x, 1.52, .05), (.092 * x, 1.45, .115), .021), STRAP)
    for x in (-.087, 0, .087):
        kit.add('chest', box((x, 1.2, -.158), (.037, .07, .024), .01), TAN)
        kit.add('chest', box((x, 1.247, -.164), (.039, .02, .025), .008), STRAP)
    kit.add('chest', box((-.02, 1.375, -.152), (.075, .034, .015), .008), STRAP)
    kit.add('chest', box((.095, 1.36, -.155), (.02, .045, .02), .008), BLACK)
    kit.add('chest', box((0, 1.33, .182), (.112, .148, .052), .035), TAN)
    kit.add('chest', box((0, 1.25, .242), (.08, .06, .02), .015), STRAP)
    kit.add('chest', box((-.14, 1.39, .165), (.026, .075, .024), .01), BLACK)
    kit.add('chest', capsule((-.14, 1.46, .165), (-.146, 1.67, .175), .0085, .007), BLACK)
    kit.add('hips', box((0, 1.035, .004), (.172, .024, .124), .024), STRAP)
    kit.add('hips', box((-.18, 1.0, .035), (.032, .058, .055), .018), TAN)
    kit.add('hips', box((-.06, 1.0, .135), (.06, .05, .028), .015), TAN)
    kit.add('thighR', box((.198, .84, -.005), (.02, .085, .042), .012), BLACK)
    kit.add('thighR', box((.205, .925, .014), (.014, .03, .024), .008), DARK)
    kit.both('shin', lambda x: box((.113 * x, .515, -.062), (.055, .072, .026), .024, (.08, 0, 0)), DARK)
    kit.both('foot', lambda x: capsule((.12 * x, .185, .018), (.121 * x, .08, .022), .061, .055), DARK, .03)
    kit.both('foot', lambda x: capsule((.122 * x, .055, .045), (.13 * x, .046, -.135), .049, .042), DARK, .04)
    kit.both('foot', lambda x: box((.126 * x, .014, -.045), (.05, .016, .142), .014), BLACK)
    # Gloves: half-closed fists, sized to hold a grip
    def hand(x):
        o, d = V(.553 * x, 1.029, 0), V(.643 * x, -.766, 0)
        inward = V(-.766 * x, -.643, 0)
        shapes = [capsule(o - d * .015, o + d * .055, .036, .038)]
        for i, z in enumerate((-.03, -.01, .01, .03)):
            a = o + d * .07 + V(0, 0, z)
            b = a + d * .032 + inward * .014
            c = b + inward * .038 - d * .008
            shapes += [capsule(a, b, .0135), capsule(b, c, .0125), capsule(c, c - d * .03, .0115)]
        t = o + d * .03 + V(0, 0, -.034)
        shapes += [capsule(t, t + d * .032 + inward * .026, .015, .0125)]
        return lambda p: np.min([s(p) for s in shapes], axis=0)
    kit.both('hand', hand, BLACK, .01)
    # Head: balaclava, helmet, headset, goggles
    kit.add('head', ellipsoid((0, 1.685, -.004), (.081, .112, .1)), DARK)
    kit.add('head', ellipsoid((0, 1.618, -.036), (.058, .054, .064)), DARK, .04)
    kit.add('head', ellipsoid((0, 1.652, -.1), (.016, .024, .02)), DARK, .02)
    kit.add('neck', capsule((0, 1.5, .012), (0, 1.62, .005), .056), DARK, .03)
    shell = ellipsoid((0, 1.733, .008), (.121, .124, .143))
    # The helmet's edge: high over the goggles, lower over the ears and neck
    lower = lambda p: 1.728 - np.clip((p[..., 2] + .05) * .75, 0, .085) - p[..., 1]
    kit.add('head', lambda p: np.maximum(shell(p), lower(p)), TAN)
    for x in (-1, 1):
        kit.add('head', box((.118 * x, 1.745, .012), (.01, .014, .062), .004), BLACK)
        kit.add('head', ellipsoid((.1 * x, 1.668, .012), (.032, .046, .039)), BLACK)
        kit.add('head', capsule((.09 * x, 1.69, -.06), (.112 * x, 1.7, .05), .012), BLACK)
    kit.add('head', box((0, 1.79, -.127), (.02, .024, .012), .005, (-.35, 0, 0)), BLACK)
    kit.add('head', box((0, 1.815, .11), (.03, .024, .03), .01, (.7, 0, 0)), BLACK)
    kit.add('head', capsule((-.1, 1.63, -.02), (-.045, 1.605, -.112), .007), BLACK)
    kit.add('head', cut(box((0, 1.692, -.082), (.086, .041, .034), .028), box((0, 1.694, -.13), (.073, .03, .022), .016)), BLACK)

    lens = Group('lens', 0, 260)
    lens.add('head', box((0, 1.694, -.098), (.076, .032, .014), .012))
    band = Group('band', 0, 420)
    for s, x in (('L', -1), ('R', 1)):
        a, d = V(.262 * x, 1.379, 0), V(.633 * x, -.775, 0)
        band.add(f'arm{s}', cut(capsule(a, a + d * .055, .0725, .0695), lambda p, a=a, d=d: np.maximum(-((p - a) @ d), (p - a) @ d - .055) * -1))
    band.add('head', box((0, 1.79, .137), (.032, .016, .02), .004, (.45, 0, 0)))

    groups = [cloth, kit, lens, band]
    lo, hi = V(-.72, -.03, -.26), V(.72, 1.9, .3)
    meshes = [build(cloth, groups, lo, hi, .011, .5), build(kit, groups, lo, hi, .0075, .25),
              build(lens, groups, V(-.12, 1.6, -.18), V(.12, 1.78, -.04), .005, .2),
              build(band, groups, V(-.45, 1.25, -.12), V(.45, 1.86, .2), .007, .2)]
    write(os.path.join(OUT, 'soldier.glb'), meshes, True)


# ---------------------------------------------------------------- first-person arms
def chain(points, r):
    r = r if isinstance(r, (list, tuple)) else [r] * len(points)
    return [capsule(points[i], points[i + 1], r[i], r[i + 1]) for i in range(len(points) - 1)]


def arm(name, hand, sleeve, palm_color=(.24, .25, .26), pad=()):
    glove = Group('glove', .006, 4200)
    for s in hand:
        glove.add('x', s, palm_color)
    for s in pad:
        glove.add('x', s, (.1, .1, .1), .004)
    cloth = Group('sleeve', .02, 1800, wrinkle=.0045)
    for s in sleeve:
        cloth.add('x', s)
    groups = [glove, cloth]
    write(os.path.join(OUT, name), [
        build(glove, groups, V(-.12, -.2, -.12), V(.14, .06, .2), .0026, .12),
        build(cloth, groups, V(-.4, -.56, .02), V(.4, .02, .62), .0065, .3)], False)


def arms():
    # Right hand. The origin is the top centre of a pistol grip that leans back.
    lean = lambda y: -y * .3
    fingers = []
    for y, r in ((-.044, .0112), (-.066, .011), (-.0865, .0102)):
        z = lean(y)
        fingers += chain([(.034, y + .004, z + .012), (.033, y, z - .026), (.012, y - .003, z - .043), (-.02, y - .004, z - .037), (-.031, y - .005, z - .012)], r)
    index = chain([(.035, -.016, .012), (.034, -.012, -.03), (.024, -.013, -.058), (.006, -.015, -.066)], [.0118, .0112, .0105, .0098])
    palm = [box((.02, -.05, .036), (.02, .044, .024), .016, (-.28, 0, 0)), capsule((.03, -.02, .022), (.012, -.012, .045), .017),
            capsule((.0, -.022, .046), (.022, -.09, .064), .019, .024)]
    thumb = chain([(.012, -.018, .05), (-.022, -.014, .036), (-.033, -.012, .006), (-.032, -.014, -.022)], [.016, .0145, .0125, .0112])
    wrist = [capsule((.022, -.075, .055), (.045, -.125, .125), .031, .032)]
    knuckles = [box((.045, -.045, .012), (.007, .034, .017), .005, (-.28, 0, 0))]
    arm('arm_right.glb', palm + thumb + wrist + fingers + index,
        [capsule((.04, -.112, .105), (.06, -.15, .17), .041, .045), capsule((.06, -.15, .17), (.17, -.38, .5), .045, .064)], pad=knuckles)

    # Left hand. The origin is the centre of the handguard, about 6 cm wide, held from below.
    fingers = []
    for z, r in ((-.036, .011), (-.0135, .0115), (.0095, .0113), (.0315, .0102)):
        fingers += chain([(-.012, -.05, z), (.022, -.046, z - .002), (.041, -.024, z - .004), (.041, .002, z - .005), (.034, .018, z - .005)], [r + .002, r + .001, r, r - .001, r - .002])
    palm = [box((-.012, -.054, .008), (.028, .013, .046), .012, (0, 0, -.12)), capsule((-.03, -.05, .03), (-.02, -.056, .055), .02)]
    thumb = chain([(-.028, -.05, .034), (-.045, -.028, .012), (-.044, -.004, -.012), (-.038, .01, -.03)], [.0175, .0148, .0125, .0108])
    wrist = [capsule((-.018, -.058, .045), (-.045, -.095, .11), .029, .031)]
    knuckles = [box((.036, -.045, -.003), (.012, .005, .036), .004, (0, 0, .75))]
    arm('arm_left.glb', palm + thumb + wrist + fingers,
        [capsule((-.038, -.086, .095), (-.065, -.12, .155), .04, .045), capsule((-.065, -.12, .155), (-.2, -.36, .45), .045, .064)], pad=knuckles)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    soldier()
    arms()
