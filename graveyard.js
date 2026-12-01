// graveyard.js — procedural graveyard room.
//
// A square room with:
//   * a spiked wrought-iron fence (with stone pillars) as the border,
//   * randomly placed gravestones (headstones, crosses, obelisks, broken slabs),
//   * randomly placed "spooky trees" — hierarchical models with a face,
//     grasping arms, clawed hands, a crown of gnarled branches and hanging moss
//     (based on the trees in visual_References/spookyTreeReference.mp4).
//
// The room size (side length in world units) drives how many trees and
// gravestones get generated, so a bigger room is a denser, fuller graveyard.
//
// EVERYTHING in the room is one big hierarchy that hangs off a single root
// Model (the ground plane). That means:
//   * the whole room can be added to the render loop with one gModels.push(),
//   * moving room.root moves the fence, graves and trees with it,
//   * Shader.renderModel() walks the tree for us (depth first), so no special
//     render call is needed.
//
// Load after math.js, transform.js, material.js, model.js, primitives.js and
// lighting/light.js.
//
// Usage:
//   var room = new GraveyardRoom(gl, { size: 24, seed: 7 });
//   gModels.push(room.root);           // render it
//   room.lights.forEach(l => gLighting.addLight(l));   // optional wisp lights
//   room.update(dt);                   // each frame, animates the trees
//   room.collidesWithBox(box);         // optional player collision

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------
var GraveyardDefaults = {
    size: 24,              // side length of the square room (world units)
    origin: [0, 0, 0],     // world position of the room's CENTER on the ground
    seed: null,            // number = repeatable layout, null = new every time

    // Density: objects per square unit of floor. count = size * size * density.
    treeDensity: 1 / 60,
    graveDensity: 1 / 9,
    minTrees: 1,
    minGraves: 3,

    // Fence
    fenceHeight: 1.6,
    barSpacing: 0.3,       // distance between iron bars
    postSpacing: 3.0,      // distance between stone pillars (approximate)
    gates: [],             // any of "north", "south", "east", "west" -> opening
    gateWidth: 3.0,

    // Keep the middle of the room open so the player has somewhere to stand.
    clearRadius: 2.5,

    animate: true
};

// Rough guide for picking a size: returns how many trees/graves a size makes.
function graveyardCountsForSize(size, options) {
    var o = Object.assign({}, GraveyardDefaults, options || {});
    var area = size * size;
    return {
        trees: Math.max(o.minTrees, Math.round(area * o.treeDensity)),
        graves: Math.max(o.minGraves, Math.round(area * o.graveDensity))
    };
}

// ---------------------------------------------------------------------------
// Small helpers shared by every builder in this file
// ---------------------------------------------------------------------------
var GY = {};

// Seeded mulberry32 random generator (same algorithm Tree.makeRng uses), so a
// given seed always produces the same graveyard.
GY.makeRng = function (seed) {
    if (seed === null || seed === undefined) return Math.random;
    var a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

GY.range = function (rng, lo, hi) { return lo + (hi - lo) * rng(); };
GY.jitter = function (rng, amount) { return (rng() * 2 - 1) * amount; };

// Euler angles (degrees, Transform's Rx*Ry*Rz order) that turn local +Y so
// that it points along `dir`. With Ry = 0 the rotation is Rx(a) * Rz(b):
//     Rz(b) * (0,1,0)          = (-sin b, cos b, 0)
//     Rx(a) * (-sin b, cos b, 0) = (-sin b, cos b cos a, cos b sin a)
// Matching that to dir gives b = -asin(dir.x) and a = atan2(dir.z, dir.y).
GY.eulerFromDirection = function (dir) {
    var d = dir.clone().normalize();
    var b = -Math.asin(Math.max(-1, Math.min(1, d.x)));
    var a = Math.atan2(d.z, d.y);
    return new Vector3(a * Transform.rad2Deg, 0, b * Transform.rad2Deg);
};

// Link a child under a parent. Either side can be a Model (has a mesh and is
// drawn) or a bare Transform (a "joint" / group node that is never drawn but
// still passes its frame down to its children).
GY.link = function (parent, child) {
    var parentT = parent.transform || parent;
    if (child.transform) {
        // Shader.drawSubtree draws node.renderable, so a Model must register
        // itself on its own transform.
        child.transform.renderable = child;
        parentT.addChild(child.transform);
    } else {
        parentT.addChild(child);
    }
    return child;
};

// A joint: an invisible Transform that only exists to hold a rotation or an
// offset. Joints are where animation happens — rotate a joint and everything
// below it in the hierarchy follows.
GY.joint = function (parent, name, at, rot) {
    var j = new Transform().setName(name).enableJointFrames();
    if (at) j.jointTranslation.set(at[0], at[1], at[2]);
    if (rot) j.jointRotation.set(rot[0], rot[1], rot[2]);
    return GY.link(parent, j);
};

// A visible part. Every part follows the same convention:
//   * the part's JOINT (pivot) sits at the point where it attaches to its parent,
//   * the joint frame is jointTranslation (`at`) then jointRotation (`rot`),
//   * the MESH is placed inside that joint frame with meshOffset / meshScale.
// Because the Transform keeps the joint frame and the mesh frame separate,
// children inherit only the joint frame, never the mesh scale, so a fat
// trunk does not stretch the branches that grow out of it.
GY.part = function (parent, o) {
    var m = new Model(o.mesh);
    m.transform.setName(o.name || "part").enableJointFrames();
    if (o.at) m.transform.jointTranslation.set(o.at[0], o.at[1], o.at[2]);
    if (o.rot) m.transform.jointRotation.set(o.rot[0], o.rot[1], o.rot[2]);
    if (o.fixed) m.transform.fixedRotation.set(o.fixed[0], o.fixed[1], o.fixed[2]);
    m.transform.setMeshFrame(
        new Vector3(o.offset ? o.offset[0] : 0, o.offset ? o.offset[1] : 0, o.offset ? o.offset[2] : 0),
        new Vector3(o.scale[0], o.scale[1], o.scale[2])
    );
    if (o.color) m.setColor(o.color[0], o.color[1], o.color[2]);
    if (o.material) m.setMaterial(o.material);
    return GY.link(parent, m);
};

// A "limb": a tapered cylinder whose joint is at its BASE and that grows along
// its local +Y. The unit cylinder mesh is centered, so it is pushed up by half
// its length. A child attached at (0, len, 0) therefore sits exactly at the
// limb's tip — that is how every branch, arm and finger is chained.
GY.limb = function (kit, parent, o) {
    var part = GY.part(parent, {
        name: o.name,
        mesh: kit.meshes.cylinder(o.taper, o.segments || 7),
        at: o.at,
        rot: o.rot,
        offset: [0, o.len * 0.5, 0],
        scale: [o.r, o.len, o.r * (o.flatten || 1)],
        color: o.color,
        material: o.material
    });
    part.len = o.len;
    part.r0 = o.r;
    part.r1 = o.r * o.taper;
    return part;
};

// Direction of world "down" expressed in the joint frame of `node`. Used to
// make moss strands hang straight down no matter how the arm they grow from
// is rotated. updateMatrix() with no argument walks up the parent chain, so
// this works as soon as the node is linked into the room.
GY.worldDownInLocal = function (node) {
    var t = node.transform || node;
    t.updateMatrix();
    var m = t.getJointMatrix();
    // The joint frame has no scale, so its inverse rotation is its transpose:
    // local = R^T * (0,-1,0) = -(row 1 of R) = -(m[1], m[5], m[9]).
    return new Vector3(-m[1], -m[5], -m[9]).normalize();
};

// ---------------------------------------------------------------------------
// Shared meshes, textures and materials (built once per GL context)
// ---------------------------------------------------------------------------
class GraveyardKit {
    static get(gl) {
        if (!gl.mGraveyardKit) gl.mGraveyardKit = new GraveyardKit(gl);
        return gl.mGraveyardKit;
    }

    constructor(gl) {
        this.gl = gl;
        var cylCache = {};

        // Every part is drawn with one of a handful of UNIT meshes and sized
        // with meshScale, so a whole graveyard only uploads ~10 meshes.
        this.meshes = {
            cube: Primitives.Cube.createMesh(gl, 1, 1, 1, 0, 0, 0),
            sphere: Primitives.Sphere.createMesh(gl, 1, 10, 12),
            // Unit cylinder: bottom radius 1, top radius `taper`, height 1.
            cylinder: function (taper, segments) {
                // Snap taper to a few values so the cache stays tiny.
                var t = Math.round(Math.max(0, Math.min(1, taper)) * 10) / 10;
                var key = t + ":" + segments;
                if (!cylCache[key]) {
                    cylCache[key] = Primitives.Cylinder.createMesh(gl, t, 1, 1, segments);
                }
                return cylCache[key];
            }
        };

        this.textures = {
            bark: gl.fLoadTexture("gy_bark", GraveyardKit.barkCanvas(), false),
            stone: gl.fLoadTexture("gy_stone", GraveyardKit.stoneCanvas(), false),
            dirt: gl.fLoadTexture("gy_dirt", GraveyardKit.dirtCanvas(), false)
        };

        this.materials = {
            bark: new Material("gy_bark").setSpecularStrength(0.04).setShininess(4)
                .setTexture(this.textures.bark),
            moss: new Material("gy_moss").setSpecularStrength(0.02).setShininess(2),
            hollow: new Material("gy_hollow").setSpecularStrength(0).setDiffuse(0.2),
            stone: new Material("gy_stone").setSpecularStrength(0.12).setShininess(10)
                .setTexture(this.textures.stone),
            iron: new Material("gy_iron").setSpecularStrength(0.7).setShininess(28),
            dirt: new Material("gy_dirt").setSpecularStrength(0.02).setShininess(2)
                .setTexture(this.textures.dirt)
        };
    }

    // --- procedural canvas textures (grayscale; Model.color tints them) -----
    static barkCanvas() {
        var c = document.createElement("canvas");
        c.width = c.height = 256;
        var g = c.getContext("2d");
        g.fillStyle = "#c8c8c8";
        g.fillRect(0, 0, 256, 256);
        // Long wavy vertical cracks: the cylinder's v coordinate runs along
        // the branch, so vertical streaks read as bark grain.
        for (var i = 0; i < 70; i++) {
            var x = Math.random() * 256;
            var shade = Math.floor(40 + Math.random() * 90);
            g.strokeStyle = "rgb(" + shade + "," + shade + "," + shade + ")";
            g.lineWidth = 1 + Math.random() * 4;
            g.beginPath();
            g.moveTo(x, 0);
            for (var y = 0; y <= 256; y += 16) {
                x += (Math.random() * 2 - 1) * 5;
                g.lineTo(x, y);
            }
            g.stroke();
        }
        // A few knots.
        for (var k = 0; k < 6; k++) {
            g.fillStyle = "rgba(30,30,30,0.6)";
            g.beginPath();
            g.ellipse(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 6,
                8 + Math.random() * 10, 0, 0, Math.PI * 2);
            g.fill();
        }
        return c;
    }

    static stoneCanvas() {
        var c = document.createElement("canvas");
        c.width = c.height = 128;
        var g = c.getContext("2d");
        var img = g.createImageData(128, 128);
        for (var p = 0; p < 128 * 128; p++) {
            var v = 175 + Math.random() * 60;
            img.data[p * 4] = v;
            img.data[p * 4 + 1] = v;
            img.data[p * 4 + 2] = v;
            img.data[p * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        // Lichen blotches and a crack or two.
        for (var i = 0; i < 18; i++) {
            g.fillStyle = "rgba(90,110,80," + (0.15 + Math.random() * 0.25) + ")";
            g.beginPath();
            g.arc(Math.random() * 128, Math.random() * 128, 3 + Math.random() * 10, 0, Math.PI * 2);
            g.fill();
        }
        g.strokeStyle = "rgba(40,40,40,0.7)";
        for (var j = 0; j < 2; j++) {
            var x = Math.random() * 128, y = Math.random() * 40;
            g.beginPath();
            g.moveTo(x, y);
            for (var s = 0; s < 6; s++) {
                x += (Math.random() * 2 - 1) * 12;
                y += 10 + Math.random() * 10;
                g.lineTo(x, y);
            }
            g.stroke();
        }
        return c;
    }

    static dirtCanvas() {
        var c = document.createElement("canvas");
        c.width = c.height = 256;
        var g = c.getContext("2d");
        g.fillStyle = "#8a8a8a";
        g.fillRect(0, 0, 256, 256);
        for (var i = 0; i < 900; i++) {
            var v = Math.floor(60 + Math.random() * 140);
            g.fillStyle = "rgba(" + v + "," + v + "," + v + ",0.35)";
            g.beginPath();
            g.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 7, 0, Math.PI * 2);
            g.fill();
        }
        return c;
    }
}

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

        // Slightly different bark shade per tree.
        var g = GY.range(rng, 0.42, 0.55);
        this.barkColor = [g, g * GY.range(rng, 0.98, 1.04), g * GY.range(rng, 1.0, 1.1)];
        this.mossColor = [0.50, 0.53, 0.47];

        // Each tree gets its own eye material so the glow can flicker
        // independently of the other trees.
        this.eyeMaterial = new Material("gy_eye").setSpecularStrength(0.8).setShininess(40)
            .setEmissive(1.0, 0.05, 0.02);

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
                color: [0.55, 0.5, 0.42], material: kit.materials.bark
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

// ===========================================================================
// GRAVESTONES — small hierarchies: grave (J) -> plinth / stone parts / mound
// ===========================================================================
class Gravestone {
    // type: "headstone" | "cross" | "obelisk" | "broken"
    constructor(kit, parent, pos, rng, yaw) {
        this.kit = kit;
        var types = ["headstone", "headstone", "headstone", "cross", "cross", "obelisk", "broken"];
        this.type = types[Math.floor(rng() * types.length)];

        // Stone color: gray with an occasional mossy or dark tint.
        var g = GY.range(rng, 0.5, 0.68);
        var tint = rng();
        this.color = tint < 0.25 ? [g * 0.9, g, g * 0.85]      // mossy
            : tint < 0.4 ? [g * 0.7, g * 0.7, g * 0.72]       // dark
                : [g, g, g * 1.02];

        // GRAVE joint: the whole grave stands on this frame. Random lean
        // (old graves sink and tip), random-ish facing. Everything below is
        // positioned relative to the grave, so leaning it leans everything.
        var lean = rng() < 0.2 ? 12 : 5;
        this.root = GY.joint(parent, "grave." + this.type, [pos[0], 0, pos[1]],
            [GY.jitter(rng, lean), yaw, GY.jitter(rng, lean)]);

        var stone = kit.materials.stone;
        var w = GY.range(rng, 0.55, 0.8);   // width
        var d = GY.range(rng, 0.12, 0.18);  // thickness
        var h = GY.range(rng, 0.7, 1.05);   // height
        this.radius = Math.max(w, 0.5) * 0.6;

        // Plinth: low base the stone sits on (half sunk into the ground).
        var plinth = GY.part(this.root, {
            name: "grave.plinth", mesh: kit.meshes.cube,
            at: [0, -0.05, 0], offset: [0, 0.075, 0],
            scale: [w * 1.25, 0.15, Math.max(0.35, d * 2.4)],
            color: this.color.map(function (c) { return c * 0.85; }), material: stone
        });
        var top = [0, 0.15, 0];   // where the stone stands, in plinth space

        if (this.type === "headstone") {
            // slab (joint at its base) -> rounded cap at the slab's top edge
            var slab = GY.part(plinth, {
                name: "grave.slab", mesh: kit.meshes.cube, at: top,
                offset: [0, h * 0.5, 0], scale: [w, h, d],
                color: this.color, material: stone
            });
            // A cylinder lying on its side (Rx 90° turns its +Y into +Z) makes
            // the round top. Its center sits on the slab's top edge.
            GY.part(slab, {
                name: "grave.cap", mesh: kit.meshes.cylinder(1, 16),
                at: [0, h, 0], rot: [90, 0, 0],
                scale: [w * 0.5, d, w * 0.5],
                color: this.color, material: stone
            });
            // Engraved plaque: a dark, very thin box on the front face.
            GY.part(slab, {
                name: "grave.plaque", mesh: kit.meshes.cube,
                at: [0, h * 0.55, d * 0.5 + 0.004],
                scale: [w * 0.6, h * 0.35, 0.01],
                color: [0.18, 0.18, 0.2], material: kit.materials.hollow
            });
        } else if (this.type === "cross") {
            // post -> crossbar (child, so it follows the post's lean)
            var postH = h + 0.35;
            var post = GY.part(plinth, {
                name: "grave.post", mesh: kit.meshes.cube, at: top,
                offset: [0, postH * 0.5, 0], scale: [0.14, postH, 0.14],
                color: this.color, material: stone
            });
            GY.part(post, {
                name: "grave.crossbar", mesh: kit.meshes.cube,
                at: [0, postH * 0.72, 0], scale: [w * 0.9, 0.13, 0.14],
                rot: [0, 0, GY.jitter(rng, 6)],
                color: this.color, material: stone
            });
        } else if (this.type === "obelisk") {
            // block -> shaft -> pyramid. 4-sided cylinders turned 45° about Y
            // give square cross-sections that line up with the block.
            var block = GY.part(plinth, {
                name: "grave.block", mesh: kit.meshes.cube, at: top,
                offset: [0, 0.18, 0], scale: [0.45, 0.36, 0.45],
                color: this.color, material: stone
            });
            var shaftLen = h + 0.6;
            var shaft = GY.limb(kit, block, {
                name: "grave.shaft", len: shaftLen, r: 0.2, taper: 0.7, segments: 4,
                at: [0, 0.36, 0], rot: [0, 45, 0],
                color: this.color, material: stone
            });
            GY.limb(kit, shaft, {
                name: "grave.pyramid", len: 0.25, r: shaft.r1, taper: 0.0, segments: 4,
                at: [0, shaftLen, 0],
                color: this.color, material: stone
            });
            this.radius = 0.45;
        } else {
            // broken: a short jagged stump, plus its snapped-off top lying in
            // the grass in front of it.
            var stumpH = h * GY.range(rng, 0.4, 0.6);
            GY.part(plinth, {
                name: "grave.stump", mesh: kit.meshes.cube, at: top,
                offset: [0, stumpH * 0.5, 0], scale: [w, stumpH, d],
                rot: [0, 0, GY.jitter(rng, 4)],
                color: this.color, material: stone
            });
            GY.part(this.root, {
                name: "grave.fallenPiece", mesh: kit.meshes.cube,
                at: [GY.jitter(rng, 0.2), 0.05, 0.55],
                rot: [84, GY.jitter(rng, 30), 0],
                scale: [w * 0.95, h * 0.5, d],
                color: this.color, material: stone
            });
        }

        // Dirt mound over the grave, in front of the stone (+Z = front).
        GY.part(this.root, {
            name: "grave.mound", mesh: kit.meshes.sphere,
            at: [0, -0.02, 0.95],
            scale: [w * 0.65, 0.14, 0.75],
            color: [0.33, 0.27, 0.2], material: kit.materials.dirt
        });
    }
}

// ===========================================================================
// SPIKED FENCE — side (J) -> pillar / panel (J) -> rails, bars -> spikes
// ===========================================================================
//
// One side of the fence is built along its own local +X axis (with local +Z
// pointing into the room). The four sides are the same code, each hung off a
// side joint that sits at one corner and is turned 0/-90/180/90 degrees about
// Y. That is the hierarchy doing the work: build one wall, rotate it 4 times.
class SpikedFence {
    constructor(kit, parent, size, rng, opts) {
        this.kit = kit;
        this.rng = rng;
        this.o = opts;
        this.colliders = [];   // [minX, minZ, maxX, maxZ] in room space

        var h = size / 2;
        var sides = [
            { name: "north", corner: [-h, -h], yaw: 0 },
            { name: "east", corner: [h, -h], yaw: -90 },
            { name: "south", corner: [h, h], yaw: 180 },
            { name: "west", corner: [-h, h], yaw: 90 }
        ];

        for (var i = 0; i < sides.length; i++) {
            var sd = sides[i];
            var side = GY.joint(parent, "fence." + sd.name, [sd.corner[0], 0, sd.corner[1]], [0, sd.yaw, 0]);

            // Pieces of solid fence along this side (a gate splits it in two).
            var spans = [[0, size]];
            if (opts.gates.indexOf(sd.name) !== -1) {
                var gw = Math.min(opts.gateWidth, size - 2);
                spans = [[0, (size - gw) / 2], [(size + gw) / 2, size]];
            }

            for (var k = 0; k < spans.length; k++) {
                this.buildSpan(side, spans[k][0], spans[k][1], spans[k][1] !== size);
                this.addCollider(sd, spans[k][0], spans[k][1]);
            }
        }
    }

    // Convert a span along a side into a thin room-space box for collisions.
    addCollider(sd, a, b) {
        var rad = sd.yaw * Transform.deg2Rad;
        // Local +X of this side in room space (Ry maps +X to (cos, 0, -sin)).
        var dx = Math.cos(rad), dz = -Math.sin(rad);
        var x0 = sd.corner[0] + dx * a, z0 = sd.corner[1] + dz * a;
        var x1 = sd.corner[0] + dx * b, z1 = sd.corner[1] + dz * b;
        var t = 0.3;
        this.colliders.push([Math.min(x0, x1) - t, Math.min(z0, z1) - t,
            Math.max(x0, x1) + t, Math.max(z0, z1) + t]);
    }

    // Build fence from x = a to x = b along the side. Pillars go at both ends
    // (the far end only if it is a gate edge — otherwise the next side's first
    // pillar is the corner) and roughly every postSpacing in between.
    buildSpan(side, a, b, endPillar) {
        var len = b - a;
        var n = Math.max(1, Math.round(len / this.o.postSpacing));
        var step = len / n;
        for (var i = 0; i < n; i++) {
            var x = a + i * step;
            this.buildPillar(side, x);
            this.buildPanel(side, x, step);
        }
        if (endPillar) this.buildPillar(side, b);
    }

    // Stone pillar: pillar -> cap -> pyramid (each child sits on the parent's top).
    buildPillar(side, x) {
        var kit = this.kit, H = this.o.fenceHeight + 0.3;
        var c = [0.38, 0.37, 0.4];
        var pillar = GY.part(side, {
            name: "fence.pillar", mesh: kit.meshes.cube, at: [x, 0, 0],
            offset: [0, H * 0.5, 0], scale: [0.36, H, 0.36],
            color: c, material: kit.materials.stone
        });
        var cap = GY.part(pillar, {
            name: "fence.cap", mesh: kit.meshes.cube, at: [0, H, 0],
            offset: [0, 0.05, 0], scale: [0.46, 0.1, 0.46],
            color: c, material: kit.materials.stone
        });
        GY.limb(kit, cap, {
            name: "fence.pyramid", len: 0.28, r: 0.3, taper: 0.0, segments: 4,
            at: [0, 0.1, 0], rot: [0, 45, 0],
            color: c, material: kit.materials.stone
        });
    }

    // Panel between two pillars. The panel joint sits at the left pillar; rails
    // and bars are its children, and every bar carries its own spike child.
    buildPanel(side, x, width) {
        var kit = this.kit, rng = this.rng, o = this.o;
        var iron = kit.materials.iron;
        var black = [0.09, 0.09, 0.1];
        var panel = GY.joint(side, "fence.panel", [x, 0, 0]);

        var inner = width - 0.36;            // gap between the pillar faces
        var railLen = inner;
        [0.22, o.fenceHeight - 0.2].forEach(function (y) {
            GY.part(panel, {
                name: "fence.rail", mesh: kit.meshes.cube,
                at: [width * 0.5, y, 0], scale: [railLen, 0.05, 0.05],
                color: black, material: iron
            });
        });

        var bars = Math.max(1, Math.floor(inner / o.barSpacing));
        var gap = inner / bars;
        for (var i = 0; i < bars; i++) {
            if (rng() < 0.04) continue;      // a missing bar here and there
            var bx = 0.18 + gap * (i + 0.5);
            // A few bars are bent a little: the tilt is on the bar's joint,
            // so its spike tilts along with it.
            var bent = rng() < 0.12;
            var bar = GY.limb(kit, panel, {
                name: "fence.bar", len: o.fenceHeight, r: 0.022, taper: 1.0, segments: 5,
                at: [bx, 0, 0],
                rot: bent ? [GY.jitter(rng, 6), 0, GY.jitter(rng, 6)] : [0, 0, 0],
                color: black, material: iron
            });
            // Spike: small collar + cone at the top of its bar.
            var collar = GY.limb(kit, bar, {
                name: "fence.collar", len: 0.05, r: 0.04, taper: 1.0, segments: 6,
                at: [0, o.fenceHeight, 0], color: black, material: iron
            });
            GY.limb(kit, collar, {
                name: "fence.spike", len: 0.24, r: 0.055, taper: 0.0, segments: 4,
                at: [0, 0.05, 0], rot: [0, 45, 0], color: black, material: iron
            });
        }
    }
}

// ===========================================================================
// GRAVEYARD ROOM — ties it all together
// ===========================================================================
class GraveyardRoom {
    constructor(gl, options) {
        var o = this.options = Object.assign({}, GraveyardDefaults, options || {});
        o.size = Math.max(6, o.size);
        var size = this.size = o.size;
        var origin = Array.isArray(o.origin) ? o.origin : [o.origin.x, o.origin.y, o.origin.z];
        this.origin = origin;

        var rng = this.rng = GY.makeRng(o.seed);
        var kit = this.kit = GraveyardKit.get(gl);
        this.time = 0;

        // ---- ROOT: the graveyard ground --------------------------------------
        // The ground is the root Model of the whole room. Its joint sits at
        // the room center; every other piece of the room is a descendant.
        this.root = new Model(GraveyardRoom.createGroundMesh(gl, size + 1.0));
        this.root.transform.setName("graveyard").enableJointFrames();
        this.root.transform.jointTranslation.set(origin[0], origin[1], origin[2]);
        this.root.setColor(0.32, 0.33, 0.27).setMaterial(kit.materials.dirt);

        // ---- fence ------------------------------------------------------------
        this.fence = new SpikedFence(kit, this.root, size, rng, o);
        this.colliders = this.fence.colliders.slice();

        // ---- trees and gravestones ---------------------------------------------
        var counts = graveyardCountsForSize(size, o);
        this.placed = [];
        this.trees = [];
        this.graves = [];

        for (var t = 0; t < counts.trees; t++) {
            var tp = this.findSpot(1.6);
            if (!tp) break;
            var tree = new SpookyTree(kit, this.root, tp, rng);
            this.trees.push(tree);
            this.addCircleCollider(tp, tree.radius + 0.1);
        }

        // Graves mostly face the same way (like rows in a real cemetery) with
        // some random jitter so it doesn't look too tidy.
        var facing = Math.floor(rng() * 4) * 90;
        for (var g = 0; g < counts.graves; g++) {
            var gp = this.findSpot(0.75);
            if (!gp) break;
            var grave = new Gravestone(kit, this.root, gp, rng, facing + GY.jitter(rng, 18));
            this.graves.push(grave);
            this.addCircleCollider(gp, grave.radius * 0.7);
        }

        // ---- lights: a few will-o'-wisps (optional for the scene to use) -------
        this.lights = [];
        var wisps = Math.min(6, 1 + Math.floor(size / 10));
        for (var l = 0; l < wisps; l++) {
            var lx = GY.range(rng, -size * 0.4, size * 0.4);
            var lz = GY.range(rng, -size * 0.4, size * 0.4);
            var light = new Light(LightType.POINT)
                .setPosition(origin[0] + lx, origin[1] + 1.2, origin[2] + lz)
                .setColor(0.35, 1.0, 0.55)
                .setIntensity(1.6)
                .setRange(9.0);
            light.baseY = origin[1] + 1.2;
            light.phase = rng() * 6.28;
            this.lights.push(light);
        }
    }

    // Random spot inside the fence that doesn't overlap anything placed yet.
    // Simple dart throwing: try up to 60 positions, keep the first that fits.
    findSpot(radius) {
        var o = this.options, half = this.size / 2 - 0.9 - radius * 0.6;
        for (var attempt = 0; attempt < 60; attempt++) {
            var x = GY.range(this.rng, -half, half);
            var z = GY.range(this.rng, -half, half);
            // The clear spawn area shrinks in small rooms so there is still
            // space left for trees and graves.
            var clear = Math.min(o.clearRadius, this.size * 0.12);
            if (Math.hypot(x, z) < clear + radius) continue;
            if (this.blocksGate(x, z, radius)) continue;
            var ok = true;
            for (var i = 0; i < this.placed.length; i++) {
                var p = this.placed[i];
                if (Math.hypot(p[0] - x, p[1] - z) < p[2] + radius) { ok = false; break; }
            }
            if (ok) {
                this.placed.push([x, z, radius]);
                return [x, z];
            }
        }
        return null;
    }

    // Keep a walkway clear in front of each gate.
    blocksGate(x, z, radius) {
        var h = this.size / 2, gw = this.options.gateWidth / 2 + radius;
        var g = this.options.gates;
        if (g.indexOf("north") !== -1 && Math.abs(x) < gw && z < -h + 3) return true;
        if (g.indexOf("south") !== -1 && Math.abs(x) < gw && z > h - 3) return true;
        if (g.indexOf("east") !== -1 && Math.abs(z) < gw && x > h - 3) return true;
        if (g.indexOf("west") !== -1 && Math.abs(z) < gw && x < -h + 3) return true;
        return false;
    }

    addCircleCollider(p, r) {
        this.colliders.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
    }

    // Player.getHitbox()-style box ({minX,maxX,minZ,maxZ} in world space).
    collidesWithBox(box) {
        var ox = this.origin[0], oz = this.origin[2];
        for (var i = 0; i < this.colliders.length; i++) {
            var c = this.colliders[i];
            if (box.minX < c[2] + ox && box.maxX > c[0] + ox &&
                box.minZ < c[3] + oz && box.maxZ > c[1] + oz) return true;
        }
        return false;
    }

    update(dt) {
        this.time += dt;
        if (!this.options.animate) return;
        for (var i = 0; i < this.trees.length; i++) this.trees[i].update(this.time);
        for (var l = 0; l < this.lights.length; l++) {
            var light = this.lights[l];
            light.position.y = light.baseY + 0.25 * Math.sin(this.time * 1.3 + light.phase);
            light.intensity = 1.3 + 0.4 * Math.sin(this.time * 2.1 + light.phase * 2);
        }
    }

    // Ground quad with UVs that repeat the dirt texture every 2 units.
    static createGroundMesh(gl, size) {
        var h = size / 2, uv = size / 2;
        return gl.fCreateMeshVAO("graveyard_ground",
            [0, 1, 2, 0, 2, 3],
            [-h, 0, -h, -h, 0, h, h, 0, h, h, 0, -h],
            [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
            [0, 0, 0, uv, uv, uv, uv, 0]);
    }
}
