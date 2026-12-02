// dungeon/RubblePile.js — class RubblePile (heap of broken stone)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The piles of broken stone and dirt on the floor of Dungeon.jpg. The biggest
// one sits right under the hole in the ceiling (that's where it fell from).
//
// Hierarchy ("(J)" = invisible joint):
//
//   rubble (J)                    center of the pile on the floor
//   ├── mound                     low flattened sphere of dirt / grit
//   ├── rock[0..n]                stones; bigger ones near the middle, so the
//   │                             pile is higher in the center
//   │   └── chip                  (sometimes) a smaller chip sitting on a rock
//   └── beam                      (sometimes) a broken wooden beam lying in it
class RubblePile {
    constructor(kit, parent, pos, rng, scale) {
        var s = (scale || 1) * DG.range(rng, 0.6, 1.0);
        this.radius = s * 0.9;
        var stone = [0.5, 0.57, 0.53];

        this.root = DG.joint(parent, "rubble", [pos[0], 0, pos[1]], [0, rng() * 360, 0]);
        DG.part(this.root, {
            name: "mound", mesh: kit.meshes.sphere, scale: [s * 0.7, s * 0.22, s * 0.6],
            color: [0.33, 0.36, 0.33], material: kit.materials.block
        });

        var n = Math.round(8 + 10 * s);
        for (var i = 0; i < n; i++) {
            var a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * s * 0.8;
            var size = DG.range(rng, 0.08, 0.26) * (1.4 - d / (s * 0.8)) * Math.max(0.7, s);
            var y = Math.max(0, s * 0.16 * (1 - d / (s * 0.9)));
            var rock = DG.part(this.root, {
                name: "rock", mesh: rng() < 0.6 ? kit.meshes.cube : kit.meshes.sphere,
                at: [Math.cos(a) * d, y, Math.sin(a) * d],
                rot: [rng() * 90, rng() * 180, rng() * 90],
                scale: [size * DG.range(rng, 0.8, 1.6), size * DG.range(rng, 0.6, 1.0), size],
                color: DG.shade(stone, DG.range(rng, 0.6, 1.1)), material: kit.materials.block
            });
            if (rng() < 0.15) {
                DG.part(rock, {
                    name: "chip", mesh: kit.meshes.cube, at: [0, size * 0.5, 0],
                    rot: [rng() * 60, rng() * 90, 0], scale: [size * 0.4, size * 0.3, size * 0.4],
                    color: DG.shade(stone, 0.8), material: kit.materials.block
                });
            }
        }
        if (rng() < 0.35) {
            DG.limb(kit, this.root, {
                name: "beam", len: s * DG.range(rng, 1.2, 1.8), r: 0.07, segments: 6, flatten: 0.8,
                at: [-s * 0.6, 0.08, DG.jitter(rng, 0.2)], rot: [DG.jitter(rng, 8), 0, -80],
                color: [0.3, 0.26, 0.22], material: kit.materials.wood
            });
        }
    }
}
