# LoveGames — Blender сценалары
# Іске қосу:  blender -b -P tools/blender_scenes.py -- <шығатын_папка>
# 5 қысқы локацияны примитивтерден құрастырып, PNG етіп рендерлейді.
# Әр сценада жұп (екі фигура) тұрады.

import bpy, sys, math, random

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/lg"
W, H = 540, 960  # телефон пропорциясы (9:16)


# ---------- көмекші функциялар ----------
_mats = {}
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    sc = bpy.context.scene
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "CYCLES"):
        if e in engines:
            sc.render.engine = e
            break
    if sc.render.engine == "CYCLES":
        sc.cycles.samples = 48
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.image_settings.file_format = "PNG"
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Punchy"
    except Exception:
        pass
    return sc


def mat(name, color, emit=0.0):
    key = (name, color, emit)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    if emit > 0:
        sh = nt.nodes.new("ShaderNodeEmission")
        sh.inputs["Color"].default_value = (*color, 1)
        sh.inputs["Strength"].default_value = emit * 0.25  # түс сақталсын
    else:
        sh = nt.nodes.new("ShaderNodeBsdfDiffuse")
        sh.inputs["Color"].default_value = (*color, 1)
    nt.links.new(sh.outputs[0], out.inputs[0])
    _mats[key] = m
    return m


def put(obj, m):
    obj.data.materials.append(m)
    return obj


def cube(loc, scale, m):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object
    o.scale = scale
    return put(o, m)


def cone(loc, r, d, m, verts=8):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, depth=d, location=loc)
    return put(bpy.context.object, m)


def sphere(loc, r, m, seg=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=loc)
    o = bpy.context.object
    bpy.ops.object.shade_smooth()
    return put(o, m)


def cyl(loc, r, d, m, verts=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc)
    return put(bpy.context.object, m)


# ---------- түстер ----------
NIGHT = (0.008, 0.012, 0.045)
SNOW = (0.75, 0.80, 0.92)
WARM = (1.0, 0.62, 0.25)
GOLD = (1.0, 0.78, 0.30)
RED = (0.75, 0.04, 0.06)
PINE = (0.02, 0.12, 0.07)
WOOD = (0.18, 0.08, 0.04)
STONE = (0.10, 0.11, 0.16)


def world(strength=1.0, col=NIGHT):
    w = bpy.data.worlds.new("W")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (*col, 1)
    bg.inputs[1].default_value = strength


def camera(loc, target, lens=32):
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.object
    cam.data.lens = lens
    bpy.ops.object.empty_add(location=target)
    t = bpy.context.object
    c = cam.constraints.new("TRACK_TO")
    c.target = t
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    bpy.context.scene.camera = cam


def moon_light(energy=0.6, rot=(0.9, 0.2, 0.6)):
    bpy.ops.object.light_add(type="SUN", rotation=rot)
    l = bpy.context.object
    l.data.energy = energy
    l.data.color = (0.55, 0.65, 1.0)


def point(loc, color, energy, radius=0.2):
    bpy.ops.object.light_add(type="POINT", location=loc)
    l = bpy.context.object
    l.data.energy = energy
    l.data.color = color
    l.data.shadow_soft_size = radius


def ground(size=60):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    put(bpy.context.object, mat("snow", SNOW))
    # қар төмпешіктері
    rnd = random.Random(7)
    for _ in range(25):
        x, y = rnd.uniform(-12, 12), rnd.uniform(-4, 25)
        s = sphere((x, y, -0.3), rnd.uniform(0.5, 1.4), mat("snow", SNOW))
        s.scale.z = 0.5


def stars(n=140, seed=1):
    rnd = random.Random(seed)
    m = mat("star", (1, 0.95, 0.85), 12)
    for _ in range(n):
        sphere((rnd.uniform(-40, 40), rnd.uniform(45, 60), rnd.uniform(6, 40)),
               rnd.uniform(0.04, 0.14), m, seg=6)


def moon(loc=(-9, 50, 26), r=2.4):
    sphere(loc, r, mat("moon", (1, 0.93, 0.75), 6))


def fir(loc, h=3.0, lights=False, seed=0):
    x, y, z = loc
    cyl((x, y, z + 0.25), 0.12 * h / 3, 0.5, mat("wood", WOOD))
    for i in range(3):
        r = (0.9 - i * 0.22) * h / 3
        cone((x, y, z + 0.6 + i * h * 0.22 + h * 0.15), r * 1.25, h * 0.38, mat("pine", PINE), 10)
        # қар қақпағы
        cone((x, y, z + 0.6 + i * h * 0.22 + h * 0.25), r * 0.7, h * 0.18, mat("snow", SNOW), 10)
    if lights:
        rnd = random.Random(seed)
        cols = [GOLD, RED, WARM]
        for k in range(int(h * 7)):
            t = rnd.random()
            ang = rnd.uniform(0, math.tau)
            r = (1 - t) * 1.15 * h / 3
            sphere((x + math.cos(ang) * r, y + math.sin(ang) * r, z + 0.6 + t * h * 0.85),
                   0.07 * h / 3, mat("bulb", rnd.choice(cols), 25), seg=6)
        sphere((x, y, z + 0.6 + h * 0.95), 0.22 * h / 3, mat("topstar", GOLD, 40), seg=8)


def person(loc, coat, scarf, h=1.0, lean=0.0):
    x, y, z = loc
    body = cyl((x, y, z + 0.55 * h), 0.24 * h, 1.1 * h, mat("coat", coat), 14)
    body.rotation_euler.y = lean
    sphere((x + lean * 0.6, y, z + 1.32 * h), 0.2 * h, mat("skin", (0.85, 0.62, 0.48)))
    cyl((x + lean * 0.5, y, z + 1.1 * h), 0.25 * h, 0.12 * h, mat("scarf", scarf), 14)
    # бөрік
    cone((x + lean * 0.6, y, z + 1.52 * h), 0.2 * h, 0.25 * h, mat("hat", scarf), 10)


def couple(loc, h=1.0):
    x, y, z = loc
    person((x - 0.28 * h, y, z), (0.05, 0.06, 0.12), RED, h * 1.07, lean=0.08)
    person((x + 0.28 * h, y, z), (0.35, 0.05, 0.08), GOLD, h * 0.97, lean=-0.08)
    # ортада жүрек-шам
    sphere((x, y - 0.2, z + 1.7 * h), 0.09 * h, mat("heart", (1, 0.2, 0.3), 30), seg=8)
    point((x, y - 0.6, z + 1.4 * h), WARM, 30 * h)


def house(loc, w=3, d=2.5, h=2.4, roof=RED, windows=2):
    x, y, z = loc
    cube((x, y, z + h / 2), (w / 2, d / 2, h / 2), mat("wall", (0.20, 0.09, 0.06)))
    r = cube((x, y, z + h + 0.55), (w / 2 + 0.2, d / 2 + 0.2, 0.08), mat("snow", SNOW))
    roof_o = cone((x, y, z + h + 0.55), w * 0.8, 1.2, mat("roof", roof), 4)
    roof_o.rotation_euler.z = math.pi / 4
    roof_o.scale = (1, d / w * 1.1, 1)
    for i in range(windows):
        wx = x - w / 2 + (i + 1) * w / (windows + 1)
        cube((wx, y - d / 2 - 0.02, z + h * 0.55), (0.28, 0.02, 0.32), mat("win", WARM, 18))
    point((x, y - d / 2 - 1.0, z + h * 0.55), WARM, 60)


def render(name):
    bpy.context.scene.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name)


# ---------- 1. Түнгі қала ----------
def scene_city():
    reset(); world(0.8); ground(); stars(90, 2); moon((8, 50, 30))
    rnd = random.Random(3)
    for side in (-1, 1):
        for i in range(7):
            w_, h_ = rnd.uniform(2, 3), rnd.uniform(5, 12)
            x = side * rnd.uniform(4.2, 5.5)
            y = 3 + i * 4
            cube((x, y, h_ / 2), (w_ / 2, 1.6, h_ / 2), mat("bld", STONE))
            for fy in range(int(h_ / 1.3)):
                for fx in (-0.5, 0.5):
                    if rnd.random() < 0.55:
                        cube((x - side * (w_ / 2 + 0.02), y + fx, 1 + fy * 1.25),
                             (0.02, 0.28, 0.35), mat("win", rnd.choice([WARM, GOLD]), 14))
    for y in (2, 9, 16, 23):
        for side in (-1, 1):
            cyl((side * 2.6, y, 1.6), 0.06, 3.2, mat("pole", (0.05, 0.05, 0.06)))
            sphere((side * 2.6, y, 3.25), 0.2, mat("lamp", GOLD, 35))
            point((side * 2.4, y, 3.0), GOLD, 120)
    couple((0, 0, 0))
    moon_light(0.4)
    camera((0.6, -6.5, 1.6), (0, 6, 2.6), 30)
    render("city")


# ---------- 2. Қысқы базар ----------
def scene_market():
    reset(); world(0.8); ground(); stars(110, 4); moon()
    rnd = random.Random(5)
    for i, (x, y) in enumerate([(-3.2, 3), (3.2, 3.5), (-3.6, 8), (3.4, 8.5), (-3.3, 13), (3.5, 13.5)]):
        cube((x, y, 0.55), (1.2, 0.8, 0.55), mat("stall", WOOD))
        roof = cone((x, y, 2.4), 1.9, 1.1, mat("roof", rnd.choice([RED, (0.6, 0.45, 0.1)])), 4)
        roof.rotation_euler.z = math.pi / 4
        for p in (-1, 1):
            cyl((x + p * 1.1, y - 0.7, 1.4), 0.05, 1.9, mat("wood", WOOD))
        cube((x, y - 0.81, 0.9), (1.0, 0.02, 0.25), mat("goods", rnd.choice([GOLD, WARM]), 6))
        point((x, y - 1.3, 1.8), WARM, 80)
    # гирлянда
    m1, m2 = mat("b1", GOLD, 30), mat("b2", RED, 30)
    for k in range(60):
        t = k / 59
        y = 1 + t * 15
        sag = math.sin(t * math.pi * 6) ** 2
        sphere((math.sin(t * 40) * 3, y, 3.6 - sag * 0.5), 0.06, m1 if k % 2 else m2, seg=6)
    fir((0, 17, 0), 6, lights=True, seed=2)
    point((0, 15, 4), GOLD, 300)
    couple((0, 1, 0))
    moon_light(0.35)
    camera((-0.4, -5.5, 1.7), (0, 8, 2.4), 30)
    render("market")


# ---------- 3. Үй ----------
def scene_home():
    reset(); world(0.8); ground(); stars(130, 6); moon((-6, 50, 22))
    house((0, 7, 0), 5, 4, 3, RED, 3)
    cube((1.6, 7, 4.6), (0.3, 0.3, 0.9), mat("chim", STONE))
    for i, x in enumerate((-4.5, 4.6, -6.5, 6.8)):
        fir((x, 6 + i, 0), 3.5 + i * 0.6, seed=i)
    # гирлянда шатыр бойымен
    for k in range(18):
        sphere((-2.5 + k * 0.3, 4.95, 3.05), 0.06, mat("b", [GOLD, RED][k % 2], 30), seg=6)
    # аққала
    sphere((-2.6, 2.5, 0.5), 0.55, mat("snow", SNOW))
    sphere((-2.6, 2.5, 1.25), 0.38, mat("snow", SNOW))
    sphere((-2.6, 2.5, 1.82), 0.26, mat("snow", SNOW))
    cone((-2.6, 2.25, 1.82), 0.05, 0.3, mat("carrot", (1, 0.35, 0.05)), 6).rotation_euler.x = math.pi / 2
    couple((0.8, 2, 0))
    moon_light(0.45)
    camera((1.5, -5.5, 1.9), (0, 6, 2.2), 30)
    render("home")


# ---------- 4. Тау ----------
def scene_mountain():
    reset(); world(1.0, (0.01, 0.015, 0.06)); ground(120); stars(220, 8); moon((10, 70, 34), 3)
    rnd = random.Random(9)
    for i in range(9):
        x = rnd.uniform(-35, 35); y = rnd.uniform(35, 55); h = rnd.uniform(14, 28)
        cone((x, y, h / 2), h * 0.75, h, mat("rock", (0.08, 0.09, 0.14)), 7)
        cone((x, y, h * 0.83), h * 0.26, h * 0.34, mat("snowcap", SNOW), 7)
    for i in range(30):
        x = rnd.uniform(-14, 14); y = rnd.uniform(6, 30)
        if abs(x) < 2 and y < 10:
            continue
        fir((x, y, 0), rnd.uniform(2.5, 5), seed=i)
    house((3.5, 9, 0), 2.4, 2, 1.8, (0.35, 0.12, 0.05), 1)
    point((0, 1, 0.5), WARM, 50)
    cyl((0, 1.6, 0.1), 0.5, 0.15, mat("ash", WOOD))
    sphere((0, 1.6, 0.35), 0.22, mat("fire", (1, 0.4, 0.05), 40), seg=8)  # алау
    point((0, 1.4, 0.8), (1, 0.45, 0.1), 160)
    couple((-0.9, 1.4, 0), 0.9)
    moon_light(0.6)
    camera((0.2, -6, 1.5), (0, 10, 3.4), 28)
    render("mountain")


# ---------- 5. Шыршаның жаны ----------
def scene_tree():
    reset(); world(0.7); ground(); stars(160, 10); moon((-10, 55, 30))
    fir((0, 6, 0), 9, lights=True, seed=11)
    point((0, 4, 5), GOLD, 600, 1.0)
    rnd = random.Random(12)
    for i in range(9):
        a = rnd.uniform(0, math.tau)
        r = rnd.uniform(1.6, 3.0)
        s = rnd.uniform(0.25, 0.45)
        cube((math.cos(a) * r, 6 + math.sin(a) * r * 0.6, s), (s, s, s),
             mat("gift", rnd.choice([RED, GOLD, (0.1, 0.25, 0.6)])))
    for i, x in enumerate((-7, 7, -10, 10)):
        fir((x, 12 + i * 2, 0), 4 + i, seed=20 + i)
    couple((0, 1.5, 0))
    moon_light(0.3)
    camera((0, -6.5, 1.6), (0, 6, 3.6), 28)
    render("tree")


for fn in (scene_city, scene_market, scene_home, scene_mountain, scene_tree):
    fn()
