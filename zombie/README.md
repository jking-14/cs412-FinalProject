# Zombie (blocky, mocap-ready)

Open `zombieTest.html` through a local server (`python -m http.server` in
`cs412-FinalProject`, then http://localhost:8000/zombieTest.html).

| File | What it is |
| --- | --- |
| `ZombieConfig.js` | Box sizes, joint positions, skeleton, colors, BVH joint-name aliases |
| `ZombieHelpers.js` | `ZB` namespace: joint / part helpers (same as GY / DG) + quaternion math |
| `ZombieKit.js` | Shared box meshes with UVs into the 64x64 skin layout, loads the 3 skin PNGs (one texture each, picked at random per zombie), painted fallback skin, materials |
| `ZombieModel.js` | `class Zombie`: builds the hierarchy (see the tree diagram at the top) |
| `ZombieClip.js` | `class ZombieClip`: keyframe / frame-array clips, sampling with slerp |
| `ZombieBVH.js` | `.bvh` motion-capture parser + retargeting onto the zombie |
| `ZombieAnimator.js` | Plays a clip on a zombie, cross-fades between clips |
| `ZombieAnimations.js` | Sample clips: shamble walk, idle, lunge, death fall |
| `sample_mocap.bvh` | Small sample capture (T-pose skeleton, 60 frames) |

## Using it in a level

```js
var z = new Zombie(gl, { height: 1.95, position: [4, 0, -3], heading: 90 });  // random skin
// skin: 0 | 1 | 2 | "painted" picks one;  z.setSkin(choice) changes it later
gModels.push(z.root);
z.play(ZombieAnimations.shamble());
// every frame:
z.update(dt);
```

## Feeding it motion

Joint names: `hips, spine, neck, shoulder.L, elbow.L, shoulder.R, elbow.R,
hip.L, knee.L, hip.R, knee.R` (L = the zombie's left, +X).

* **Keyframes**: `ZombieClip.fromKeyframes({ keys: [{ time, root, pose: { joint: [x, y, z] } }] })`
* **Frame arrays** (one row per frame, mocap style): `ZombieClip.fromFrames({ fps, order, joints, hasRoot, frames })`
* **BVH files**: `ZombieBVH.toClip(text, { inPlace: true })`
* **Live / per-frame**: `z.setJointRotation(name, [x, y, z])`, `z.setJointQuaternion(name, q)`, `z.setRootOffset([x, y, z])`

Rotations are degrees relative to the rest pose (standing, arms down, facing +Z).
Root offsets are meters added to the hips' rest position.
