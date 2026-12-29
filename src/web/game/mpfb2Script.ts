// Downloadable Blender 4.x + MPFB2 GLB Export Script & Setup Recipe
// Prepares MPFB2 characters rigged with either the Game Engine or Mixamo skeleton
// for direct drag-and-drop import into Empire & Kin.

export const MPFB2_EXPORT_FILENAME = 'mpfb2_export_empire_and_kin.py';

export const MPFB2_CHECKLIST: { step: string; detail: string }[] = [
  {
    step: '1. Create character in MPFB2',
    detail:
      'In Blender 4.x with MPFB2 enabled, build your humanoid (New Human) and apply skin, eyes, hair, and 1930s clothing (overcoat, suit, uniform, or street dress).',
  },
  {
    step: '2. Attach Game Engine or Mixamo rig',
    detail:
      'Under Rigging → Standard Rig, select either "Game Engine" (hand_r / head bones) or "Mixamo" (mixamorig:RightHand / Head). Both auto-bind in-game.',
  },
  {
    step: '3. Add CC0 animations to NLA tracks',
    detail:
      'Import CC0 FBX/GLB motions (Idle, Walk, Run, Aim, Crouch, Hit, Down) retargeted to your armature. Push each Action onto its own named NLA track.',
  },
  {
    step: '4. Run the export script',
    detail:
      'Open Blender Scripting tab, load mpfb2_export_empire_and_kin.py, select your Armature + character meshes, and click Run Script. Drop the exported .glb into a role slot below.',
  },
];

export const MPFB2_BLENDER_EXPORT_SCRIPT = `"""
Empire & Kin — MPFB2 (MakeHuman Plugin for Blender 4.x) GLB Export Script
--------------------------------------------------------------------------
Prepares an MPFB2 humanoid using either a Game Engine or Mixamo rig and
exports a clean, self-contained .glb with embedded textures and animations.

Usage in Blender 4.x:
  1. Select the character Armature and all visible body/clothing/hair meshes.
  2. Open Scripting workspace -> Open this file -> Run Script.
  3. Find the exported .glb next to your .blend file (or Desktop if unsaved).
"""

import os
import bpy


# ---------- Configuration ----------
OUTPUT_NAME = "mpfb2_character.glb"
TARGET_HEIGHT_METERS = 1.78
STRIP_MPFB2_HELPERS = True
EXPORT_ANIMATIONS = True
USE_NLA_TRACKS = True
# -----------------------------------


def detect_rig_type(armature_obj):
    names = {b.name.lower() for b in armature_obj.data.bones}
    if any("mixamorig" in n for n in names):
        return "mixamo"
    if "hand_r" in names or "pelvis" in names:
        return "game_engine"
    return "custom"


def is_helper_mesh(obj):
    if obj.type != "MESH":
        return False
    low = obj.name.lower()
    if any(tag in low for tag in ("helper", "proxy", "jointcube", "rig_widget", "cs_")):
        return True
    if obj.get("mpfb2_is_helper", False):
        return True
    return False


def world_height(objs):
    mins = []
    maxs = []
    for obj in objs:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            wc = obj.matrix_world @ bpy.mathutils.Vector(corner) if hasattr(bpy, "mathutils") else obj.matrix_world @ __import__("mathutils").Vector(corner)
            mins.append(wc.z)
            maxs.append(wc.z)
    if not mins:
        return TARGET_HEIGHT_METERS
    return max(0.01, max(maxs) - min(mins))


def main():
    selected = list(bpy.context.selected_objects)
    if not selected:
        raise RuntimeError("Select your character Armature and visible meshes before running this script.")

    armatures = [o for o in selected if o.type == "ARMATURE"]
    meshes = [o for o in selected if o.type == "MESH"]
    if not armatures:
        raise RuntimeError("No Armature found in selection. Select the MPFB2 Game Engine or Mixamo armature.")
    armature = armatures[0]
    rig_type = detect_rig_type(armature)

    # Optionally deselect/strip MPFB2 helper geometry
    export_meshes = []
    for m in meshes:
        if STRIP_MPFB2_HELPERS and is_helper_mesh(m):
            m.select_set(False)
            print(f"[MPFB2 Export] Skipped helper mesh: {m.name}")
            continue
        if not m.visible_get():
            m.select_set(False)
            continue
        export_meshes.append(m)

    # Remove unused vertex groups on exported meshes (keeps glTF bone weights lean)
    rig_bone_names = {b.name for b in armature.data.bones}
    for m in export_meshes:
        stale = [vg for vg in m.vertex_groups if vg.name not in rig_bone_names and not vg.name.startswith("mask")]
        for vg in stale:
            m.vertex_groups.remove(vg)

    # Normalize scale so character stands at real-world height (Z-up in Blender -> Y-up in glTF)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.mode_set(mode="OBJECT")
    cur_h = world_height(export_meshes)
    if abs(cur_h - TARGET_HEIGHT_METERS) > 0.08:
        scale_factor = TARGET_HEIGHT_METERS / cur_h
        armature.scale = tuple(v * scale_factor for v in armature.scale)
        print(f"[MPFB2 Export] Normalized scale x{scale_factor:.3f} (height {cur_h:.2f}m -> {TARGET_HEIGHT_METERS:.2f}m)")

    # Ensure clean selection of armature + meshes only
    bpy.ops.object.select_all(action="DESELECT")
    armature.select_set(True)
    for m in export_meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = armature

    # Apply rotation/scale safely on armature (meshes follow via skin modifier)
    try:
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    except Exception as exc:
        print(f"[MPFB2 Export] Warning applying transforms: {exc}")

    # Determine output path
    if bpy.data.filepath:
        out_dir = os.path.dirname(bpy.data.filepath)
    else:
        out_dir = os.path.join(os.path.expanduser("~"), "Desktop")
    out_path = os.path.join(out_dir, OUTPUT_NAME)

    # Build Blender 4.x glTF exporter kwargs with fallback for minor version differences
    kwargs = dict(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_skins=True,
        export_all_influences=False,
        export_morph=True,
        export_animations=EXPORT_ANIMATIONS,
        export_frame_range=False,
        export_nla_strips=USE_NLA_TRACKS,
        export_force_sampling=True,
        export_optimize_animation_size=True,
    )

    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError:
        # Fallback for Blender 4.2+ where export_animation_mode replaced some NLA options
        kwargs.pop("export_nla_strips", None)
        kwargs["export_animation_mode"] = "NLA_TRACKS" if USE_NLA_TRACKS else "ACTIONS"
        bpy.ops.export_scene.gltf(**kwargs)

    anim_count = len(bpy.data.actions) if EXPORT_ANIMATIONS else 0
    print("========================================")
    print(f"[MPFB2 Export] Done -> {out_path}")
    print(f"  Rig Type   : {rig_type}")
    print(f"  Bone Count : {len(armature.data.bones)}")
    print(f"  Meshes     : {len(export_meshes)}")
    print(f"  Actions    : {anim_count}")
    print("  Drop this .glb into Empire & Kin's Character Casting Panel [K].")
    print("========================================")


if __name__ == "__main__":
    main()
`;

export function downloadMpfb2ExportScript(): void {
  const blob = new Blob([MPFB2_BLENDER_EXPORT_SCRIPT], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = MPFB2_EXPORT_FILENAME;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
