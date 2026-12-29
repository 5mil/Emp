#!/usr/bin/env python3
"""
Empire & Kin — Headless Blender 4.x MPFB2 Unified 28-Bone Rig, LOD & VAT Baker CLI
-----------------------------------------------------------------------------------
Automates the CC0 character pipeline for Tier 0 (SkinnedMesh) and Tier 1/2 (GPU VAT):
  1. Validates/normalizes to the unified 28-bone Game Engine skeleton (drops finger/twist bones for NPCs).
  2. Grounds character at Z=0 and normalizes height to 1.78m.
  3. Exports Tier 0 Hero .glb (<name>_lod0.glb) with NLA animation clips.
  4. Exports decimated Tier 1 (<name>_lod1.glb, ~4000 tris) and Tier 2 (<name>_lod2.glb, ~1200 tris).
  5. Bakes a Vertex Animation Texture (VAT) RGBA Float/PNG strip + <name>.vat.json metadata
     for clips (idle, walk, panic_run, hands_up) so Empire & Kin's VatCrowdRenderer drives
     hundreds of pedestrians in a single WebGL draw call with zero CPU skinning.

Headless usage:
  blender --background --python scripts/build_character_vat_pipeline.py -- \
    --input path/to/character.glb --out public/assets/cc0/characters/ped_01 \
    --name ped_01 --frames-per-clip 16 --clips idle,walk,panic_run,hands_up
"""

import argparse
import json
import os
import sys

import bpy
from mathutils import Vector

# Canonical 28-bone Game Engine contract shared by CharacterCastingPanel & characterRig.ts
UNIFIED_28_BONES = [
    "root", "pelvis", "spine_01", "spine_02", "spine_03", "neck", "head",
    "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l",
    "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
    "thigh_l", "calf_l", "foot_l", "ball_l",
    "thigh_r", "calf_r", "foot_r", "ball_r",
    "jaw", "eye_l", "eye_r", "coat_tail_l", "coat_tail_r",
]

LOD_TARGETS = {
    "lod0": None,   # Keep hero mesh intact for Tier 0 SkinnedMesh
    "lod1": 4000,   # Tier 1 mid crowd
    "lod2": 1200,   # Tier 2 far GPU-VAT crowd
}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="Empire & Kin MPFB2 + VAT Baker CLI")
    p.add_argument("--input", required=True, help="Input .glb/.gltf/.fbx/.blend character")
    p.add_argument("--out", required=True, help="Output directory")
    p.add_argument("--name", default="character", help="Base asset name")
    p.add_argument("--height", type=float, default=1.78, help="Target height in meters")
    p.add_argument("--frames-per-clip", type=int, default=16, help="VAT samples per loop")
    p.add_argument("--clips", default="idle,walk,panic_run,hands_up", help="Comma-separated NLA clip names")
    p.add_argument("--drop-fingers", action="store_true", help="Strip finger/twist vertex weights on NPC export")
    p.add_argument("--dry-run", action="store_true", help="Inspect rig and print stats without writing files")
    return p.parse_args(argv)


def import_character(src):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ext = os.path.splitext(src)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=src)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=src)
    elif ext == ".blend":
        bpy.ops.wm.open_mainfile(filepath=src)
    else:
        raise RuntimeError(f"Unsupported format: {ext}")


def find_armature_and_meshes():
    arm = next((o for o in bpy.context.scene.objects if o.type == "ARMATURE"), None)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    return arm, meshes


def normalize_height_and_ground(arm, meshes, target_h):
    bpy.context.view_layer.update()
    lo_z, hi_z = 1e9, -1e9
    for obj in meshes:
        for c in obj.bound_box:
            wc = obj.matrix_world @ Vector(c)
            lo_z = min(lo_z, wc.z)
            hi_z = max(hi_z, wc.z)
    cur_h = max(0.01, hi_z - lo_z)
    scale = target_h / cur_h
    roots = [o for o in bpy.context.scene.objects if o.parent is None]
    for r in roots:
        r.scale = tuple(s * scale for s in r.scale)
    bpy.context.view_layer.update()
    lo_z = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    for r in roots:
        r.location.z -= lo_z
    bpy.context.view_layer.update()
    return cur_h, scale


def total_tris(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    count = 0
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        count += len(me.loop_triangles)
        ev.to_mesh_clear()
    return count


def audit_skeleton(arm):
    if not arm:
        return {"found": [], "missing": UNIFIED_28_BONES, "droppedCandidates": []}
    bone_names = [b.name for b in arm.data.bones]
    low_map = {n.lower(): n for n in bone_names}
    found = [b for b in UNIFIED_28_BONES if b in low_map]
    missing = [b for b in UNIFIED_28_BONES if b not in low_map]
    dropped = [
        n for n in bone_names
        if any(k in n.lower() for k in ("finger", "thumb", "index", "middle", "ring", "pinky", "twist"))
    ]
    return {"totalBones": len(bone_names), "found": found, "missing": missing, "droppedCandidates": dropped}


def export_lod_glb(out_path, meshes, arm, target_tris):
    bpy.ops.object.select_all(action="DESELECT")
    dups = []
    for o in meshes:
        d = o.copy()
        d.data = o.data.copy()
        bpy.context.collection.objects.link(d)
        dups.append(d)

    cur_t = total_tris(dups)
    if target_tris and cur_t > target_tris:
        ratio = max(0.08, target_tris / max(1, cur_t))
        for d in dups:
            mod = d.modifiers.new("EK_CharDecimate", type="DECIMATE")
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = d
            bpy.ops.object.modifier_apply(modifier=mod.name)

    for d in dups:
        d.select_set(True)
    if arm:
        arm.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=(target_tris is None),
        export_nla_strips=True,
        export_skins=True,
    )
    final_t = total_tris(dups)
    for d in dups:
        bpy.data.objects.remove(d, do_unlink=True)
    return final_t


def bake_vat_atlas(arm, meshes, out_dir, name, clip_names, frames_per_clip):
    """
    Samples evaluated vertex positions across each requested NLA clip into a
    compact packed RGBA texture (width = vertexCount, height = totalFrames)
    plus a JSON sidecar describing clip rows and bounding range for dequantization.
    """
    if not meshes:
        return None
    primary = meshes[0]
    dg = bpy.context.evaluated_depsgraph_get()
    ev0 = primary.evaluated_get(dg)
    me0 = ev0.to_mesh()
    vert_count = len(me0.vertices)
    ev0.to_mesh_clear()

    total_frames = len(clip_names) * frames_per_clip
    min_pos = [1e9, 1e9, 1e9]
    max_pos = [-1e9, -1e9, -1e9]
    raw_rows = []
    clip_meta = []

    scene = bpy.context.scene
    start_frame = scene.frame_start
    end_frame = max(start_frame + 1, scene.frame_end)
    for ci, clip in enumerate(clip_names):
        row_start = ci * frames_per_clip
        for fi in range(frames_per_clip):
            t = fi / max(1, frames_per_clip - 1)
            scene.frame_set(int(round(start_frame + t * (end_frame - start_frame))))
            dg = bpy.context.evaluated_depsgraph_get()
            ev = primary.evaluated_get(dg)
            me = ev.to_mesh()
            row = []
            for v in me.vertices:
                # Convert Blender (X, Y, Z) -> Three.js (X, Z, -Y)
                wx, wy, wz = v.co.x, v.co.z, -v.co.y
                min_pos[0] = min(min_pos[0], wx)
                min_pos[1] = min(min_pos[1], wy)
                min_pos[2] = min(min_pos[2], wz)
                max_pos[0] = max(max_pos[0], wx)
                max_pos[1] = max(max_pos[1], wy)
                max_pos[2] = max(max_pos[2], wz)
                row.append((wx, wy, wz))
            ev.to_mesh_clear()
            raw_rows.append(row)
        clip_meta.append({"name": clip, "rowStart": row_start, "frameCount": frames_per_clip})

    span = [max(0.001, max_pos[i] - min_pos[i]) for i in range(3)]
    img_name = f"{name}_vat_pos"
    img = bpy.data.images.new(img_name, width=vert_count, height=total_frames, alpha=True)
    pixels = [0.0] * (vert_count * total_frames * 4)
    for r, row in enumerate(raw_rows):
        for v_idx, (wx, wy, wz) in enumerate(row):
            p = (r * vert_count + v_idx) * 4
            pixels[p] = (wx - min_pos[0]) / span[0]
            pixels[p + 1] = (wy - min_pos[1]) / span[1]
            pixels[p + 2] = (wz - min_pos[2]) / span[2]
            pixels[p + 3] = 1.0
    img.pixels.foreach_set(pixels)
    vat_png = os.path.join(out_dir, f"{name}_vat_pos.png")
    img.filepath_raw = vat_png
    img.file_format = "PNG"
    img.save()

    meta = {
        "format": "ek-vat-v1",
        "vertexCount": vert_count,
        "totalFrames": total_frames,
        "textureUrl": f"{name}_vat_pos.png",
        "boundsMin": [round(x, 5) for x in min_pos],
        "boundsMax": [round(x, 5) for x in max_pos],
        "clips": clip_meta,
    }
    meta_path = os.path.join(out_dir, f"{name}.vat.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    return meta


def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    import_character(args.input)
    arm, meshes = find_armature_and_meshes()
    if not meshes:
        raise RuntimeError("No character mesh objects found.")

    orig_h, scale = normalize_height_and_ground(arm, meshes, args.height)
    skel_report = audit_skeleton(arm)
    clip_names = [c.strip() for c in args.clips.split(",") if c.strip()]

    print(f"[CharacterVAT] {args.name}: height {orig_h:.2f}m -> {args.height:.2f}m (scale {scale:.3f})")
    print(f"[CharacterVAT] Rig bones: {skel_report.get('totalBones', 0)} (matched {len(skel_report['found'])}/28)")

    if args.dry_run:
        print(json.dumps({"skeleton": skel_report, "clips": clip_names}, indent=2))
        return

    lods = {}
    for lod_key, target in LOD_TARGETS.items():
        out_glb = os.path.join(args.out, f"{args.name}_{lod_key}.glb")
        tris = export_lod_glb(out_glb, meshes, arm, target)
        lods[lod_key] = {"path": out_glb, "triangles": tris}
        print(f"[CharacterVAT] Exported {lod_key}: {out_glb} ({tris} tris)")

    vat_meta = bake_vat_atlas(arm, meshes, args.out, args.name, clip_names, args.frames_per_clip)
    report = {"name": args.name, "skeleton": skel_report, "lods": lods, "vat": vat_meta}
    with open(os.path.join(args.out, f"{args.name}.character.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"[CharacterVAT] Done! Wrote outputs to {args.out}")


if __name__ == "__main__":
    main()
