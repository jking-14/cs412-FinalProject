// zombie/ZombieBVH.js — ZombieBVH (load .bvh motion capture onto the zombie)
//
// Part of the zombie package (one file per class). See ZombieConfig.js for
// the load order.
//
// BVH ("Biovision Hierarchy") is the most common text format for motion
// capture (CMU mocap database, Mixamo, Blender, MotionBuilder, Rokoko...).
// A file has two sections:
//
//   HIERARCHY                       the actor's skeleton
//   ROOT Hips
//   {
//     OFFSET 0 0 0                  joint position in its parent's frame
//     CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
//     JOINT LeftUpLeg
//     {
//       OFFSET 9 0 0
//       CHANNELS 3 Zrotation Xrotation Yrotation
//       ...
//       End Site { OFFSET 0 -2 6 }  tip of the last bone in a chain
//     }
//   }
//   MOTION
//   Frames: 120
//   Frame Time: 0.0333333
//   <one line of numbers per frame, one number per channel, in file order>
//
// Rotation channels are Euler angles in degrees, and the matrix for a joint
// is the product of the rotations IN THE ORDER THE CHANNELS ARE LISTED
// (Zrotation Xrotation Yrotation -> Rz * Rx * Ry).
//
// ---------------------------------------------------------------------------
// Retargeting: why we can't just copy the numbers
// ---------------------------------------------------------------------------
// 1) The actor's skeleton has more bones than the zombie (several spine
//    bones, clavicles, hands, feet, fingers...). We map each zombie joint to
//    one actor bone (ZB_CONFIG.bvhNames) and compute WORLD rotations for the
//    actor first, so the rotation of any bone we skip (e.g. a clavicle) is
//    still folded into the next mapped bone below it.
//
// 2) The rest poses differ. Most captures use a T-pose (arms straight out
//    to the sides), while the zombie's rest pose has the arms hanging down.
//    If we copied the rotations, every arm would end up 90 degrees too low.
//    For each limb joint we compute a constant correction A that turns the
//    zombie's rest bone direction into the actor's rest bone direction, e.g.
//    A(shoulder.L) = rotation taking (0,-1,0) to (1,0,0).
//
//    With G = actor world rotation of a bone and A = its correction, the
//    zombie bone's world rotation must be  G' = G * A  so that it points the
//    same way as the actor's bone. The LOCAL rotation that goes into the
//    zombie joint is then
//        L'(joint) = (G'(parent))^-1 * G'(joint)
//                  = (G(parent) * A(parent))^-1 * G(joint) * A(joint)
//
// 3) The actor is a different size. Root (hips) translation is scaled by
//    zombie hip height / actor hip height.
//
var ZombieBVH = {};

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------
// Returns { joints: [ {name, parent, offset, channels, children, endSite,
// channelStart} ], root, frames: [[...numbers]], frameTime }.
ZombieBVH.parse = function (text) {
    var tok = text.split(/\s+/).filter(function (s) { return s.length > 0; });
    var p = 0;
    function next() { return tok[p++]; }
    function expect(word) {
        var t = next();
        if (t !== word) throw new Error("BVH: expected '" + word + "' but found '" + t + "'");
    }

    var joints = [];
    var channelCount = 0;

    function readJoint(parent) {
        var joint = {
            name: next(), parent: parent, offset: [0, 0, 0], channels: [],
            children: [], endSite: null, channelStart: 0
        };
        joints.push(joint);
        if (parent) parent.children.push(joint);
        expect("{");
        for (;;) {
            var t = next();
            if (t === "OFFSET") {
                joint.offset = [parseFloat(next()), parseFloat(next()), parseFloat(next())];
            } else if (t === "CHANNELS") {
                var n = parseInt(next(), 10);
                joint.channelStart = channelCount;
                for (var i = 0; i < n; i++) joint.channels.push(next());
                channelCount += n;
            } else if (t === "JOINT") {
                readJoint(joint);
            } else if (t === "End") {
                next();                       // "Site"
                expect("{");
                expect("OFFSET");
                joint.endSite = [parseFloat(next()), parseFloat(next()), parseFloat(next())];
                expect("}");
            } else if (t === "}") {
                return joint;
            } else {
                throw new Error("BVH: unexpected token '" + t + "'");
            }
        }
    }

    expect("HIERARCHY");
    expect("ROOT");
    var root = readJoint(null);

    expect("MOTION");
    expect("Frames:");
    var frameCount = parseInt(next(), 10);
    expect("Frame");
    expect("Time:");
    var frameTime = parseFloat(next());

    var frames = [];
    for (var f = 0; f < frameCount; f++) {
        var row = new Array(channelCount);
        for (var c = 0; c < channelCount; c++) row[c] = parseFloat(next());
        if (isNaN(row[channelCount - 1])) break;      // truncated file
        frames.push(row);
    }
    return { joints: joints, root: root, frames: frames, frameTime: frameTime || 1 / 30 };
};

// "mixamorig:LeftUpLeg" -> "leftupleg", "l_thigh" -> "lthigh"
ZombieBVH.normalizeName = function (name) {
    var i = name.lastIndexOf(":");
    if (i !== -1) name = name.substring(i + 1);
    return name.toLowerCase().replace(/[^a-z0-9]/g, "");
};

// For each zombie joint, which actor joint drives it (or null).
ZombieBVH.mapJoints = function (bvh) {
    var byName = {};
    bvh.joints.forEach(function (j) {
        var key = ZombieBVH.normalizeName(j.name);
        if (!byName[key]) byName[key] = j;
    });
    var map = {};
    ZB_CONFIG.skeleton.forEach(function (zj) {
        map[zj.name] = null;
        var candidates = ZB_CONFIG.bvhNames[zj.name] || [];
        for (var i = 0; i < candidates.length; i++) {
            var hit = byName[ZombieBVH.normalizeName(candidates[i])];
            if (hit) { map[zj.name] = hit; break; }
        }
    });
    // The BVH root always drives the hips, whatever it is called.
    if (!map.hips) map.hips = bvh.root;
    return map;
};

// ---------------------------------------------------------------------------
// BVH -> ZombieClip
// ---------------------------------------------------------------------------
// opts:
//   name      clip name
//   loop      loop the clip (default true)
//   inPlace   remove horizontal travel so the zombie walks on the spot
//             (default false; game code usually moves the zombie itself)
//   yaw       extra turn in degrees about Y if the actor faces the wrong way
//   maxFrames only use the first N frames
ZombieBVH.toClip = function (textOrParsed, opts) {
    opts = opts || {};
    var bvh = typeof textOrParsed === "string" ? ZombieBVH.parse(textOrParsed) : textOrParsed;
    var Q = ZB.quat;
    var map = ZombieBVH.mapJoints(bvh);
    var zParent = {};
    ZB_CONFIG.skeleton.forEach(function (zj) { zParent[zj.name] = zj.parent; });

    // ---- rest-pose corrections A (see the top of this file) ----------------
    // The actor's rest pose has no rotations, so a bone's rest direction is
    // just the OFFSET of the joint at its far end.
    function restDirection(bj, zName) {
        // Prefer the actor joint that drives the zombie's child joint (so
        // shoulder.L looks at the actor's forearm), else the first child
        // with a non-zero offset, else the End Site.
        var zChild = ZB_CONFIG.skeleton.filter(function (zj) { return zj.parent === zName; })
            .map(function (zj) { return map[zj.name]; })
            .filter(function (b) { return b && b.parent === bj; })[0];
        var off = zChild ? zChild.offset : null;
        if (!off) {
            for (var i = 0; i < bj.children.length && !off; i++) {
                var o = bj.children[i].offset;
                if (Math.hypot(o[0], o[1], o[2]) > 1e-6) off = o;
            }
        }
        if (!off) off = bj.endSite;
        if (!off || Math.hypot(off[0], off[1], off[2]) < 1e-6) return null;
        return off;
    }
    var A = {};
    ZB_CONFIG.skeleton.forEach(function (zj) {
        A[zj.name] = Q.identity();
        var bj = map[zj.name];
        // Only limbs need it: hips / spine / neck are upright in both rests.
        if (!bj || zj.name === "hips" || zj.name === "spine" || zj.name === "neck") return;
        var dir = restDirection(bj, zj.name);
        if (dir) A[zj.name] = Q.fromTo(ZB_CONFIG.restBoneDirection[zj.name], dir);
    });

    // ---- size: actor hip height -> zombie hip height ------------------------
    // Rest-pose positions of every joint and end site relative to the root;
    // the lowest one is the actor's foot, so -minY is its hip height.
    var minY = 0;
    (function walk(j, base) {
        var pos = j === bvh.root ? [0, 0, 0] : [base[0] + j.offset[0], base[1] + j.offset[1], base[2] + j.offset[2]];
        minY = Math.min(minY, pos[1]);
        if (j.endSite) minY = Math.min(minY, pos[1] + j.endSite[1]);
        j.children.forEach(function (c) { walk(c, pos); });
    })(bvh.root, [0, 0, 0]);
    var actorHip = -minY;
    var zombieHip = ZB_CONFIG.joints.hips[1] * ZB_CONFIG.defaultHeight / ZB_CONFIG.totalHeightPx;
    var scale = actorHip > 1e-6 ? zombieHip / actorHip : 0.01;

    // ---- per frame -----------------------------------------------------------
    var frames = bvh.frames;
    if (opts.maxFrames) frames = frames.slice(0, opts.maxFrames);
    var clip = new ZombieClip(opts.name || "bvh", {
        loop: opts.loop !== undefined ? opts.loop : true,
        interpolation: "linear",
        meta: { source: "bvh", frameTime: bvh.frameTime, frames: frames.length, mapping: {} }
    });
    ZB_CONFIG.skeleton.forEach(function (zj) {
        clip.meta.mapping[zj.name] = map[zj.name] ? map[zj.name].name : null;
    });

    var yawQ = Q.fromAxisAngle(0, 1, 0, opts.yaw || 0);
    var first = null;

    frames.forEach(function (row, f) {
        var t = f * bvh.frameTime;
        var G = new Map();          // actor joint -> world rotation (quat)
        var rootPos = null;

        // Position channels (only on the root, normally) REPLACE the OFFSET,
        // the same way most BVH readers treat them.
        // Forward kinematics on rotations only (parents come before children
        // in bvh.joints, because that's the order they were read in).
        bvh.joints.forEach(function (j) {
            var local = Q.identity();
            var pos = [j.offset[0], j.offset[1], j.offset[2]];
            j.channels.forEach(function (ch, k) {
                var v = row[j.channelStart + k];
                switch (ch.toLowerCase()) {
                    case "xposition": pos[0] = v; break;
                    case "yposition": pos[1] = v; break;
                    case "zposition": pos[2] = v; break;
                    // Multiply in channel order: Rz * Rx * Ry for "Z X Y".
                    case "xrotation": local = Q.mul(local, Q.fromAxisAngle(1, 0, 0, v)); break;
                    case "yrotation": local = Q.mul(local, Q.fromAxisAngle(0, 1, 0, v)); break;
                    case "zrotation": local = Q.mul(local, Q.fromAxisAngle(0, 0, 1, v)); break;
                }
            });
            if (j === bvh.root) {
                G.set(j, Q.mul(yawQ, local));
                rootPos = Q.rotate(yawQ, pos);
            } else {
                G.set(j, Q.mul(G.get(j.parent), local));
            }
        });

        // Retarget every mapped zombie joint.
        ZB_CONFIG.skeleton.forEach(function (zj) {
            var bj = map[zj.name];
            if (!bj) return;
            // Nearest MAPPED zombie ancestor (normally the direct parent).
            var pName = zParent[zj.name];
            while (pName && !map[pName]) pName = zParent[pName];
            var gThis = Q.mul(G.get(bj), A[zj.name]);
            var gParent = pName ? Q.mul(G.get(map[pName]), A[pName]) : Q.identity();
            clip.addRotationKey(zj.name, t, Q.mul(Q.inverse(gParent), gThis));
        });

        // Root: scale to the zombie and measure from the floor / start point.
        if (!first) first = rootPos;
        clip.addRootKey(t, [
            opts.inPlace ? 0 : (rootPos[0] - first[0]) * scale,
            (rootPos[1] - actorHip) * scale,
            opts.inPlace ? 0 : (rootPos[2] - first[2]) * scale
        ]);
    });

    clip.duration = frames.length * bvh.frameTime;
    if (!clip.loop) clip.duration = (frames.length - 1) * bvh.frameTime;
    return clip.finalize();
};
