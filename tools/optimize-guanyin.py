#!/usr/bin/env python3
"""Decimate textured Guanyin scan, shrink maps, export Draco GLB for mobile."""
import bpy
import mathutils
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'models' / 'guanyin-src.glb'
OUT = ROOT / 'models' / 'guanyin.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SRC))
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active

for img in bpy.data.images:
    w, h = img.size
    print('IMAGE', img.name, w, h)
    if max(w, h) > 1024 and w > 0 and h > 0:
        scale = 1024 / max(w, h)
        img.scale(max(1, int(w * scale)), max(1, int(h * scale)))
        print('  ->', tuple(img.size))

minc = mathutils.Vector((1e9, 1e9, 1e9))
maxc = mathutils.Vector((-1e9, -1e9, -1e9))
for c in obj.bound_box:
    w = obj.matrix_world @ mathutils.Vector(c)
    minc = mathutils.Vector((min(minc.x, w.x), min(minc.y, w.y), min(minc.z, w.z)))
    maxc = mathutils.Vector((max(maxc.x, w.x), max(maxc.y, w.y), max(maxc.z, w.z)))
center = (minc + maxc) * 0.5
obj.location -= mathutils.Vector((center.x, center.y, minc.z))
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

minc = mathutils.Vector((1e9, 1e9, 1e9))
maxc = mathutils.Vector((-1e9, -1e9, -1e9))
for c in obj.bound_box:
    w = obj.matrix_world @ mathutils.Vector(c)
    minc = mathutils.Vector((min(minc.x, w.x), min(minc.y, w.y), min(minc.z, w.z)))
    maxc = mathutils.Vector((max(maxc.x, w.x), max(maxc.y, w.y), max(maxc.z, w.z)))
height = maxc.z - minc.z
obj.scale = (1.85 / max(height, 1e-6),) * 3
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

nfaces = len(obj.data.polygons)
print('FACES_BEFORE', nfaces)
mod = obj.modifiers.new('Decimate', 'DECIMATE')
mod.ratio = min(1.0, 36000 / max(nfaces, 1))
bpy.ops.object.modifier_apply(modifier='Decimate')
print('FACES_AFTER', len(obj.data.polygons))
bpy.ops.object.shade_smooth()

bpy.ops.export_scene.gltf(
    filepath=str(OUT),
    export_format='GLB',
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='JPEG',
    export_jpeg_quality=80,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12,
)
print('WROTE', OUT, 'bytes', OUT.stat().st_size)
