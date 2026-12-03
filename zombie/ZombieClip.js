// zombie/ZombieClip.js — class ZombieClip (one motion: keyframes or mocap frames)
//
// Part of the zombie package (one file per class). See ZombieConfig.js for
// the load order.
//
// A clip is a set of TRACKS, one per joint, plus an optional ROOT track:
//
//   rotation track   joint name -> times[] + quaternions[]   (relative to
//                    the joint's rest pose, in the joint's parent frame)
//   root track       times[] + [x, y, z] offsets in meters, added to the
//                    hips' rest position (bob, sway, or real travel)
//
// Each track can have its own key times, so a hand-made clip only needs keys
// for the joints it actually moves, while motion capture has a key for every
// joint on every frame. Sampling a clip at time t finds the two keys around
// t on each track and SLERPs between them (quaternions; see ZombieHelpers.js).
//
// There are three ways to make a clip:
//
// 1) ZombieClip.fromKeyframes({...})  hand-authored poses (sparse)
//      {
//        name: "wave", loop: true, duration: 2.0,      // duration optional
//        interpolation: "smooth",                      // or "linear"
//        order: "XYZ",                                 // Euler order of the data
//        keys: [
//          { time: 0.0, root: [0, 0, 0], pose: { "shoulder.R": [-170, 0, 0] } },
//          { time: 1.0, pose: { "shoulder.R": [-170, 0, -30], "neck": [0, 20, 0] } }
//        ]
//      }
//
// 2) ZombieClip.fromFrames({...})  dense, motion-capture style arrays
//      {
//        name: "capture01", fps: 30, loop: false,
//        order: "ZXY",                 // how the Euler numbers were recorded
//        joints: ["hips", "spine", "neck", "shoulder.L", ...],  // column order
//        hasRoot: true,                // each frame starts with root x, y, z
//        rotationFormat: "euler",      // or "quat" (4 numbers per joint)
//        frames: [
//          [ rootX, rootY, rootZ,  hipsX, hipsY, hipsZ,  spineX, spineY, spineZ, ... ],
//          ...                         // one row per frame
//        ]
//      }
//    Euler values are ALWAYS listed as (x, y, z) degrees; `order` only says
//    in which order they are multiplied (e.g. "ZXY" = Rz * Rx * Ry).
//
// 3) ZombieBVH.toClip(bvhText)  a standard .bvh motion-capture file, with the
//    joints renamed and retargeted onto the zombie (see ZombieBVH.js).
//
class ZombieClip {
    constructor(name, opts) {
        opts = opts || {};
        this.name = name || "clip";
        this.loop = opts.loop !== undefined ? !!opts.loop : true;
        // "smooth" eases in and out of every key (good for hand-made poses
        // with few keys). "linear" is constant speed (right for mocap, where
        // keys are already 1/30 s apart).
        this.interpolation = opts.interpolation || "linear";
        this.duration = opts.duration || 0;
        this.tracks = {};        // joint name -> { times: [], values: [quat] }
        this.rootTrack = null;   // { times: [], values: [[x,y,z]] }
        this.meta = opts.meta || {};
    }

    addRotationKey(joint, time, quat) {
        var tr = this.tracks[joint] || (this.tracks[joint] = { times: [], values: [] });
        tr.times.push(time);
        tr.values.push(ZB.quat.normalize(quat));
        return this;
    }

    addRootKey(time, pos) {
        var tr = this.rootTrack || (this.rootTrack = { times: [], values: [] });
        tr.times.push(time);
        tr.values.push([pos[0], pos[1], pos[2]]);
        return this;
    }

    // Sort keys and work out the duration (call after adding keys).
    finalize() {
        var maxT = 0;
        var all = Object.keys(this.tracks).map(function (k) { return this.tracks[k]; }, this);
        if (this.rootTrack) all.push(this.rootTrack);
        all.forEach(function (tr) {
            var order = tr.times.map(function (t, i) { return i; })
                .sort(function (a, b) { return tr.times[a] - tr.times[b]; });
            tr.times = order.map(function (i) { return tr.times[i]; });
            tr.values = order.map(function (i) { return tr.values[i]; });
            maxT = Math.max(maxT, tr.times[tr.times.length - 1]);
        });
        if (!this.duration || this.duration < maxT) this.duration = maxT;
        return this;
    }

    jointNames() { return Object.keys(this.tracks); }

    // -----------------------------------------------------------------------
    // Sampling
    // -----------------------------------------------------------------------
    // Returns { rotations: { joint: quat }, root: [x,y,z] | null } at time t
    // (seconds). Looping clips wrap t into [0, duration).
    sample(t) {
        if (this.loop && this.duration > 0) {
            t = t % this.duration;
            if (t < 0) t += this.duration;
        } else {
            t = Math.max(0, Math.min(this.duration, t));
        }
        var out = { rotations: {}, root: null };
        for (var name in this.tracks) {
            out.rotations[name] = this._sampleTrack(this.tracks[name], t, true);
        }
        if (this.rootTrack) out.root = this._sampleTrack(this.rootTrack, t, false);
        return out;
    }

    // Find the keys a and b around t and blend them.
    _sampleTrack(tr, t, isQuat) {
        var times = tr.times, vals = tr.values, n = times.length;
        var a, b, alpha;
        if (n === 1 || t <= times[0]) {
            if (n > 1 && this.loop && times[0] > 0) {
                // Before the first key of a looping clip: blend in from the
                // last key (the clip wraps around).
                a = n - 1; b = 0;
                var gapBefore = (this.duration - times[n - 1]) + times[0];
                alpha = gapBefore > 0 ? (t + this.duration - times[n - 1]) / gapBefore : 1;
            } else {
                return vals[0];
            }
        } else if (t >= times[n - 1]) {
            if (this.loop && this.duration > times[n - 1]) {
                // After the last key of a looping clip: blend towards the
                // first key so the loop has no pop.
                a = n - 1; b = 0;
                var gap = (this.duration - times[n - 1]) + times[0];
                alpha = (t - times[n - 1]) / gap;
            } else {
                return vals[n - 1];
            }
        } else {
            // Binary search for the last key with time <= t.
            var lo = 0, hi = n - 1;
            while (hi - lo > 1) {
                var mid = (lo + hi) >> 1;
                if (times[mid] <= t) lo = mid; else hi = mid;
            }
            a = lo; b = hi;
            alpha = (t - times[a]) / (times[b] - times[a]);
        }
        if (this.interpolation === "smooth") alpha = alpha * alpha * (3 - 2 * alpha); // smoothstep
        return isQuat ? ZB.quat.slerp(vals[a], vals[b], alpha) : ZB.vec.lerp(vals[a], vals[b], alpha);
    }

    // -----------------------------------------------------------------------
    // Builders
    // -----------------------------------------------------------------------
    static fromKeyframes(def) {
        var clip = new ZombieClip(def.name, {
            loop: def.loop, duration: def.duration,
            interpolation: def.interpolation || "smooth", meta: def.meta
        });
        var order = def.order || "XYZ";
        def.keys.forEach(function (key) {
            for (var joint in key.pose || {}) {
                clip.addRotationKey(joint, key.time, ZB.quat.fromEuler(key.pose[joint], order));
            }
            if (key.root) clip.addRootKey(key.time, key.root);
        });
        return clip.finalize();
    }

    static fromFrames(def) {
        var fps = def.fps || 30;
        var clip = new ZombieClip(def.name, {
            loop: def.loop, interpolation: def.interpolation || "linear", meta: def.meta
        });
        var order = def.order || "XYZ";
        var isQuat = def.rotationFormat === "quat";
        var stride = isQuat ? 4 : 3;
        def.frames.forEach(function (row, f) {
            var t = f / fps, c = 0;
            if (def.hasRoot) { clip.addRootKey(t, [row[0], row[1], row[2]]); c = 3; }
            def.joints.forEach(function (joint) {
                var q = isQuat
                    ? [row[c], row[c + 1], row[c + 2], row[c + 3]]
                    : ZB.quat.fromEuler([row[c], row[c + 1], row[c + 2]], order);
                clip.addRotationKey(joint, t, q);
                c += stride;
            });
        });
        // A looping capture wraps from the last frame back to the first in
        // one frame time.
        clip.duration = def.frames.length / fps;
        if (!clip.loop) clip.duration = (def.frames.length - 1) / fps;
        return clip.finalize();
    }
}
