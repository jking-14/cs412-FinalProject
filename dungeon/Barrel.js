// dungeon/Barrel.js — class Barrel (bulging wooden barrel, sometimes tipped over)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// Hierarchy ("(J)" = invisible joint):
//
//   barrel (J)                    on the floor, random turn about Y
//   └── pose (J)                  upright, or tipped onto its side (Rz 90)
//       └── belly (J)             the middle of the barrel, where it is widest
//           ├── upper             top half: a cone that narrows going UP
//           │   └── lid           disc on top
//           ├── lower             bottom half: the same cone flipped (Rx 180)
//           │                     so it narrows going DOWN
//           └── hoop[0..3]        iron rings (torus turned to lie flat)
//
// Building the barrel around its middle makes the bulge easy: both halves
// start at the belly with the full radius and taper toward the ends.
class Barrel {
    constructor(kit, parent, pos, rng) {
        var r = DG.range(rng, 0.25, 0.35), h = r * DG.range(rng, 2.4, 2.9);
        var wood = DG.shade([0.4, 0.33, 0.26], DG.range(rng, 0.7, 1.0));
        var W = kit.materials.wood;
        var tipped = rng() < 0.2;
        this.radius = tipped ? h * 0.55 : r * 1.1;

        this.root = DG.joint(parent, "barrel", [pos[0], 0, pos[1]], [0, rng() * 360, 0]);
        // Tipped barrels lie on their side, so the belly sits `r` above the floor.
        var pose = DG.joint(this.root, "pose", [0, tipped ? r : 0, 0], [0, 0, tipped ? 90 : 0]);
        var belly = DG.joint(pose, "belly", [0, tipped ? 0 : h / 2, 0]);
        var upper = DG.limb(kit, belly, {
            name: "upper", len: h / 2, r: r, taper: 0.8, segments: 14,
            color: wood, material: W
        });
        DG.limb(kit, upper, {
            name: "lid", len: 0.02, r: r * 0.8, segments: 14, at: [0, h / 2 - 0.01, 0],
            color: DG.shade(wood, 0.8), material: W
        });
        DG.limb(kit, belly, {
            name: "lower", len: h / 2, r: r, taper: 0.8, segments: 14, rot: [180, 0, 0],
            color: wood, material: W
        });
        // Rx(90) lays the XY-plane ring flat around the barrel.
        [-0.42, -0.2, 0.2, 0.42].forEach(function (k) {
            var y = k * h, rad = r * (1 - 0.2 * Math.abs(k) / 0.5) + 0.012;
            DG.part(belly, {
                name: "hoop", mesh: kit.meshes.thinTorus, at: [0, y, 0], rot: [90, 0, 0],
                scale: [rad, rad, 0.3], color: [0.2, 0.18, 0.17], material: kit.materials.iron
            });
        });
    }
}
