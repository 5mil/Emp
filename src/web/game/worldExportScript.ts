// Downloadable Blender 4.x World Asset GLB Export Script & Setup Recipe
// Prepares vehicles, props, and hero buildings for drag-and-drop replacement
// inside Empire & Kin's Asset Studio [K].

export const WORLD_EXPORT_FILENAME = 'empire_and_kin_world_asset_export.py';

export const WORLD_EXPORT_CHECKLIST: { step: string; detail: string }[] = [
  {
    step: '1. Ground pivot at origin',
    detail:
      'Place the bottom center of your vehicle, prop, or building at Blender world Z = 0. Front of vehicles should point along -Y (auto-flipped to -Z in glTF).',
  },
  {
    step: '2. Name wheels for spin (vehicles)',
    detail:
      'Optional: name wheel meshes with "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr" so the game automatically spins and steers them on physics ticks.',
  },
  {
    step: '3. Pack PBR textures',
    detail:
      'Use Principled BSDF with Base Color, Normal, Roughness, and Metallic image maps. glTF embeds them inside a single self-contained .glb file.',
  },
  {
    step: '4. Run the export script',
    detail:
      'Select your asset meshes in Blender 4.x Scripting tab, run empire_and_kin_world_asset_export.py, and drop the exported .glb into any World slot below.',
  },
];

export const WORLD_BLENDER_EXPORT_SCRIPT = `"""
Empire & Kin — Blender 4.x World Asset (Vehicle / Prop / Building) GLB Export Script
-------------------------------------------------------------------------------------
Prepares a static or wheeled 3D asset with clean grounded origin, applied scale,
and embedded PBR materials for drag-and-drop import into Asset Studio [K].

Usage in Blender 4.x:
  1. Select all meshes belonging to your vehicle, prop, or building.
  2. Open Scripting workspace -> Open this file -> Run Script.
  3. Drop the exported .glb into Empire & Kin's Asset Studio [K] -> World tab.
"""

import os
import bpy


# ---------- Configuration ----------
OUTPUT_NAME = "world_asset.glb"
TARGET_GROUND_Z = 0.0
# -----------------------------------


def get_bounds_z_min(objs):
    mins = []
    vec_cls = __import__("mathutils").Vector
    for obj in objs:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            wc = obj.matrix_world @ vec_cls(corner)
            mins.append(wc.z)
    return min(mins) if mins else 0.0


def main():
    selected = [o for o in bpy.context.selected_objects if o.type == "MESH"]
    if not selected:
        raise RuntimeError("Select one or more mesh objects before running this script.")

    bpy.ops.object.mode_set(mode="OBJECT")

    # Apply rotation & scale cleanly while preserving hierarchy
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Ground bottom to world Z = 0
    z_min = get_bounds_z_min(selected)
    if abs(z_min - TARGET_GROUND_Z) > 0.005:
        dz = TARGET_GROUND_Z - z_min
        for obj in selected:
            if obj.parent is None:
                obj.location.z += dz
        print(f"[World Export] Grounded selection by dz={dz:.3f}m")

    # Re-select clean mesh list
    bpy.ops.object.select_all(action="DESELECT")
    for obj in selected:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = selected[0]

    if bpy.data.filepath:
        out_dir = os.path.dirname(bpy.data.filepath)
    else:
        out_dir = os.path.join(os.path.expanduser("~"), "Desktop")
    out_path = os.path.join(out_dir, OUTPUT_NAME)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_animations=False,
    )

    wheel_hits = [o.name for o in selected if "wheel" in o.name.lower()]
    tri_count = sum(len(o.data.polygons) for o in selected)
    print("========================================")
    print(f"[World Export] Done -> {out_path}")
    print(f"  Meshes     : {len(selected)}")
    print(f"  Polygons   : {tri_count}")
    print(f"  Wheel tags : {wheel_hits if wheel_hits else 'none detected'}")
    print("  Drop into Empire & Kin Asset Studio [K] -> World tab.")
    print("========================================")


if __name__ == "__main__":
    main()
`;

export function downloadWorldExportScript(): void {
  const blob = new Blob([WORLD_BLENDER_EXPORT_SCRIPT], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = WORLD_EXPORT_FILENAME;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
