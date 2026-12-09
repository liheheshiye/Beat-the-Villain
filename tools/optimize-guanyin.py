#!/usr/bin/env python3
"""Decimate Guanyin scan, bake dirt/AO vertex colors, export Draco GLB."""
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
mod.ratio = min(1.0, 48000 / max(nfaces, 1))
bpy.ops.object.modifier_apply(modifier='Decimate')
print('FACES_AFTER', len(obj.data.polygons))

# Smooth museum-scan look: no vertex-color noise, warm wood/lacquer material only.
mesh = obj.data
while mesh.color_attributes:
    mesh.color_attributes.remove(mesh.color_attributes[0])
bpy.ops.object.shade_smooth()
if hasattr(mesh, 'use_auto_smooth'):
    mesh.use_auto_smooth = True

mat = bpy.data.materials.new('GuanyinPaint')
mat.use_nodes = True
nt = mat.node_tree
nodes = nt.nodes
links = nt.links
nodes.clear()
out_n = nodes.new('ShaderNodeOutputMaterial')
bsdf = nodes.new('ShaderNodeBsdfPrincipled')
bsdf.inputs['Base Color'].default_value = (0.90, 0.82, 0.66, 1.0)
bsdf.inputs['Roughness'].default_value = 0.36
if 'Specular IOR Level' in bsdf.inputs:
    bsdf.inputs['Specular IOR Level'].default_value = 0.55
bsdf.inputs['Metallic'].default_value = 0.05
links.new(bsdf.outputs['BSDF'], out_n.inputs['Surface'])
obj.data.materials.clear()
obj.data.materials.append(mat)

bpy.ops.export_scene.gltf(
    filepath=str(OUT),
    export_format='GLB',
    export_apply=True,
    export_texcoords=False,
    export_normals=True,
    export_attributes=False,
    export_materials='EXPORT',
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
)
print('WROTE', OUT, 'bytes', OUT.stat().st_size)
