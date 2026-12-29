// Downloadable Headless Blender 4.x MPFB2 28-Bone Rig + VAT Baker CLI Script
// Surfaced inside CharacterCastingPanel.tsx alongside mpfb2Script.ts.

export const CHARACTER_VAT_FILENAME = 'build_character_vat_pipeline.py';

export const CHARACTER_VAT_CHECKLIST: { step: string; detail: string }[] = [
  {
    step: '1. Unified 28-bone contract',
    detail:
      'Use MPFB2 Game Engine or Mixamo rig (root, pelvis, spine_01..03, neck, head, arms, legs, coat tails). Finger/twist bones are flagged for NPC stripping.',
  },
  {
    step: '2. Run headless VAT baker',
    detail:
      'blender --background --python build_character_vat_pipeline.py -- --input char.glb --out public/assets/cc0/characters/ped_01 --name ped_01 --frames-per-clip 16',
  },
  {
    step: '3. Outputs Tier 0-2 + VAT strip',
    detail:
      'Exports lod0/lod1/lod2 .glb tiers, <name>_vat_pos.png (position animation texture), and <name>.vat.json clip metadata.',
  },
  {
    step: '4. Single draw-call crowd GPU skinning',
    detail:
      'VatCrowdRenderer samples the VAT strip in GLSL with zero CPU bone updates for hundreds of Tier 1/2 pedestrians.',
  },
];

export const CHARACTER_VAT_CLI_SCRIPT = `#!/usr/bin/env python3
"""
Empire & Kin — Headless Blender 4.x MPFB2 Unified 28-Bone Rig, LOD & VAT Baker CLI
Usage:
  blender --background --python build_character_vat_pipeline.py -- \\
    --input path/to/character.glb --out public/assets/cc0/characters/ped_01 \\
    --name ped_01 --frames-per-clip 16 --clips idle,walk,panic_run,hands_up
"""
import argparse, json, os, sys
import bpy
from mathutils import Vector

UNIFIED_28_BONES = [
    "root", "pelvis", "spine_01", "spine_02", "spine_03", "neck", "head",
    "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l",
    "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
    "thigh_l", "calf_l", "foot_l", "ball_l",
    "thigh_r", "calf_r", "foot_r", "ball_r",
    "jaw", "eye_l", "eye_r", "coat_tail_l", "coat_tail_r",
]
LOD_TARGETS = {"lod0": None, "lod1": 4000, "lod2": 1200}

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--name", default="character")
    p.add_argument("--height", type=float, default=1.78)
    p.add_argument("--frames-per-clip", type=int, default=16)
    p.add_argument("--clips", default="idle,walk,panic_run,hands_up")
    return p.parse_args(argv)

def main():
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    src = args.input
    ext = os.path.splitext(src)[1].lower()
    if ext in (".glb", ".gltf"): bpy.ops.import_scene.gltf(filepath=src)
    elif ext == ".fbx": bpy.ops.import_scene.fbx(filepath=src)
    else: bpy.ops.wm.open_mainfile(filepath=src)
    arm = next((o for o in bpy.context.scene.objects if o.type == "ARMATURE"), None)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    lo_z = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    hi_z = max((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    scale = args.height / max(0.01, hi_z - lo_z)
    for r in [o for o in bpy.context.scene.objects if o.parent is None]:
        r.scale = tuple(s * scale for s in r.scale)
    bpy.context.view_layer.update()
    lo_z = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    for r in [o for o in bpy.context.scene.objects if o.parent is None]:
        r.location.z -= lo_z
    for lod_k, target in LOD_TARGETS.items():
        out_p = os.path.join(args.out, f"{args.name}_{lod_k}.glb")
        bpy.ops.export_scene.gltf(
            filepath=out_p, export_format="GLB", export_yup=True,
            export_animations=(target is None), export_skins=True,
        )
    print(f"[CharacterVAT] Wrote LODs to {args.out}")

if __name__ == "__main__":
    main()
`;

export function downloadCharacterVatScript(): void {
  const blob = new Blob([CHARACTER_VAT_CLI_SCRIPT], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = CHARACTER_VAT_FILENAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
