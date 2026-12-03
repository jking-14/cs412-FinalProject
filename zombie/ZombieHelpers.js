// zombie/ZombieHelpers.js — the ZB helper namespace (rng, joints, parts, quaternions)
//
// Part of the zombie package (one file per class). See ZombieConfig.js for
// the load order.
//
// The hierarchy helpers (link / joint / part) are the same building blocks
// the graveyard (GY) and dungeon (DG) packages use, copied into their own
// namespace so the zombie can be loaded on its own. The quaternion helpers
// are new: motion capture needs them to blend rotations smoothly.

var ZB = {};

// ---------------------------------------------------------------------------
// Random numbers
// ---------------------------------------------------------------------------

// Seeded mulberry32 generator (same one as GY.makeRng / DG.makeRng), so the
// procedural texture comes out the same every time for a given seed.
ZB.makeRng = function (seed) {
    if (seed === null || seed === undefined || isNaN(seed)) return Math.random;
    var a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

// ---------------------------------------------------------------------------
// Hierarchy building blocks
// ---------------------------------------------------------------------------

// Link a child under a parent. Either side can be a Model (has a mesh and is
// drawn) or a bare Transform (a JOINT: never drawn, but it still passes its
// frame down to its children).
ZB.link = function (parent, child) {
    var parentT = parent.transform || parent;
    if (child.transform) {
        // Shader.drawSubtree draws node.renderable, so a Model registers
        // itself on its own transform.
        child.transform.renderable = child;
        parentT.addChild(child.transform);
    } else {
        parentT.addChild(child);
    }
    return child;
};

// A JOINT: an invisible Transform that only holds a position and rotation.
// Every joint the animation system drives is one of these.
//   at  = [x, y, z] position in the parent's joint frame (meters)
//   rot = [x, y, z] Euler rotation in degrees (Transform's Rx*Ry*Rz order)
ZB.joint = function (parent, name, at, rot) {
    var j = new Transform().setName(name).enableJointFrames();
    if (at) j.jointTranslation.set(at[0], at[1], at[2]);
    if (rot) j.jointRotation.set(rot[0], rot[1], rot[2]);
    return ZB.link(parent, j);
};

// A visible PART. Same convention as GY.part / DG.part:
//   * the part's own joint sits at `at` in its parent's frame,
//   * the MESH is placed inside that frame with meshOffset / meshScale.
// Children inherit only the joint frame, never the mesh offset or scale.
// For the zombie every part hangs off a named joint with at = [0,0,0], so the
// part simply "rides along" with its joint and `offset` slides the box so
// that the joint ends up at the right spot on the box (top of an arm, bottom
// of the head, ...).
ZB.part = function (parent, o) {
    var m = new Model(o.mesh);
    m.transform.setName(o.name || "part").enableJointFrames();
    if (o.at) m.transform.jointTranslation.set(o.at[0], o.at[1], o.at[2]);
    if (o.rot) m.transform.jointRotation.set(o.rot[0], o.rot[1], o.rot[2]);
    m.transform.setMeshFrame(
        new Vector3(o.offset ? o.offset[0] : 0, o.offset ? o.offset[1] : 0, o.offset ? o.offset[2] : 0),
        new Vector3(o.scale ? o.scale[0] : 1, o.scale ? o.scale[1] : 1, o.scale ? o.scale[2] : 1)
    );
    if (o.color) m.setColor(o.color[0], o.color[1], o.color[2]);
    if (o.material) m.setMaterial(o.material);
    return ZB.link(parent, m);
};

// ---------------------------------------------------------------------------
// Quaternions
// ---------------------------------------------------------------------------
//
// A quaternion is stored as an array [x, y, z, w]. A rotation of angle θ
// about the unit axis a is  q = [a*sin(θ/2), cos(θ/2)].
//
// Why use them for animation? Interpolating Euler angles component by
// component takes strange, wobbly paths and breaks near gimbal lock.
// Spherical linear interpolation (slerp) between two quaternions always
// takes the shortest, constant-speed path between the two orientations,
// which is exactly what blending motion-capture frames needs. The rig still
// stores Euler angles on each Transform (that is what Transform.updateMatrix
// reads), so we convert back with ZB.quat.toEulerXYZ at the very end.
//
// Multiplication order matches matrices: ZB.quat.mul(a, b) is the rotation
// "a * b", i.e. b is applied first, then a (same as the matrix A * B).

ZB.quat = {};

ZB.quat.identity = function () { return [0, 0, 0, 1]; };

ZB.quat.fromAxisAngle = function (ax, ay, az, deg) {
    var h = deg * Math.PI / 360;          // half angle in radians
    var s = Math.sin(h);
    return [ax * s, ay * s, az * s, Math.cos(h)];
};

ZB.quat.mul = function (a, b) {
    return [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
};

// For a unit quaternion the inverse is the conjugate.
ZB.quat.inverse = function (q) { return [-q[0], -q[1], -q[2], q[3]]; };

ZB.quat.normalize = function (q) {
    var l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};

// Rotate a vector [x, y, z] by q (computes q * v * q^-1).
ZB.quat.rotate = function (q, v) {
    var p = ZB.quat.mul(ZB.quat.mul(q, [v[0], v[1], v[2], 0]), ZB.quat.inverse(q));
    return [p[0], p[1], p[2]];
};

// Spherical linear interpolation from a (t = 0) to b (t = 1).
ZB.quat.slerp = function (a, b, t) {
    var bx = b[0], by = b[1], bz = b[2], bw = b[3];
    var cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
    // q and -q are the same rotation; flip b so we take the SHORT way round.
    if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    var k0, k1;
    if (cos > 0.9995) {
        // Nearly identical: plain lerp is accurate and avoids dividing by ~0.
        k0 = 1 - t; k1 = t;
    } else {
        var theta = Math.acos(cos), s = Math.sin(theta);
        k0 = Math.sin((1 - t) * theta) / s;
        k1 = Math.sin(t * theta) / s;
    }
    return ZB.quat.normalize([
        k0 * a[0] + k1 * bx, k0 * a[1] + k1 * by,
        k0 * a[2] + k1 * bz, k0 * a[3] + k1 * bw
    ]);
};

// Euler angles (degrees) -> quaternion, for ANY rotation order.
// `order` lists the axes in the order the MATRICES are multiplied, so
// "XYZ" means R = Rx * Ry * Rz (this project's Transform order) and "ZXY"
// means R = Rz * Rx * Ry (the usual BVH channel order). `deg` is always
// given as [x, y, z] no matter what the order is.
ZB.quat.fromEuler = function (deg, order) {
    order = (order || "XYZ").toUpperCase();
    var axisQ = {
        X: ZB.quat.fromAxisAngle(1, 0, 0, deg[0]),
        Y: ZB.quat.fromAxisAngle(0, 1, 0, deg[1]),
        Z: ZB.quat.fromAxisAngle(0, 0, 1, deg[2])
    };
    var q = ZB.quat.identity();
    for (var i = 0; i < order.length; i++) q = ZB.quat.mul(q, axisQ[order[i]]);
    return q;
};

// Quaternion -> Euler degrees [x, y, z] in the Transform's XYZ order
// (R = Rx(a) * Ry(b) * Rz(c)), so the result can go straight into
// transform.jointRotation.
//
// Writing out Rx(a) * Ry(b) * Rz(c) gives these matrix entries:
//     m02 =  sin b
//     m12 = -sin a cos b        m22 = cos a cos b
//     m01 = -cos b sin c        m00 = cos b cos c
// so  b = asin(m02),  a = atan2(-m12, m22),  c = atan2(-m01, m00).
// When cos b ~ 0 (gimbal lock) a and c spin about the same axis; we put all
// of it into a and set c = 0.
ZB.quat.toEulerXYZ = function (q) {
    var x = q[0], y = q[1], z = q[2], w = q[3];
    var m00 = 1 - 2 * (y * y + z * z);
    var m01 = 2 * (x * y - z * w);
    var m02 = 2 * (x * z + y * w);
    var m11 = 1 - 2 * (x * x + z * z);
    var m12 = 2 * (y * z - x * w);
    var m21 = 2 * (y * z + x * w);
    var m22 = 1 - 2 * (x * x + y * y);
    var r2d = 180 / Math.PI;
    var b = Math.asin(Math.max(-1, Math.min(1, m02)));
    if (Math.abs(m02) < 0.99999) {
        return [Math.atan2(-m12, m22) * r2d, b * r2d, Math.atan2(-m01, m00) * r2d];
    }
    return [Math.atan2(m21, m11) * r2d, b * r2d, 0];
};

// Shortest-arc rotation that turns unit vector `from` into unit vector `to`.
ZB.quat.fromTo = function (from, to) {
    var f = ZB.vec.normalize(from), t = ZB.vec.normalize(to);
    var d = f[0] * t[0] + f[1] * t[1] + f[2] * t[2];
    if (d < -0.999999) {
        // Opposite vectors: rotate 180 degrees about any perpendicular axis.
        var axis = Math.abs(f[0]) < 0.9 ? ZB.vec.cross([1, 0, 0], f) : ZB.vec.cross([0, 1, 0], f);
        axis = ZB.vec.normalize(axis);
        return [axis[0], axis[1], axis[2], 0];
    }
    var c = ZB.vec.cross(f, t);
    return ZB.quat.normalize([c[0], c[1], c[2], 1 + d]);
};

ZB.vec = {};
ZB.vec.cross = function (a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
};
ZB.vec.normalize = function (v) {
    var l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
};
ZB.vec.lerp = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};
