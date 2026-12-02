// dungeon/Crate.js — class Crate (wooden crate / chest, sometimes stacked)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The small box on the floor in front of the cabinet in Dungeon.jpg, plus
// more of them scattered around.
//
// Hierarchy ("(J)" = invisible joint):
//
//   crate (J)                     on the floor, random turn about Y
//   └── body                      the box
//       ├── strap[0..1]           iron bands wrapped around the box
//       ├── hinge (J)             on the back top edge — ANY lid rotation here
//       │   └── lid               swings the lid (and its handle) open
//       │       └── handle
//       └── stacked (J)           (sometimes) a smaller crate sitting on top,
//           └── crate ...         which is a whole Crate built under this joint
//
// The stacked crate is a nice example of reusing a hierarchy: it is just
// another Crate whose parent is the first crate's top, so moving the bottom
// crate moves the one on top as well.
class Crate {
    // pos = [x, z] in the parent's frame (or null when stacked), depth = stack level
    constructor(kit, parent, pos, rng, level) {
        level = level || 0;
        var s = DG.range(rng, 0.45, 0.75) * (level ? 0.75 : 1);
        var h = s * DG.range(rng, 0.65, 0.9);
        var wood = DG.shade([0.42, 0.37, 0.31], DG.range(rng, 0.7, 1.05));
        var W = kit.materials.wood, iron = kit.materials.iron, band = [0.22, 0.2, 0.19];
        this.radius = s * 0.75;

        this.root = DG.joint(parent, "crate", pos ? [pos[0], 0, pos[1]] : [DG.jitter(rng, 0.05), 0, 0],
            [0, rng() * 360, 0]);
        var body = DG.box(kit, this.root, {
            name: "body", size: [s, h - 0.05, s * 0.8], color: wood, material: W
        });
        [-s * 0.3, s * 0.3].forEach(function (x) {
            DG.box(kit, body, {
                name: "strap", at: [x, -0.005, 0], size: [0.05, h - 0.04, s * 0.8 + 0.02],
                color: band, material: iron
            });
        });

        // Lid hinge on the back top edge; Rx(-a) tips the lid up and back.
        var open = (!level && rng() < 0.25) ? DG.range(rng, 30, 110) : 0;
        var hinge = DG.joint(body, "hinge", [0, h - 0.05, -s * 0.4], [-open, 0, 0]);
        var lid = DG.box(kit, hinge, {
            name: "lid", at: [0, 0, s * 0.4], size: [s + 0.02, 0.05, s * 0.8 + 0.02],
            color: DG.shade(wood, 0.85), material: W
        });
        DG.limb(kit, lid, {
            name: "handle", len: 0.12, r: 0.012, segments: 5, at: [-0.06, 0.06, 0], rot: [0, 0, -90],
            color: band, material: iron
        });

        // Stack another (smaller) crate on top now and then.
        if (!open && level < 1 && rng() < 0.3) {
            var stacked = DG.joint(body, "stacked", [0, h, 0]);
            new Crate(kit, stacked, null, rng, level + 1);
        }
    }
}
