// dungeon/PlankStack.js — class PlankStack (boards leaning against the wall)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The big board made of planks leaning on the right wall of Dungeon.jpg
// (an old door or table top), sometimes with a loose plank or two beside it.
//
// Built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall's inside face).
//
// Hierarchy ("(J)" = invisible joint):
//
//   planks (J)
//   ├── board (J)                 foot of the board on the floor, LEANED back
//   │   │                         (rotation about X) so its top rests on the wall
//   │   ├── plank[0..n]           vertical planks side by side, slightly uneven
//   │   └── batten[0..1]          cross boards nailed across the back
//   │       └── nail[...]
//   └── loose[0..2] (J)           single planks leaning next to the board,
//       └── loosePlank            each with its own lean and twist
//
// The lean lives on the board's joint, so all its planks and battens tip
// together — the board behaves as one rigid object.
class PlankStack {
    constructor(kit, parent, rng, o) {
        var bw = DG.range(rng, 0.9, 1.4), len = DG.range(rng, 1.7, 2.3);
        var wood = DG.shade([0.45, 0.4, 0.34], DG.range(rng, 0.7, 1.0));
        var W = kit.materials.wood;
        var nLoose = Math.floor(rng() * 3);
        this.width = bw + nLoose * 0.3 + 0.2;
        this.depth = 0.75;

        this.root = DG.joint(parent, "planks", o.at, o.rot);

        // Foot `foot` from the wall; lean so the top touches the wall.
        var foot = DG.range(rng, 0.45, 0.6);
        var lean = -Math.asin(Math.min(0.9, (foot - 0.1) / len)) * Transform.rad2Deg;
        var board = DG.joint(this.root, "board", [-this.width / 2 + bw / 2 + 0.1, 0, foot], [lean, 0, 0]);

        var n = Math.max(4, Math.round(bw / 0.2));
        var pw = bw / n;
        for (var i = 0; i < n; i++) {
            DG.box(kit, board, {
                name: "plank", at: [-bw / 2 + pw * (i + 0.5), 0, 0],
                size: [pw * 0.96, len - DG.range(rng, 0, 0.12), 0.05],
                color: DG.shade(wood, DG.range(rng, 0.85, 1.1)), material: W
            });
        }
        [len * 0.2, len * 0.75].forEach(function (y) {
            var batten = DG.box(kit, board, {
                name: "batten", at: [0, y, -0.045], size: [bw * 0.95, 0.12, 0.04],
                color: DG.shade(wood, 0.8), material: W
            });
            for (var k = 0; k < n; k++) {
                DG.part(batten, {
                    name: "nail", mesh: kit.meshes.sphere, at: [-bw / 2 + pw * (k + 0.5), 0.06, -0.02],
                    scale: [0.012, 0.012, 0.01], color: [0.2, 0.18, 0.17], material: kit.materials.iron
                });
            }
        });

        // Loose planks to the right of the board.
        for (var j = 0; j < nLoose; j++) {
            var l = DG.range(rng, 1.4, 2.0), f = DG.range(rng, 0.3, 0.5);
            var lj = DG.joint(this.root, "loose",
                [-this.width / 2 + bw + 0.25 + j * 0.3, 0, f],
                [-Math.asin(Math.min(0.9, (f - 0.08) / l)) * Transform.rad2Deg, DG.jitter(rng, 10), DG.jitter(rng, 8)]);
            DG.box(kit, lj, {
                name: "loosePlank", size: [DG.range(rng, 0.15, 0.25), l, 0.04],
                color: DG.shade(wood, DG.range(rng, 0.75, 1.0)), material: W
            });
        }
    }
}
