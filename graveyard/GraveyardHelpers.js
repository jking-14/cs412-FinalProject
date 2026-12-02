// graveyard/GraveyardHelpers.js — the GY helper namespace (rng, joints, parts, limbs)
//
// Part of the graveyard package (one file per class). Load order:
//   GraveyardConfig.js, GraveyardHelpers.js, GraveyardKit.js, SpookyTree.js,
//   Gravestone.js, SpikedFence.js, GraveyardRoom.js

// ---------------------------------------------------------------------------
// Small helpers shared by every builder in this file
// ---------------------------------------------------------------------------
var GY = {};

// Seeded mulberry32 random generator (same algorithm Tree.makeRng uses), so a
// given seed always produces the same graveyard.
//main thing to understand is that seed >>> 0 turns it
//into a 32-bit unsigned integer, we then add a really big number to it
//and then use | 0 to turn it into a 32-bit signed integer,
//then we use Math.imul to multiply (a ^ (a >>> 15)) by (1 | a)
//again just so you know | is the or bitwise operator and >>> is the unsigned right shift operator.
//(t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; is just a series of bitwise operations to further scramble the bits of t.
//Finally, we divide by 4294967296 = 2^32 to get a number in the range [0, 1), which is needed for Math.random.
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
// dir.clone().normalize() is used to make sure that the direction vector
// is a unit vector 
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
