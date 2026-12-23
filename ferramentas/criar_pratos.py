# Cria os pratos em medida real (1 unidade = 1 metro) e exporta GLB, USDZ e imagem.
# Uso: blender -b --factory-startup --python-exit-code 1 -P criar_pratos.py -- <pasta do site> [prato]
import bpy, bmesh, json, math, os, random, sys, tempfile
from mathutils import Vector, noise

SITE = sys.argv[sys.argv.index("--") + 1]
OUT = os.path.join(SITE, "modelos")
os.makedirs(OUT, exist_ok=True)
TMP = tempfile.mkdtemp(prefix="pratos_")
TAU = math.tau
QUADRO = 0.22  # toda imagem mostra 22 cm de largura: os pratos ficam na mesma escala


def limpar():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for lista in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for d in list(lista):
            lista.remove(d)


def linear(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


def material(nome, cor, rug=.6, textura=None):
    m = bpy.data.materials.get(nome)
    if m:
        return m
    m = bpy.data.materials.new(nome)
    if not m.node_tree:
        m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*linear(cor), 1)
    b.inputs["Roughness"].default_value = rug
    if textura:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = textura
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    return m


def textura(nome, fn, w=256, h=128):
    """fn(u, v) devolve (r, g, b) sRGB de 0 a 1; u da a volta sem emenda."""
    img = bpy.data.images.new(nome, w, h)
    px = []
    for y in range(h):
        for x in range(w):
            px += [*fn(x / w, y / (h - 1)), 1]
    img.pixels = px
    img.filepath_raw = os.path.join(TMP, nome + ".png")
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    return bpy.data.images.load(os.path.join(TMP, nome + ".png"))


def rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def mistura(a, b, t):
    t = max(0, min(1, t))
    return [x + (y - x) * t for x, y in zip(a, b)]


def ruido(u, v, f, k=0):
    return noise.fractal(Vector((math.cos(u * TAU) * f, math.sin(u * TAU) * f, v * f + k)), 1, 2, 4)


def objeto(nome, verts, faces, mat, uvs=None, liso=True):
    me = bpy.data.meshes.new(nome)
    me.from_pydata(verts, [], faces)
    me.validate()
    me.materials.append(mat)
    if uvs:
        camada = me.uv_layers.new(name="UVMap")
        for p in me.polygons:
            for li, uv in zip(p.loop_indices, uvs[p.index]):
                camada.data[li].uv = uv
    for p in me.polygons:
        p.use_smooth = liso
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def suavizar(pts, n=3):
    for _ in range(n):  # Chaikin
        r = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            r += [tuple(.75 * x + .25 * y for x, y in zip(a, b)), tuple(.25 * x + .75 * y for x, y in zip(a, b))]
        pts = r + [pts[-1]]
    return pts


def torno(nome, perfil, mat, seg=72, deforma=None, z0=0):
    """Gira o perfil (raio, altura) em volta do eixo."""
    n = len(perfil)
    verts, faces, uvs = [], [], []
    for r, z in perfil:
        for s in range(seg):
            a = TAU * s / seg
            rr, zz = deforma(r, z, a) if deforma else (r, z)
            verts.append((rr * math.cos(a), rr * math.sin(a), zz + z0))
    for i in range(n - 1):
        for s in range(seg):
            t = (s + 1) % seg
            faces.append((i * seg + s, i * seg + t, (i + 1) * seg + t, (i + 1) * seg + s))
            v0, v1 = i / (n - 1), (i + 1) / (n - 1)
            uvs.append([(s / seg, v0), ((s + 1) / seg, v0), ((s + 1) / seg, v1), (s / seg, v1)])
    return objeto(nome, verts, faces, mat, uvs)


# ---------- ingredientes ----------
def mat_pao():
    if bpy.data.materials.get("Pao"):
        return bpy.data.materials["Pao"]
    claro, dourado, tostado = rgb("#f0c078"), rgb("#cf7a26"), rgb("#9c4712")

    def f(u, v):
        c = mistura(claro, dourado, (v - .12) / .28)
        c = mistura(c, tostado, (v - .45) / .6)
        return mistura(c, claro, .5 * ruido(u, v, 3) + .02)
    return material("Pao", "#cf7a26", .42, textura("pao", f))


def pao_baixo(z):
    p = suavizar([(.0001, 0), (.048, 0), (.057, .003), (.0575, .011), (.055, .017), (.0001, .017)], 2)
    torno("PaoBaixo", p, material("Miolo", "#e2a454", .7), z0=z)
    return z + .0165


def pao_alto(z, semente=3):
    R, H = .0575, .037
    p = suavizar([(.0001, 0), (.052, 0), (R, .004), (R, .013), (.049, .027), (.03, H - .001), (.0001, H)])

    def de(r, zz, a):
        return r * (1 + .012 * math.sin(3 * a + 1)), zz * (1 + .02 * math.cos(2 * a))
    torno("PaoAlto", p, mat_pao(), 80, de, z)
    # gergelim: segue a curva do topo
    rnd = random.Random(semente)
    bm = bmesh.new()
    postos = []
    topo = [q for q in p if q[1] > .016]
    for _ in range(6000):
        if len(postos) >= 95:
            break
        i = rnd.randrange(len(topo) - 1)
        (r1, z1), (r2, z2) = topo[i], topo[i + 1]
        if rnd.random() > r1 / R:
            continue
        a = rnd.random() * TAU
        rr, zz = de((r1 + r2) / 2, (z1 + z2) / 2, a)
        pos = Vector((rr * math.cos(a), rr * math.sin(a), zz + z))
        if any((pos - q).length < .0052 for q in postos):
            continue
        postos.append(pos)
        nr, nz = abs(z2 - z1), abs(r2 - r1)
        nor = Vector((nr * math.cos(a), nr * math.sin(a), nz)).normalized()
        q = nor.to_track_quat("Z", "Y")
        g = rnd.random() * TAU
        for v in bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)["verts"]:
            x, y = v.co.x * .0021, v.co.y * .0013
            c = Vector((x * math.cos(g) - y * math.sin(g), x * math.sin(g) + y * math.cos(g), v.co.z * .0008))
            v.co = q @ c + pos + nor * .0003
    me = bpy.data.meshes.new("Gergelim")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material("Gergelim", "#fff0cc", .5))
    for f in me.polygons:
        f.use_smooth = True
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("Gergelim", me))
    return z + H


def carne(z, k=0):
    if not bpy.data.materials.get("Carne"):
        a, b, c = rgb("#4a2112"), rgb("#7c3d20"), rgb("#2a110a")
        tx = textura("carne", lambda u, v: mistura(mistura(a, b, .5 + 1.3 * ruido(u, v * 2, 5)), c, 1.6 * ruido(u, v * 2, 9, 7)))
        material("Carne", "#4a2112", .5, tx)
    p = suavizar([(.0001, 0), (.05, 0), (.0585, .004), (.0585, .013), (.05, .018), (.0001, .018)], 2)

    def de(r, zz, a):
        n = noise.fractal(Vector((math.cos(a) * r * 130, math.sin(a) * r * 130, zz * 130 + k * 9)), 1, 2, 3)
        f = min(1, r / .045)
        return r + n * .0022 * f, zz + n * .0011 * f
    torno("Carne", p, bpy.data.materials["Carne"], 120, de, z)
    return z + .0175


def queijo(z, giro=.4):
    n, L = 34, .108
    verts, faces = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = (i / n - .5) * L, (j / n - .5) * L
            r = math.hypot(x, y)
            q = max(0, r - .055)
            s = min(1, .0597 / r) if r > .0597 else 1  # a ponta escorre pela lateral
            X, Y = x * s, y * s
            verts.append((X * math.cos(giro) - Y * math.sin(giro), X * math.sin(giro) + Y * math.cos(giro), z + .001 - q * .75))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append((a, a + 1, a + n + 2, a + n + 1))
    o = objeto("Queijo", verts, faces, material("Queijo", "#ffb31a", .35))
    s = o.modifiers.new("Espessura", "SOLIDIFY")
    s.thickness, s.offset = .0024, 1
    return z + .003


def alface(z):
    seg, an = 170, 7
    verts, faces = [], []
    for i in range(an + 1):
        t = i / an
        for s in range(seg):
            a = TAU * s / seg
            onda = math.sin(11 * a) + .6 * math.sin(19 * a + 1.3) + .4 * math.sin(31 * a + .4)
            r = .012 + .052 * t + .0016 * math.sin(7 * a + 2) * t
            verts.append((r * math.cos(a), r * math.sin(a), z + .0042 + onda * .0021 * t ** 3 - .004 * t ** 4))
    for i in range(an):
        for s in range(seg):
            t = (s + 1) % seg
            faces.append((i * seg + s, i * seg + t, (i + 1) * seg + t, (i + 1) * seg + s))
    o = objeto("Alface", verts, faces, material("Alface", "#6fb52c", .5))
    o.modifiers.new("Espessura", "SOLIDIFY").thickness = .0008
    return z + .005


def tomate(z):
    m = material("Tomate", "#d92b1c", .28)
    p = suavizar([(.0001, 0), (.027, 0), (.0295, .0015), (.0295, .0045), (.027, .006), (.0001, .006)], 2)
    for k in range(3):
        a = TAU * k / 3 + .5
        o = torno("Tomate", p, m, 48)
        o.location = (.0285 * math.cos(a), .0285 * math.sin(a), z + .0006 * k)
        o.rotation_euler = (.03 * math.sin(a), -.03 * math.cos(a), 0)
    return z + .0068


def burger(carnes):
    z = tomate(alface(pao_baixo(0)))
    for k in range(carnes):
        z = queijo(carne(z - .0005, k), .4 + k * .7)
    pao_alto(z - .0012)


def oval(q):
    return math.copysign(abs(q) ** .55, q)


def batata():
    rnd = random.Random(8)
    # caixinha: oval que abre para cima, frente mais baixa
    seg, an = 64, 8
    verts, faces = [], []
    for i in range(an + 1):
        t = i / an
        for s in range(seg):
            c, sn = math.cos(TAU * s / seg), math.sin(TAU * s / seg)
            verts.append((oval(c) * (.032 + .013 * t), oval(sn) * (.014 + .009 * t), (.082 + .016 * sn) * t))
    for i in range(an):
        for s in range(seg):
            q = (s + 1) % seg
            faces.append((i * seg + s, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + s))
    faces.append(tuple(range(seg)))
    o = objeto("Caixa", verts, faces, material("Papel", "#ffeccb", .65))
    o.modifiers.new("Espessura", "SOLIDIFY").thickness = .0009
    # faixa creme na frente
    v2, f2 = [], []
    for i in range(9):
        a = -math.pi * (i / 8 * .7 + .15)
        c, sn = math.cos(a), math.sin(a)
        for t in (.36, .56):
            v2.append((oval(c) * (.0326 + .013 * t), oval(sn) * (.0148 + .009 * t), (.082 + .016 * sn) * t))
    for i in range(8):
        f2.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    o = objeto("Faixa", v2, f2, material("Faixa", "#d9261c", .6))
    o.modifiers.new("Espessura", "SOLIDIFY").thickness = .0006
    tons = [material("Batata%d" % i, c, .5) for i, c in enumerate(("#f7c548", "#eeb032", "#dc9524"))]
    for fila in range(4):
        for col in range(11):
            x = (col - 5) * .0073 + rnd.uniform(-.001, .001)
            y = (fila - 1.5) * .0085 + rnd.uniform(-.001, .001)
            comp = rnd.uniform(.066, .096) - abs(col - 5) * .003 + fila * .003
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts:
                v.co = Vector((v.co.x * .0072, v.co.y * .0072, (v.co.z + .5) * comp))
            bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > .01], cuts=4)
            curva = rnd.uniform(-.004, .004)
            for v in bm.verts:
                v.co.x += curva * (v.co.z / comp) ** 2
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.0009, segments=1, affect="EDGES")
            me = bpy.data.meshes.new("Batata")
            bm.to_mesh(me)
            bm.free()
            me.materials.append(rnd.choice(tons))
            o = bpy.data.objects.new("Batata", me)
            bpy.context.scene.collection.objects.link(o)
            o.location = (x * .8, y * .75, .034)
            o.rotation_euler = (rnd.uniform(-.07, .07) - (fila - 1.5) * .05, x * 5 + rnd.uniform(-.06, .06), rnd.uniform(0, .8))


def shake():
    a, b = rgb("#fff4e2"), rgb("#d9261c")
    tx = textura("copo", lambda u, v: b if .24 < v < .78 and int(u * 24) % 2 == 0 else a, 480, 128)
    torno("Copo", [(.0001, 0), (.029, 0)] + [(.0295 + .0125 * i / 20, .001 + .129 * i / 20) for i in range(21)],
          material("Copo", "#fff4e2", .5, tx), 96)
    borda = [(.0418 + .0016 * math.cos(q * TAU / 12), .13 + .0016 * math.sin(q * TAU / 12)) for q in range(13)]
    torno("Borda", borda, material("Creme", "#ffe9b8", .5), 96)
    torno("Shake", [(.0001, .127), (.0405, .127)], material("Morango", "#f08aa0", .35), 96)
    perfil = suavizar([(.036, .126), (.0385, .133), (.033, .142), (.031, .144), (.0285, .153), (.0215, .158), (.019, .160),
                       (.0165, .167), (.008, .173), (.0001, .176)])
    torno("Chantilly", perfil, material("Chantilly", "#f3e6d0", .7), 120,
          lambda r, z, g: (r * (1 + .075 * math.cos(9 * g + z * 260)), z))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=.0095, location=(0, 0, .181))
    bpy.context.object.data.materials.append(material("Cereja", "#b80f1c", .15))
    bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.0035, depth=.12, location=(.0195, .008, .135), rotation=(-.06, .16, 0))
    bpy.context.object.data.materials.append(material("Canudo", "#d9261c", .4))


# ---------- exportar ----------
def luz(nome, pos, energia, tam, cor=(1, 1, 1)):
    d = bpy.data.lights.new(nome, "AREA")
    d.energy, d.size, d.color = energia, tam, cor
    o = bpy.data.objects.new(nome, d)
    o.location = pos
    o.rotation_euler = (Vector((0, 0, .05)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)


def escolher(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def exportar(nome):
    sc = bpy.context.scene
    malhas = [o for o in sc.objects if o.type == "MESH"]
    escolher(malhas)
    bpy.ops.object.convert(target="MESH")  # aplica os modificadores
    for m in list(bpy.data.materials):  # uma peca por material: mais leve no celular
        grupo = [o for o in sc.objects if o.type == "MESH" and o.data.materials and o.data.materials[0] == m]
        if len(grupo) > 1:
            escolher(grupo)
            bpy.ops.object.join()
    malhas = [o for o in sc.objects if o.type == "MESH"]
    escolher(malhas)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    base = min(v.co.z for o in malhas for v in o.data.vertices)
    tri = 0
    for o in malhas:  # base exatamente na mesa
        for v in o.data.vertices:
            v.co.z -= base
        o.data.calc_loop_triangles()
        tri += len(o.data.loop_triangles)
    pts = [v.co for o in malhas for v in o.data.vertices]
    dim = [round((max(p[i] for p in pts) - min(p[i] for p in pts)) * 100, 1) for i in range(3)]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, nome + ".glb"), export_format="GLB",
                              export_image_format="JPEG", export_yup=True)
    bpy.ops.wm.usd_export(filepath=os.path.join(OUT, nome + ".usdz"), export_animation=False, export_materials=True,
                          generate_preview_surface=True, convert_orientation=True, convert_world_material=False,
                          export_global_forward_selection="NEGATIVE_Z", export_global_up_selection="Y")
    luz("Chave", (-.35, -.45, .6), 9, .35, (1, .95, .88))
    luz("Preenche", (.5, -.4, .25), 3.5, .5)
    luz("Contorno", (.2, .5, .5), 7, .3)
    if not sc.world:
        sc.world = bpy.data.worlds.new("Mundo")
    sc.world.color = (.35, .35, .35)
    cd = bpy.data.cameras.new("Cam")
    cd.type, cd.ortho_scale, cd.clip_start = "ORTHO", QUADRO, .01
    cam = bpy.data.objects.new("Cam", cd)
    sc.collection.objects.link(cam)
    el = math.radians(9)
    alvo = Vector((0, 0, QUADRO / 2 - .012))
    cam.location = alvo + Vector((0, -math.cos(el), math.sin(el)))
    cam.rotation_euler = (alvo - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = sc.render.resolution_y = 880
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.quality = 86
    sc.render.filepath = os.path.join(OUT, nome + ".webp")
    bpy.ops.render.render(write_still=True)
    # miniatura: mesmo quadro, em tamanho de botao
    sc.render.resolution_x = sc.render.resolution_y = 240
    sc.render.filepath = os.path.join(OUT, nome + "-mini.webp")
    bpy.ops.render.render(write_still=True)
    # capa: mesmo angulo do visualizador 3D (25 graus de lado, 16 de cima), aparece enquanto ele carrega
    centro = Vector([(max(p[i] for p in pts) + min(p[i] for p in pts)) / 2 for i in range(3)])
    raio = max((p - centro).length for p in pts)
    cd.type, cd.angle = "PERSP", math.radians(30)
    lado, cima = math.radians(25), math.radians(16)
    cam.location = centro + Vector((math.sin(lado) * math.cos(cima), -math.cos(lado) * math.cos(cima), math.sin(cima))) * (raio / math.sin(math.radians(15)) * 1.05)
    cam.rotation_euler = (centro - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x = sc.render.resolution_y = 800
    sc.render.filepath = os.path.join(OUT, nome + "-capa.webp")
    bpy.ops.render.render(write_still=True)
    return {"largura": dim[0], "profundidade": dim[1], "altura": dim[2], "triangulos": tri}


PRATOS = {"classico": lambda: burger(1), "duplo": lambda: burger(2), "batata": batata, "shake": shake}
MED = os.path.join(SITE, "ferramentas", "medidas")
os.makedirs(MED, exist_ok=True)
for nome in sys.argv[sys.argv.index("--") + 2:] or PRATOS:
    limpar()
    PRATOS[nome]()
    bpy.context.view_layer.update()
    d = exportar(nome)
    with open(os.path.join(MED, nome + ".json"), "w", encoding="utf-8") as f:
        json.dump(d, f)
    print("PRATO", nome, d)
medidas = {}
for nome in PRATOS:
    c = os.path.join(MED, nome + ".json")
    if os.path.exists(c):
        with open(c, encoding="utf-8") as f:
            medidas[nome] = json.load(f)
with open(os.path.join(SITE, "medidas.js"), "w", encoding="utf-8") as f:
    f.write("// Gerado por ferramentas/criar_pratos.py a partir dos modelos 3D. Medidas em centimetros.\nwindow.MEDIDAS = "
            + json.dumps(medidas, indent=2) + ";\n")
