// zombie/ZombieAnimations.js — ZombieAnimations (sample clips for the zombie)
//
// Part of the zombie package (one file per class). See ZombieConfig.js for
// the load order.
//
// These clips show the two in-code ways to feed motion to the rig:
//   shamble / idle / lunge   ZombieClip.fromKeyframes  (a few hand-made poses)
//   deathFall                ZombieClip.fromFrames     (a dense array with one
//                                                       row per frame, the same
//                                                       layout as mocap data)
// The third way, a real .bvh capture, is in zombie/sample_mocap.bvh and is
// loaded by zombieTest.html with ZombieBVH.toClip.
//
// All rotations are Euler degrees [x, y, z] relative to the rest pose (see
// the sign cheat sheet at the top of ZombieModel.js). Root offsets are
// meters, added to the hips' rest position.
//
var ZombieAnimations = {};

// ---------------------------------------------------------------------------
// SHAMBLE: the zombie walk. 1.6 s loop, two steps.
// ---------------------------------------------------------------------------
// The left leg takes a normal (if stiff) step and lifts high on its swing.
// The right leg is "the bad leg": it swings with almost no knee bend and is
// turned out, so it drags. The arms stay held out in front and sway out of
// phase with the legs, the spine is hunched forward and twists against the
// step, and the head lolls to one side. The root bobs down on each heavy
// footfall and sways side to side over the planted foot.
//
// To walk around, game code moves zombie.root forward at about
// meta.walkSpeed meters per second (this clip is "in place").
ZombieAnimations.shamble = function () {
    return ZombieClip.fromKeyframes({
        name: "shamble", loop: true, duration: 1.6,
        interpolation: "smooth",
        meta: { walkSpeed: 0.55 },
        keys: [
            {   // 0.0 s: LEFT foot lands in front, right leg trails behind
                time: 0.0, root: [0.025, -0.05, 0],
                pose: {
                    hips: [0, -4, 0],
                    spine: [14, -6, 3], neck: [8, 10, -14],
                    "shoulder.L": [-84, 0, 6], "elbow.L": [-8, 0, 0],
                    "shoulder.R": [-94, 0, -4], "elbow.R": [-14, 0, 0],
                    "hip.L": [-22, 0, 2], "knee.L": [6, 0, 0],
                    "hip.R": [16, 8, -4], "knee.R": [12, 0, 0]
                }
            },
            {   // 0.4 s: the bad right leg drags through, stiff and low
                time: 0.4, root: [0.01, 0.0, 0],
                pose: {
                    hips: [0, 0, 0],
                    spine: [16, 0, -2], neck: [12, 4, -10],
                    "shoulder.L": [-90, 0, 4], "elbow.L": [-12, 0, 0],
                    "shoulder.R": [-86, 0, -8], "elbow.R": [-8, 0, 0],
                    "hip.L": [0, 0, 2], "knee.L": [3, 0, 0],
                    "hip.R": [-4, 10, -5], "knee.R": [16, 0, 0]
                }
            },
            {   // 0.8 s: RIGHT foot lands in front, left leg trails behind
                time: 0.8, root: [-0.025, -0.065, 0],
                pose: {
                    hips: [0, 5, 0],
                    spine: [15, 6, -3], neck: [8, -4, -16],
                    "shoulder.L": [-95, 0, 8], "elbow.L": [-14, 0, 0],
                    "shoulder.R": [-82, 0, -2], "elbow.R": [-6, 0, 0],
                    "hip.L": [18, 0, 3], "knee.L": [12, 0, 0],
                    "hip.R": [-16, 8, -4], "knee.R": [6, 0, 0]
                }
            },
            {   // 1.2 s: the good left leg swings through with a big lurching lift
                time: 1.2, root: [-0.01, 0.025, 0],
                pose: {
                    hips: [0, 0, 0],
                    spine: [12, 0, 4], neck: [6, 8, -12],
                    "shoulder.L": [-86, 0, 5], "elbow.L": [-10, 0, 0],
                    "shoulder.R": [-90, 0, -6], "elbow.R": [-12, 0, 0],
                    "hip.L": [-14, 0, 2], "knee.L": [44, 0, 0],
                    "hip.R": [2, 8, -4], "knee.R": [4, 0, 0]
                }
            }
            // ...and the clip wraps from 1.2 s back to the 0.0 s key at 1.6 s.
        ]
    });
};

// ---------------------------------------------------------------------------
// IDLE: standing, swaying, arms out, head lolling. 3 s loop.
// ---------------------------------------------------------------------------
ZombieAnimations.idle = function () {
    return ZombieClip.fromKeyframes({
        name: "idle", loop: true, duration: 3.0,
        interpolation: "smooth",
        keys: [
            {
                time: 0.0, root: [0.02, -0.02, 0],
                pose: {
                    spine: [10, -4, 3], neck: [10, 12, -10],
                    "shoulder.L": [-78, 0, 6], "elbow.L": [-10, 0, 0],
                    "shoulder.R": [-86, 0, -6], "elbow.R": [-16, 0, 0],
                    "hip.L": [-4, 0, 2], "knee.L": [6, 0, 0],
                    "hip.R": [2, 8, -3], "knee.R": [4, 0, 0]
                }
            },
            {
                time: 1.5, root: [-0.02, -0.035, 0],
                pose: {
                    spine: [13, 4, -3], neck: [14, -10, 8],
                    "shoulder.L": [-88, 0, 3], "elbow.L": [-18, 0, 0],
                    "shoulder.R": [-76, 0, -3], "elbow.R": [-8, 0, 0],
                    "hip.L": [-2, 0, 2], "knee.L": [8, 0, 0],
                    "hip.R": [0, 8, -3], "knee.R": [8, 0, 0]
                }
            }
        ]
    });
};

// ---------------------------------------------------------------------------
// LUNGE: a two-handed overhead swipe. 1.4 s, plays once.
// ---------------------------------------------------------------------------
ZombieAnimations.lunge = function () {
    var ready = {
        spine: [10, 0, 0], neck: [10, 0, -8],
        "shoulder.L": [-82, 0, 6], "elbow.L": [-10, 0, 0],
        "shoulder.R": [-84, 0, -6], "elbow.R": [-12, 0, 0],
        "hip.L": [-4, 0, 2], "knee.L": [6, 0, 0],
        "hip.R": [2, 8, -3], "knee.R": [4, 0, 0]
    };
    return ZombieClip.fromKeyframes({
        name: "lunge", loop: false,
        interpolation: "smooth",
        keys: [
            { time: 0.0, root: [0, 0, 0], pose: ready },
            {   // wind up: rear back, both arms raised high
                time: 0.4, root: [0, -0.02, -0.1],
                pose: {
                    spine: [-10, 0, 0], neck: [-12, 0, 0],
                    "shoulder.L": [-165, 0, 22], "elbow.L": [-30, 0, 0],
                    "shoulder.R": [-165, 0, -22], "elbow.R": [-30, 0, 0],
                    "hip.L": [-12, 0, 2], "knee.L": [14, 0, 0],
                    "hip.R": [10, 8, -3], "knee.R": [6, 0, 0]
                }
            },
            {   // strike: throw the body forward, arms slam down
                time: 0.62, root: [0, -0.14, 0.28],
                pose: {
                    spine: [34, 0, 0], neck: [20, 0, 0],
                    "shoulder.L": [-50, 0, 4], "elbow.L": [-4, 0, 0],
                    "shoulder.R": [-50, 0, -4], "elbow.R": [-4, 0, 0],
                    "hip.L": [-42, 0, 2], "knee.L": [34, 0, 0],
                    "hip.R": [22, 8, -3], "knee.R": [14, 0, 0]
                }
            },
            {   // follow-through: hang there for a moment
                time: 0.95, root: [0, -0.12, 0.24],
                pose: {
                    spine: [30, 0, 4], neck: [16, 6, -6],
                    "shoulder.L": [-44, 0, 6], "elbow.L": [-8, 0, 0],
                    "shoulder.R": [-48, 0, -6], "elbow.R": [-10, 0, 0],
                    "hip.L": [-40, 0, 2], "knee.L": [32, 0, 0],
                    "hip.R": [20, 8, -3], "knee.R": [14, 0, 0]
                }
            },
            { time: 1.4, root: [0, 0, 0], pose: ready }
        ]
    });
};

// ---------------------------------------------------------------------------
// DEATH FALL: built as a DENSE FRAME ARRAY, exactly the layout a mocap
// exporter would hand you (one row per frame at 30 fps). 1.5 s, plays once.
// ---------------------------------------------------------------------------
// Here the rows are generated by a little physics-ish function so the file
// stays short, but `frames` could just as well be pasted in from a capture
// tool or a spreadsheet. Row layout:
//     [ rootX, rootY, rootZ,  then x, y, z degrees for each name in `joints` ]
ZombieAnimations.deathFall = function () {
    var joints = ["hips", "spine", "neck", "shoulder.L", "elbow.L", "shoulder.R", "elbow.R",
        "hip.L", "knee.L", "hip.R", "knee.R"];
    var fps = 30, frames = [];
    for (var f = 0; f <= 45; f++) {
        var t = f / 45;
        // Knees give out first (0 - 0.4), then the body topples forward
        // with gravity (t^2) and lands face-down at t = 1.
        var buckle = Math.min(1, t / 0.4);
        var fall = Math.max(0, (t - 0.25) / 0.75);
        fall = fall * fall;
        var arms = Math.min(1, t / 0.6);
        frames.push([
            // root: drops from hip height to lying height, slides forward
            0, -0.25 * buckle - 0.36 * fall, 0.75 * fall,
            /* hips  */ 88 * fall, 0, 6 * fall,
            /* spine */ 12 - 6 * fall, 0, 0,
            /* neck  */ 10 - 40 * fall, 15 * fall, -20 * (1 - fall),
            /* shoulder.L */ -84 - 70 * arms, 0, 6 + 20 * arms,
            /* elbow.L    */ -10, 0, 0,
            /* shoulder.R */ -86 - 60 * arms, 0, -6 - 26 * arms,
            /* elbow.R    */ -14 - 20 * arms, 0, 0,
            /* hip.L  */ -40 * buckle + 30 * fall, 0, 4,
            /* knee.L */ 80 * buckle - 70 * fall, 0, 0,
            /* hip.R  */ -30 * buckle + 26 * fall, 10, -6,
            /* knee.R */ 70 * buckle - 50 * fall, 0, 0
        ]);
    }
    return ZombieClip.fromFrames({
        name: "deathFall", fps: fps, loop: false,
        order: "XYZ", joints: joints, hasRoot: true, frames: frames
    });
};

// Rest / bind pose: every joint at zero. Useful to check the model and to
// see what motion capture is relative to.
ZombieAnimations.rest = function () {
    return ZombieClip.fromKeyframes({ name: "rest", loop: true, keys: [{ time: 0, root: [0, 0, 0], pose: {} }] });
};
