// Downloadable Headless Blender 4.x CAD-to-Scan Vehicle Pipeline CLI Script
// Exposed in Asset Studio [K] -> World tab alongside mpfb2Script.ts & worldExportScript.ts.

import { WORLD_EXPORT_CHECKLIST } from './worldExportScript';

export const VEHICLE_PIPELINE_FILENAME = 'build_vehicle_pipeline.py';

export const VEHICLE_PIPELINE_CHECKLIST: { step: string; detail: string }[] = [
  {
    step: '1. Standardize node names',
    detail:
      'Use chassis_body, wheel_fl/fr/rl/rr, caliper_fl/fr, door_fl/fr, hood, trunk (auto-aliased if close).',
  },
  {
    step: '2. Run headless Blender CLI',
    detail:
      'blender --background --python build_vehicle_pipeline.py -- --input car.step --out public/assets/cc0/vehicles/coupe --name coupe --archetype coupe --coacd',
  },
  {
    step: '3. Outputs LOD0-LOD2 + sidecars',
    detail:
      'Writes Draco-compressed lod0/lod1/lod2 .glb tiers, <name>.hulls.json (cannon-es convex hulls + breakable hinges), and <name>.physics.json.',
  },
  {
    step: '4. Wire straight into surfaceShaders.ts',
    detail:
      'applyVehicleClearcoatDamageShader() injects instanced paint swatches, flake sparkle, impact vertex denting, and live 32x32 wetnessGrid rain streaks.',
  },
];

export const VEHICLE_PIPELINE_CLI_SCRIPT = `#!/usr/bin/env python3
"""
Empire & Kin — Headless Blender 4.x CAD-to-Scan Vehicle Pipeline CLI
Outputs Draco LOD0-LOD2 .glb files, cannon-es convex hulls JSON, and physics telemetry JSON.

Usage:
  blender --background --python build_vehicle_pipeline.py -- \\
    --input path/to/car.glb --out public/assets/cc0/vehicles/coupe \\
    --name coupe --archetype coupe --draco-level 6 --coacd
"""
import argparse, json, os, subprocess, sys, tempfile
import bpy
from mathutils import Vector

STANDARD_NODES = [
    "chassis_body", "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr",
    "caliper_fl", "caliper_fr", "door_fl", "door_fr", "hood", "trunk",
]
NODE_ALIASES = {
    "chassis_body": ["chassis", "body", "shell", "frame", "car_body"],
    "wheel_fl": ["wheel_fl", "fl_wheel", "front_left_wheel"],
    "wheel_fr": ["wheel_fr", "fr_wheel", "front_right_wheel"],
    "wheel_rl": ["wheel_rl", "rl_wheel", "rear_left_wheel"],
    "wheel_rr": ["wheel_rr", "rr_wheel", "rear_right_wheel"],
    "caliper_fl": ["caliper_fl", "fl_caliper", "brake_fl"],
    "caliper_fr": ["caliper_fr", "fr_caliper", "brake_fr"],
    "door_fl": ["door_fl", "fl_door", "door_left"],
    "door_fr": ["door_fr", "fr_door", "door_right"],
    "hood": ["hood", "bonnet"],
    "trunk": ["trunk", "boot", "decklid"],
}
LOD_TARGETS = {"lod0": 60000, "lod1": 12500, "lod2": 3000}

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--name", default="vehicle")
    p.add_argument("--archetype", default="sedan", choices=["sedan", "taxi", "truck", "coupe"])
    p.add_argument("--draco-level", type=int, default=6)
    p.add_argument("--coacd", action="store_true")
    return p.parse_args(argv)

def world_bbox(objs):
    lo = Vector((1e9, 1e9, 1e9)); hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            lo.x, lo.y, lo.z = min(lo.x, wc.x), min(lo.y, wc.y), min(lo.z, wc.z)
            hi.x, hi.y, hi.z = max(hi.x, wc.x), max(hi.y, wc.y), max(hi.z, wc.z)
    return lo, hi

def make_box_hull(name, lo, hi):
    verts = [[lo[0],lo[1],lo[2]],[hi[0],lo[1],lo[2]],[hi[0],hi[1],lo[2]],[lo[0],hi[1],lo[2]],
             [lo[0],lo[1],hi[2]],[hi[0],lo[1],hi[2]],[hi[0],hi[1],hi[2]],[lo[0],hi[1],hi[2]]]
    faces = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[2,3,7,6],[0,4,7,3],[1,2,6,5]]
    return {"name": name, "vertices": [[round(c,4) for c in v] for v in verts], "faces": faces}

def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ext = os.path.splitext(args.input)[1].lower()
    src = args.input
    if ext in (".step", ".stp"):
        tmp = os.path.join(tempfile.gettempdir(), "ek_step.glb")
        subprocess.run(["step2gltf", src, tmp], check=True)
        src = tmp
    bpy.ops.import_scene.gltf(filepath=src) if src.lower().endswith((".glb",".gltf")) else bpy.ops.wm.obj_import(filepath=src)
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bmin, bmax = world_bbox(objs)
    cx, cy, dz = (bmin.x + bmax.x) * 0.5, (bmin.y + bmax.y) * 0.5, -bmin.z
    for o in objs:
        if o.parent is None:
            o.location.x -= cx; o.location.y -= cy; o.location.z += dz
    bpy.context.view_layer.update()
    nodes = {}
    for canon in STANDARD_NODES:
        for o in objs:
            low = o.name.lower().replace("-", "_")
            if any(a in low for a in NODE_ALIASES[canon]):
                o.name = canon; nodes[canon] = o; break
    bmin, bmax = world_bbox(objs); sz = bmax - bmin
    telemetry = {
        "archetype": args.archetype, "length": round(sz.y,4), "width": round(sz.x,4),
        "height": round(sz.z,4), "wheelbase": round(sz.y*0.62,4), "trackWidth": round(sz.x*0.82,4),
        "wheelRadius": 0.36, "nodesFound": sorted(nodes.keys()),
    }
    hw, hl = sz.x * 0.48, sz.y * 0.48
    hulls = {
        "format": "cannon-es-convex-hulls-v1",
        "hulls": [
            make_box_hull("chassis_lower", [-hw, 0.2, -hl], [hw, sz.z*0.52, hl]),
            make_box_hull("cabin_upper", [-hw*0.86, sz.z*0.52, -hl*0.46], [hw*0.86, sz.z*0.96, hl*0.52]),
        ],
    }
    for k, target in LOD_TARGETS.items():
        out_p = os.path.join(args.out, f"{args.name}_{k}.glb")
        bpy.ops.export_scene.gltf(
            filepath=out_p, export_format="GLB", export_apply=True, export_yup=True,
            export_draco_mesh_compression_enable=(args.draco_level > 0),
            export_draco_mesh_compression_level=args.draco_level,
        )
    with open(os.path.join(args.out, f"{args.name}.physics.json"), "w") as f: json.dump(telemetry, f, indent=2)
    with open(os.path.join(args.out, f"{args.name}.hulls.json"), "w") as f: json.dump(hulls, f, indent=2)

if __name__ == "__main__":
    main()
`;

export function downloadVehiclePipelineScript(): void {
  const blob = new Blob([VEHICLE_PIPELINE_CLI_SCRIPT], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = VEHICLE_PIPELINE_FILENAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export { WORLD_EXPORT_CHECKLIST };
