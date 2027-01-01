# People from Microsoft Rocketbox (MIT): python3 people.py <Assets folder of the Rocketbox repository> <out folder>   needs the bpy package; then node people.mjs <out folder>
# Writes <name>.glb (one figure in its rest pose, on its own skeleton) and clips_m.json / clips_f.json (every clip below, ten frames a second: each bone's turn against its parent, and where the root stands). Turns carry over between figures, bone lengths do not.
import bpy, sys, os, re, json, math
from mathutils import Matrix
RB, OUT, only = sys.argv[1], sys.argv[2], sys.argv[3:]
WHO = {'pilot': 'Adults/Male_Adult_20', 'nell': 'Adults/Female_Adult_14', 'rook': 'Adults/Male_Adult_12', 'hale': 'Adults/Male_Adult_03', 'sabre': 'Adults/Female_Adult_04', 'pike': 'Adults/Male_Adult_16', 'ines': 'Adults/Female_Adult_15', 'tully': 'Professions/Wood_Male_01', 'corrie': 'Professions/Gardener_Male_01', 'irena': 'Professions/Business_Female_02', 'father': 'Adults/Male_Adult_05', 'boy': 'Children/Male_Child_01', 'girl': 'Children/Female_Child_01',
  'bess': 'Adults/Female_Adult_09', 'ned': 'Professions/Business_Male_04', 'gil': 'Adults/Male_Adult_13', 'may': 'Adults/Female_Adult_13', 'jo': 'Adults/Male_Adult_18',   # the landlady and four who drink there
  'pilot1': 'Adults/Male_Adult_08', 'pilot2': 'Professions/Business_Male_05', 'pilot3': 'Professions/Business_Male_02', 'pilot4': 'Professions/Business_Male_06', 'pilot5': 'Adults/Male_Adult_11'}   # the other faces the pilot can have: people.mjs puts each head on the pilot's own body
# name: (file, folder, from, to) in seconds; None is the whole clip
S, XY, XYZ = 'static', 'xy', 'xyz'
CLIPS = {'sit': ('sit_table_idle_neutral_01', S, 0, 26), 'sit_look': ('sit_table_idle_look_around', S, 0, None), 'sit_think': ('sit_table_gestic_thoughtful', S, 0, None), 'sit_shrug': ('sit_table_gestic_shrug_01', S, 0, None), 'sit_shrug2': ('sit_table_gestic_shrug_02', S, 0, None),
  'chair': ('sit_chair_idle_neutral_01', S, 0, 18), 'chair_think': ('sit_chair_gestic_thoughtful', S, 0, None), 'chair_shrug': ('sit_chair_gestic_shrug_01', S, 0, None), 'sit_down': ('sit_down_chair_01', XYZ, 0, None),
  'stand': ('idle_neutral_01', S, 0, 14), 'look': ('idle_look_around_01', S, 0, None), 'talk': ('gestic_talk_neutral_01', S, 0, 18), 'talk2': ('gestic_talk_neutral_02', S, 0, 22), 'sad': ('gestic_talk_sad_01', S, 0, 22), 'listen': ('gestic_listen_neutral_01', S, 0, 16), 'nod': ('gestic_listen_accept_01', S, 0, None), 'laugh': ('gestic_laugh_low', S, 0, None), 'think': ('gestic_thoughtful_01', S, 0, None),
  'hold': ('drink_idle', S, 0, 14), 'drink': ('drink_drinking', S, 0, 16), 'walk': ('walk_neutral', XY, 0, None),
  'sit_sigh': ('sit_table_breathe_01', S, 0, None), 'sit_nerves': ('sit_table_idle_nervous_01', S, 0, 14), 'sit_face': ('sit_table_idle_touch_face', S, 0, None), 'sit_scratch': ('sit_table_idle_scratch_head', S, 0, None), 'chair_sigh': ('sit_chair_breathe_01', S, 0, None), 'chair_shrug2': ('sit_chair_gestic_shrug_02', S, 0, None), 'chair_nerves': ('sit_chair_idle_nervous_01', S, 0, 14), 'chair_face': ('sit_chair_idle_touch_face', S, 0, None),
  'cross': ('idle_angry_01', S, 0, 12), 'hear_cross': ('gestic_listen_angry_01', S, 0, 14), 'talk_cross': ('gestic_talk_angry_01', S, 0, 16), 'talk_keen': ('gestic_talk_excited_01', S, 0, 16), 'talk_nerves': ('gestic_talk_nervous_01', S, 0, 16), 'shake': ('gestic_listen_deny_01', S, 0, None), 'laugh2': ('gestic_laugh_loud', S, 0, None), 'face': ('idle_touch_face_01', S, 0, None), 'sigh': ('idle_breathe_01', S, 0, None), 'shrug': ('gestic_shrug_01', S, 0, None), 'nerves': ('gestic_listen_nervous_01', S, 0, 14), 'hear_sad': ('gestic_listen_sad_01', S, 0, 14)}   # not every movement was made for men and women both
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30
def save(name, **k): bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_yup=True, export_image_format='NONE', export_materials='EXPORT', **k)
for name, fig in WHO.items():
    if only and name not in only: continue
    fresh(); bpy.ops.import_scene.fbx(filepath=f'{RB}/Avatars/{fig}/Export/{os.path.basename(fig)}.fbx')
    for m in bpy.data.materials: print('MAT', name, m.name)
    for o in bpy.data.objects:   # the children's skeletons only have another number
        if o.type == 'ARMATURE': [setattr(b, 'name', b.name.replace('Bip02', 'Bip01')) for b in o.data.bones]
        o.name = o.name.replace('Bip02', 'Bip01')
    save(name, export_animations=False, export_skins=True, export_morph=False, export_tangents=False)
C = Matrix.Rotation(-math.pi / 2, 4, 'X').to_quaternion()   # Blender's z up to the file's y up
for g in 'mf':
    if only and g not in only: continue
    res = {}
    for name, (file, kind, a, b) in CLIPS.items():
        src = f'{RB}/Animations/all_animations_max_motextr_{kind}/{g}_{file}.max.fbx'
        if not os.path.exists(src): print('NONE', g, name); continue
        fresh(); bpy.ops.import_scene.fbx(filepath=src); sc = bpy.context.scene
        arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; end = arm.animation_data.action.frame_range[1]; last = min(end, 1 + b * 30) if b else end; bones = [x for x in arm.pose.bones if not re.search('Nub|Footsteps|Eye|[Ll]ip|Mouth|Cheek|Jaw|[Bb]row|Nose|Caninus|Masseter|Tongue|Toe', x.name)]
        out = {'t': [], 'p': [], 'q': [], 'b': {x.name: [] for x in bones}}; f = 1 + a * 30
        while f <= last:   # each file rests in a pose of its own, so what is kept is every bone's turn against its parent
            sc.frame_set(int(f)); l, r = arm.location, arm.matrix_world.to_quaternion(); out['t'].append(round((f - 1) / 30 - a, 4)); out['p'] += [l.x, l.z, -l.y]; out['q'] += [r.x, r.z, -r.y, r.w]
            for x in bones: k = (x.parent.matrix.inverted() @ x.matrix).to_quaternion() if x.parent else C @ x.matrix.to_quaternion(); out['b'][x.name] += [round(v, 5) for v in (k.x, k.y, k.z, k.w)]
            f += 3
        res[name] = out; print('CLIP', g, name, out['t'][-1], 'of', round(end / 30, 1), flush=True)
    json.dump(res, open(f'{OUT}/clips_{g}.json', 'w'))
