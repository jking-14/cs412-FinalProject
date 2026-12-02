// dungeon/Workbench.js — class Workbench (cabinet + tool shelf on the wall)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The dark wooden cabinet with two doors and the cluttered shelf above it at
// the back of Dungeon.jpg.
//
// Built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall's inside face). Boxes are made with DG.box, whose joint is at the
// center of the box's BOTTOM, so a child placed at (0, height, 0) sits on top.
//
// Hierarchy ("(J)" = invisible joint):
//
//   bench (J)
//   ├── plinth                    dark kick-board base
//   │   └── body                  the cabinet box
//   │       ├── top               overhanging top slab
//   │       │   └── item[...]     clutter on top (toolbox, jugs, a mallet, ...)
//   │       ├── hinge.L (J)       on the cabinet's front-left edge
//   │       │   └── door.L        (rotating the hinge swings the door AND its
//   │       │       ├── panel     inset panel and handle with it)
//   │       │       └── handle
//   │       └── hinge.R (J)       mirror image on the right edge
//   │           └── door.R ...
//   └── shelf (J)                 bolted to the wall above the cabinet
//       ├── bracket.L / .R        iron L-brackets under the board
//       └── board
//           └── item[...]         jars, bottles, boxes and a candle
class Workbench {
    constructor(kit, parent, rng, o) {
        var w = DG.range(rng, 1.4, 2.0), d = DG.range(rng, 0.5, 0.65), ht = DG.range(rng, 0.85, 1.0);
        var wood = DG.shade([0.38, 0.34, 0.3], DG.range(rng, 0.8, 1.1));
        var dark = DG.shade(wood, 0.6);
        var W = kit.materials.wood;
        this.width = w + 0.1;
        this.depth = d + 0.1;

        this.root = DG.joint(parent, "bench", o.at, o.rot);

        // ---- cabinet --------------------------------------------------------------
        var plinth = DG.box(kit, this.root, {
            name: "plinth", at: [0, 0, d / 2], size: [w - 0.06, 0.1, d - 0.06], color: dark, material: W
        });
        var body = DG.box(kit, plinth, {
            name: "body", at: [0, 0.1, 0], size: [w, ht - 0.14, d], color: wood, material: W
        });
        var top = DG.box(kit, body, {
            name: "top", at: [0, ht - 0.14, 0.02], size: [w + 0.08, 0.05, d + 0.06], color: dark, material: W
        });

        // Doors: each hinge joint sits on a front corner of the body. Ry(-a)
        // swings the left door's +X edge out into the room; the right door is
        // built toward -X so Ry(+a) swings it out.
        var doorH = ht - 0.3, doorW = w / 2 - 0.06;
        [["L", -1], ["R", 1]].forEach(function (s) {
            var open = rng() < 0.35 ? DG.range(rng, 15, 100) : 0;
            var hinge = DG.joint(body, "hinge." + s[0], [s[1] * (w / 2 - 0.03), 0.08, d / 2 + 0.005],
                [0, s[1] * open, 0]);
            var door = DG.box(kit, hinge, {
                name: "door." + s[0], at: [-s[1] * doorW / 2, 0, 0.015],
                size: [doorW, doorH, 0.03], color: DG.shade(wood, 1.1), material: W
            });
            DG.box(kit, door, {
                name: "panel", at: [0, 0.1, 0.017], size: [doorW - 0.12, doorH - 0.2, 0.01],
                color: DG.shade(wood, 0.85), material: W
            });
            DG.part(door, {
                name: "handle", mesh: kit.meshes.sphere, at: [s[1] * (doorW / 2 - 0.07), doorH * 0.55, 0.03],
                scale: [0.025, 0.025, 0.025], color: [0.25, 0.22, 0.18], material: kit.materials.iron
            });
        });

        // Clutter on top.
        this.addItems(kit, top, rng, w, d, 0.05, 2 + Math.floor(rng() * 3));

        // ---- shelf ------------------------------------------------------------------
        var shelf = DG.joint(this.root, "shelf", [0, ht + DG.range(rng, 0.55, 0.75), 0]);
        var bw = w * 0.85;
        [-1, 1].forEach(function (sgn) {
            DG.box(kit, shelf, {
                name: sgn < 0 ? "bracket.L" : "bracket.R", at: [sgn * bw * 0.38, -0.2, 0.01],
                size: [0.03, 0.2, 0.02], color: [0.2, 0.19, 0.19], material: kit.materials.iron
            });
            DG.box(kit, shelf, {
                name: "bracketArm", at: [sgn * bw * 0.38, -0.03, 0.14],
                size: [0.03, 0.03, 0.26], color: [0.2, 0.19, 0.19], material: kit.materials.iron
            });
        });
        var board = DG.box(kit, shelf, {
            name: "board", at: [0, 0, 0.16], size: [bw, 0.04, 0.3], color: dark, material: W
        });
        this.addItems(kit, board, rng, bw, 0.26, 0.04, 3 + Math.floor(rng() * 4));
    }

    // Small objects standing on a board. `surface` is a DG.box whose joint is
    // at its bottom center; items are children placed on its top face.
    addItems(kit, surface, rng, w, d, top, count) {
        var x = -w / 2 + 0.12;
        for (var i = 0; i < count && x < w / 2 - 0.1; i++) {
            var kind = DG.pick(rng, ["jar", "jar", "bottle", "box", "box", "candle", "mallet"]);
            var z = DG.jitter(rng, d * 0.2);
            var c = DG.shade(DG.pick(rng, [[0.4, 0.35, 0.28], [0.3, 0.33, 0.3], [0.45, 0.42, 0.36]]),
                DG.range(rng, 0.7, 1.1));
            var size;
            if (kind === "jar") {
                size = DG.range(rng, 0.07, 0.11);
                var jar = DG.limb(kit, surface, {
                    name: "item.jar", len: size * 2, r: size, taper: 0.8, segments: 10,
                    at: [x + size, top, z], color: c, material: kit.materials.block
                });
                DG.limb(kit, jar, {
                    name: "item.lid", len: 0.03, r: size * 0.85, segments: 10, at: [0, size * 2, 0],
                    color: [0.3, 0.25, 0.2], material: kit.materials.wood
                });
                x += size * 2 + 0.06;
            } else if (kind === "bottle") {
                size = DG.range(rng, 0.04, 0.06);
                var bottle = DG.limb(kit, surface, {
                    name: "item.bottle", len: size * 4, r: size, segments: 8,
                    at: [x + size, top, z], color: [0.15, 0.3, 0.22], material: kit.materials.glass
                });
                DG.limb(kit, bottle, {
                    name: "item.neck", len: size * 2, r: size * 0.4, taper: 0.8, segments: 6,
                    at: [0, size * 4, 0], color: [0.15, 0.3, 0.22], material: kit.materials.glass
                });
                x += size * 2 + 0.06;
            } else if (kind === "box") {
                var bw = DG.range(rng, 0.15, 0.35), bh = DG.range(rng, 0.08, 0.2);
                DG.box(kit, surface, {
                    name: "item.box", at: [x + bw / 2, top, z], rot: [0, DG.jitter(rng, 15), 0],
                    size: [bw, bh, Math.min(d * 0.8, DG.range(rng, 0.15, 0.3))],
                    color: c, material: kit.materials.wood
                });
                x += bw + 0.06;
            } else if (kind === "candle") {
                var candle = DG.limb(kit, surface, {
                    name: "item.candle", len: DG.range(rng, 0.08, 0.18), r: 0.025, segments: 8,
                    at: [x + 0.03, top, z], color: [0.85, 0.82, 0.7], material: kit.materials.candle
                });
                DG.part(candle, {
                    name: "item.flame", mesh: kit.meshes.sphere, at: [0, candle.len + 0.025, 0],
                    scale: [0.012, 0.025, 0.012], color: [1, 0.8, 0.4], material: kit.materials.flame
                });
                x += 0.1;
            } else {
                // Mallet lying on its side: handle along X, head at its end.
                var handle = DG.limb(kit, surface, {
                    name: "item.mallet", len: 0.3, r: 0.015, segments: 6,
                    at: [x, top + 0.04, z], rot: [0, DG.jitter(rng, 25), -90],
                    color: [0.45, 0.38, 0.3], material: kit.materials.wood
                });
                DG.part(handle, {
                    name: "item.malletHead", mesh: kit.meshes.cube, at: [0, 0.3, 0],
                    scale: [0.08, 0.06, 0.08], color: [0.28, 0.26, 0.25], material: kit.materials.iron
                });
                x += 0.38;
            }
        }
    }
}
