"""
《星澜誓约 · 苍澜星》 — 星澜大道 (hub_avenue.blend) v2
Rich stylized fantasy diorama with proper linear colors, crisp sunlight/shadow,
detailed half-timber market cottages, layered sakura blossom canopies, ribbed castle spires,
ornate mosaic plaza, and luminous star-tide fountain.
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

OUT_BLEND = "/Users/catch/Desktop/alibaba/new_explore/bkm/blender/scenes/hub_avenue.blend"
OUT_RENDER = "/Users/catch/Desktop/alibaba/new_explore/bkm/blender/renders/hub_avenue.png"

random.seed(42)


def srgb_to_lin(c):
    """Convert sRGB (0..1) triple to Blender scene-linear RGB."""
    def f(x):
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    return (f(c[0]), f(c[1]), f(c[2]))


def hex_lin(h):
    h = h.lstrip('#')
    return srgb_to_lin((int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0))


def clear_scene_preserve_addon():
    scene = bpy.context.scene
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col, do_unlink=True)
    for block_group in (
        bpy.data.meshes, bpy.data.materials, bpy.data.lights,
        bpy.data.cameras, bpy.data.curves, bpy.data.node_groups,
    ):
        for block in list(block_group):
            if block.users == 0:
                block_group.remove(block)
    return scene


def get_or_create_collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        (bpy.context.scene.collection if parent is None else parent).children.link(col)
    return col


def link_to(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def set_smooth(obj, smooth=True):
    if obj.type != 'MESH' or not obj.data.polygons:
        return
    obj.data.polygons.foreach_set('use_smooth', [smooth] * len(obj.data.polygons))
    obj.data.update()


def set_bsdf_input(bsdf, name, value):
    sock = bsdf.inputs.get(name)
    if sock is not None:
        sock.default_value = value


def make_mat(name, color_hex, roughness=0.45, metallic=0.0, emission_hex=None, emission_strength=0.0,
             alpha=1.0, transmission=0.0, coat=0.0, sss=0.0, bump_strength=0.0,
             color_b_hex=None, noise_scale=6.0, ao_darken=0.22):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (760, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (400, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    c_a = hex_lin(color_hex) if isinstance(color_hex, str) else color_hex
    c_b = (hex_lin(color_b_hex) if isinstance(color_b_hex, str) else color_b_hex) if color_b_hex else None

    if c_b is not None:
        coord = nt.nodes.new("ShaderNodeTexCoord")
        coord.location = (-680, 120)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.location = (-440, 120)
        noise.inputs["Scale"].default_value = noise_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.58
        nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.location = (-160, 160)
        mix.inputs["A"].default_value = (*c_a, 1.0)
        mix.inputs["B"].default_value = (*c_b, 1.0)
        nt.links.new(noise.outputs["Fac"], mix.inputs["Factor"])
        base_out = mix.outputs["Result"]
        if bump_strength > 0.0:
            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (120, -180)
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.025
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    else:
        rgb = nt.nodes.new("ShaderNodeRGB")
        rgb.location = (-180, 160)
        rgb.outputs[0].default_value = (*c_a, 1.0)
        base_out = rgb.outputs[0]

    # Ambient occlusion crevice darkening gives stylized hand-painted depth!
    if ao_darken > 0.0 and emission_strength <= 0.1 and alpha >= 0.99:
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
        ao.location = (-180, -40)
        ao.samples = 8
        ao.inputs["Distance"].default_value = 0.85
        mix_ao = nt.nodes.new("ShaderNodeMix")
        mix_ao.data_type = 'RGBA'
        mix_ao.blend_type = 'MULTIPLY'
        mix_ao.location = (140, 140)
        mix_ao.inputs["Factor"].default_value = ao_darken
        nt.links.new(base_out, mix_ao.inputs["A"])
        nt.links.new(ao.outputs["Color"], mix_ao.inputs["B"])
        nt.links.new(mix_ao.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        nt.links.new(base_out, bsdf.inputs["Base Color"])

    set_bsdf_input(bsdf, "Roughness", roughness)
    set_bsdf_input(bsdf, "Metallic", metallic)
    set_bsdf_input(bsdf, "Alpha", alpha)
    set_bsdf_input(bsdf, "Transmission Weight", transmission)
    set_bsdf_input(bsdf, "Coat Weight", coat)
    set_bsdf_input(bsdf, "Subsurface Weight", sss)
    if emission_hex is not None and emission_strength > 0.0:
        em = hex_lin(emission_hex) if isinstance(emission_hex, str) else emission_hex
        set_bsdf_input(bsdf, "Emission Color", (*em, 1.0))
        set_bsdf_input(bsdf, "Emission Strength", emission_strength)
    return mat


def make_plaza_floor_mat():
    mat = bpy.data.materials.new("Mat_PlazaMosaic")
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (820, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (480, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    coord = nt.nodes.new("ShaderNodeTexCoord")
    coord.location = (-780, 0)
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-520, 160)
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs["Scale"].default_value = 1.65
    vor.inputs["Randomness"].default_value = 0.08
    nt.links.new(coord.outputs["Object"], vor.inputs["Vector"])

    vor_id = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_id.location = (-520, -40)
    vor_id.feature = 'F1'
    vor_id.inputs["Scale"].default_value = 1.65
    vor_id.inputs["Randomness"].default_value = 0.08
    nt.links.new(coord.outputs["Object"], vor_id.inputs["Vector"])

    ramp_grout = nt.nodes.new("ShaderNodeValToRGB")
    ramp_grout.location = (-220, 160)
    ramp_grout.color_ramp.elements[0].position = 0.02
    ramp_grout.color_ramp.elements[0].color = (*hex_lin("#8a7356"), 1.0)
    ramp_grout.color_ramp.elements[1].position = 0.065
    ramp_grout.color_ramp.elements[1].color = (*hex_lin("#f2e0bd"), 1.0)
    nt.links.new(vor.outputs["Distance"], ramp_grout.inputs["Fac"])

    mix_tile = nt.nodes.new("ShaderNodeMix")
    mix_tile.data_type = 'RGBA'
    mix_tile.location = (60, 160)
    mix_tile.inputs["Factor"].default_value = 0.25
    mix_tile.inputs["B"].default_value = (*hex_lin("#d9bf96"), 1.0)
    nt.links.new(ramp_grout.outputs["Color"], mix_tile.inputs["A"])
    nt.links.new(mix_tile.outputs["Result"], bsdf.inputs["Base Color"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (200, -160)
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.025
    nt.links.new(ramp_grout.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    set_bsdf_input(bsdf, "Roughness", 0.36)
    set_bsdf_input(bsdf, "Coat Weight", 0.2)
    return mat


def make_obj_from_bm(name, bm, mat, col, location=(0, 0, 0), rotation=(0, 0, 0), smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if mat:
        obj.data.materials.append(mat)
    link_to(obj, col)
    set_smooth(obj, smooth)
    return obj


def add_cylinder(name, r1, r2, depth, segs, loc, mat, col, rot=(0, 0, 0), bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return make_obj_from_bm(name, bm, mat, col, loc, rot, smooth=True)


def add_box(name, size, loc, mat, col, rot=(0, 0, 0), bevel=0.025):
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return make_obj_from_bm(name, bm, mat, col, loc, rot, smooth=(bevel > 0))


def add_lathe(name, profile_rz, segs, loc, mat, col, rot=(0, 0, 0)):
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        rr = max(r, 0.002)
        rings.append([bm.verts.new((math.cos(2 * math.pi * i / segs) * rr,
                                    math.sin(2 * math.pi * i / segs) * rr, z)) for i in range(segs)])
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            try:
                bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            except ValueError:
                pass
    try:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    except ValueError:
        pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj_from_bm(name, bm, mat, col, loc, rot, smooth=True)


def add_arch_ribbon(name, span, height, thickness, depth, segs, loc, mat, col, rot=(0, 0, 0), pointed=0.18):
    bm = bmesh.new()
    half_s = span * 0.5
    fi, fo, bi, bo = [], [], [], []
    for i in range(segs + 1):
        t = i / segs
        ang = math.pi * (1.0 - t)
        xb = math.cos(ang) * half_s
        zb = math.sin(ang) * height + (math.sin(ang) ** 3) * pointed * height
        nx, nz = math.cos(ang), math.sin(ang)
        xi, zi = xb - nx * thickness * 0.5, zb - nz * thickness * 0.5
        xo, zo = xb + nx * thickness * 0.5, zb + nz * thickness * 0.5
        hd = depth * 0.5
        fi.append(bm.verts.new((xi, -hd, zi)))
        fo.append(bm.verts.new((xo, -hd, zo)))
        bi.append(bm.verts.new((xi, hd, zi)))
        bo.append(bm.verts.new((xo, hd, zo)))
    for i in range(segs):
        bm.faces.new((fi[i], fo[i], fo[i + 1], fi[i + 1]))
        bm.faces.new((bo[i], bi[i], bi[i + 1], bo[i + 1]))
        bm.faces.new((fo[i], bo[i], bo[i + 1], fo[i + 1]))
        bm.faces.new((bi[i], fi[i], fi[i + 1], bi[i + 1]))
    bm.faces.new((fi[0], bi[0], bo[0], fo[0]))
    bm.faces.new((fo[-1], bo[-1], bi[-1], fi[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj_from_bm(name, bm, mat, col, loc, rot, smooth=True)


def add_sphere(name, radius, loc, mat, col, scale=(1, 1, 1), segs=16, rings=12, noise_amp=0.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    if noise_amp > 0:
        for v in bm.verts:
            p = v.co
            n = math.sin(p.x * 3.1 + loc[0]) * math.cos(p.y * 2.7 + loc[1]) * math.sin(p.z * 3.3 + loc[2])
            v.co += v.normal * (noise_amp * n)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return make_obj_from_bm(name, bm, mat, col, loc, smooth=True)


def add_crystal(name, radius, height, loc, mat, col, rot=(0, 0, 0)):
    bm = bmesh.new()
    segs = 6
    top = bm.verts.new((0, 0, height * 0.56))
    bot = bm.verts.new((0, 0, -height * 0.44))
    mt, mb = [], []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        mt.append(bm.verts.new((math.cos(a) * radius, math.sin(a) * radius, height * 0.14)))
        mb.append(bm.verts.new((math.cos(a) * radius * 0.78, math.sin(a) * radius * 0.78, -height * 0.14)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((top, mt[i], mt[j]))
        bm.faces.new((mt[i], mb[i], mb[j], mt[j]))
        bm.faces.new((bot, mb[j], mb[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj_from_bm(name, bm, mat, col, loc, rot, smooth=False)


def add_curve_tube(name, points, bevel_depth, mat, col, res=10, taper_fn=None):
    cd = bpy.data.curves.new(name, type='CURVE')
    cd.dimensions = '3D'
    cd.resolution_u = res
    cd.bevel_depth = bevel_depth
    cd.bevel_resolution = 4
    cd.use_fill_caps = True
    sp = cd.splines.new('NURBS')
    sp.points.add(len(points) - 1)
    for idx, p in enumerate(points):
        sp.points[idx].co = (p[0], p[1], p[2], 1.0)
        if taper_fn is not None:
            sp.points[idx].radius = taper_fn(idx / max(len(points) - 1, 1))
    sp.use_endpoint_u = True
    obj = bpy.data.objects.new(name, cd)
    if mat:
        obj.data.materials.append(mat)
    link_to(obj, col)
    return obj


def build_materials():
    return {
        "marble": make_mat("Mat_MarbleCream", "#f5e8cf", roughness=0.34, coat=0.18,
                           color_b_hex="#e0cfb2", noise_scale=2.2, bump_strength=0.05, ao_darken=0.38),
        "marble_blue": make_mat("Mat_MarbleBlue", "#5aa6d9", roughness=0.22, coat=0.45,
                                color_b_hex="#3d82bd", noise_scale=2.5, ao_darken=0.28),
        "stone_dark": make_mat("Mat_StoneTrim", "#9c8f7d", roughness=0.62,
                               color_b_hex="#7a6d5d", noise_scale=3.8, bump_strength=0.12, ao_darken=0.42),
        "gold": make_mat("Mat_GoldTrim", "#f5b833", roughness=0.22, metallic=0.92, coat=0.25, ao_darken=0.20),
        "iron": make_mat("Mat_Iron", "#222938", roughness=0.38, metallic=0.82, ao_darken=0.15),
        "plaza": make_plaza_floor_mat(),
        "teal_roof": make_mat("Mat_TealDome", "#2f98bd", roughness=0.26, metallic=0.28, coat=0.42,
                              color_b_hex="#1c6c94", noise_scale=4.5, ao_darken=0.32),
        "slate_roof": make_mat("Mat_SlateRoof", "#3e5f91", roughness=0.46,
                               color_b_hex="#263f6b", noise_scale=6.0, bump_strength=0.16, ao_darken=0.35),
        "terracotta": make_mat("Mat_Terracotta", "#cf5638", roughness=0.52,
                               color_b_hex="#9c3822", noise_scale=5.5, bump_strength=0.18, ao_darken=0.35),
        "plaster": make_mat("Mat_Plaster", "#f7e6c6", roughness=0.72,
                            color_b_hex="#dfc7a0", noise_scale=3.5, bump_strength=0.08, ao_darken=0.38),
        "wood": make_mat("Mat_WoodWalnut", "#52311d", roughness=0.64,
                         color_b_hex="#361e10", noise_scale=5.0, bump_strength=0.14, ao_darken=0.30),
        "wood_warm": make_mat("Mat_WoodWarm", "#8c542b", roughness=0.56,
                              color_b_hex="#693b1a", noise_scale=4.5, bump_strength=0.10, ao_darken=0.30),
        "awning_red": make_mat("Mat_AwningRed", "#e0483a", roughness=0.66, ao_darken=0.28),
        "awning_blue": make_mat("Mat_AwningBlue", "#2e7fd1", roughness=0.66, ao_darken=0.28),
        "awning_gold": make_mat("Mat_AwningGold", "#f5b025", roughness=0.62, ao_darken=0.28),
        "awning_cream": make_mat("Mat_AwningCream", "#faf0dc", roughness=0.66, ao_darken=0.22),
        "window_glow": make_mat("Mat_WindowGlow", "#ffcf66", roughness=0.12,
                                emission_hex="#ffba42", emission_strength=2.6, ao_darken=0.0),
        "glass_castle": make_mat("Mat_CastleGlass", "#3da4eb", roughness=0.12, metallic=0.15,
                                 emission_hex="#39a5f2", emission_strength=0.85, coat=0.9, ao_darken=0.0),
        "water": make_mat("Mat_FountainWater", "#27bdf5", roughness=0.06,
                          transmission=0.35, alpha=0.92, emission_hex="#28c7ff", emission_strength=0.8, coat=1.0, ao_darken=0.0),
        "water_jet": make_mat("Mat_WaterJet", "#a8f0ff", roughness=0.05, alpha=0.82,
                              emission_hex="#63ddff", emission_strength=2.0, ao_darken=0.0),
        "crystal": make_mat("Mat_StarCrystal", "#3ed4ff", roughness=0.06, coat=1.0,
                            emission_hex="#2cc5ff", emission_strength=3.2, ao_darken=0.0),
        "bark": make_mat("Mat_Bark", "#5c3b2c", roughness=0.82,
                         color_b_hex="#3d2419", noise_scale=7.5, bump_strength=0.24, ao_darken=0.40),
        "sakura_hi": make_mat("Mat_SakuraHi", "#ffd1e3", roughness=0.58, sss=0.25,
                              color_b_hex="#ffabc9", noise_scale=5.0, ao_darken=0.25),
        "sakura_mid": make_mat("Mat_SakuraMid", "#f794bd", roughness=0.62, sss=0.2,
                               color_b_hex="#e66fa3", noise_scale=5.0, ao_darken=0.30),
        "sakura_lo": make_mat("Mat_SakuraLo", "#c9629c", roughness=0.66, sss=0.15,
                              color_b_hex="#a64c85", noise_scale=4.8, ao_darken=0.35),
        "grass": make_mat("Mat_Grass", "#3da34d", roughness=0.72,
                          color_b_hex="#277336", noise_scale=6.0, ao_darken=0.32),
        "flower_pink": make_mat("Mat_FlowerPink", "#f75c88", roughness=0.45, ao_darken=0.2),
        "flower_blue": make_mat("Mat_FlowerBlue", "#4a92ff", roughness=0.45, ao_darken=0.2),
        "flower_gold": make_mat("Mat_FlowerGold", "#ffcc33", roughness=0.45, ao_darken=0.2),
        "lantern_glow": make_mat("Mat_LanternGlow", "#ffd866", roughness=0.1,
                                 emission_hex="#ffbf3b", emission_strength=4.8, ao_darken=0.0),
        "cloud": make_mat("Mat_Cloud", "#fff8ed", roughness=0.95, sss=0.1,
                          color_b_hex="#dbeaff", noise_scale=0.35, emission_hex="#eaf2ff", emission_strength=0.18, ao_darken=0.0),
    }


def build_plaza_and_inlays(mats, col):
    add_cylinder("Plaza_Base", 24.0, 24.0, 0.6, 64, (0, 0, -0.3), mats["plaza"], col)

    for idx, (r_in, r_out, z, mat) in enumerate([
        (2.65, 3.88, 0.016, mats["marble_blue"]),
        (2.58, 2.70, 0.025, mats["gold"]),
        (3.84, 3.98, 0.025, mats["gold"]),
        (5.42, 5.62, 0.022, mats["gold"]),
        (7.70, 8.22, 0.018, mats["marble_blue"]),
        (7.62, 7.75, 0.026, mats["gold"]),
        (8.18, 8.32, 0.026, mats["gold"]),
    ]):
        bm = bmesh.new()
        segs = 64
        vib, vob, vit, vot = [], [], [], []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            vib.append(bm.verts.new((ca * r_in, sa * r_in, 0.0)))
            vob.append(bm.verts.new((ca * r_out, sa * r_out, 0.0)))
            vit.append(bm.verts.new((ca * r_in, sa * r_in, z)))
            vot.append(bm.verts.new((ca * r_out, sa * r_out, z)))
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((vit[i], vot[i], vot[j], vit[j]))
            bm.faces.new((vob[i], vob[j], vot[j], vot[i]))
            bm.faces.new((vib[j], vib[i], vit[i], vit[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        make_obj_from_bm(f"Plaza_Ring_{idx}", bm, mat, col, (-0.5, 2.1, 0), smooth=True)

    # Radial compass rose beams
    for i in range(8):
        a = i * math.pi / 4.0
        add_box(f"Plaza_Spoke_{i}", (4.1, 0.16, 0.028),
                (-0.5 + math.cos(a) * 5.8, 2.1 + math.sin(a) * 5.8, 0.014),
                mats["gold"], col, rot=(0, 0, a), bevel=0.008)

    # Foreground decorative celestial petal star
    for i in range(8):
        a = i * math.pi / 4.0
        add_box(f"Plaza_FrontStar_{i}", (1.55, 0.56, 0.024),
                (-0.5 + math.cos(a) * 1.15, -5.2 + math.sin(a) * 1.15, 0.012),
                mats["marble_blue"] if i % 2 == 0 else mats["gold"], col, rot=(0, 0, a), bevel=0.008)

    # Raised background terraces
    add_box("Terrace_Left", (17.0, 12.0, 0.72), (-9.2, 11.4, 0.36), mats["marble"], col, bevel=0.04)
    add_box("Terrace_Center", (10.5, 10.0, 0.72), (0.0, 12.4, 0.36), mats["marble"], col, bevel=0.04)
    add_box("Terrace_Right", (17.5, 12.0, 0.72), (11.5, 10.2, 0.36), mats["marble"], col, rot=(0, 0, -0.22), bevel=0.04)

    for s in range(4):
        add_box(f"Step_Royal_{s}", (4.9, 0.58, 0.18 * (s + 1)),
                (-5.2, 4.9 + s * 0.48, 0.09 * (s + 1)), mats["marble"], col, rot=(0, 0, 0.16), bevel=0.02)
        add_box(f"Step_Market_{s}", (4.8, 0.58, 0.18 * (s + 1)),
                (6.1, 3.8 + s * 0.48, 0.09 * (s + 1)), mats["marble"], col, rot=(0, 0, -0.22), bevel=0.02)


def build_fountain(mats, col):
    cx, cy = -0.5, 2.1
    basin_prof = [
        (2.42, 0.0), (2.54, 0.14), (2.34, 0.28), (2.28, 0.62), (2.54, 0.74),
        (2.50, 0.86), (2.16, 0.86), (2.06, 0.66), (2.02, 0.22), (0.05, 0.22)
    ]
    add_lathe("Fountain_Basin", basin_prof, 24, (cx, cy, 0.0), mats["marble"], col)
    add_lathe("Fountain_RimGold", [(2.50, 0.76), (2.57, 0.83), (2.48, 0.89), (2.16, 0.89), (2.14, 0.78)],
              24, (cx, cy, 0.0), mats["gold"], col)
    for i in range(8):
        a = 2 * math.pi * i / 8.0 + math.pi / 8.0
        add_box(f"Fountain_Pilaster_{i}", (0.36, 0.26, 0.88),
                (cx + math.cos(a) * 2.40, cy + math.sin(a) * 2.40, 0.44),
                mats["marble"], col, rot=(0, 0, a + math.pi / 2), bevel=0.04)
        add_crystal(f"Fountain_Gem_{i}", 0.11, 0.32,
                    (cx + math.cos(a) * 2.55, cy + math.sin(a) * 2.55, 0.48), mats["crystal"], col)

    add_cylinder("Fountain_WaterLow", 2.12, 2.12, 0.08, 32, (cx, cy, 0.68), mats["water"], col)

    ped_prof = [
        (0.76, 0.22), (0.68, 0.50), (0.46, 0.90), (0.36, 1.32), (0.58, 1.56),
        (1.40, 1.88), (1.48, 2.02), (1.28, 2.08), (1.14, 1.92), (0.40, 1.78),
        (0.30, 2.28), (0.26, 2.66), (0.44, 2.86), (0.94, 3.06), (1.00, 3.16),
        (0.84, 3.22), (0.72, 3.06), (0.28, 3.00), (0.21, 3.45), (0.32, 3.68),
        (0.16, 3.92), (0.04, 4.18),
    ]
    add_lathe("Fountain_Center", ped_prof, 24, (cx, cy, 0.0), mats["marble"], col)
    add_lathe("Fountain_GoldMid", [(1.42, 1.95), (1.50, 2.02), (1.42, 2.10), (1.28, 2.10)], 24, (cx, cy, 0), mats["gold"], col)
    add_lathe("Fountain_GoldTop", [(0.95, 3.10), (1.02, 3.16), (0.94, 3.23), (0.84, 3.23)], 24, (cx, cy, 0), mats["gold"], col)
    add_cylinder("Fountain_WaterMid", 1.24, 1.24, 0.06, 24, (cx, cy, 2.00), mats["water"], col)
    add_cylinder("Fountain_WaterTop", 0.82, 0.82, 0.05, 24, (cx, cy, 3.14), mats["water"], col)
    add_crystal("Fountain_TopCrystal", 0.22, 0.68, (cx, cy, 4.46), mats["crystal"], col)

    # Graceful translucent parabolic water jets
    for i in range(6):
        a = 2 * math.pi * i / 6.0
        ca, sa = math.cos(a), math.sin(a)
        add_curve_tube(f"WaterJet_Hi_{i}", [
            (cx + ca * 0.26, cy + sa * 0.26, 3.85),
            (cx + ca * 0.56, cy + sa * 0.56, 3.68),
            (cx + ca * 0.88, cy + sa * 0.88, 3.12),
            (cx + ca * 1.15, cy + sa * 1.15, 2.50),
            (cx + ca * 1.26, cy + sa * 1.26, 2.00),
        ], 0.036, mats["water_jet"], col, taper_fn=lambda t: 0.7 + 0.55 * math.sin(t * math.pi))
        a2 = a + math.pi / 6.0
        c2, s2 = math.cos(a2), math.sin(a2)
        add_curve_tube(f"WaterJet_Lo_{i}", [
            (cx + c2 * 1.24, cy + s2 * 1.24, 2.00),
            (cx + c2 * 1.50, cy + s2 * 1.50, 1.72),
            (cx + c2 * 1.66, cy + s2 * 1.66, 1.20),
            (cx + c2 * 1.72, cy + s2 * 1.72, 0.70),
        ], 0.042, mats["water_jet"], col, taper_fn=lambda t: 0.6 + 0.65 * t)

    # Delicate crown plume + sparkling bubbles
    for k in range(5):
        a = 2 * math.pi * k / 5.0
        add_curve_tube(f"WaterPlume_{k}", [
            (cx, cy, 4.18), (cx + math.cos(a) * 0.14, cy + math.sin(a) * 0.14, 5.05),
            (cx + math.cos(a) * 0.34, cy + math.sin(a) * 0.34, 4.55),
            (cx + math.cos(a) * 0.52, cy + math.sin(a) * 0.52, 3.16),
        ], 0.030, mats["water_jet"], col, taper_fn=lambda t: 0.6 + 0.4 * (1 - t))


def build_balustrade_line(name_prefix, p0, p1, count, mats, col):
    v0, v1 = Vector(p0), Vector(p1)
    delta = v1 - v0
    ang = math.atan2(delta.y, delta.x)
    mid = (v0 + v1) * 0.5
    add_box(f"{name_prefix}_Base", (delta.length, 0.44, 0.24), (mid.x, mid.y, mid.z + 0.12), mats["marble"], col, rot=(0, 0, ang), bevel=0.025)
    add_box(f"{name_prefix}_Rail", (delta.length + 0.12, 0.48, 0.16), (mid.x, mid.y, mid.z + 1.08), mats["marble"], col, rot=(0, 0, ang), bevel=0.03)
    for i in range(count):
        p = v0.lerp(v1, (i + 0.5) / count)
        add_lathe(f"{name_prefix}_Bal_{i}",
                  [(0.11, 0.22), (0.07, 0.36), (0.12, 0.58), (0.065, 0.86), (0.11, 1.00)],
                  10, (p.x, p.y, p.z), mats["marble"], col)
    for end_i, p in enumerate((v0, v1)):
        add_box(f"{name_prefix}_Post_{end_i}", (0.64, 0.64, 1.34), (p.x, p.y, p.z + 0.67), mats["marble"], col, rot=(0, 0, ang), bevel=0.04)
        add_box(f"{name_prefix}_PostCap_{end_i}", (0.76, 0.76, 0.14), (p.x, p.y, p.z + 1.37), mats["gold"], col, rot=(0, 0, ang), bevel=0.025)


def build_blossom_tree(name, loc, scale, mats, col, seed_offset=0):
    rng = random.Random(300 + seed_offset)
    tx, ty, tz = loc
    # Sculpted curved trunk with flared roots
    add_curve_tube(f"{name}_Trunk", [
        (tx, ty, tz), (tx + 0.14 * scale, ty - 0.08 * scale, tz + 1.2 * scale),
        (tx - 0.10 * scale, ty + 0.08 * scale, tz + 2.4 * scale),
        (tx + 0.04 * scale, ty, tz + 3.2 * scale),
    ], 0.36 * scale, mats["bark"], col, taper_fn=lambda t: 1.45 - 0.82 * t)
    for r_i in range(4):
        ra = r_i * math.pi * 0.5 + 0.4
        add_curve_tube(f"{name}_Root_{r_i}", [
            (tx, ty, tz + 0.55 * scale),
            (tx + math.cos(ra) * 0.45 * scale, ty + math.sin(ra) * 0.45 * scale, tz + 0.18 * scale),
            (tx + math.cos(ra) * 0.78 * scale, ty + math.sin(ra) * 0.78 * scale, tz - 0.02),
        ], 0.16 * scale, mats["bark"], col, taper_fn=lambda t: 1.0 - 0.65 * t)

    branch_dirs = [
        (-1.6, -0.5, 4.2), (1.5, -0.4, 4.3), (-0.5, 1.3, 4.9),
        (0.9, 1.0, 4.7), (0.0, -0.9, 5.1), (-1.1, 0.7, 5.4), (1.0, -0.1, 5.5),
    ]
    for b_i, (dx, dy, dz) in enumerate(branch_dirs):
        tip = (tx + dx * scale, ty + dy * scale, tz + dz * scale)
        add_curve_tube(f"{name}_Branch_{b_i}", [
            (tx + 0.03 * scale, ty, tz + 2.3 * scale),
            (tx + dx * 0.52 * scale, ty + dy * 0.48 * scale, tz + (dz - 0.75) * scale),
            tip,
        ], 0.14 * scale, mats["bark"], col, taper_fn=lambda t: 1.0 - 0.62 * t)

        # Layered anime-style sakura tufts: deeper rose underneath, bright blush on top!
        for p_i in range(10):
            ox = rng.uniform(-0.95, 0.95) * scale
            oy = rng.uniform(-0.85, 0.85) * scale
            oz = rng.uniform(-0.48, 0.78) * scale
            rad = rng.uniform(0.36, 0.68) * scale
            mat_b = mats["sakura_hi"] if oz > 0.25 * scale else (mats["sakura_mid"] if oz > -0.15 * scale else mats["sakura_lo"])
            add_sphere(f"{name}_Blossom_{b_i}_{p_i}", rad,
                       (tip[0] + ox, tip[1] + oy, tip[2] + oz),
                       mat_b, col, scale=(1.18, 1.0, 0.72), segs=12, rings=9, noise_amp=0.14 * scale)


def build_flower_bed(name, center, length, rot_z, mats, col, seed=0):
    rng = random.Random(400 + seed)
    cx, cy, cz = center
    add_box(f"{name}_Curb", (length, 1.38, 0.44), (cx, cy, cz + 0.22), mats["marble"], col, rot=(0, 0, rot_z), bevel=0.05)
    add_box(f"{name}_Soil", (length - 0.26, 1.08, 0.18), (cx, cy, cz + 0.39), mats["grass"], col, rot=(0, 0, rot_z), bevel=0.04)
    ca, sa = math.cos(rot_z), math.sin(rot_z)
    f_mats = [mats["flower_pink"], mats["flower_blue"], mats["flower_gold"], mats["sakura_hi"]]
    for i in range(int(length * 4.5)):
        u = rng.uniform(-length * 0.44, length * 0.44)
        v = rng.uniform(-0.38, 0.38)
        wx, wy = cx + u * ca - v * sa, cy + u * sa + v * ca
        add_sphere(f"{name}_Bush_{i}", rng.uniform(0.20, 0.34), (wx, wy, cz + 0.56),
                   mats["grass"], col, scale=(1.15, 1.0, 0.72), segs=10, rings=7, noise_amp=0.06)
        if i % 2 == 0:
            add_sphere(f"{name}_Fl_{i}", rng.uniform(0.09, 0.16), (wx + rng.uniform(-0.08, 0.08), wy, cz + 0.73),
                       f_mats[i % 4], col, segs=8, rings=6)


def build_royal_arch_and_castle(mats, col):
    ax, ay, az = -5.6, 7.8, 0.72
    rot_arch = 0.16
    ca, sa = math.cos(rot_arch), math.sin(rot_arch)

    def place(lx, ly, lz):
        return (ax + lx * ca - ly * sa, ay + lx * sa + ly * ca, az + lz)

    for side in (-1, 1):
        px, py, pz = place(side * 2.5, 0, 0)
        add_box(f"Arch_Ped_{side}", (1.18, 1.18, 0.98), (px, py, pz + 0.49), mats["marble"], col, rot=(0, 0, rot_arch), bevel=0.05)
        add_box(f"Arch_PedGold_{side}", (1.32, 1.32, 0.16), (px, py, pz + 1.02), mats["gold"], col, rot=(0, 0, rot_arch), bevel=0.025)
        add_lathe(f"Arch_Col_{side}",
                  [(0.45, 1.10), (0.37, 1.35), (0.35, 4.35), (0.50, 4.62), (0.60, 4.86), (0.52, 4.98)],
                  16, (px, py, pz), mats["marble"], col)
        add_cylinder(f"Arch_ColGold_{side}", 0.50, 0.58, 0.20, 16, (px, py, pz + 4.80), mats["gold"], col)
        lx, ly, lz = place(side * 3.35, -1.55, 0)
        add_cylinder(f"RoyalLamp_Pole_{side}", 0.08, 0.06, 3.6, 12, (lx, ly, lz + 1.8), mats["iron"], col)
        add_curve_tube(f"RoyalLamp_Arm_{side}", [
            (lx, ly, lz + 3.45), (lx - side * 0.45, ly, lz + 3.74), (lx - side * 0.55, ly, lz + 3.42)
        ], 0.036, mats["iron"], col)
        add_crystal(f"RoyalLamp_Bulb_{side}", 0.16, 0.36, (lx - side * 0.55, ly, lz + 3.20), mats["lantern_glow"], col)

    add_arch_ribbon("RoyalArch_Main", 5.0, 3.1, 0.72, 0.74, 24, place(0, 0, 4.9), mats["marble"], col, rot=(0, 0, rot_arch), pointed=0.28)
    add_arch_ribbon("RoyalArch_GoldOuter", 5.65, 3.55, 0.18, 0.86, 24, place(0, 0, 4.9), mats["gold"], col, rot=(0, 0, rot_arch), pointed=0.30)
    add_arch_ribbon("RoyalArch_GoldInner", 4.45, 2.75, 0.15, 0.82, 24, place(0, 0, 4.9), mats["gold"], col, rot=(0, 0, rot_arch), pointed=0.26)
    add_crystal("RoyalArch_Keystone", 0.36, 0.94, place(0, -0.36, 8.75), mats["crystal"], col)

    for i in range(5):
        cx, cy = -1.1 + i * 2.55, 11.2 - i * 0.12
        add_cylinder(f"Arcade_Col_{i}", 0.24, 0.21, 3.9, 12, (cx, cy, 0.72 + 1.95), mats["marble"], col)
        if i < 4:
            add_arch_ribbon(f"Arcade_Arch_{i}", 2.55, 1.55, 0.34, 0.38, 16, (cx + 1.275, cy, 0.72 + 3.8), mats["marble"], col, pointed=0.18)

    def build_castle_tower(name, x, y, base_z, radius, height, dome_h, dome_mat):
        add_cylinder(f"{name}_Shaft", radius, radius * 0.94, height, 20, (x, y, base_z + height * 0.5), mats["marble"], col, bevel=0.04)
        # Vertical golden ribs & stone cornices for fairytale detail
        for r_i in range(6):
            ra = 2 * math.pi * r_i / 6.0
            add_box(f"{name}_Rib_{r_i}", (0.14, 0.14, height),
                    (x + math.cos(ra) * radius * 0.98, y + math.sin(ra) * radius * 0.98, base_z + height * 0.5),
                    mats["gold"], col, rot=(0, 0, ra), bevel=0.015)
        for bh in (height * 0.38, height * 0.72, height):
            add_cylinder(f"{name}_Band_{bh:.1f}", radius * 1.12, radius * 1.12, 0.36, 20, (x, y, base_z + bh), mats["gold"], col)
        for w in range(4):
            a = w * math.pi / 2.0 - math.pi / 4.0
            wx, wy = x + math.cos(a) * (radius * 0.95), y + math.sin(a) * (radius * 0.95)
            add_box(f"{name}_Win_{w}", (radius * 0.38, 0.18, height * 0.28),
                    (wx, wy, base_z + height * 0.56), mats["glass_castle"], col, rot=(0, 0, a + math.pi / 2), bevel=0.02)
            add_box(f"{name}_WinTrim_{w}", (radius * 0.48, 0.22, 0.16),
                    (wx, wy, base_z + height * 0.41), mats["gold"], col, rot=(0, 0, a + math.pi / 2), bevel=0.01)
        dome_prof = [
            (radius * 1.10, 0.0), (radius * 1.16, dome_h * 0.16), (radius * 0.94, dome_h * 0.44),
            (radius * 0.60, dome_h * 0.70), (radius * 0.26, dome_h * 0.88), (0.08, dome_h)
        ]
        add_lathe(f"{name}_Dome", dome_prof, 20, (x, y, base_z + height + 0.15), dome_mat, col)
        add_cylinder(f"{name}_Spire", 0.12, 0.02, 2.5, 10, (x, y, base_z + height + dome_h + 1.3), mats["gold"], col)
        add_sphere(f"{name}_Orb", 0.22, (x, y, base_z + height + dome_h + 0.5), mats["gold"], col)

    build_castle_tower("Castle_Keep", -10.8, 22.8, 0.72, 3.3, 12.6, 5.4, mats["teal_roof"])
    build_castle_tower("Castle_SpireL", -15.4, 21.0, 0.72, 1.55, 10.6, 4.6, mats["gold"])
    build_castle_tower("Castle_SpireC", -5.8, 21.6, 0.72, 1.75, 9.8, 4.2, mats["teal_roof"])
    build_castle_tower("Castle_SpireMid", -0.3, 25.0, 0.72, 1.95, 8.8, 3.8, mats["teal_roof"])
    build_castle_tower("Castle_FarR", 10.0, 28.5, 0.72, 1.45, 9.8, 4.2, mats["marble_blue"])

    add_arch_ribbon("Castle_Bridge_1", 6.4, 2.2, 0.55, 1.1, 18, (-8.3, 22.2, 7.9), mats["marble"], col, pointed=0.1)
    add_arch_ribbon("Castle_Bridge_2", 6.0, 2.1, 0.48, 0.9, 18, (-3.0, 23.3, 6.5), mats["marble"], col, pointed=0.1)
    add_box("Castle_KeepWall", (9.6, 5.6, 7.8), (-10.8, 24.2, 4.6), mats["marble"], col, bevel=0.06)
    add_box("Castle_KeepWindow", (2.2, 0.36, 4.2), (-9.8, 21.2, 6.4), mats["glass_castle"], col, bevel=0.03)
    add_arch_ribbon("Castle_KeepGable", 3.6, 2.5, 0.40, 0.52, 16, (-9.8, 21.2, 7.9), mats["gold"], col, pointed=0.35)


def build_market_house(name, loc, rot_z, width, depth, height, roof_mat, awning_a, awning_b, mats, col):
    hx, hy, hz = loc
    ca, sa = math.cos(rot_z), math.sin(rot_z)

    def place(lx, ly, lz):
        return (hx + lx * ca - ly * sa, hy + lx * sa + ly * ca, hz + lz)

    add_box(f"{name}_Body", (width, depth, height), place(0, 0, height * 0.5), mats["plaster"], col, rot=(0, 0, rot_z), bevel=0.04)
    add_box(f"{name}_Base", (width + 0.18, depth + 0.18, 0.88), place(0, 0, 0.44), mats["stone_dark"], col, rot=(0, 0, rot_z), bevel=0.03)

    # Half-timber beams + diagonal braces
    for sx in (-width * 0.49, 0.0, width * 0.49):
        add_box(f"{name}_BeamV_{sx:.1f}", (0.20, depth + 0.12, height), place(sx, 0, height * 0.5), mats["wood"], col, rot=(0, 0, rot_z), bevel=0.015)
    for sz in (height * 0.45, height * 0.96):
        add_box(f"{name}_BeamH_{sz:.1f}", (width + 0.14, depth + 0.14, 0.22), place(0, 0, sz), mats["wood"], col, rot=(0, 0, rot_z), bevel=0.015)
    for side in (-1, 1):
        add_box(f"{name}_Brace_{side}", (width * 0.42, 0.16, 0.16),
                place(side * width * 0.25, -depth * 0.5 - 0.04, height * 0.70),
                mats["wood"], col, rot=(0, side * 0.65, rot_z), bevel=0.01)

    # Steep pitched roof + stone chimney + ridge beam
    bm = bmesh.new()
    hw, hd, rh = width * 0.5 + 0.48, depth * 0.5 + 0.48, height * 0.58
    vs = [bm.verts.new(p) for p in [(-hw, -hd, 0), (hw, -hd, 0), (0, -hd, rh), (-hw, hd, 0), (hw, hd, 0), (0, hd, rh)]]
    bm.faces.new((vs[0], vs[1], vs[2]))
    bm.faces.new((vs[4], vs[3], vs[5]))
    bm.faces.new((vs[0], vs[2], vs[5], vs[3]))
    bm.faces.new((vs[2], vs[1], vs[4], vs[5]))
    bm.faces.new((vs[0], vs[3], vs[4], vs[1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    make_obj_from_bm(f"{name}_Roof", bm, roof_mat, col, place(0, 0, height), rotation=(0, 0, rot_z), smooth=False)

    # Horizontal overlapping shingle ribs along roof slopes for crisp texture
    for side in (-1, 1):
        slope_ang = side * math.atan2(rh, hw)
        add_box(f"{name}_Barge_{side}", (math.hypot(hw, rh) + 0.1, 0.22, 0.22),
                place(side * hw * 0.5, -hd + 0.06, height + rh * 0.5),
                mats["wood"], col, rot=(0, slope_ang, rot_z), bevel=0.015)
        for r_i in range(4):
            frac = (r_i + 0.5) / 4.0
            add_box(f"{name}_RoofRib_{side}_{r_i}", (0.12, depth + 0.98, 0.08),
                    place(side * hw * frac, 0, height + rh * (1 - frac) + 0.05),
                    mats["stone_dark"], col, rot=(0, slope_ang, rot_z), bevel=0.01)
    add_box(f"{name}_Ridge", (0.24, depth + 1.04, 0.22), place(0, 0, height + rh + 0.04), mats["gold"], col, rot=(0, 0, rot_z), bevel=0.02)
    add_box(f"{name}_Chimney", (0.72, 0.72, 1.8), place(width * 0.28, depth * 0.16, height + rh * 0.75), mats["stone_dark"], col, rot=(0, 0, rot_z), bevel=0.03)

    # Detailed mullioned window with arched wooden crown + sill
    ww, wh = width * 0.30, height * 0.24
    wz = height * 0.70
    add_box(f"{name}_Win", (ww, 0.12, wh), place(0, -depth * 0.5 - 0.02, wz), mats["window_glow"], col, rot=(0, 0, rot_z), bevel=0.01)
    add_box(f"{name}_WinMullV", (0.10, 0.18, wh + 0.06), place(0, -depth * 0.5 - 0.06, wz), mats["wood"], col, rot=(0, 0, rot_z), bevel=0.008)
    add_box(f"{name}_WinMullH", (ww + 0.08, 0.18, 0.10), place(0, -depth * 0.5 - 0.06, wz), mats["wood"], col, rot=(0, 0, rot_z), bevel=0.008)
    add_box(f"{name}_WinSill", (ww + 0.34, 0.30, 0.16), place(0, -depth * 0.5 - 0.10, wz - wh * 0.5 - 0.05), mats["wood"], col, rot=(0, 0, rot_z), bevel=0.015)
    add_arch_ribbon(f"{name}_WinArch", ww + 0.16, 0.55, 0.16, 0.22, 14, place(0, -depth * 0.5 - 0.07, wz + wh * 0.44), mats["wood"], col, rot=(0, 0, rot_z), pointed=0.15)

    # Striped market awning + scalloped valance edge
    stripes = 6
    sw = (width * 0.88) / stripes
    for i in range(stripes):
        u = -width * 0.44 + (i + 0.5) * sw
        mat_s = awning_a if i % 2 == 0 else awning_b
        add_box(f"{name}_Awning_{i}", (sw * 0.99, 1.58, 0.10), place(u, -depth * 0.5 - 0.68, height * 0.42),
                mat_s, col, rot=(0.40, 0, rot_z), bevel=0.015)
        add_box(f"{name}_Valance_{i}", (sw * 0.98, 0.08, 0.26), place(u, -depth * 0.5 - 1.38, height * 0.42 - 0.44),
                mat_s, col, rot=(0, 0, rot_z), bevel=0.015)

    # Stall counter + crates/potions + hanging lantern
    add_box(f"{name}_Counter", (width * 0.80, 0.88, 0.96), place(0, -depth * 0.5 - 0.84, 0.48), mats["wood_warm"], col, rot=(0, 0, rot_z), bevel=0.03)
    for g in range(4):
        add_sphere(f"{name}_Goods_{g}", 0.16, place(-1.05 + g * 0.70, -depth * 0.5 - 0.84, 1.10),
                   [mats["flower_pink"], mats["flower_gold"], mats["crystal"], mats["grass"]][g], col, segs=10, rings=8)
    add_cylinder(f"{name}_Barrel", 0.34, 0.30, 0.88, 12, place(-width * 0.46, -depth * 0.5 - 0.85, 0.44), mats["wood_warm"], col, bevel=0.02)
    add_crystal(f"{name}_Lantern", 0.14, 0.34, place(width * 0.40, -depth * 0.5 - 1.28, height * 0.32), mats["lantern_glow"], col)


def build_floating_crystals_and_bunting(mats, col):
    for idx, (x, y, z, s) in enumerate([
        (6.8, 4.6, 2.85, 0.24),
        (11.8, 3.6, 2.75, 0.22),
        (8.8, 8.2, 8.6, 0.32),
        (13.8, 5.2, 8.2, 0.28),
    ]):
        add_crystal(f"FloatCrystal_{idx}", s, s * 2.5, (x, y, z), mats["crystal"], col)
        ring_pts = [(x + math.cos(a) * s * 2.1, y + math.sin(a) * s * 2.1, z + math.sin(a) * 0.12)
                    for a in [2 * math.pi * k / 16 for k in range(17)]]
        add_curve_tube(f"FloatRing_{idx}", ring_pts, 0.025, mats["gold"], col, res=6)

    p0, p1 = Vector((5.8, 8.2, 6.2)), Vector((13.6, 4.4, 6.1))
    rope_pts = []
    for k in range(10):
        t = k / 9.0
        p = p0.lerp(p1, t)
        p.z -= math.sin(t * math.pi) * 0.90
        rope_pts.append((p.x, p.y, p.z))
    add_curve_tube("Bunting_Rope", rope_pts, 0.028, mats["wood"], col)
    pen_mats = [mats["awning_blue"], mats["awning_gold"], mats["awning_red"]]
    rot_b = math.atan2(p1.y - p0.y, p1.x - p0.x)
    for k in range(7):
        t = (k + 0.5) / 7.0
        p = p0.lerp(p1, t)
        p.z -= math.sin(t * math.pi) * 0.90
        add_box(f"Pennant_{k}", (0.62, 0.04, 0.92), (p.x, p.y, p.z - 0.48),
                pen_mats[k % 3], col, rot=(0, 0, rot_b), bevel=0.01)


def build_clouds(mats, col):
    for ci, (cx, cy, cz, sc) in enumerate([
        (6.0, 36.0, 15.2, 1.45),
        (16.2, 33.0, 12.6, 1.25),
        (-18.5, 35.0, 17.5, 1.35),
        (-1.2, 39.0, 18.8, 1.15),
    ]):
        for oi, (ox, oy, oz, r) in enumerate([
            (0, 0, 0, 2.8), (-2.6, 0.4, -0.5, 2.1), (2.7, -0.3, -0.4, 2.2),
            (1.2, 0.2, 1.6, 2.0), (-1.1, 0.0, 1.3, 1.85), (4.6, 0.2, -0.9, 1.5),
        ]):
            add_sphere(f"Cloud_{ci}_{oi}", r * sc, (cx + ox * sc, cy + oy * sc, cz + oz * sc),
                       mats["cloud"], col, scale=(1.28, 0.62, 0.88), segs=14, rings=10, noise_amp=0.16 * sc)


def setup_world_and_lighting(scene, col):
    world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (600, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (340, 0)
    bg.inputs["Strength"].default_value = 0.62
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (60, 0)
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*hex_lin("#bce6ff"), 1.0)
    e_mid = ramp.color_ramp.elements.new(0.24)
    e_mid.color = (*hex_lin("#4ea8f0"), 1.0)
    ramp.color_ramp.elements[-1].position = 0.62
    ramp.color_ramp.elements[-1].color = (*hex_lin("#1965c2"), 1.0)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-180, 0)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    coord.location = (-400, 0)
    nt.links.new(coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Crisp golden afternoon sun from upper-right-front side
    sun_data = bpy.data.lights.new("Sun_GoldenKey", type='SUN')
    sun_data.energy = 3.1
    sun_data.color = hex_lin("#ffe3a8")
    sun_data.angle = math.radians(1.8)
    sun_obj = bpy.data.objects.new("Sun_GoldenKey", sun_data)
    sun_obj.location = (14, -6, 18)
    sun_obj.rotation_euler = Euler((math.radians(52), math.radians(10), math.radians(46)), 'XYZ')
    link_to(sun_obj, col)

    # Gentle cool sky bounce fill
    fill_data = bpy.data.lights.new("Area_SkyFill", type='AREA')
    fill_data.energy = 55.0
    fill_data.color = hex_lin("#85bfff")
    fill_data.size = 18.0
    fill_obj = bpy.data.objects.new("Area_SkyFill", fill_data)
    fill_obj.location = (-12, -11, 13)
    fill_obj.rotation_euler = Euler((math.radians(55), 0, math.radians(-38)), 'XYZ')
    link_to(fill_obj, col)

    f_light = bpy.data.lights.new("Point_FountainGlow", type='POINT')
    f_light.energy = 75.0
    f_light.color = hex_lin("#40d9ff")
    f_light.shadow_soft_size = 1.2
    f_obj = bpy.data.objects.new("Point_FountainGlow", f_light)
    f_obj.location = (-0.5, 2.1, 1.8)
    link_to(f_obj, col)

    for i, loc in enumerate([(8.5, 6.2, 3.0), (12.0, 3.4, 3.0), (-2.8, 6.2, 3.6)]):
        p = bpy.data.lights.new(f"Point_Lantern_{i}", type='POINT')
        p.energy = 42.0
        p.color = hex_lin("#ffbe4f")
        p.shadow_soft_size = 0.6
        po = bpy.data.objects.new(f"Point_Lantern_{i}", p)
        po.location = loc
        link_to(po, col)


def setup_camera_and_render(scene, col):
    cam_data = bpy.data.cameras.new("Camera_Main")
    cam_data.lens = 24.0
    cam_data.clip_end = 250.0
    cam_obj = bpy.data.objects.new("Camera_Main", cam_data)
    cam_obj.location = Vector((0.8, -14.8, 3.95))
    target = Vector((0.5, 6.2, 3.65))
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat('-Z', 'Y').to_euler()
    link_to(cam_obj, col)
    scene.camera = cam_obj

    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = -0.35
    scene.view_settings.gamma = 1.0
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 64

    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            if hasattr(space, "region_3d"):
                space.region_3d.view_perspective = 'CAMERA'
            if hasattr(space, "shading"):
                space.shading.type = 'MATERIAL'


def build():
    scene = clear_scene_preserve_addon()
    mats = build_materials()

    c_plaza = get_or_create_collection("01_Plaza")
    c_fountain = get_or_create_collection("02_Fountain")
    c_royal = get_or_create_collection("03_RoyalCourt")
    c_market = get_or_create_collection("04_MarketStreet")
    c_nature = get_or_create_collection("05_FoliageAndSky")
    c_rig = get_or_create_collection("06_LightsAndCamera")

    build_plaza_and_inlays(mats, c_plaza)
    build_fountain(mats, c_fountain)

    build_balustrade_line("Bal_L", (-11.6, 4.3, 0.72), (-7.6, 4.7, 0.72), 6, mats, c_plaza)
    build_balustrade_line("Bal_C", (-2.6, 5.4, 0.72), (3.8, 4.4, 0.72), 10, mats, c_plaza)
    build_balustrade_line("Bal_R", (8.7, 3.2, 0.72), (13.8, 2.0, 0.72), 7, mats, c_plaza)

    build_royal_arch_and_castle(mats, c_royal)

    build_market_house("Shop_Guild", (7.8, 9.6, 0.72), -0.34, 5.4, 4.6, 4.5,
                       mats["slate_roof"], mats["awning_red"], mats["awning_cream"], mats, c_market)
    build_market_house("Shop_Bakery", (12.4, 7.6, 0.72), -0.68, 4.6, 4.0, 4.0,
                       mats["terracotta"], mats["awning_blue"], mats["awning_cream"], mats, c_market)
    build_market_house("Shop_Corner", (14.6, 3.2, 0.72), -1.16, 5.0, 4.2, 4.9,
                       mats["slate_roof"], mats["awning_gold"], mats["awning_cream"], mats, c_market)

    build_floating_crystals_and_bunting(mats, c_market)

    build_blossom_tree("Tree_LeftFront", (-10.8, 6.2, 0.72), 1.15, mats, c_nature, seed_offset=1)
    build_blossom_tree("Tree_MidBack", (2.6, 9.0, 0.72), 1.18, mats, c_nature, seed_offset=2)
    build_blossom_tree("Tree_FarLeft", (-15.0, 12.0, 0.72), 1.25, mats, c_nature, seed_offset=3)
    build_blossom_tree("Tree_FarBack", (-2.2, 14.0, 0.72), 0.95, mats, c_nature, seed_offset=4)

    build_flower_bed("Bed_Left", (-9.4, 3.6, 0.0), 4.6, 0.12, mats, c_nature, seed=1)
    build_flower_bed("Bed_Center", (0.8, 4.7, 0.0), 6.2, -0.15, mats, c_nature, seed=2)
    build_flower_bed("Bed_Right", (11.1, 1.9, 0.0), 5.0, -0.24, mats, c_nature, seed=3)

    build_clouds(mats, c_nature)
    setup_world_and_lighting(scene, c_rig)
    setup_camera_and_render(scene, c_rig)

    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
    os.makedirs(os.path.dirname(OUT_RENDER), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

    scene.render.filepath = OUT_RENDER
    bpy.ops.render.render(write_still=True)

    return {
        "blend": OUT_BLEND,
        "render": OUT_RENDER,
        "objects": len(bpy.data.objects),
        "collections": [c.name for c in bpy.data.collections],
    }


if __name__ == "__main__":
    result = build()
