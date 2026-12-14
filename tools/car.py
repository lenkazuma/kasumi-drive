"""Generate KASUMI. Run with the project Python (bpy), no scene/assets required.

Blender space: X across, Y to the nose, Z vertical. The glTF exporter performs
the sole axis conversion. Dimensions are in metres; paint values are linear.
"""
import json
import struct
import zlib
from math import sin, cos, pi, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public" / "kasumi.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def finish(name, color, metal, rough, emission=None, coat=0):
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    mat.use_backface_culling = False
    bs = mat.node_tree.nodes.get("Principled BSDF").inputs
    bs["Base Color"].default_value = (*color, 1)
    bs["Metallic"].default_value = metal
    bs["Roughness"].default_value = rough
    if coat:
        bs["Coat Weight"].default_value = coat
        bs["Coat Roughness"].default_value = .125
    if emission:
        bs["Emission Color"].default_value = (*emission[0], 1)
        bs["Emission Strength"].default_value = emission[1]
    return mat


P = finish("Paint", (.85, .913, .98), .35, .225, coat=.65)
G = finish("Glass", (.012, .027, .045), .43, .105, coat=.6)
B = finish("Obsidian", (.008, .011, .017), .31, .215)
V = finish("Intake", (.003, .004, .006), .07, .66)
C = finish("Carbon", (.04, .048, .062), .42, .315, coat=.25)
M = finish("Titanium", (.49, .52, .56), .87, .24)
D = finish("Gunmetal", (.095, .112, .143), .81, .285)
R = finish("Garnet", (.32, .002, .009), .35, .18, ((.65, .001, .002), .42))
T = finish("Tail", (.98, .006, .012), .1, .18, ((1, .003, .008), 3.6))
H = finish("Head", (.83, .94, 1), .2, .16, ((.78, .91, 1), 4.5))
U = finish("Rubber", (.014, .016, .02), 0, .69)
A = finish("Ceramic", (.93, .082, .012), .28, .27)


def mix(a, b, t):
    return a + (b-a)*t


def unit(t):
    return max(0, min(t, 1))


def ease(t):
    t = unit(t)
    return t*t*(3-2*t)


def spline(y, knots):
    """Hermite loft with nonuniform section spacing."""
    if y <= knots[0][0]:
        return knots[0][1]
    for i in range(1, len(knots)):
        if y <= knots[i][0]:
            x, a = knots[i-1]
            X, b = knots[i]
            h = X-x
            t = (y-x)/h
            q, w = knots[max(0, i-2)]
            e, r = knots[min(len(knots)-1, i+1)]
            return mix(a, b, ease(t)) + h*t*(1-t)*((1-t)*(b-w)/(X-q)-t*(r-a)/(e-x))
    return knots[-1][1]


class Mesh:
    def __init__(self, name, pivot=(0, 0, 0)):
        self.name, self.pivot = name, pivot
        self.v, self.f, self.m, self.s = [], [], [], []
        self.mats = []

    def points(self, pts):
        idx = len(self.v)
        self.v.extend(tuple(p) for p in pts)
        return list(range(idx, len(self.v)))

    def face(self, mat, ids, smooth=True, out=None):
        if mat not in self.mats:
            self.mats.append(mat)
        if out is not None:
            a, b, c = (Vector(self.v[i]) for i in ids[:3])
            if (b-a).cross(c-a).dot(Vector(out)) < 0:
                ids = ids[::-1]
        self.f.append(ids)
        self.m.append(self.mats.index(mat))
        self.s.append(smooth)

    def commit(self):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.v, [], self.f)
        for mat in self.mats:
            data.materials.append(mat)
        data.polygons.foreach_set("material_index", self.m)
        data.polygons.foreach_set("use_smooth", self.s)
        data.update()
        if C in self.mats:
            # Do not seed the other materials with a per-quad UV island: it
            # would force glTF to split every smooth seam into four vertices.
            uv = data.uv_layers.new(name="Weave", do_init=False)
            for face in data.polygons:
                if face.material_index != self.mats.index(C):
                    continue
                for li in face.loop_indices:
                    x, y, z = self.v[data.loops[li].vertex_index]
                    uv.data[li].uv = ((x+.56*z)*15, (y+.82*z)*15)
        ob = bpy.data.objects.new(self.name, data)
        ob.location = self.pivot
        bpy.context.collection.objects.link(ob)
        return ob


mesh = Mesh("Kasumi")


def strip(mat, rows, out=None, loop=False, flat=False, caps=False):
    ids = [mesh.points(row) for row in rows]
    count = len(ids[0])
    for a, b in zip(ids, ids[1:]):
        for i in range(count if loop else count-1):
            j = (i+1) % count
            mesh.face(mat, [a[i], a[j], b[j], b[i]], not flat, out)
    if caps:
        mesh.face(mat, ids[0][::-1], False)
        mesh.face(mat, ids[-1], False)


def seq(a, b, n):
    return [mix(a, b, i/n) for i in range(n+1)]


def patch(mat, fn, nx, ny, out):
    strip(mat, [[fn(i/nx, j/ny) for i in range(nx+1)] for j in range(ny+1)], out)


def tube(mat, pts, radius=.004, sides=7, close=False):
    path = [Vector(p) for p in pts]
    if close:
        path.append(path[0])
    circles = []
    e = None
    for i, p in enumerate(path):
        tangent = (path[min(i+1, len(path)-1)]-path[max(0, i-1)]).normalized()
        if e is None:
            e = tangent.orthogonal().normalized()
        f = tangent.cross(e).normalized()
        e = f.cross(tangent)
        circles.append([p + radius*(e*cos(tau*j/sides)+f*sin(tau*j/sides)) for j in range(sides)])
    strip(mat, circles, loop=True, caps=not close)


def slab(mat, pts, offset):
    """Extrude a polygon. Keep edges sharp on stamped parts."""
    d = Vector(offset)
    pts = [Vector(p) for p in pts]
    normal = (pts[1]-pts[0]).cross(pts[2]-pts[0])
    if normal.dot(d) < 0:
        pts.reverse()
    strip(mat, [pts, [p+d for p in pts]], loop=True, flat=True, caps=True)


def oval(mat, center, radii, n=16, k=8):
    x, y, z = center
    a, b, c = radii
    strip(mat, [[(x+a*cos(t)*cos(p), y+b*sin(t)*cos(p), z+c*sin(p))
                 for t in seq(0, tau, n)[:-1]] for p in seq(-1.564, 1.564, k)], loop=True, caps=True)


def rounded(w, h, r, steps=4):
    return [(sx*(w/2-r)+r*cos(t), sz*(h/2-r)+r*sin(t))
            for i, (sx, sz) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)])
            for t in seq(i*pi/2, (i+1)*pi/2, steps)]


def plate(mat, x, y, z, w, h, r, depth=.008):
    slab(mat, [(x+u, y, z+v) for u, v in rounded(w, h, r)], (0, depth, 0))


# Cross sections run from the deck centreline to the return lip of each arch.
AXLES = (-1.37, 1.355)
REAR, NOSE = -2.247, 2.273
widths = [(REAR, .951), (-1.99, .993), (-1.45, 1.019), (-1.12, 1.006),
          (-.55, .936), (.25, .909), (.86, .944), (1.43, .983), (1.88, .951), (NOSE, .87)]
decks = [(REAR, .946), (-2.115, .928), (-1.64, .913), (-1, .911), (0, .849),
         (.88, .827), (1.18, .784), (1.73, .708), (2.09, .645), (NOSE, .588)]
shoulders = [(REAR, .912), (-1.89, .945), (-1.38, .968), (-1.1, .945), (-.48, .868),
             (.36, .831), (.84, .853), (1.39, .888), (1.72, .85), (2, .761), (NOSE, .599)]


def height(y, u):
    middle = spline(y, decks)
    rise = spline(y, shoulders)-middle
    t = abs(u)/.885
    return middle-.022*t*t+(rise+.022)*ease((t-.43)/.57) - .041*ease((t-1)/.10)


def shift(x, y, z):
    # Pull the bumper in at the floor, form a registration recess, and turn
    # the rear corners in toward the vents. Trim follows the same stamping.
    recess = ease((.488-abs(x))/.19)*ease((z-.358)/.123)*ease((.676-z)/.09)
    rear = (.183*x**4 + .022*ease((z-.48)/.16) + .047*ease((.4-z)/.228)
            + .054*recess - .018*ease((z-.837)/.074)
            - .037*ease((abs(x)-.31)/.29)*ease((.613-z)/.16)*ease((z-.35)/.068))
    front = -.263*x**4 - .05*ease((z-.2)/.24) - .026*ease((z-.51)/.09)
    return y+ease((-y-1.81)/(-REAR-1.81))*rear+ease((y-1.82)/(NOSE-1.82))*front


def deck(x, y, d=0):
    z = height(y, x/spline(y, widths))
    return (x, shift(x, y, z), z+d)


def arch(y):
    a = min(abs(y-c) for c in AXLES)
    if a > .398:
        return .155
    return .36 + sqrt(max(0, .398**2-a*a))


def side(y, z, sign, d=0):
    w = spline(y, widths)
    h = spline(y, shoulders)
    indent = .062*ease((h-.13-z)/.45)*ease((.99-abs(y))/.41)
    crease = .018*ease((h-.116-z)/.083)*ease((z-.26)/.23)*ease((1.324-abs(y))/.41)
    x = w - indent - crease - .028*ease((z-h+.098)/.064) - .036*ease((.31-z)/.16)
    return sign*(x+d), shift(x, y, z), z


ys = seq(REAR, NOSE, 106)
for axle in AXLES:
    ys = [y for y in ys if abs(y-axle) > .409]
    ys.extend(axle+.398*sin(t) for t in seq(-pi/2, pi/2, 42))
    ys.extend([axle-.399, axle+.399])
ys.sort()
for s in (-1, 1):
    cross = []
    for y in ys:
        w, h = spline(y, widths), spline(y, shoulders)
        row = [deck(s*w*u, y) for u in seq(0, .885, 19)+[.906, .93, .948, .961]]
        row += [side(y, z, s) for z in seq(h-.041, h-.102, 6)]
        row += [side(y, z, s) for z in seq(h-.102, arch(y), 8)[1:]]
        row.append((s*.685, row[-1][1], row[-1][2]-.012))
        cross.append(row if s > 0 else row[::-1])
    strip(P, cross)
    for axle in AXLES:
        arc = [(axle-.398, .165)] + [(axle+.398*sin(t), .36+.398*cos(t))
                                     for t in seq(-pi/2, pi/2, 48)] + [(axle+.398, .165)]
        tube(P, [side(y, z, s, .002) for y, z in arc], .012)
        strip(V, [[side(y, z, s, -.009), (s*.698, y, z), (s*.698, y, .23)] for y, z in arc])
    # Deep sill, blade and a cut-in cooling port ahead of the rear haunch.
    slab(C, [(s*x, y, .112) for x, y in [(.705, -.98), (1.008, -.966), (.983, -.68),
          (.928, .61), (.963, .959), (.70, .96)]], (0, 0, .053))
    tube(P, [side(y, .204+.086*ease((-y-.39)/.59), s, .024) for y in seq(-.966, .932, 26)], .026)
    port = [(-.945, .307), (-.772, .35), (-.488, .653), (-.539, .679), (-.902, .61)]
    strip(V, [[side(mix(-.939, -.909, t), mix(.304, .614, t), s, .012),
               side(mix(-.772, -.493, t), mix(.348, .673, t), s, .012)]
              for t in seq(0, 1, 9)], (s, 0, 0))
    tube(C, [side(y, z, s, .023) for y, z in port], .012, close=True)
    for i in range(4):
        tube(D, [side(-.92+.01*i, .383+i*.05, s, .026),
                 side(-.78+.047*i, .413+i*.054, s, .026)], .008)
    door = [(-.568, .85), (-.541, .691), (-.525, .636), (-.719, .336),
            (-.692, .277), (-.591, .255), (.655, .253), (.738, .31),
            (.802, .582), (.778, .744), (.694, .8)]
    seam = [side(mix(y, Y, t), mix(z, Z, t), s, .002) for (y, z), (Y, Z) in zip(door, door[1:])
            for t in seq(0, 1, 8)[:-1]]
    tube(B, seam, .0041)
    oval(B, side(-.357, .738, s, .005), (.009, .081, .014))
    oval(D, side(-.354, .741, s, .011), (.008, .065, .007))

slab(V, [(x, y, .135) for x, y in [(-.721, -2.12), (.721, -2.12), (.721, 2.10), (-.721, 2.10)]],
     (0, 0, .119))


# Fastback greenhouse: a single loft shared by the tinted glass and pillars.
roof_z = [(-1.702, .886), (-1.50, .988), (-.935, 1.215), (-.642, 1.292),
          (-.316, 1.32), (.145, 1.294), (.346, 1.228), (.742, 1.045), (1.155, .77)]
roof_w = [(-1.702, .731), (-1.24, .697), (-.721, .654), (-.2, .634),
          (.245, .632), (.633, .682), (1.155, .814)]


def canopy(y, t, lift=0):
    z = spline(y, roof_z)
    w = spline(y, roof_w)
    return (w*t, y, z-.046*t*t-.019*t**8+lift)


def roofline(t, back):
    return (-.696+.079*t*t) if back else (.23-.104*t*t)


def center_roof(u, v):
    t = 2*u-1
    return canopy(mix(roofline(t, True), roofline(t, False), v), t)


patch(P, center_roof, 36, 16, (0, 0, 1))
# A small swept antenna and recessed roof rails sit clear of the rear glass.
oval(B, (0, -.567, 1.304), (.036, .091, .011))
strip(P, [[(r*cos(a), y, z+h*sin(a)) for a in seq(0, tau, 14)[:-1]]
          for y, z, r, h in [(-.477, 1.308, .008, .008), (-.545, 1.313, .029, .013),
                             (-.622, 1.319, .024, .029), (-.642, 1.342, .008, .012)]],
      loop=True, caps=True)
for s in (-1, 1):
    tube(B, [center_roof(.5+s*.459, v) for v in seq(0, 1, 24)], .0037)
for back in (True, False):
    def screen(t, v, lift=0):
        bottom = (-1.62+.12*t*t) if back else (1.107-.175*t*t)
        y = mix(roofline(t, back), bottom, v)
        return canopy(y, t, lift)
    patch(G, lambda u, v: screen((u*2-1)*.916, v), 34, 22, (0, 0, 1))
    edge = [screen(t, 1) for t in seq(-1, 1, 44)]
    strip(B, [edge, [(x, y, z-.19) for x, y, z in edge]], (0, -1 if back else 1, 0))
    for v in [0, 1]:
        tube(B, [screen(t, v, .002) for t in seq(-.93, .93, 36)], .009)
    for s in (-1, 1):
        patch(P, lambda u, v: screen(s*(.916+u*.084), v), 6, 22, (0, 0, 1))
        tube(B, [screen(s*.917, v, .001) for v in seq(0, 1, 24)], .006)
    if back:
        for v in seq(.14, .86, 10):
            tube(D, [screen(t, v, .002) for t in seq(-.90, .90, 20)], .00125, 4)
        tube(R, [screen(t, .052, .003) for t in seq(-.385, .385, 16)], .015)
        tube(T, [screen(t, .055, .012) for t in seq(-.341, .341, 16)], .0075)


for s in (-1, 1):
    def flank(y, v):
        x, _, z = canopy(y, s)
        base = height(y, .884)-.03
        return (mix(x, s*spline(y, widths)*.896, v)+s*.019*sin(v*pi), y, mix(z, base, v))
    # The painted C pillars flow into the rear deck. Thin inset perimeter
    # borders and a split rear quarter pane expose the window shut lines.
    patch(P, lambda u, v: flank(mix(-1.50, -.941, u), v), 18, 10, (s, 0, .4))
    patch(P, lambda u, v: flank(mix(.707, .932, u), v), 8, 10, (s, 0, .3))
    patch(P, lambda u, v: flank(mix(-.941, .707, u), v*.091), 35, 3, (s, 0, .5))
    patch(G, lambda u, v: flank(mix(-.941, .707, u), .091+.909*v), 35, 12, (s, 0, .5))
    for v in (.092, .952):
        tube(B, [flank(y, v) for y in seq(-.949, .728, 38)], .0105)
    for y, r in [(-.938, .014), (-.573, .018), (.706, .019)]:
        tube(B, [flank(y, v) for v in seq(.074, .939, 10)], r)
    tube(B, [flank(.603, .89), (s*.92, .522, .955), (s*.991, .50, .986)], .022)
    oval(B, (s*1.01, .504, .999), (.121, .074, .053), 24)
    oval(P, (s*1.011, .515, 1.017), (.122, .073, .044), 24)
    oval(M, (s*1.009, .447, .995), (.095, .014, .036))
    tube(D, [(s*.935, .449, .985), (s*1.091, .451, .985)], .005)


def end(x, z, d=.0, back=True):
    y = REAR if back else NOSE
    return (x, shift(x, y, z)+(-d if back else d), z)


for back, y in [(True, REAR), (False, NOSE)]:
    w, top = spline(y, widths), spline(y, shoulders)
    rows = []
    for t in seq(-1, 1, 76):
        x = t*w
        edge = deck(x*.961, y)
        rows.append([edge] + [end(mix(edge[0], t*abs(side(y, top-.041, 1)[0]), f),
                                   mix(edge[2], top-.041, f), 0, back) for f in [.25, .5, .75]]
                    + [end(t*abs(side(y, z, 1)[0]), z, 0, back)
                       for z in seq(top-.041, top-.102, 7)+seq(top-.102, .155, 31)[1:]])
    strip(P, rows, (0, -1 if back else 1, 0))


def band(mat, fn, left, right, d, back=True, n=32):
    rows = []
    for x in seq(left, right, n):
        a, b = fn(x)
        rows.append([end(x, z, d, back) for z in seq(a, b, 6)])
    strip(mat, rows, (0, -1 if back else 1, 0))


def trace(mat, points, d, radius, back=True):
    coords = []
    for (x, z), (X, Z) in zip(points, points[1:]):
        n = max(1, int(abs(X-x)/.028))
        coords.extend(end(mix(x, X, t), mix(z, Z, t), d, back) for t in seq(0, 1, n)[:-1])
    coords.append(end(*points[-1], d, back))
    tube(mat, coords, radius)


# Rear fascia and two negative-space arrow arrays, set in a smoked visor.
def visor(x):
    u = abs(x)
    return (.70-.069*ease((u-.275)/.27)+.102*ease((u-.805)/.122),
            .846+.015*ease(u/.65)-.038*ease((u-.792)/.135))


band(B, visor, -.922, .922, .010, n=92)
for i in range(2):
    tube(D, [end(x, visor(x)[i], .012) for x in seq(-.922, .922, 84)], .005)

for s in (-1, 1):
    def light(x, z, d=.038):
        return end(s*x, z, d)
    path = [(.058, .787), (.366, .789), (.562, .805), (.864, .807),
            (.882, .789), (.811, .696), (.78, .682), (.519, .682), (.448, .716)]
    trace(R, [(s*x, z) for x, z in path], .025, .024)
    trace(T, [(s*x, z) for x, z in path], .046, .0115)
    trace(T, [(s*.112, .751), (s*.335, .751), (s*.432, .761)], .031, .004)
    # Fold the lens over each rear corner. The side blade tapers to a point.
    strip(B, [[end(s*.921, z, .01) for z in seq(.733, .822, 6)]] +
          [[side(mix(REAR, -1.924, t), z, s, .007)
            for z in seq(.735+.093*t, .826+.01*t, 6)] for t in seq(0, 1, 15)],
          (s, -.5, 0))
    tube(R, [light(.878, .792, .033), light(.922, .792, .02)] +
         [side(mix(REAR, -1.961, t), .79+.038*t, s, .012) for t in seq(0, 1, 13)], .011)
    tube(T, [light(.873, .798, .045), light(.923, .794, .031)] +
         [side(mix(REAR, -1.985, t), .794+.031*t, s, .022) for t in seq(0, 1, 12)], .005)
    # Prismatic red lenslets in two staggered rows with individual dark gaps.
    for row in range(2):
        z = .708 + row*.039
        for k in range(11):
            x = .489+.0305*k+.021*row
            corners = [(x, z), (x+.02, z), (x+.038, z+.028), (x+.018, z+.028)]
            slab(R, [light(i, j, .026) for i, j in corners], (0, -.012, 0))
            slab(T, [light(i, j, .041) for i, j in corners[:2]+[(x+.036, z+.024),
                                                                  (x+.026, z+.024)]], (0, -.003, 0))
    # Air outlets with exposed metal horizontal vanes and a thin reflector.
    band(V, lambda x: (.389+.065*ease((abs(x)-.69)/.19),
                       .514+.080*ease((abs(x)-.65)/.18)), s*.67, s*.907, .012)
    for z in (.416, .453, .49):
        trace(D, [(s*.693, z), (s*.783, z+.023), (s*.887, z+.071)], .021, .006)
    trace(R, [(s*.68, .536), (s*.81, .58), (s*.884, .614)], .024, .014)
    trace(T, [(s*.728, .553), (s*.864, .606)], .036, .004)
    trace(B, [(s*.259, .61), (s*.421, .593), (s*.629, .602), (s*.819, .628),
              (s*.909, .711)], .006, .003)
    trace(D, [(s*.307, .65), (s*.422, .634)], .013, .011)
    trace(M, [(s*.313, .651), (s*.411, .638)], .023, .004)
    tube(B, [deck(s*(.612+.095*t), -1.493-.71*t, .002) for t in seq(0, 1, 24)], .003)
    for i in range(5):
        y = -1.634-.059*i
        tube(B, [deck(s*x, y+.041*(x-.52), .005) for x in seq(.504, .668, 8)], .012)
        tube(D, [deck(s*x, y+.041*(x-.52), .014) for x in seq(.514, .66, 8)], .004)

# Winged silver mountain crest and a dark enamel registration panel.
oval(B, (0, -2.263, .773), (.088, .017, .059))
for s in (-1, 1):
    tube(M, [(0, -2.284, .731), (s*.072, -2.284, .794), (s*.039, -2.284, .791),
             (0, -2.284, .759)], .006)
    tube(M, [(0, -2.284, .779), (s*.028, -2.284, .804)], .004)
plate(B, 0, -2.219, .522, .522, .199, .023, .05)
plate(M, 0, -2.223, .522, .475, .161, .015)
plate(V, 0, -2.226, .522, .464, .15, .013)
glyphs = [
    [[(0, 0), (0, 1)], [(1, 1), (0, .42)], [(.38, .63), (1, 0)]],
    [[(0, 0), (.44, 1), (.58, 1), (1, 0)], [(.21, .39), (.79, .39)]],
    [[(1, 1), (.16, 1), (0, .84), (0, .63), (.15, .51), (.83, .51),
      (1, .37), (1, .14), (.85, 0), (0, 0)]],
    [[(0, 1), (0, .18), (.2, 0), (.8, 0), (1, .18), (1, 1)]],
    [[(0, 0), (0, 1), (.5, .43), (1, 1), (1, 0)]],
    [[(.5, 0), (.5, 1)], [(.2, 1), (.8, 1)], [(.2, 0), (.8, 0)]]]
for k, paths in enumerate(glyphs):
    for path in paths:
        tube(P, [(-.182+k*.065+.047*x, -2.231, .486+.073*z) for x, z in path], .0053)
for s in (-1, 1):
    for z in [.471, .572]:
        oval(M, (s*.212, -2.231, z), (.006, .004, .006), 8, 4)


# Swept carbon aerofoil. Three-dimensional camber and end fences.
def foil(x, v, top):
    y = -2.285+.167*x*x+.214*v
    z = 1.088+.039*x*x-.035*v+.014*sin(pi*v)
    return x, y, z if top else z-.012-.017*sin(pi*v)


strip(C, [[foil(x, t, True) for t in seq(0, 1, 12)] +
          [foil(x, t, False) for t in seq(1, 0, 12)]
          for x in seq(-.932, .932, 54)], loop=True, caps=True)
tube(D, [foil(x, 0, True) for x in seq(-.93, .93, 48)], .005)
for s in (-1, 1):
    slab(C, [(s*.925, y, z) for y, z in [(-2.176, 1.058), (-2.151, 1.144),
         (-2.067, 1.145), (-1.892, 1.096), (-1.899, 1.068), (-2.123, 1.047)]], (s*.015, 0, 0))
    slab(D, [(s*.486, y, z) for y, z in [(-2.109, .908), (-1.928, .904),
         (-2.044, 1.009), (-2.055, 1.058), (-2.192, 1.074), (-2.132, 1.004)]], (s*.036, 0, 0))
    oval(C, (s*.503, -2.027, .928), (.061, .139, .022))
    for y in (-2.083, -1.963):
        oval(M, (s*.545, y, .944), (.009, .009, .005), 8, 4)

# Full-width scalloped diffuser, venturi fins and four rolled metal tailpipes.
band(C, lambda x: (.135, .316+.078*ease((abs(x)-.32)/.135)
                   -.074*ease((abs(x)-.76)/.133)), -.911, .911, .019, n=80)
band(B, lambda x: (.161, .292), -.434, .434, .029)
slab(C, [(x, -2.295+.183*x**4, .113) for x in seq(-.912, .912, 36)]
     + [(.912, -1.816, .113), (-.912, -1.816, .113)], (0, 0, .048))
trace(D, [(-.91, .161), (.91, .161)], .085, .008)
for s in (-1, 1):
    trace(B, [(s*.273, .316), (s*.365, .343), (s*.456, .394), (s*.76, .394),
              (s*.866, .328)], .024, .009)
    for x in [.102, .261, .42, .812, .898]:
        y = -2.327+.185*x**4
        slab(D, [(s*x, Y, z) for Y, z in [(-1.824, .096), (y+.045, .096),
             (y, .253), (y+.025, .297), (-2.04, .245)]], (s*.014, 0, 0))
    for x in (.531, .712):
        center = (s*x, -2.316+.155*x**4, .281)
        def pipe(r, offset):
            return [(center[0]+r*cos(t), center[1]+offset-.012*sin(t), center[2]+r*sin(t))
                    for t in seq(0, tau, 36)[:-1]]
        strip(D, [pipe(.091, .132), pipe(.091, .012), pipe(.086, .002)], loop=True)
        strip(M, [pipe(.089, .012), pipe(.088, .002), pipe(.084, 0), pipe(.075, .003)], loop=True)
        strip(V, [pipe(.075, .003), pipe(.071, .029)], loop=True, caps=False)
        mesh.face(V, mesh.points(pipe(.071, .029)), False, (0, -1, 0))
plate(B, 0, -2.322, .215, .18, .064, .009, .04)
for i in range(-3, 4):
    plate(R, .021*i, -2.326, .214, .015, .033, .003)


# Front air dam, corner ducts, split headlamps and a vented clamshell.
band(V, lambda x: (.195, .432-.049*ease((abs(x)-.207)/.256)), -.475, .475, .014, False)
for z in (.225, .265, .305, .345, .38):
    trace(D, [(-.46, z), (.46, z)], .025, .005, False)
for x in seq(-.408, .408, 13):
    trace(B, [(x, .197), (x*.951, .389)], .031, .008, False)
for s in (-1, 1):
    band(B, lambda x: (.206+.021*abs(x), .458+.03*abs(x)), s*.556, s*.821, .014, False)
    for z in (.253, .321, .389):
        trace(D, [(s*.562, z), (s*.811, z+.026)], .039, .012, False)
    trace(C, [(s*.407, .191), (s*.56, .458), (s*.825, .488)], .038, .021, False)
    trace(H, [(s*.792, .424), (s*.778, .32)], .042, .009, False)

    def lamp(t, v, d):
        x = s*(.359+.439*t+.021*v)
        y = 2.239-.058*t-.096*t*t-v*(.039+.236*t)
        return deck(x, y, d)
    patch(B, lambda t, v: lamp(t, v, .009), 26, 9, (0, 0, 1))
    for v in (0, 1):
        tube(D, [lamp(t, v, .01) for t in seq(0, 1, 24)], .007)
    tube(H, [lamp(t, .122, .019) for t in seq(.022, .984, 28)]+
         [lamp(.984, v, .02) for v in seq(.15, .941, 12)], .0105)
    tube(H, [lamp(t, .847, .017) for t in seq(.23, .936, 21)], .006)
    for t in [.462, .64, .818]:
        x, y, z = lamp(t, .49, .011)
        oval(D, (x, y, z), (.039, .039, .024))
        oval(G, (x, y+.012, z+.012), (.03, .029, .023))
        oval(H, (x, y+.022, z+.024), (.018, .017, .013), 12, 6)
    tube(B, [deck(s*(.623-.295*t*t), 1.003+1.216*t, .003) for t in seq(0, 1, 36)], .0038)
    patch(V, lambda u, v: deck(s*(.233+.154*u+.113*v), 1.436+.336*v-.072*u, .005),
          9, 10, (0, 0, 1))
    for t in seq(.11, .88, 5):
        tube(C, [deck(s*(.233+.154*u+.113*t), 1.436+.336*t-.072*u, .012)
                 for u in seq(0, 1, 9)], .011)
    tube(M, [deck(0, 2.204, .008), deck(s*.061, 2.149, .008), deck(0, 2.173, .008)], .006)

slab(C, [(x, 2.326-.334*x**4, .107) for x in seq(-.934, .934, 42)]
     + [(.935, 1.814, .107), (-.935, 1.814, .107)], (0, 0, .052))


# Wheel assembly. Axial coordinate is local to the wheel; positive is outboard.
# Nonrotating painted brake calipers belong to the chassis.
for axle in AXLES:
    for s in (-1, 1):
        oval(A, (s*(.921 if axle < 0 else .887), axle-.157, .368), (.031, .049, .114), 16, 10)
mesh.commit()


def wheel(s, axle):
    global mesh
    rear = axle < 0
    w = .163 if rear else .141
    name = ("R" if rear else "F")+("R" if s == 1 else "L")
    mesh = Mesh(name, (s*(.843 if rear else .832), axle, .36))

    def radial(d, r, angle):
        return (s*d, r*cos(angle), r*sin(angle))

    def lathe(mat, profile, n=56, flat=False, caps=False):
        strip(mat, [[radial(d, r, s*t) for t in seq(0, tau, n)[:-1]] for d, r in profile],
              loop=True, flat=flat, caps=caps)

    # Rounded shoulder, four recessed rain channels and moulded sidewall beads.
    tread = [(-w, .269), (-w, .303), (-w+.007, .327), (-w+.019, .348), (-w+.033, .357)]
    for u in [-.61, -.205, .205, .61]:
        tread.extend([(w*u-.007, .36), (w*u-.004, .349), (w*u+.004, .349), (w*u+.007, .36)])
    tread.extend([(w-.033, .357), (w-.019, .348), (w-.007, .327), (w, .304), (w, .268)])
    lathe(U, tread, 72)
    for r in [.284, .321]:
        lathe(U, [(w-.002, r+.0035), (w+.001, r), (w-.001, r-.002)], 56)
    for i in range(52):
        t = tau*i/52
        for sign in (-1, 1):
            strip(B, [[radial(sign*d, r, a), radial(sign*d, r, a+.012)]
                      for d, r, a in [(w-.007, .328, t), (w-.018, .349, t+.019),
                                      (w-.033, .358, t+.037), (w*.69, .36, t+.06)]])
    # Forged rim, stepped polished edge and drilled rotor.
    lathe(D, [(-w, .267), (w, .277), (w+.003, .267), (w-.006, .247), (-w, .247), (-w, .267)])
    lathe(M, [(w+.002, .275), (w+.005, .271), (w+.004, .264), (w, .26)])
    lathe(D, [(w-.114, .203), (w-.102, .203)], caps=True)
    lathe(M, [(w-.102, .201), (w-.101, .113)])
    lathe(B, [(w-.102, .117), (w-.096, .108), (w-.096, .062)])
    for i in range(30):
        for r, t in [(.18, tau*i/30), (.155, tau*(i+.35)/30)]:
            _, y, z = radial(0, r, t)
            mesh.face(B, mesh.points([(s*(w-.099), y+.006*cos(a), z+.006*sin(a))
                                      for a in seq(0, tau, 7)[:-1]]), False, (s, 0, 0))
    # Split-Y spokes curve out from a deep concave hub. Milled face stripes.
    for k in range(6):
        a = k*tau/6
        for q in (-1, 1):
            profile = [(.051, .0, .021, -.059), (.114, .064, .016, -.028),
                       (.187, .054+.094*q, .012, -.006), (.259, .021+.178*q, .013, -.004)]
            def spoke(r, t, b, d, f, offset):
                return radial(w+d+offset, r, a+t+f*b/r)
            strip(D, [[spoke(*row, f, o) for f, o in
                      [(-1, -.025), (1, -.025), (1, -.005), (.75, 0), (-.75, 0), (-1, -.005)]]
                      for row in profile], loop=True, flat=True, caps=True)
            strip(M, [[spoke(*row, q*f, .001) for f in [.02, .718]] for row in profile],
                  (s, 0, 0))
    lathe(D, [(w-.084, .077), (w-.049, .076), (w-.044, .068)], 32, caps=True)
    lathe(M, [(w-.043, .038), (w-.039, .034)], 28, caps=True)
    lathe(B, [(w-.038, .031), (w-.036, .029)], 28, caps=True)
    for i in range(6):
        t = tau*i/6
        tube(M, [radial(w-.047, .053, t), radial(w-.034, .053, t)], .009, 6)
    tube(M, [(s*(w-.033), y, z) for y, z in [(-.019, .011), (0, -.012), (.019, .011)]], .003)
    mesh.commit()


for axle in AXLES:
    for s in (-1, 1):
        wheel(s, axle)


def weave_png():
    """Small seamless twill map, encoded directly into the binary asset."""
    def chunk(name, data):
        return struct.pack(">I", len(data))+name+data+struct.pack(">I", zlib.crc32(name+data))
    pixels = bytearray()
    for y in range(64):
        pixels.append(0)
        for x in range(64):
            u, v = (x+y) % 64, (x-y) % 64
            over = (u//8-v//8) % 4 < 2
            fiber = u if over else v
            value = (186 if over else 131)+int(44*sin(pi*(fiber % 8)/8))+12*(fiber % 2)
            pixels.extend([value]*3)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", 64, 64, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(pixels), 9)) + chunk(b"IEND", b""))


def glb_read():
    data = OUTPUT.read_bytes()
    magic, version, size, js_size, kind = struct.unpack_from("<4sIII4s", data)
    assert (magic, version, size, kind) == (b"glTF", 2, len(data), b"JSON")
    doc = json.loads(data[20:20+js_size])
    n, tag = struct.unpack_from("<I4s", data, 20+js_size)
    binary = data[28+js_size:]
    assert tag == b"BIN\0" and len(binary) == n
    return doc, binary


def embed_weave():
    doc, binary = glb_read()
    png = weave_png()
    doc["images"] = [{"bufferView": len(doc["bufferViews"]), "mimeType": "image/png"}]
    doc["textures"] = [{"source": 0}]
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(png)})
    binary += png
    doc["buffers"][0]["byteLength"] = len(binary)
    binary += bytes(-len(binary) % 4)
    carbon = next(m for m in doc["materials"] if m["name"] == "Carbon")
    carbon["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" "*(-len(js) % 4)
    OUTPUT.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28+len(js)+len(binary), len(js), b"JSON")
                       + js + struct.pack("<I4s", len(binary), b"BIN\0")+binary)


def inspect():
    doc, binary = glb_read()
    bounds, calls, triangles = [], 0, 0
    nodes = {n["name"]: n for n in doc["nodes"]}
    assert set(nodes) == {"Kasumi", "FL", "FR", "RL", "RR"}
    mats = [m["name"] for m in doc["materials"]]
    assert {"Tail", "Paint", "Head"} <= set(mats)
    assert len(binary) - doc["buffers"][0]["byteLength"] in range(4)
    for view in doc["bufferViews"]:
        assert view.get("byteOffset", 0)+view["byteLength"] <= len(binary)
    for material in doc["materials"]:
        if material["name"] in {"Tail", "Head"}:
            assert max(material["emissiveFactor"]) > .9
    print("Materials:", mats)
    for name, node in nodes.items():
        pos = node.get("translation", [0, 0, 0])
        print(name, [round(x, 4) for x in pos])
        assert "rotation" not in node and "scale" not in node
        if name != "Kasumi":
            assert (pos[0] < 0) == (name[1] == "L") and (pos[2] < 0) == (name[0] == "F")
        primitives = doc["meshes"][node["mesh"]]["primitives"]
        assert len(primitives) == len({p["material"] for p in primitives})
        for prim in primitives:
            calls += 1
            if mats[prim["material"]] == "Carbon":
                assert "TEXCOORD_0" in prim["attributes"]
            triangles += doc["accessors"][prim["indices"]]["count"]//3
            xyz = doc["accessors"][prim["attributes"]["POSITION"]]
            if mats[prim["material"]] == "Rubber":
                assert abs(xyz["min"][1]+pos[1]) < .0001
                # The outboard tyre bead adds 1 mm along X; the spin axis
                # passes through the exact centre of both radial dimensions.
                assert abs(xyz["min"][0]+xyz["max"][0]) < .0011
                assert all(abs(xyz["min"][i]+xyz["max"][i]) < .0001 for i in (1, 2))
            for key in ("min", "max"):
                bounds.append([a+b for a, b in zip(pos, xyz[key])])
    ranges = [(round(min(p), 5), round(max(p), 5)) for p in zip(*bounds)]
    print("XYZ bounds:", ranges, "triangles:", triangles, "draws:", calls, "bytes:", len(binary))
    assert abs(ranges[1][0]) < .0001 and 1.25 < ranges[1][1] < 1.36
    assert abs(sum(ranges[2])) < .014 and abs(sum(ranges[0])) < .001


OUTPUT.parent.mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format="GLB", export_yup=True,
                          export_animations=False, export_texcoords=True, export_normals=True)
embed_weave()
inspect()
