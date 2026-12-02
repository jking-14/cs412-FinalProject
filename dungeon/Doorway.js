// dungeon/Doorway.js — class Doorway (stone door frame, optional door / corridor)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// Two uses:
//   * On a GATE side the wall already has an opening cut in it (DungeonShell);
//     the Doorway adds the stone frame around it like the doorway at the back
//     of Dungeon.jpg, and (optionally) a short dark corridor behind it so the
//     standalone scene doesn't look out into empty space.
//   * As a wall PROP on a solid wall it adds the same frame with a closed,
//     iron-banded wooden door in it (a locked door that goes nowhere).
//
// Built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall's inside face).
//
// Hierarchy ("(J)" = invisible joint):
//
//   doorway (J)
//   ├── jamb.L / jamb.R           stone posts on each side of the opening
//   │   └── base.L / base.R       plinth blocks at their feet
//   ├── lintel                    stone beam across the top
//   │   └── keystone              raised block in the middle of the lintel
//   ├── hinge (J)                 (door only) on the left edge of the opening
//   │   └── leaf                  the wooden door
//   │       ├── band[0..2]        iron straps across the planks
//   │       │   └── stud[...]     rivet heads along each strap
//   │       ├── handlePlate       iron plate
//   │       │   └── ring          ring handle (torus)
//   │       └── grille            small barred window
//   │           └── grilleBar[0..2]
//   └── corridor (J)              (gate + corridor only) behind the wall
//       ├── floor, wall.L, wall.R, roof, end
class Doorway {
    // o: { at, width, height, wallThickness, door (bool), corridor (bool), rng }
    constructor(kit, parent, o) {
        var rng = o.rng, w = o.width, ht = o.height, T = o.wallThickness;
        var stone = [0.58, 0.68, 0.64];
        var mat = kit.materials.block;
        this.width = w + 0.7;
        this.depth = 0.25;

        this.root = DG.joint(parent, "doorway", o.at);

        // ---- frame ------------------------------------------------------------------
        [-1, 1].forEach(function (sgn) {
            var jamb = DG.box(kit, this.root, {
                name: sgn < 0 ? "jamb.L" : "jamb.R", at: [sgn * (w / 2 + 0.15), 0, 0.02],
                size: [0.3, ht, 0.22], color: stone, material: mat
            });
            DG.box(kit, jamb, {
                name: sgn < 0 ? "base.L" : "base.R", at: [0, 0, 0],
                size: [0.38, 0.3, 0.28], color: DG.shade(stone, 0.9), material: mat
            });
        }, this);
        var lintel = DG.box(kit, this.root, {
            name: "lintel", at: [0, ht, 0.02], size: [w + 0.8, 0.35, 0.26],
            color: DG.shade(stone, 0.95), material: mat
        });
        DG.box(kit, lintel, {
            name: "keystone", at: [0, -0.02, 0.02], size: [0.34, 0.44, 0.3],
            color: DG.shade(stone, 1.05), material: mat
        });

        // ---- closed door ---------------------------------------------------------------
        if (o.door) {
            var wood = [0.42, 0.36, 0.3], iron = [0.2, 0.19, 0.19];
            // The hinge is at the left edge of the opening; the leaf grows +X.
            // Rotating the hinge about Y would swing the whole door (and every
            // strap, stud and handle on it) — here it is just left a hair ajar.
            var hinge = DG.joint(this.root, "hinge", [-w / 2, 0, 0.05], [0, -DG.range(rng, 0, 4), 0]);
            var leaf = DG.box(kit, hinge, {
                name: "leaf", at: [w / 2, 0, 0], size: [w, ht, 0.08],
                color: wood, material: kit.materials.wood
            });
            [0.3, ht * 0.5, ht - 0.35].forEach(function (y) {
                var band = DG.box(kit, leaf, {
                    name: "band", at: [0, y, 0.045], size: [w * 0.98, 0.09, 0.015],
                    color: iron, material: kit.materials.iron
                });
                for (var s = 0; s < 5; s++) {
                    DG.part(band, {
                        name: "stud", mesh: kit.meshes.sphere,
                        at: [-w * 0.42 + s * w * 0.21, 0.045, 0.01], scale: [0.022, 0.022, 0.015],
                        color: iron, material: kit.materials.iron
                    });
                }
            });
            var plate = DG.box(kit, leaf, {
                name: "handlePlate", at: [w * 0.33, ht * 0.42, 0.045], size: [0.1, 0.16, 0.015],
                color: iron, material: kit.materials.iron
            });
            DG.part(plate, {
                name: "ring", mesh: kit.meshes.torus, at: [0, 0.02, 0.03], rot: [15, 0, 0],
                scale: [0.07, 0.07, 0.07], color: iron, material: kit.materials.iron
            });
            var grille = DG.box(kit, leaf, {
                name: "grille", at: [0, ht * 0.7, 0.042], size: [0.36, 0.26, 0.01],
                color: [0.03, 0.03, 0.03], material: kit.materials.hollow
            });
            for (var g = -1; g <= 1; g++) {
                DG.limb(kit, grille, {
                    name: "grilleBar", len: 0.26, r: 0.012, at: [g * 0.1, 0, 0.02],
                    color: iron, material: kit.materials.iron
                });
            }
        }

        // ---- corridor behind an open gate ------------------------------------------------
        // Boxes face outward, so each one is placed OUTSIDE the corridor and the
        // face pointing into the corridor is the one you see.
        if (o.corridor) {
            var len = 3.5, c = DG.joint(this.root, "corridor", [0, 0, -T]);
            var cc = [0.45, 0.55, 0.52], wm = kit.materials.wall;
            DG.part(c, { name: "corridor.floor", mesh: kit.meshes.box(w, 0.1, len, 2.4),
                at: [0, -0.1, -len / 2], scale: [1, 1, 1], color: [0.5, 0.55, 0.52], material: kit.materials.floor });
            DG.part(c, { name: "corridor.wall.L", mesh: kit.meshes.box(0.3, ht, len, 2.4),
                at: [-w / 2 - 0.15, 0, -len / 2], scale: [1, 1, 1], color: cc, material: wm });
            DG.part(c, { name: "corridor.wall.R", mesh: kit.meshes.box(0.3, ht, len, 2.4),
                at: [w / 2 + 0.15, 0, -len / 2], scale: [1, 1, 1], color: cc, material: wm });
            DG.part(c, { name: "corridor.roof", mesh: kit.meshes.box(w + 0.6, 0.3, len, 2.4),
                at: [0, ht, -len / 2], scale: [1, 1, 1], color: cc, material: wm });
            DG.part(c, { name: "corridor.end", mesh: kit.meshes.box(w, ht, 0.3, 2.4),
                at: [0, 0, -len - 0.15], scale: [1, 1, 1], color: [0.08, 0.1, 0.1], material: kit.materials.hollow });
        }
    }
}
