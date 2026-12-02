// dungeon/WoodenWheel.js — class WoodenWheel (big cart wheel leaning on the wall)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The heavy wheel propped against the cabinet on the left of Dungeon.jpg.
//
// Built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall's inside face).
//
// Hierarchy ("(J)" = invisible joint):
//
//   wheel (J)                     contact point on the floor
//   └── lean (J)                  tips the wheel back so its top rests on the wall
//       └── hub                   wooden hub at the wheel's center (axis along Z)
//           ├── axle              iron cap sticking out of the hub
//           ├── spoke[0..n] (J)   one joint per spoke, turned 360/n degrees about Z
//           │   └── spokeBar      the spoke itself grows out along the joint's +Y
//           ├── rim               thick wooden ring (torus)
//           └── tire              iron band around the rim (slightly bigger torus)
//
// The spokes show the classic "rotate, then translate" trick: every spoke
// is the SAME limb, but because each sits under its own joint rotated by
// k * 360/n about Z, they fan out evenly. Spinning the hub would turn the
// spokes, rim and tire together.
class WoodenWheel {
    constructor(kit, parent, rng, o) {
        var R = DG.range(rng, 0.5, 0.7);
        var wood = DG.shade([0.4, 0.35, 0.3], DG.range(rng, 0.7, 1.0));
        var iron = kit.materials.iron;
        this.width = R * 2 + 0.2;
        this.depth = 0.5;

        // Bottom of the wheel stands `foot` in front of the wall; the lean angle
        // is chosen so the top of the rim just touches the wall.
        var foot = 0.38;
        var lean = -Math.asin(Math.min(0.9, (foot - 0.12) / (2.7 * R))) * Transform.rad2Deg;

        this.root = DG.joint(parent, "wheel", o.at ? [o.at[0], 0, foot] : [0, 0, foot], o.rot);
        var leanJ = DG.joint(this.root, "lean", [0, 0, 0], [lean, 0, 0]);
        var hub = DG.part(leanJ, {
            name: "hub", mesh: kit.meshes.cylinder(1, 12), at: [0, R * 1.34, 0], rot: [90, 0, 0],
            scale: [R * 0.18, 0.2, R * 0.18], color: DG.shade(wood, 0.9), material: kit.materials.wood
        });
        DG.limb(kit, hub, {
            name: "axle", len: 0.14, r: R * 0.08, segments: 8, at: [0, 0.08, 0],
            color: [0.22, 0.2, 0.19], material: iron
        });
        // The hub's Rx(90) turned its +Y into +Z of the lean frame (the axle
        // points into the room); the spoke
        // joints undo that so they spin in the wheel's own plane.
        var plane = DG.joint(hub, "wheelPlane", [0, 0, 0], [-90, 0, 0]);
        var n = 6 + 2 * Math.floor(rng() * 2);
        for (var k = 0; k < n; k++) {
            var sj = DG.joint(plane, "spoke", [0, 0, 0], [0, 0, k * 360 / n]);
            DG.limb(kit, sj, {
                name: "spokeBar", len: R * 0.75, r: 0.035, taper: 0.7, segments: 6, at: [0, R * 0.12, 0],
                flatten: 0.6, color: wood, material: kit.materials.wood
            });
        }
        DG.part(plane, {
            name: "rim", mesh: kit.meshes.torus, scale: [R * 0.98, R * 0.98, 0.45],
            color: wood, material: kit.materials.wood
        });
        DG.part(plane, {
            name: "tire", mesh: kit.meshes.thinTorus, scale: [R * 1.2, R * 1.2, 0.9],
            color: [0.24, 0.21, 0.19], material: iron
        });
    }
}
