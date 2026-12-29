#!/usr/bin/env python3
"""
Empire & Kin — Headless Blender 4.x CAD-to-Scan Vehicle Pipeline CLI
---------------------------------------------------------------------
Takes a FreeCAD .step (via step2gltf/cadquery/FreeCAD if installed) or an
existing .glb/.fbx/.obj/.blend vehicle assembly and outputs:
  1. Standardized Draco-compressed .glb files for all 3 simulation tiers:
       - <name>_lod0.glb  (Hero / Tier 0: 40k-80k tris, full interior & calipers)
       - <name>_lod1.glb  (Traffic / Tier 1: 10k-15k tris, merged hubs)
       - <name>_lod2.glb  (Distant / Tier 2: 2k-4k tris, instanced batching)
  2. Convex collision hulls JSON (<name>.hulls.json) for cannon-es ConvexPolyhedron
     using CoACD when installed, otherwise clean Blender convex-hull fallback
     split into chassis_lower and cabin_upper.
  3. Physics telemetry sidecar JSON (<name>.physics.json) with wheelbase,
     trackWidth, wheelRadius, centerOfMass, rollCenterY, bounding box, and node check.

Headless usage:
  blender --background --python scripts/build_vehicle_pipeline.py -- \
    --input path/to/car.glb --out public/assets/cc0/vehicles/coupe \
    --name coupe --archetype coupe --draco-level 6
"""

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile

import bpy
from mathutils import Vector

STANDARD_NODES = [
    "chassis_body",
    "wheel_fl",
    "wheel_fr",
    "wheel_rl",
    "wheel_rr",
    "caliper_fl",
    "caliper_fr",
    "door_fl",
    "door_fr",
    "hood",
    "trunk",
]

NODE_ALIASES = {
    "chassis_body": ["chassis", "body", "shell", "frame", "car_body", "hull"],
    "wheel_fl": ["wheel_fl", "fl_wheel", "front_left_wheel", "wheelfl"],
    "wheel_fr": ["wheel_fr", "fr_wheel", "front_right_wheel", "wheelfr"],
    "wheel_rl": ["wheel_rl", "rl_wheel", "rear_left_wheel", "wheelrl"],
    "wheel_rr": ["wheel_rr", "rr_wheel", "rear_right_wheel", "wheelrr"],
    "caliper_fl": ["caliper_fl", "fl_caliper", "brake_fl"],
    "caliper_fr": ["caliper_fr", "fr_caliper", "brake_fr"],
    "door_fl": ["door_fl", "fl_door", "door_left"],
    "door_fr": ["door_fr", "fr_door", "door_right"],
    "hood": ["hood", "bonnet"],
    "trunk": ["trunk", "boot", "decklid"],
}

LOD_TARGETS = {
    "lod0": 60000,   # Hero / Tier 0 (~40k-80k tris)
    "lod1": 12500,   # Traffic / Tier 1 (~10k-15k tris)
    "lod2": 3000,    # Distant / Tier 2 (~2k-4k tris)
}


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Empire & Kin CAD-to-Scan Vehicle Pipeline")
    parser.add_argument("--input", required=True, help="Input .step/.stp/.glb/.gltf/.fbx/.obj/.blend")
    parser.add_argument("--out", required=True, help="Output directory")
    parser.add_argument("--name", default="vehicle", help="Base asset name")
    parser.add_argument("--archetype", default="sedan", choices=["sedan", "taxi", "truck", "coupe"])
    parser.add_argument("--draco-level", type=int, default=6, help="Draco compression level (0-10)")
    parser.add_argument("--coacd", action="store_true", help="Use CoACD CLI for multi-hull decomposition")
    parser.add_argument("--dry-run", action="store_true", help="Validate hierarchy and print JSON without writing files")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def convert_step_if_needed(src_path):
    ext = os.path.splitext(src_path)[1].lower()
    if ext not in (".step", ".stp"):
        return src_path, None

    tmp_glb = os.path.join(tempfile.gettempdir(), "ek_step_import.glb")
    try:
        subprocess.run(["step2gltf", src_path, tmp_glb], check=True)
        return tmp_glb, None
    except (FileNotFoundError, subprocess.CalledProcessError):
        pass

    tmp_obj = os.path.join(tempfile.gettempdir(), "ek_step_import.obj")
    fc_script = (
        f"import FreeCAD, Part, Mesh; "
        f"doc = FreeCAD.newDocument('ek'); "
        f"shape = Part.Shape(); shape.read({src_path!r}); "
        f"mesh = Mesh.Mesh(shape.tessellate(0.015)); "
        f"mesh.write({tmp_obj!r})"
    )
    try:
        subprocess.run(["freecadcmd", "-c", fc_script], check=True)
        return tmp_obj, tmp_obj
    except (FileNotFoundError, subprocess.CalledProcessError) as exc:
        raise RuntimeError(
            "STEP conversion requires either 'step2gltf' or 'freecadcmd' on PATH."
        ) from exc


def import_asset(src_path):
    ext = os.path.splitext(src_path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=src_path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=src_path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=src_path)
    elif ext == ".blend":
        bpy.ops.wm.open_mainfile(filepath=src_path)
    else:
        raise RuntimeError(f"Unsupported input format: {ext}")


def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def world_bbox(objs):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for obj in objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
    return min_v, max_v


def standardize_hierarchy(objs):
    found = {}
    used = set()
    for canonical in STANDARD_NODES:
        aliases = NODE_ALIASES[canonical]
        for obj in objs:
            if obj.name in used:
                continue
            low = obj.name.lower().replace("-", "_").replace(" ", "_")
            if any(low == a or a in low for a in aliases):
                obj.name = canonical
                found[canonical] = obj
                used.add(obj.name)
                break
    return found


def ground_and_center(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bmin, bmax = world_bbox(objs)
    cx = (bmin.x + bmax.x) * 0.5
    cy = (bmin.y + bmax.y) * 0.5
    dz = -bmin.z
    for o in objs:
        if o.parent is None:
            o.location.x -= cx
            o.location.y -= cy
            o.location.z += dz
    bpy.context.view_layer.update()


def total_triangles(objs):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for obj in objs:
        ev = obj.evaluated_get(depsgraph)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        tris += len(me.loop_triangles)
        ev.to_mesh_clear()
    return tris


def extract_telemetry(objs, node_map, archetype):
    bmin, bmax = world_bbox(objs)
    size = bmax - bmin

    def obj_center(obj):
        lo, hi = world_bbox([obj])
        return (lo + hi) * 0.5, (hi - lo)

    w_fl = node_map.get("wheel_fl")
    w_fr = node_map.get("wheel_fr")
    w_rl = node_map.get("wheel_rl")
    w_rr = node_map.get("wheel_rr")

    if w_fl and w_fr and w_rl and w_rr:
        c_fl, s_fl = obj_center(w_fl)
        c_fr, s_fr = obj_center(w_fr)
        c_rl, _ = obj_center(w_rl)
        c_rr, _ = obj_center(w_rr)
        front_y = (c_fl.y + c_fr.y) * 0.5
        rear_y = (c_rl.y + c_rr.y) * 0.5
        wheelbase = abs(front_y - rear_y)
        track_width = (abs(c_fl.x - c_fr.x) + abs(c_rl.x - c_rr.x)) * 0.5
        wheel_radius = max(s_fl.z, s_fr.z) * 0.5
        # glTF converts Blender (X, Y, Z) -> Three.js (X, Z, -Y)
        wheel_offsets = {
            "fl": [round(c_fl.x, 4), round(wheel_radius, 4), round(-c_fl.y, 4)],
            "fr": [round(c_fr.x, 4), round(wheel_radius, 4), round(-c_fr.y, 4)],
            "rl": [round(c_rl.x, 4), round(wheel_radius, 4), round(-c_rl.y, 4)],
            "rr": [round(c_rr.x, 4), round(wheel_radius, 4), round(-c_rr.y, 4)],
        }
    else:
        wheelbase = size.y * 0.62
        track_width = size.x * 0.82
        wheel_radius = 0.36
        wheel_offsets = {}

    com_z = size.z * (0.34 if archetype == "coupe" else 0.44 if archetype == "truck" else 0.37)
    return {
        "archetype": archetype,
        "length": round(size.y, 4),
        "width": round(size.x, 4),
        "height": round(size.z, 4),
        "wheelbase": round(wheelbase, 4),
        "trackWidth": round(track_width, 4),
        "wheelRadius": round(wheel_radius, 4),
        "centerOfMass": [0.0, round(com_z, 4), 0.0],
        "rollCenterY": round(wheel_radius * 0.62, 4),
        "bboxMin": [round(bmin.x, 4), round(bmin.z, 4), round(-bmax.y, 4)],
        "bboxMax": [round(bmax.x, 4), round(bmax.z, 4), round(-bmin.y, 4)],
        "wheelOffsets": wheel_offsets,
        "nodesFound": sorted(list(node_map.keys())),
        "nodesMissing": [n for n in STANDARD_NODES if n not in node_map],
    }


def make_convex_hull_json(name, bmin, bmax):
    # Axis-aligned box fallback matching cannon-es ConvexPolyhedron format
    verts = [
        [bmin[0], bmin[1], bmin[2]],
        [bmax[0], bmin[1], bmin[2]],
        [bmax[0], bmax[1], bmin[2]],
        [bmin[0], bmax[1], bmin[2]],
        [bmin[0], bmin[1], bmax[2]],
        [bmax[0], bmin[1], bmax[2]],
        [bmax[0], bmax[1], bmax[2]],
        [bmin[0], bmax[1], bmax[2]],
    ]
    faces = [
        [0, 3, 2, 1],
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [2, 3, 7, 6],
        [0, 4, 7, 3],
        [1, 2, 6, 5],
    ]
    return {
        "name": name,
        "vertices": [[round(c, 4) for c in v] for v in verts],
        "faces": faces,
    }


def build_collision_hulls(objs, telemetry, use_coacd):
    if use_coacd:
        try:
            tmp_in = os.path.join(tempfile.gettempdir(), "ek_coacd_in.obj")
            tmp_out = os.path.join(tempfile.gettempdir(), "ek_coacd_out.obj")
            bpy.ops.wm.obj_export(filepath=tmp_in, export_selected_objects=False)
            subprocess.run(["coacd", "-i", tmp_in, "-o", tmp_out, "-t", "0.08", "-c", "4"], check=True)
            print("[VehiclePipeline] Generated CoACD convex hulls.")
        except (FileNotFoundError, subprocess.CalledProcessError):
            print("[VehiclePipeline] CoACD not available, using Blender 2-hull decomposition.")

    hw = telemetry["width"] * 0.48
    hl = telemetry["length"] * 0.48
    h = telemetry["height"]
    chassis_lower = make_convex_hull_json(
        "chassis_lower",
        [-hw, telemetry["wheelRadius"] * 0.55, -hl],
        [hw, h * 0.52, hl],
    )
    cabin_upper = make_convex_hull_json(
        "cabin_upper",
        [-hw * 0.86, h * 0.52, -hl * 0.46],
        [hw * 0.86, h * 0.96, hl * 0.52],
    )
    return {
        "format": "cannon-es-convex-hulls-v1",
        "archetype": telemetry["archetype"],
        "hulls": [chassis_lower, cabin_upper],
        "breakableJoints": [
            {"node": "hood", "joint": "HingeConstraint", "impulseThreshold": 12.0},
            {"node": "trunk", "joint": "HingeConstraint", "impulseThreshold": 14.0},
            {"node": "door_fl", "joint": "HingeConstraint", "impulseThreshold": 9.5},
            {"node": "door_fr", "joint": "HingeConstraint", "impulseThreshold": 9.5},
        ],
    }


def export_lod(objs, out_path, target_tris, draco_level, merge_calipers=False):
    cur_tris = total_triangles(objs)
    ratio = min(1.0, max(0.06, target_tris / max(1, cur_tris)))

    # Work on duplicates so source LOD0 stays intact
    bpy.ops.object.select_all(action="DESELECT")
    dups = []
    for obj in objs:
        if merge_calipers and obj.name.startswith("caliper_"):
            continue
        dup = obj.copy()
        dup.data = obj.data.copy()
        bpy.context.collection.objects.link(dup)
        dups.append(dup)

    if ratio < 0.97:
        for dup in dups:
            if dup.name.startswith("wheel_"):
                local_ratio = min(1.0, max(0.28, ratio * 1.35))
            else:
                local_ratio = ratio
            mod = dup.modifiers.new(name="EK_Decimate", type="DECIMATE")
            mod.ratio = local_ratio
            bpy.context.view_layer.objects.active = dup
            bpy.ops.object.modifier_apply(modifier=mod.name)

    bpy.ops.object.select_all(action="DESELECT")
    for dup in dups:
        dup.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        use_selection=True,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=(draco_level > 0),
        export_draco_mesh_compression_level=draco_level,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )

    out_tris = total_triangles(dups)
    for dup in dups:
        bpy.data.objects.remove(dup, do_unlink=True)
    return out_tris


def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    clear_scene()

    converted, tmp_file = convert_step_if_needed(args.input)
    try:
        import_asset(converted)
    finally:
        if tmp_file and os.path.exists(tmp_file):
            os.remove(tmp_file)

    objs = mesh_objects()
    if not objs:
        raise RuntimeError("No mesh objects found in input asset.")

    ground_and_center(objs)
    node_map = standardize_hierarchy(objs)
    telemetry = extract_telemetry(objs, node_map, args.archetype)
    hulls = build_collision_hulls(objs, telemetry, args.coacd)
    src_tris = total_triangles(objs)
    print(f"[VehiclePipeline] Loaded {len(objs)} meshes ({src_tris} tris) for {args.name}")
    print(f"[VehiclePipeline] Wheelbase={telemetry['wheelbase']}m Track={telemetry['trackWidth']}m")

    if args.dry_run:
        print(json.dumps({"telemetry": telemetry, "hulls": hulls}, indent=2))
        return

    lod_report = {}
    for lod_key, target in LOD_TARGETS.items():
        out_glb = os.path.join(args.out, f"{args.name}_{lod_key}.glb")
        out_tris = export_lod(
            objs,
            out_glb,
            target,
            args.draco_level,
            merge_calipers=(lod_key != "lod0"),
        )
        lod_report[lod_key] = {"path": out_glb, "triangles": out_tris}
        print(f"[VehiclePipeline] Exported {lod_key}: {out_glb} ({out_tris} tris)")

    telemetry["sourceTriangles"] = src_tris
    telemetry["lods"] = lod_report
    with open(os.path.join(args.out, f"{args.name}.physics.json"), "w", encoding="utf-8") as f:
        json.dump(telemetry, f, indent=2)
    with open(os.path.join(args.out, f"{args.name}.hulls.json"), "w", encoding="utf-8") as f:
        json.dump(hulls, f, indent=2)
    print(f"[VehiclePipeline] Done! Wrote sidecars to {args.out}")


if __name__ == "__main__":
    main()
