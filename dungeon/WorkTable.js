// dungeon/WorkTable.js — class WorkTable (rough wooden table with a dangling chain)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The small table against the right wall of Dungeon.jpg, with a chain hanging
// over its edge and some iron scraps under it.
//
// Built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall's inside face).
//
// Hierarchy ("(J)" = invisible joint):
//
//   table (J)                     on the floor in front of the wall
//   └── top                       the table top; EVERYTHING else hangs off it
//       ├── leg[0..3]             legs grow DOWN from the top's corners
//       │                         (a limb turned 180° about X)
//       ├── apron[0..1]           boards under the top edge, between the legs
//       ├── stretcher             low cross bar between the two front legs
//       ├── item[...]             things lying on the table
//       └── edge (J)              front edge of the top
//           └── Chain             chain hanging over the edge (swings)
//               └── chain.end -> ring
//
// Because the legs are children of the top (not the other way around), the
// top's joint decides the table's height and every leg, board and item follows.
class WorkTable {
    constructor(kit, parent, rng, o) {
        var w = DG.range(rng, 1.0, 1.5), d = DG.range(rng, 0.6, 0.8), ht = DG.range(rng, 0.8, 0.9);
        var wood = DG.shade([0.42, 0.37, 0.32], DG.range(rng, 0.75, 1.05));
        var W = kit.materials.wood;
        this.width = w + 0.1;
        this.depth = d + 0.25;

        this.root = DG.joint(parent, "table", o.at, o.rot);
        var top = DG.box(kit, this.root, {
            name: "top", at: [0, ht - 0.06, d / 2 + 0.05], rot: [0, DG.jitter(rng, 3), 0],
            size: [w, 0.06, d], color: wood, material: W
        });

        var lx = w / 2 - 0.07, lz = d / 2 - 0.07, legLen = ht - 0.06;
        [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(function (p) {
            DG.box(kit, top, {
                name: "leg", at: [p[0], 0, p[1]], rot: [180, 0, 0],
                size: [0.07, legLen, 0.07], color: DG.shade(wood, 0.85), material: W
            });
        });
        [-lz, lz].forEach(function (z) {
            DG.box(kit, top, {
                name: "apron", at: [0, -0.12, z], size: [w - 0.14, 0.12, 0.03],
                color: DG.shade(wood, 0.8), material: W
            });
        });
        DG.box(kit, top, {
            name: "stretcher", at: [0, -legLen + 0.15, lz], size: [w - 0.14, 0.05, 0.04],
            color: DG.shade(wood, 0.8), material: W
        });

        // Items on top: a few iron scraps / blocks lying around.
        var nItems = 1 + Math.floor(rng() * 3);
        for (var i = 0; i < nItems; i++) {
            var s = DG.range(rng, 0.08, 0.2);
            DG.box(kit, top, {
                name: "item", at: [DG.jitter(rng, w * 0.35), 0.06, DG.jitter(rng, d * 0.3)],
                rot: [0, rng() * 180, 0], size: [s, DG.range(rng, 0.04, 0.12), s * DG.range(rng, 0.4, 1)],
                color: DG.shade([0.3, 0.27, 0.25], DG.range(rng, 0.8, 1.2)),
                material: rng() < 0.5 ? kit.materials.iron : W
            });
        }

        // Chain over the front edge.
        var edge = DG.joint(top, "edge", [DG.jitter(rng, w * 0.3), 0.06, d / 2]);
        this.chain = new Chain(kit, edge, {
            links: 4 + Math.floor(rng() * 4), swing: 2, phase: rng() * 6.28, speed: 1.1
        });
        DG.part(this.chain.end, {
            name: "ring", mesh: kit.meshes.torus, at: [0, -0.07, 0], rot: [0, 90, 0],
            scale: [0.07, 0.07, 0.07], color: [0.22, 0.2, 0.19], material: kit.materials.iron
        });
    }

    update(time) {
        this.chain.update(time);
    }
}
