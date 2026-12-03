// tree.js — parameter-driven procedural trunks and branches.
// Places each child at a jittered point along its parent's axis, then links it
// with the regular Transform hierarchy via Model.addChild().
// Load after math.js, primitives.js, and model.js.

var TreeDefaultParams = {
    trunkHeight: 3.2,
    trunkRadius: 0.20,
    depth: 5,
    branches: 2,
    angle: 38,          // degrees away from the parent's local +Y
    angleJitter: 12,    // +/- degrees
    lengthRatio: 0.74,  // child length / parent length
    radiusRatio: 0.70,  // child radius / parent radius
    twist: 130,         // degrees spun around the parent axis per sibling
    startRatio: 1.0,    // 1.0 = fork at parent tip, 0.75 = fork along parent
    upBias: 0,          // 0..1 pull toward the parent's local +Y
    curve: 0,           // small random sideways bend, in local space
    leaderChance: 0.92,      // chance a fork keeps one dominant continuing leader
    leaderAngleScale: 0.25,  // leader spread = angle * this
    leaderUpBias: 0.55,      // extra pull toward the parent axis for the leader
    lateralLengthScale: 0.75,
    lateralRadiusScale: 0.72,
    lengthJitter: 0.18,   // fractional variation in child length
    radiusJitter: 0.15,   // fractional variation in child radius
    attachJitter: 0.12,   // lateral fork height variation along the parent
    azimuthJitter: 30,    // extra degrees of spin around the parent axis
    segmentsPerBranch: 3, // tapered sub-segments used per branch
    segmentCountJitter: 1,// +/- variation in sub-segment count
    branchBend: 0.08,     // radians of direction drift per sub-segment
    tropism: 0.06,        // pull toward local up per sub-segment
    droop: 0,             // extra downward pull in outer branches
    minRadius: 0.02,
    radialSegments: 7,
    maxSegments: 4000,
    origin: new Vector3(0, 0, 0), // base of the trunk
    seed: 1             // null/undefined uses Math.random
};

var TreePresets = {
    oak: {
        trunkHeight: 2.6, trunkRadius: 0.26, depth: 5, branches: 3,
        angle: 52, angleJitter: 22, lengthRatio: 0.68, radiusRatio: 0.66,
        twist: 95, startRatio: 0.72, seed: 12,
        leaderChance: 0.78, leaderAngleScale: 0.34, leaderUpBias: 0.38,
        lateralLengthScale: 0.86, lateralRadiusScale: 0.78,
        attachJitter: 0.18, azimuthJitter: 45,
        branchBend: 0.10, tropism: 0.09, droop: 0.01
    },
    pine: {
        trunkHeight: 4.2, trunkRadius: 0.19, depth: 5, branches: 3,
        angle: 16, angleJitter: 8, lengthRatio: 0.74, radiusRatio: 0.60,
        twist: 137.5, upBias: 0.50, startRatio: 0.68, seed: 11,
        leaderChance: 0.98, leaderAngleScale: 0.08, leaderUpBias: 0.80,
        lateralLengthScale: 0.62, lateralRadiusScale: 0.58,
        attachJitter: 0.10, azimuthJitter: 20,
        branchBend: 0.04, tropism: 0.12, droop: 0.03
    },
    birch: {
        trunkHeight: 4.2, trunkRadius: 0.11, depth: 5, branches: 2,
        angle: 26, angleJitter: 24, lengthRatio: 0.76, radiusRatio: 0.56,
        twist: 75, curve: 0.08, startRatio: 0.88, seed: 3,
        leaderChance: 0.90, leaderAngleScale: 0.20, leaderUpBias: 0.45,
        lateralLengthScale: 0.82, lateralRadiusScale: 0.62,
        attachJitter: 0.16, azimuthJitter: 40,
        segmentsPerBranch: 4, branchBend: 0.12, tropism: 0.04, droop: 0.16
    },
    dead: {
        trunkHeight: 2.6, trunkRadius: 0.19, depth: 4, branches: 2,
        angle: 55, angleJitter: 30, lengthRatio: 0.62, radiusRatio: 0.74,
        twist: 165, startRatio: 0.90, seed: 21,
        leaderChance: 0.55, leaderAngleScale: 0.45, leaderUpBias: 0.25,
        lateralLengthScale: 0.70, lateralRadiusScale: 0.85,
        attachJitter: 0.20, azimuthJitter: 55,
        segmentsPerBranch: 2, branchBend: 0.14, tropism: 0.02, droop: 0.08
    }
};

class Tree {
    static resolveParams(input) {
        var selected = typeof input === "string"
            ? (TreePresets[input] || TreePresets.oak)
            : (input || {});

        var p = Object.assign({}, TreeDefaultParams, selected);

        if (!(p.origin instanceof Vector3)) {
            p.origin = new Vector3(p.origin[0], p.origin[1], p.origin[2]);
        }

        return p;
    }

    // Seeded mulberry32. seed === null opts into Math.random.
    static makeRng(seed) {
        if (seed === null || seed === undefined) return Math.random;

        var a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) | 0;
            var t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // Direction in a segment's local space: tilt away from local +Y by
    // `spread`, then spin that tilt around local +Y by `azimuth`.
    static branchDirection(spread, azimuth) {
        var m = new Matrix4();
        Matrix4.rotate(m.raw, azimuth, [0, 1, 0]);

        var tilt = new Vector3(Math.sin(spread), Math.cos(spread), 0);
        var out = new Float32Array(4);
        Matrix4.transformVec4(out, [tilt.x, tilt.y, tilt.z, 0], m.raw);

        return new Vector3(out[0], out[1], out[2]).normalize();
    }

    // Points a cylinder's local +Y along `dir`, then spins its cross-section
    // by `roll` degrees around that same axis so facets do not line up.
    static rotationFromDirection(dir, roll) {
        var base = fMakeAttachment(0, 0, 0, dir.x, dir.y, dir.z).rotation;
        var m = new Matrix4();
        m.reset();
        Matrix4.rotateX(m.raw, base.x * Transform.deg2Rad);
        Matrix4.rotateZ(m.raw, base.z * Transform.deg2Rad);
        if (roll) Matrix4.rotateY(m.raw, roll * Transform.deg2Rad);

        // Convert Rx * Rz * Ry into the Rx * Ry * Rz order Transform uses.
        var sy = Math.max(-1, Math.min(1, m.raw[8]));
        var ry = Math.asin(sy);
        var rx = 0;
        var rz = 0;
        if (Math.abs(Math.cos(ry)) > 1e-6) {
            rx = Math.atan2(-m.raw[9], m.raw[10]);
            rz = Math.atan2(-m.raw[4], m.raw[0]);
        }

        return new Vector3(
            rx / Transform.deg2Rad,
            ry / Transform.deg2Rad,
            rz / Transform.deg2Rad
        );
    }

    // Pure math pass: no GL calls. Each branch becomes a short chain of tapered
    // segments; every segment records its parent fork height and cross-section roll.
    static buildSkeleton(params) {
        var p = Tree.resolveParams(params);
        var random = Tree.makeRng(p.seed);
        var segments = [];
        var tips = [];

        var grow = function (parentIndex, dir, length, radius, depth, attachT) {
            if (segments.length >= p.maxSegments) {
                tips.push(parentIndex);
                return;
            }

            var endRadius = Math.max(p.minRadius * 0.5, radius * p.radiusRatio);
            var count = Math.max(2, Math.min(4, Math.round(
                p.segmentsPerBranch + (random() * 2 - 1) * p.segmentCountJitter
            )));
            var subLength = length / count;
            var chain = [];
            var currentDir = dir.clone();
            var chainParent = parentIndex;
            var chainAttachT = attachT;
            var bias = p.tropism - p.droop * (1 - depth / Math.max(1, p.depth));
            bias = Math.max(-1, Math.min(1, bias));

            for (var j = 0; j < count; j++) {
                if (segments.length >= p.maxSegments) {
                    tips.push(chain[chain.length - 1]);
                    return;
                }

                var t0 = j / count;
                var t1 = (j + 1) / count;
                var index = segments.length;

                segments.push({
                    parentIndex: chainParent,
                    depth: depth,
                    length: subLength,
                    r0: radius + (endRadius - radius) * t0,
                    r1: radius + (endRadius - radius) * t1,
                    dir: currentDir.clone(),
                    attachT: chainAttachT,
                    roll: random() * 360
                });

                chain.push(index);
                chainParent = index;
                chainAttachT = 1;

                if (j < count - 1) {
                    // Each following piece tilts slightly inside the previous
                    // piece's local frame, turning a straight cylinder into a
                    // gently curved branch.
                    var drift = p.branchBend * (0.5 + random());
                    currentDir = Tree.branchDirection(drift, random() * Math.PI * 2);
                    if (bias) {
                        var up = new Vector3(0, 1, 0);
                        currentDir = Vector3.add(
                            currentDir,
                            Vector3.scale(Vector3.subtract(up, currentDir), bias)
                        ).normalize();
                    }
                }
            }

            var tipIndex = chain[chain.length - 1];
            if (depth <= 0 || endRadius <= p.minRadius) {
                tips.push(tipIndex);
                return;
            }

            var branches = Math.max(1, Math.round(p.branches));

            // Apical dominance: most forks keep one narrow, upward leader and
            // push the remaining children out as shorter, thinner laterals.
            var hasLeader = random() < p.leaderChance;
            var lateralCount = Math.max(0, branches - (hasLeader ? 1 : 0));
            var nodeTwist = p.twist + (random() * 2 - 1) * p.azimuthJitter * 0.5;

            var radiusAt = function (t) {
                return radius + (endRadius - radius) * t;
            };

            var growChild = function (parentSeg, localT, childDir, baseLength, baseRadius, childBias) {
                if (childBias) {
                    var up = new Vector3(0, 1, 0);
                    childDir = Vector3.add(
                        childDir,
                        Vector3.scale(Vector3.subtract(up, childDir), childBias)
                    ).normalize();
                }

                if (p.curve) {
                    childDir.x += p.curve * (random() * 2 - 1);
                    childDir.z += p.curve * (random() * 2 - 1);
                    childDir.normalize();
                }

                var len = Math.max(
                    0.05,
                    baseLength * (1 + (random() * 2 - 1) * p.lengthJitter)
                );
                var rad = Math.max(
                    p.minRadius * 0.5,
                    baseRadius * (1 + (random() * 2 - 1) * p.radiusJitter)
                );

                grow(parentSeg, childDir, len, rad, depth - 1, localT);
            };

            // Convert a position along the whole branch into a sub-segment and
            // a local fork height inside that sub-segment.
            var forkOnChain = function (t) {
                var pos = Math.max(0, Math.min(1, t)) * count;
                var seg = Math.min(count - 1, Math.floor(pos));
                return { index: chain[seg], localT: pos - seg };
            };

            if (hasLeader) {
                var leaderSpread = (
                    p.angle * p.leaderAngleScale +
                    (random() * 2 - 1) * p.angleJitter * p.leaderAngleScale
                ) * Math.PI / 180;
                var leaderDir = Tree.branchDirection(leaderSpread, random() * Math.PI * 2);
                var leaderBias = Math.min(1, p.upBias + p.leaderUpBias);
                var leaderFork = forkOnChain(1);

                // The leader continues from the parent's tip, where the radius
                // already matches endRadius, so it does not bulge at the joint.
                growChild(
                    leaderFork.index, leaderFork.localT,
                    leaderDir, length * p.lengthRatio, radiusAt(1), leaderBias
                );
            }

            for (var i = 0; i < lateralCount; i++) {
                var spread = (
                    p.angle + (random() * 2 - 1) * p.angleJitter
                ) * Math.PI / 180;

                var azimuth = (
                    i * (360 / Math.max(1, lateralCount)) + nodeTwist +
                    (random() * 2 - 1) * p.azimuthJitter
                ) * Math.PI / 180;

                var attach = Math.max(0.15, Math.min(0.95,
                    p.startRatio + (random() * 2 - 1) * p.attachJitter));
                var fork = forkOnChain(attach);

                var lateralLen = length * p.lengthRatio;
                if (hasLeader) lateralLen *= p.lateralLengthScale;

                var lateralRad = radiusAt(attach);
                if (hasLeader) lateralRad *= p.lateralRadiusScale;

                growChild(
                    fork.index, fork.localT,
                    Tree.branchDirection(spread, azimuth),
                    lateralLen, lateralRad, p.upBias
                );
            }
        };

        grow(-1, new Vector3(0, 1, 0), p.trunkHeight, p.trunkRadius, p.depth, 0);

        return { params: p, segments: segments, tips: tips };
    }

    // Creates one cylinder Model per segment, places each child at its parent's
    // recorded fork height, and links them with Model.addChild(). Returns the
    // root Model; rendering that root also renders its children.
    static create(gl, params, options) {
        var opts = Object.assign({ color: [0.32, 0.20, 0.12], material: null }, options || {});
        var skeleton = Tree.buildSkeleton(params);
        var models = [];
        var root = null;

        for (var i = 0; i < skeleton.segments.length; i++) {
            var seg = skeleton.segments[i];

            var mesh = Primitives.Cylinder.createMesh(
                gl, seg.r1, seg.r0, seg.length, skeleton.params.radialSegments
            );

            var model = new Model(mesh)
                .setColor(opts.color[0], opts.color[1], opts.color[2]);
            model.transform.setName("tree-" + i);
            // Shader.renderModel follows these links without needing any
            // special tree-specific render call.
            model.transform.renderable = model;

            if (opts.material) model.setMaterial(opts.material);

            // Convention: a segment's joint is at its base, its local +Y is
            // the growth axis, and its centered cylinder mesh is offset by half
            // its length. Rotation parameters are degrees; animation poses stay
            // in radians and are converted before reaching Transform.
            var meshFrame = new Vector3(0, seg.length * 0.5, 0);

            if (seg.parentIndex < 0) {
                var o = skeleton.params.origin;
                // origin is the trunk base, not the center of the trunk mesh.
                model.transform.jointTranslation.set(o.x, o.y, o.z);
                model.transform.setMeshFrame(meshFrame);
                root = model;
            } else {
                var parentModel = models[seg.parentIndex];
                parentModel.addChild(model);

                // forkY is measured from the parent's base joint. The child's
                // own joint sits at the fork; only its mesh is shifted upward.
                var parentLength = skeleton.segments[seg.parentIndex].length;
                var forkY = seg.attachT * parentLength;
                model.transform.jointTranslation.set(0, forkY, 0);
                model.transform.jointRotation.copy(
                    Tree.rotationFromDirection(seg.dir, seg.roll)
                );
                model.transform.setMeshFrame(meshFrame);
            }

            models.push(model);
        }

        root.treeModels = models;
        root.treeSkeleton = skeleton;
        return root;
    }
}
