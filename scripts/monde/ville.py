"""La ville de papier et le stylo, fabriqués par script puis éclairés dans Cycles.

    python ville.py <dossier de sortie> apercu      une image de contrôle
    python ville.py <dossier de sortie> cuire       la géométrie, la lumière et le panorama

La lumière est cuite en trois parts séparées (soleil direct, ciel, rebonds) : le site les colore lui-même,
donc une seule cuisson suffit pour le matin, le soir et l'alerte.
Repère de Blender : x à droite, y au fond, z en haut. Le site utilise (x, z, -y).
"""
import math, random, struct, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

SORTIE, MODE = sys.argv[1], sys.argv[2]
R = random.Random(7)
PAPIER, KRAFT, BORDEAUX, BLEU, CARTON, NOIR = range(6)
PLACE = (40, 27)            # demi-côtés de la case « Signature »
SOLEIL = Vector((-0.62, 0.34, 0.50)).normalized()  # vers le soleil : bas, au fond à gauche
SOL = 240                   # côté du sol éclairé

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def pave(bm, mat, l, p, h, base, x, y, angle, biseau):
    """Une liasse, une boîte ou une chemise : un pavé aux arêtes adoucies."""
    m = Matrix.Translation((x, y, base + h / 2)) @ Matrix.Rotation(angle, 4, "Z") @ Matrix.Diagonal((l, p, h, 1))
    faits = bmesh.ops.create_cube(bm, size=1, matrix=m)["verts"]
    aretes = list({e for v in faits for e in v.link_edges})
    for f in {f for v in faits for f in v.link_faces}: f.material_index = mat
    if biseau: bmesh.ops.bevel(bm, geom=aretes, offset=min(biseau, h * 0.3), segments=1, affect="EDGES", profile=0.7, clamp_overlap=True, material=-1)

def plaque(bm, mat, l, h, cx, cz, x, y, angle, recul, rond=False):
    """Étiquette ou trou de boîte, posé sur la tranche qui regarde la place."""
    m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(angle, 4, "Z") @ Matrix.Translation((cx, -recul, cz)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    if rond: g = bmesh.ops.create_circle(bm, cap_ends=True, segments=20, radius=l / 2, matrix=m)["verts"]
    else: g = bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, matrix=m @ Matrix.Diagonal((l, h, 1, 1)))["verts"]
    for f in {f for v in g for f in v.link_faces}: f.material_index = mat

def pile(bm, x, y, haut, face):
    l0, p0, z = 6.3, 8.9, 0.0
    tourne = R.choice([0, 0, 0, math.pi / 2])
    while z < haut:
        t = R.random()
        a = tourne + face + R.gauss(0, 0.03)
        dx, dy = R.gauss(0, 0.16), R.gauss(0, 0.16)
        k = R.uniform(0.93, 1.04)
        if t < 0.52: mat, h = PAPIER, R.uniform(0.9, 3.4)
        elif t < 0.80: mat, h = R.choice([KRAFT, KRAFT, CARTON, CARTON, BLEU, BORDEAUX]), R.uniform(2.3, 3.0)
        else: mat, h = R.choice([KRAFT, BORDEAUX, BLEU, CARTON]), R.uniform(0.22, 0.5)
        h = min(h, max(0.3, haut - z + 0.4))
        pave(bm, mat, l0 * k, p0 * k, h, z, x + dx, y + dy, a, 0.07 if mat != PAPIER else 0)
        if h > 1.8 and mat != PAPIER:
            plaque(bm, PAPIER, 2.7, 1.0, -1.2, z + h * 0.55, x + dx, y + dy, a, p0 * k / 2 + 0.02)
            plaque(bm, NOIR, 0.62, 0, 1.7, z + h * 0.55, x + dx, y + dy, a, p0 * k / 2 + 0.02, True)
        z += h + 0.01
    if R.random() < 0.6: pave(bm, PAPIER, l0, p0, 0.05, z, x + R.gauss(0, 0.5), y + R.gauss(0, 0.5), tourne + R.gauss(0, 0.25), 0)

def ville():
    bm = bmesh.new()
    for i in range(-10, 11):
        for j in range(-8, 10):
            x, y = i * 11.4 + R.gauss(0, 0.5), j * 13.2 + R.gauss(0, 0.6)
            if abs(x) < PLACE[0] + 4.5 and abs(y) < PLACE[1] + 5.5: continue
            if y < 0 and abs(x + 17) < 11: continue                          # l'avenue d'arrivée
            if math.hypot(x / 118, y / 112) > 1: continue
            loin = max(abs(x) / PLACE[0], abs(y) / PLACE[1]) - 1
            haut = 2.2 + 11 * min(1.6, loin) * R.uniform(0.45, 1.25) + R.uniform(0, 4)
            if y < -PLACE[1]: haut *= 0.62
            if R.random() < 0.07: haut *= 1.7
            pile(bm, x, y, haut, 0 if y > 0 else math.pi)
    bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9], context="FACES_ONLY")   # personne ne voit les dessous
    me = bpy.data.meshes.new("ville"); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("ville", me); scene.collection.objects.link(ob)
    for _ in range(6): me.materials.append(blanc)
    return ob

def stylo():
    """La plume (deux becs, une fente, un évent), son conduit, puis le corps. La pointe est à l'origine, l'axe monte en z."""
    v, f, mat = [], [], []
    def grille(pts, nu, nv, m, retourne=False):
        b = len(v); v.extend(pts)
        for a in range(nu - 1):
            for c in range(nv - 1):
                q = [b + a * nv + c, b + a * nv + c + 1, b + (a + 1) * nv + c + 1, b + (a + 1) * nv + c]
                f.append(q[::-1] if retourne else q); mat.append(m(a / (nu - 1), c / (nv - 1)) if callable(m) else m)
    L, RC = 9.0, 1.75
    larg = lambda s: 0.09 + 1.86 * (math.sin(min(1, s / 0.56) * math.pi / 2) ** 1.55) if s < 0.56 else 1.95 - 0.42 * min(1, (s - 0.56) / 0.1) ** 1.4
    def ecart(s):
        d = abs(s - 0.5) / 0.036
        return max(0.022 if s < 0.5 else 0.0, 0.30 * math.sqrt(1 - d * d) if d < 1 else 0)
    S = sorted({*np.linspace(0, 1, 61), *(0.5 + 0.036 * math.cos(k * math.pi / 14) for k in range(15))})
    for cote in (1, -1):
        for peau in (0, 1):
            pts = []
            for s in S:
                w, g = larg(s), min(ecart(s), larg(s) * 0.5)
                rc = RC + 0.5 * (1 - s)
                creux = 0.55 * (1 - s) ** 2.4
                for c in np.linspace(0, 1, 15):
                    u = g + (w - g) * c
                    th = u / rc
                    r = rc - 0.09 * peau
                    pts.append((cote * r * math.sin(th), r * math.cos(th) - rc - creux + (0.09 * peau * 0), s * L))
            grille(pts, len(S), 15, (lambda a, c: 1 if c < 0.70 else 0) if peau == 0 else 0, retourne=(cote == 1) ^ (peau == 1))
        bord = []
        for s in S:
            w = larg(s); rc = RC + 0.5 * (1 - s); creux = 0.55 * (1 - s) ** 2.4
            for r in (rc, rc - 0.09): bord.append((cote * r * math.sin(w / rc), r * math.cos(w / rc) - rc - creux, s * L))
        grille(bord, len(S), 2, 0, retourne=cote == 1)
    def tour(profil, m, n=48, dy=0.0, aplati=1.0):
        pts = [(r * math.cos(k * 2 * math.pi / (n - 1)), r * math.sin(k * 2 * math.pi / (n - 1)) * aplati + dy, z) for z, r in profil for k in range(n)]
        grille(pts, len(profil), n, m, retourne=True)
    tour([(0.02, 0.0), (0.03, 0.09), (0.12, 0.125), (0.26, 0.12), (0.36, 0.07)], 0, 14, -0.62)      # la bille de la pointe
    ailettes = [(1.2, 0.05)]
    for k in range(17):
        z = 1.5 + k * 0.42; r = min(1.18, 0.22 + k * 0.105)
        ailettes += [(z, r), (z + 0.2, r), (z + 0.2, r * 0.78), (z + 0.41, r * 0.8)]
    tour(ailettes, 3, 28, -1.35, 0.72)
    A = -1.35
    tour([(7.7, 1.2), (7.72, 1.98), (7.9, 2.12), (8.15, 2.15), (8.4, 2.08)], 0, 64, A)
    tour([(8.4, 2.06), (9, 2.02), (11, 1.98), (14, 2.16), (17, 2.5), (18.6, 2.74)], 2, 64, A)
    tour([(18.6, 2.74), (18.65, 2.98), (19.1, 3.02), (19.15, 2.86), (19.4, 2.86), (19.45, 3.05), (20.4, 3.08), (20.45, 2.95)], 0, 64, A)
    tour([(20.45, 2.95), (20.6, 3.18), (26, 3.5), (36, 3.72), (50, 3.62), (62, 3.2), (68, 2.7)], 2, 64, A)
    tour([(68, 2.7), (68.1, 2.86), (69, 2.84), (69.1, 2.6)], 0, 64, A)
    tour([(69.1, 2.6), (72, 2.3), (74, 1.5), (74.6, 0.6), (74.7, 0)], 2, 64, A)
    me = bpy.data.meshes.new("stylo"); me.from_pydata([tuple(map(float, p)) for p in v], [], f)
    for p, m in zip(me.polygons, mat): p.material_index = m; p.use_smooth = True
    me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0001); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("stylo", me); scene.collection.objects.link(ob)
    return ob

def matiere(nom, couleur, rug=0.9, metal=0.0, vernis=0.0):
    m = bpy.data.materials.new(nom); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF") or m.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (*couleur, 1); b.inputs["Roughness"].default_value = rug; b.inputs["Metallic"].default_value = metal
    if "Coat Weight" in b.inputs: b.inputs["Coat Weight"].default_value = vernis
    return m

def lumiere(soleil, ciel, couleurs=((1, 1, 1), (1, 1, 1))):
    for o in [o for o in bpy.data.objects if o.type == "LIGHT"]: bpy.data.objects.remove(o)
    if soleil:
        l = bpy.data.lights.new("soleil", "SUN"); l.energy = soleil; l.angle = 0.018; l.color = couleurs[0]
        o = bpy.data.objects.new("soleil", l); scene.collection.objects.link(o)
        o.rotation_euler = SOLEIL.to_track_quat("Z", "Y").to_euler()
    w = bpy.data.worlds.get("ciel") or bpy.data.worlds.new("ciel"); scene.world = w; w.use_nodes = True
    n = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground")
    n.inputs[0].default_value = (*couleurs[1], 1); n.inputs[1].default_value = ciel

def cycles(n):
    scene.render.engine = "CYCLES"; scene.cycles.device = "CPU"; scene.cycles.samples = n
    scene.cycles.use_denoising = True; scene.cycles.max_bounces = 5; scene.cycles.diffuse_bounces = 5
    scene.view_settings.view_transform = "Raw" if MODE == "cuire" else "AgX"

blanc = matiere("blanc", (0.8, 0.8, 0.8))
obv = ville()
bpy.ops.mesh.primitive_plane_add(size=SOL); sol = bpy.context.object; sol.name = "sol"; sol.data.materials.append(blanc)
obs = stylo()
print("triangles", sum(len(p.vertices) - 2 for p in obv.data.polygons), sum(len(p.vertices) - 2 for p in obs.data.polygons), "piles", len(obv.data.vertices))

if MODE == "apercu":
    cycles(40)
    teintes = [(0.83, 0.81, 0.77), (0.50, 0.33, 0.18), (0.22, 0.02, 0.05), (0.03, 0.05, 0.36), (0.55, 0.56, 0.55), (0.02, 0.02, 0.02)]
    for i, c in enumerate(teintes): obv.data.materials[i] = matiere(f"t{i}", c)
    for m in (matiere("or", (1.0, 0.62, 0.22), 0.16, 1), matiere("platine", (0.78, 0.77, 0.75), 0.14, 1), matiere("laque", (0.006, 0.008, 0.03), 0.12, 0, 1), matiere("conduit", (0.01, 0.01, 0.012), 0.45)): obs.data.materials.append(m)
    obs.matrix_world = Matrix.Translation((17, 1, 0.1)) @ Matrix.Rotation(math.radians(-24), 4, "Z") @ Matrix.Rotation(math.radians(-33), 4, "Y") @ Matrix.Rotation(math.radians(-12), 4, "X") @ Matrix.Rotation(math.pi, 4, "Z")
    lumiere(4.2, 0.55, ((1, 0.72, 0.45), (0.42, 0.58, 1)))
    vues = {"1": ((-17, -62, 6.5), (4, 0, 13), 30), "2": ((0, -46, 62), (0, 2, 0), 34), "3": ((8, -13, 4), (17, 0, 5), 35)}
    for nom, (o, c, foc) in vues.items():
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam
        cam.data.lens = foc; cam.location = o; cam.rotation_euler = (Vector(c) - Vector(o)).to_track_quat("-Z", "Y").to_euler()
        scene.render.resolution_x, scene.render.resolution_y = 960, 540
        scene.render.filepath = f"{SORTIE}/apercu{nom}.png"; bpy.ops.render.render(write_still=True)

def cuire(ob, cote, uv):
    """Rend un tableau (cote, cote, 3) : soleil direct, ciel, rebonds. 1 = une feuille blanche en pleine lumière."""
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    ob.data.uv_layers.active = ob.data.uv_layers[uv]
    im = bpy.data.images.new(ob.name + "_l", cote, cote, float_buffer=True, is_data=True)
    for m in {s.material for s in ob.material_slots}:
        n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = im; m.node_tree.nodes.active = n
    parts = []
    for soleil, ciel, passes in ((math.pi, 0, {"DIRECT"}), (0, 1, {"DIRECT", "INDIRECT"}), (math.pi, 0, {"INDIRECT"})):
        lumiere(soleil, ciel)
        scene.cycles.samples = 24 if passes == {"DIRECT"} else 56
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=6, use_clear=True)
        a = np.empty(cote * cote * 4, np.float32); im.pixels.foreach_get(a)
        parts.append(a.reshape(cote, cote, 4)[..., 0].copy()); print("cuit", ob.name, passes, parts[-1].mean(), flush=True)
    for m in {s.material for s in ob.material_slots}:
        for n in [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE"]: m.node_tree.nodes.remove(n)
    return np.stack(parts, -1)

def ecrire(ob, chemin, avec_normales, uv=None):
    """Sommets partagés, 16 bits par nombre. En-tête : sommets, indices, échelle."""
    me = ob.data; me.calc_loop_triangles()
    deja, som, ind = {}, [], []
    coins = me.corner_normals if avec_normales else None
    for t in me.loop_triangles:
        for li in t.loops:
            p = me.vertices[me.loops[li].vertex_index].co
            cle = (p.x, p.z, -p.y, t.material_index) + ((lambda n: (n.x, n.z, -n.y))(coins[li].vector) if avec_normales else tuple(me.uv_layers[uv].data[li].uv))
            cle = tuple(round(c, 5) for c in cle)
            if cle not in deja: deja[cle] = len(som); som.append(cle)
            ind.append(deja[cle])
    som = np.array(som); ech = float(np.abs(som[:, :3]).max())
    with open(chemin, "wb") as f:
        f.write(struct.pack("<IIf", len(som), len(ind), ech))
        f.write(np.round(som[:, :3] / ech * 32767).astype("<i2").tobytes()); f.write(som[:, 3].astype("u1").tobytes()); f.write(b"\0" * (-(len(som) * 7) % 4))
        f.write(np.round(som[:, 4:] * (32767 if avec_normales else 65535)).astype("<i2" if avec_normales else "<u2").tobytes()); f.write(b"\0" * (-(len(som) * (6 if avec_normales else 4)) % 4))
        f.write(np.array(ind, "<u4").tobytes())
    print(chemin, len(som), "sommets", len(ind) // 3, "triangles")

if MODE == "cuire":
    from PIL import Image
    def garder(a, nom): Image.fromarray((np.sqrt(np.clip(a / 1.25, 0, 1)) * 255 + 0.5).astype("u1")[::-1]).save(f"{SORTIE}/{nom}.png")
    ecrire(obs, f"{SORTIE}/stylo.bin", True)
    obs.hide_render = True
    bpy.ops.object.select_all(action="DESELECT"); obv.select_set(True); bpy.context.view_layer.objects.active = obv
    obv.data.uv_layers.new(name="l"); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0006, area_weight=0); bpy.ops.object.mode_set(mode="OBJECT")
    ecrire(obv, f"{SORTIE}/ville.bin", False, "l")
    cycles(48)
    garder(cuire(sol, 2048, sol.data.uv_layers[0].name), "sol")
    garder(cuire(obv, 2048, "l"), "ville")
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = "PANO"; cam.data.panorama_type = "EQUIRECTANGULAR"; cam.location = (8, -4, 5); cam.rotation_euler = (math.pi / 2, 0, 0)
    scene.render.resolution_x, scene.render.resolution_y = 1024, 512; scene.render.film_transparent = True
    scene.render.image_settings.file_format = "OPEN_EXR"; parts = []
    for soleil, ciel, b in ((math.pi, 0, 0), (0, 1, 5), (math.pi, 0, 5)):
        lumiere(soleil, ciel); scene.cycles.max_bounces = scene.cycles.diffuse_bounces = b; scene.cycles.samples = 48
        scene.render.filepath = f"{SORTIE}/pano.exr"; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(scene.render.filepath, check_existing=False); a = np.empty(1024 * 512 * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(512, 1024, 4)
        parts.append(a[..., 0] / 0.8); alpha = a[..., 3]
    parts[2] = np.clip(parts[2] - parts[0], 0, None)
    v = np.concatenate([np.sqrt(np.clip(np.stack(parts, -1) / 1.25, 0, 1)), alpha[..., None]], -1)
    Image.fromarray((v * 255 + 0.5).astype("u1")[::-1], "RGBA").save(f"{SORTIE}/pano.png")
    print("fini")
