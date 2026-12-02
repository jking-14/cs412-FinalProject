// dungeon/DungeonHelpers.js — the DG helper namespace (rng, joints, parts, limbs)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// These are the same building blocks the graveyard package uses (GY), copied
// into their own namespace so the dungeon can be loaded without the graveyard.

var DG = {};

// ---------------------------------------------------------------------------
// Random numbers
// ---------------------------------------------------------------------------

// Seeded mulberry32 generator: the same seed always gives the same dungeon.
// Each call scrambles a 32-bit counter with shifts / xors / multiplies and
// divides by 2^32 to get a number in [0, 1), just like Math.random().
DG.makeRng = function (seed) {
    if (seed === null || seed === undefined || isNaN(seed)) return Math.random;
    var a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

DG.range = function (rng, lo, hi) { return lo + (hi - lo) * rng(); };
DG.jitter = function (rng, amount) { return (rng() * 2 - 1) * amount; };
DG.pick = function (rng, list) { return list[Math.floor(rng() * list.length)]; };
DG.chance = function (rng, p) { return rng() < p; };

// Multiply an [r, g, b] color by a number (used for darker / lighter shades).
DG.shade = function (c, k) { return [c[0] * k, c[1] * k, c[2] * k]; };

// ---------------------------------------------------------------------------
// Hierarchy building blocks
// ---------------------------------------------------------------------------

// Link a child under a parent. Either side can be a Model (has a mesh and is
// drawn) or a bare Transform (a "joint" / group node that is never drawn but
// still passes its frame down to its children).
DG.link = function (parent, child) {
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
// Joints are where things bend or swing — rotate a joint and everything below
// it in the hierarchy follows.
//   at  = [x, y, z] position in the parent's joint frame
//   rot = [x, y, z] rotation in degrees (applied X, then Y, then Z)
DG.joint = function (parent, name, at, rot) {
    var j = new Transform().setName(name).enableJointFrames();
    if (at) j.jointTranslation.set(at[0], at[1], at[2]);
    if (rot) j.jointRotation.set(rot[0], rot[1], rot[2]);
    return DG.link(parent, j);
};

// A visible PART. Every part follows the same convention:
//   * the part's JOINT (pivot) sits where it attaches to its parent (`at`, `rot`),
//   * the MESH is placed inside that joint frame with `offset` and `scale`.
// Children inherit only the joint frame, never the mesh scale, so a long thin
// shelf board does not squash the jars that sit on it.
DG.part = function (parent, o) {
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
    return DG.link(parent, m);
};

// A BOX part whose joint is at the CENTER OF ITS BOTTOM face, so a child at
// (0, h, 0) sits exactly on top of it. Most furniture is stacked this way.
//   size = [width, height, depth]
DG.box = function (kit, parent, o) {
    var s = o.size;
    var part = DG.part(parent, {
        name: o.name, mesh: kit.meshes.cube, at: o.at, rot: o.rot, fixed: o.fixed,
        offset: [o.offset ? o.offset[0] : 0, s[1] * 0.5 + (o.offset ? o.offset[1] : 0),
            o.offset ? o.offset[2] : 0],
        scale: s, color: o.color, material: o.material
    });
    part.size = s;
    return part;
};

// A LIMB: a (tapered) cylinder whose joint is at its BASE and that grows
// along its local +Y. A child attached at (0, len, 0) sits exactly at its tip,
// which is how posts, bars, handles and roots are chained together.
DG.limb = function (kit, parent, o) {
    var part = DG.part(parent, {
        name: o.name,
        mesh: kit.meshes.cylinder(o.taper === undefined ? 1 : o.taper, o.segments || 8),
        at: o.at, rot: o.rot,
        offset: [0, o.len * 0.5, 0],
        scale: [o.r, o.len, o.r * (o.flatten || 1)],
        color: o.color, material: o.material
    });
    part.len = o.len;
    return part;
};

// World position of a node's joint (after the whole chain above it is
// updated). Used to put a Light exactly where a lantern's flame is.
DG.worldPosition = function (node, out) {
    var t = node.transform || node;
    t.updateMatrix();
    var m = t.getJointMatrix();
    out = out || new Vector3();
    out.set(m[12], m[13], m[14]);
    return out;
};

// ---------------------------------------------------------------------------
// Wall frames
// ---------------------------------------------------------------------------
//
// Every wall prop (cell, cabinet, rail, ...) is built in a WALL FRAME:
//   local +X runs along the wall, local +Z points into the room,
//   local +Y is up, and z = 0 is the inside face of the wall.
// The four sides are just that frame turned about Y:
//
//   side    yaw   wall sits at     (local +X, local +Z in room space)
//   north     0   z = -h           (+X, +Z)
//   east    -90   x = +h           (+Z, -X)
//   south   180   z = +h           (-X, -Z)
//   west     90   x = -h           (-Z, +X)
//
// Ry(yaw) turns local +X into (cos, 0, -sin) and local +Z into (sin, 0, cos).
DG.SIDES = {
    north: { yaw: 0 },
    east: { yaw: -90 },
    south: { yaw: 180 },
    west: { yaw: 90 }
};
DG.SIDE_NAMES = ["north", "east", "south", "west"];

// Room-space point (x, z) of wall-frame point (u, w) on `side`, where the
// wall's inside face is `half` units from the room center.
DG.wallToRoom = function (side, half, u, w) {
    var r = DG.SIDES[side].yaw * Math.PI / 180;
    var ax = Math.cos(r), az = -Math.sin(r);   // local +X
    var nx = Math.sin(r), nz = Math.cos(r);    // local +Z (into the room)
    return [-nx * half + ax * u + nx * w, -nz * half + az * u + nz * w];
};

// Room-space AABB [minX, minZ, maxX, maxZ] of the wall-frame rectangle
// u in [u0, u1], w in [w0, w1] on `side`.
DG.wallRectToRoom = function (side, half, u0, u1, w0, w1) {
    var a = DG.wallToRoom(side, half, u0, w0);
    var b = DG.wallToRoom(side, half, u1, w1);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
};
