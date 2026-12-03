// graveyard/SpikedFence.js — class SpikedFence (room border)
//
// Part of the graveyard package (one file per class). Load order:
//   GraveyardConfig.js, GraveyardHelpers.js, GraveyardKit.js, SpookyTree.js,
//   Gravestone.js, SpikedFence.js, GraveyardRoom.js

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
        // Tint for the tombstone (marble) texture: a bit darker than the
        // graves so the border reads as old, weathered stone.
        var c = [0.6, 0.6, 0.62];
        // tiledCube: the marble repeats every 0.6 units instead of being
        // stretched over the whole tall pillar.
        var pillar = GY.part(side, {
            name: "fence.pillar", mesh: kit.meshes.tiledCube(0.36, H, 0.36, 0.6), at: [x, 0, 0],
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
