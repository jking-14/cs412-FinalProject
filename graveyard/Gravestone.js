// graveyard/Gravestone.js — class Gravestone
//
// Part of the graveyard package (one file per class). Load order:
//   GraveyardConfig.js, GraveyardHelpers.js, GraveyardKit.js, SpookyTree.js,
//   Gravestone.js, SpikedFence.js, GraveyardRoom.js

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
        // The color MULTIPLIES the tombstone (marble) texture, so 1 = the
        // photo's own color and lower values = darker, older stone.
        var g = GY.range(rng, 0.6, 0.85);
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
            color: [0.75, 0.75, 0.75], material: kit.materials.dirt
        });
    }
}
