// graveyard/SpookyTree.js — class SpookyTree (hierarchical spooky tree model)
//
// Part of the graveyard package (one file per class). Load order:
//   GraveyardConfig.js, GraveyardHelpers.js, GraveyardKit.js, SpookyTree.js,
//   Gravestone.js, SpikedFence.js, GraveyardRoom.js

// ===========================================================================
// SPOOKY TREE — hierarchical model
// ===========================================================================
//
// Reference: the haunted trees in spookyTreeReference.mp4 have
//   - a thick, gray, deeply furrowed trunk with a few roots flaring at the base,
//   - an angry FACE carved into the upper trunk (slanted brows, glowing red
//     eyes, a pointy nose and a gaping mouth),
//   - two ARMS that branch from the sides of the upper trunk, bend at an
//     "elbow" and end in HANDS with long, twiggy, clawed FINGERS,
//   - a CROWN of twisted branches that fork at the top of the head,
//   - gray Spanish-moss rags hanging from the arms and branches,
//   - and they sway / reach toward the camera.
//
// Hierarchy (indentation = parent -> child). "(J)" marks an invisible joint
// Transform, everything else is a drawn Model.
//
//   trunk                         root of the tree, joint at ground level
//   ├── root[0..n]                roots splayed around the base
//   └── head                      upper trunk, joint at the top of `trunk`
//       ├── face (J)              a frame on the front surface of the head
//       │   ├── eyeSocket.L / .R  dark hollows
//       │   │   └── eye           glowing red (emissive) ball
//       │   ├── brow.L / .R       angry slanted ridges
//       │   ├── nose              cone pointing forward/down
//       │   └── mouth             dark hollow
//       │       └── tooth[0..3]
//       ├── shoulder.L (J)        ANIMATED: raises / swings the whole arm
//       │   └── upperArm
//       │       ├── moss[...]
//       │       └── elbow (J)     ANIMATED: bends the forearm
//       │           └── forearm
//       │               ├── moss[...]
//       │               └── wrist (J)
//       │                   └── palm
//       │                       └── fingerBase[0..4] (J)  ANIMATED: curl
//       │                           └── finger
//       │                               └── knuckle (J)
//       │                                   └── claw
//       ├── shoulder.R (J)        mirror of the left arm
//       └── crownBase (J)         ANIMATED: slow sway of the whole crown
//           └── branch[0..3]      recursive gnarled branches
//               └── twig[...]     -> twig[...] -> ...
//                   └── moss[...]
//
// Why this hierarchy works for animation: each node's world matrix is
//     world(node) = world(parent) * T(at) * R(fixed) * R(rot)
// so rotating `shoulder.L` re-poses upperArm, elbow, forearm, wrist, palm,
// every finger and every moss strand on that arm in one change, and the
// fingers still curl on their own joints on top of that. The tree root
// controls where the whole tree stands and which way its face looks.
//
class SpookyTree {
    // kit: GraveyardKit, parent: node to hang the tree from (the room root),
    // pos: [x, z] in room space, rng: random generator, opts: overrides.
    constructor(kit, parent, pos, rng, opts) {
        opts = opts || {};
        this.kit = kit;
        this.rng = rng;
        this.wiggles = [];            // animated joints (see addWiggle)
        this.phase = rng() * Math.PI * 2;

        // Overall size of this tree. Every length below is multiplied by s,
        // so the proportions stay the same at any size.
        var s = this.s = opts.scale || GY.range(rng, 0.85, 1.25);

        // Slightly different bark shade per tree. This color MULTIPLIES the
        // bark texture (bark_brown_02), so values near 1 keep the photo's
        // own browns and lower values make the tree darker.
        var g = GY.range(rng, 0.8, 1.0);
        this.barkColor = [g, g * GY.range(rng, 0.97, 1.03), g * GY.range(rng, 0.97, 1.03)];
        this.mossColor = [0.50, 0.53, 0.47];

        // Each tree gets its own eye material so the glow can flicker
        // independently of the other trees.
        this.eyeMaterial = new Material("gy_eye").setSpecularStrength(0.0).setShininess(40)
            .setEmissive(2.0, 0, 0.0);

        // ---- trunk (ROOT of the tree) -------------------------------------
        // Joint at the base of the trunk on the ground.
        //   fixedRotation  = a small random lean (applied first)
        //   jointRotation.y = yaw: which way the face looks
        // Children inherit both, so the head, face and arms lean and turn too.
        var yaw = opts.yaw !== undefined ? opts.yaw : rng() * 360;
        this.radius = 0.42 * s;
        this.trunk = GY.limb(kit, parent, {
            name: "tree.trunk",
            len: 1.9 * s, r: 0.42 * s, taper: 0.85, segments: 10,
            at: [pos[0], 0, pos[1]],
            rot: [0, yaw, 0],
            color: this.barkColor, material: kit.materials.bark
        });
        this.trunk.transform.fixedRotation.set(GY.jitter(rng, 5), 0, GY.jitter(rng, 5));

        this.buildRoots(this.trunk);

        // ---- head (upper trunk) --------------------------------------------
        // Attached at the TIP of the trunk: (0, trunk.len, 0) in trunk space.
        // Its radius continues from the trunk's top radius, so there is no seam.
        this.head = GY.limb(kit, this.trunk, {
            name: "tree.head",
            len: 1.3 * s, r: this.trunk.r1, taper: 0.6, segments: 10,
            at: [0, this.trunk.len, 0],
            rot: [GY.jitter(rng, 4), 0, GY.jitter(rng, 4)],
            color: this.barkColor, material: kit.materials.bark
        });
        // The head bobs a little on top of the trunk.
        this.addWiggle(this.head.transform, [1.5, 0, 2.5], 0.6);

        this.buildFace(this.head);

        // ---- arms ----------------------------------------------------------
        // side = +1 for the tree's left (local -X), -1 for its right (local +X).
        this.buildArm(this.head, +1);
        this.buildArm(this.head, -1);

        // ---- crown ---------------------------------------------------------
        this.buildCrown(this.head);
    }

    // Register a joint for the idle animation: every frame the joint's rotation
    // becomes base + amplitude * sin(time * speed + phase).
    addWiggle(transform, amp, speed, phaseOffset) {
        this.wiggles.push({
            t: transform,
            base: transform.jointRotation.clone(),
            amp: new Vector3(amp[0], amp[1], amp[2]),
            speed: speed,
            phase: this.phase + (phaseOffset || 0)
        });
    }

    // Roots: children of the trunk, all attached near its base. Each one is
    // rotated (0, azimuth, tilt): Rz(tilt) tips the root's +Y over sideways,
    // then Ry(azimuth) spins that tipped direction around the trunk. Tilts a
    // bit past 90° make the roots dip back toward the ground.
    buildRoots(trunk) {
        var s = this.s, rng = this.rng;
        var count = 4 + Math.floor(rng() * 2);
        for (var i = 0; i < count; i++) {
            var az = i * 360 / count + GY.jitter(rng, 20);
            GY.limb(this.kit, trunk, {
                name: "tree.root" + i,
                len: GY.range(rng, 0.7, 1.0) * s, r: 0.2 * s, taper: 0.15,
                at: [0, 0.32 * s, 0],
                rot: [0, az, GY.range(rng, 96, 108)],
                color: this.barkColor, material: this.kit.materials.bark
            });
        }
    }

    // Face: one joint placed ON the front surface of the head (+Z is the
    // direction the tree faces). All face features are positioned in this
    // joint's 2D-ish frame (x = left/right, y = up/down, z = out of the bark),
    // which keeps the numbers simple and keeps the features stuck to the head
    // however the trunk leans or turns.
    buildFace(head) {
        var s = this.s, kit = this.kit;
        var h = 0.42;                                          // height on head, 0..1
        var rAt = head.r0 + (head.r1 - head.r0) * h;           // head radius there
        var face = GY.joint(head, "tree.face", [0, head.len * h, rAt * 0.9]);

        var hollow = kit.materials.hollow;
        var dark = [0.05, 0.04, 0.04];

        for (var side = -1; side <= 1; side += 2) {
            var tag = side < 0 ? ".R" : ".L";
            // Eye socket: a flattened dark sphere, slanted toward the nose.
            var socket = GY.part(face, {
                name: "tree.eyeSocket" + tag, mesh: kit.meshes.sphere,
                at: [side * 0.12 * s, 0.10 * s, 0],
                rot: [0, 0, side * 14],
                scale: [0.10 * s, 0.065 * s, 0.05 * s],
                color: dark, material: hollow
            });
            // Eye: child of the socket, pushed slightly out of it. Because it
            // is a child, it automatically gets the socket's slant.
            GY.part(socket, {
                name: "tree.eye" + tag, mesh: kit.meshes.sphere,
                at: [0, 0, 0.025 * s],
                scale: [0.055 * s, 0.04 * s, 0.03 * s],
                color: [1.0, 0.1, 0.05], material: this.eyeMaterial
            });
            // Brow: a bark-colored bar above each eye. Rotating about Z lowers
            // the inner end (near the nose), which reads as an angry frown.
            GY.part(face, {
                name: "tree.brow" + tag, mesh: kit.meshes.cube,
                at: [side * 0.12 * s, 0.19 * s, 0.03 * s],
                rot: [0, 0, -side * 22],
                scale: [0.24 * s, 0.06 * s, 0.09 * s],
                color: this.barkColor, material: kit.materials.bark
            });
        }

        // Nose: a cone. Rx(115°) tips its +Y forward (+Z) and slightly down.
        GY.limb(kit, face, {
            name: "tree.nose", len: 0.2 * s, r: 0.065 * s, taper: 0.0, segments: 6,
            at: [0, 0.02 * s, 0], rot: [112, 0, 0],
            color: this.barkColor, material: kit.materials.bark
        });

        // Mouth: a gaping dark hollow with a few jagged wooden teeth.
        var mouth = GY.part(face, {
            name: "tree.mouth", mesh: kit.meshes.sphere,
            at: [0, -0.2 * s, 0],
            scale: [0.15 * s, 0.11 * s, 0.06 * s],
            color: dark, material: hollow
        });
        var teeth = [[-0.07, 0.07, 180], [0.06, 0.07, 180], [-0.03, -0.08, 0], [0.04, -0.08, 0]];
        for (var i = 0; i < teeth.length; i++) {
            // Teeth are children of the mouth: positions are relative to the
            // mouth center; 180° about X makes the upper teeth point down.
            GY.limb(kit, mouth, {
                name: "tree.tooth" + i, len: 0.07 * s, r: 0.022 * s, taper: 0.0, segments: 4,
                at: [teeth[i][0] * s, teeth[i][1] * s, 0.035 * s], rot: [teeth[i][2], 0, 0],
                // > 1 brightens the dark bark texture into pale, splintered wood
                color: [1.6, 1.5, 1.25], material: kit.materials.bark
            });
        }
    }

    // One arm. side = +1 builds the tree's left arm (reaching toward -X),
    // side = -1 its right arm (toward +X). The same code builds both because
    // every Z rotation is multiplied by `side` to mirror it.
    buildArm(head, side) {
        var s = this.s, rng = this.rng, kit = this.kit;
        var tag = side > 0 ? ".L" : ".R";
        var bark = kit.materials.bark;
        var h = GY.range(rng, 0.18, 0.3);
        var rAt = head.r0 + (head.r1 - head.r0) * h;

        // SHOULDER joint: sits on the side of the head. Its rotation decides
        // where the whole arm points:
        //   z = side * raise  -> tips the arm out sideways (Rz(+) tips +Y to -X)
        //   x = forward       -> swings it toward the front (Rx(+) tips +Y to +Z)
        var raise = GY.range(rng, 55, 80);
        var forward = GY.range(rng, 10, 35);
        var shoulder = GY.joint(head, "tree.shoulder" + tag,
            [-side * rAt * 0.8, head.len * h, 0], [forward, 0, side * raise]);
        // Reaching / grasping motion of the whole arm.
        this.addWiggle(shoulder, [6, 4, side * 7], 0.9, side);

        // Upper arm: straight out of the shoulder (no rotation of its own —
        // the shoulder joint already aimed it).
        var upper = GY.limb(kit, shoulder, {
            name: "tree.upperArm" + tag,
            len: GY.range(rng, 0.85, 1.1) * s, r: 0.15 * s, taper: 0.75,
            color: this.barkColor, material: bark
        });

        // ELBOW joint at the tip of the upper arm. In the upper arm's frame
        // local +X (for the left arm) points roughly UP in the world, so a
        // NEGATIVE Z rotation (times side) bends the forearm upward like the
        // raised arms in the video.
        var elbow = GY.joint(upper, "tree.elbow" + tag, [0, upper.len, 0],
            [GY.range(rng, 5, 25), 0, -side * GY.range(rng, 35, 65)]);
        this.addWiggle(elbow, [5, 0, side * 9], 1.3, 0.7 + side);

        var fore = GY.limb(kit, elbow, {
            name: "tree.forearm" + tag,
            len: GY.range(rng, 0.7, 0.9) * s, r: upper.r1, taper: 0.7,
            color: this.barkColor, material: bark
        });

        // Moss rags hanging from the arm.
        this.addMoss(upper, 1 + Math.floor(rng() * 2));
        this.addMoss(fore, 1 + Math.floor(rng() * 2));

        // WRIST joint at the forearm tip, and the PALM (a flattened sphere).
        var wrist = GY.joint(fore, "tree.wrist" + tag, [0, fore.len, 0],
            [GY.jitter(rng, 15), 0, GY.jitter(rng, 15)]);
        var palm = GY.part(wrist, {
            name: "tree.palm" + tag, mesh: kit.meshes.sphere,
            at: [0, 0.07 * s, 0],
            scale: [0.12 * s, 0.11 * s, 0.07 * s],
            color: this.barkColor, material: bark
        });

        // FINGERS: 4 fingers fanned across the top of the palm plus a thumb.
        // Each finger is   fingerBase (J) -> finger -> knuckle (J) -> claw
        //   fingerBase.z = fan angle (spreads fingers across the palm)
        //   fingerBase.x = curl (animated so the hand clutches and opens)
        //   knuckle.x    = extra curl of the claw tip
        var fingers = [
            { x: -0.08, fan: 38, len: 0.28 },
            { x: -0.03, fan: 12, len: 0.34 },
            { x: 0.03, fan: -12, len: 0.36 },
            { x: 0.08, fan: -36, len: 0.3 },
            { x: 0.1, fan: -80, len: 0.22, y: -0.04 }   // thumb
        ];
        for (var i = 0; i < fingers.length; i++) {
            var f = fingers[i];
            var curl = GY.range(rng, 10, 30);
            var base = GY.joint(palm, "tree.fingerBase" + i + tag,
                [f.x * s, (f.y || 0.07) * s, 0],
                [curl, 0, f.fan + GY.jitter(rng, 8)]);
            this.addWiggle(base, [14, 0, 4], 1.8, i * 0.6);

            var finger = GY.limb(kit, base, {
                name: "tree.finger" + i + tag,
                len: f.len * s * GY.range(rng, 0.85, 1.15), r: 0.03 * s, taper: 0.7, segments: 5,
                color: this.barkColor, material: bark
            });
            var knuckle = GY.joint(finger, "tree.knuckle" + i + tag, [0, finger.len, 0],
                [GY.range(rng, 15, 40), 0, GY.jitter(rng, 15)]);
            this.addWiggle(knuckle, [12, 0, 0], 1.8, i * 0.6 + 0.4);
            GY.limb(kit, knuckle, {
                name: "tree.claw" + i + tag,
                len: f.len * 0.8 * s, r: finger.r1, taper: 0.0, segments: 5,
                color: this.barkColor, material: bark
            });
        }
    }

    // Crown: a joint at the top of the head with 3-4 big branches, each of
    // which recursively forks into twigs (gnarledBranch). The crownBase joint
    // sways slowly so the whole crown moves as one.
    buildCrown(head) {
        var s = this.s, rng = this.rng;
        var crown = GY.joint(head, "tree.crownBase", [0, head.len * 0.92, 0]);
        this.addWiggle(crown, [3, 0, 3], 0.4, 2.0);

        var count = 3 + Math.floor(rng() * 2);
        for (var i = 0; i < count; i++) {
            // rot = (0, azimuth, tilt): tilt the branch away from vertical,
            // then spin it around the head so branches spread in a ring.
            var az = i * 360 / count + GY.jitter(rng, 30);
            var tilt = GY.range(rng, 15, 45);
            this.gnarledBranch(crown, 2, {
                name: "tree.branch" + i,
                len: GY.range(rng, 0.75, 1.05) * s,
                r: head.r1 * GY.range(rng, 0.55, 0.75),
                rot: [0, az, tilt],
                at: [0, 0, 0]
            });
        }
    }

    // Recursive branch: draw one tapered limb, then (if depth remains) attach
    // 2-3 children at its tip, each shorter, thinner and bent off at a random
    // angle in the PARENT branch's frame. Since each twig is a child of the
    // branch it grows from, the crown sway propagates all the way to the tips.
    gnarledBranch(parent, depth, o) {
        var rng = this.rng;
        var branch = GY.limb(this.kit, parent, {
            name: o.name, len: o.len, r: o.r, taper: depth > 0 ? 0.6 : 0.0,
            segments: depth > 0 ? 6 : 5, at: o.at, rot: o.rot,
            color: this.barkColor, material: this.kit.materials.bark
        });

        if (depth === 2 && rng() < 0.6) this.addMoss(branch, 1);
        if (depth <= 0) return branch;

        var kids = 2 + (rng() < 0.4 ? 1 : 0);
        var spin = rng() * 360;
        for (var k = 0; k < kids; k++) {
            this.gnarledBranch(branch, depth - 1, {
                name: o.name + "." + k,
                len: o.len * GY.range(rng, 0.55, 0.75),
                r: branch.r1 * 1.05,
                // Children attach at (or just below) the parent's tip, then
                // bend away from the parent's axis by 25-55 degrees.
                at: [0, o.len * GY.range(rng, 0.85, 1.0), 0],
                rot: [0, spin + k * 360 / kids + GY.jitter(rng, 25), GY.range(rng, 25, 55)]
            });
        }
        return branch;
    }

    // Moss: thin, flat, tapering rags that hang straight down from `limb`.
    // The limb may point any direction, so we convert world "down" into the
    // limb's joint frame and aim each strand's +Y along that direction.
    addMoss(limb, count) {
        var rng = this.rng, s = this.s;
        var down = GY.worldDownInLocal(limb);
        var rot = GY.eulerFromDirection(down);
        for (var i = 0; i < count; i++) {
            GY.limb(this.kit, limb, {
                name: limb.transform.name + ".moss" + i,
                len: GY.range(rng, 0.35, 0.7) * s, r: GY.range(rng, 0.05, 0.08) * s,
                taper: 0.1, segments: 5, flatten: 0.35,
                at: [0, limb.len * GY.range(rng, 0.3, 0.9), 0],
                // Hang down, then spin the flat ribbon randomly about its axis
                // by adding a small random tilt so strands don't overlap.
                rot: [rot.x + GY.jitter(rng, 8), rot.y, rot.z + GY.jitter(rng, 8)],
                color: this.mossColor, material: this.kit.materials.moss
            });
        }
    }

    // Idle animation: arms reach, fingers clutch, crown sways, eyes flicker.
    update(time) {
        for (var i = 0; i < this.wiggles.length; i++) {
            var w = this.wiggles[i];
            var k = Math.sin(time * w.speed + w.phase);
            w.t.jointRotation.set(
                w.base.x + w.amp.x * k,
                w.base.y + w.amp.y * k,
                w.base.z + w.amp.z * k
            );
        }
        var flicker = 0.75 + 0.25 * Math.sin(time * 7.3 + this.phase) * Math.sin(time * 3.1);
        this.eyeMaterial.setEmissive(flicker, 0.05 * flicker, 0.02);
    }
}
