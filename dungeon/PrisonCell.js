// dungeon/PrisonCell.js — class PrisonCell (barred, arched cell in the wall)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The arched, barred opening on the left wall of Dungeon.jpg. The wall is not
// actually dug out: a black panel on the wall face reads as the dark inside
// of the cell, and the deep stone arch and the bars in front of it give the
// opening its depth.
//
// Built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall's inside face).
//
// Hierarchy ("(J)" = invisible joint):
//
//   cell (J)
//   ├── darkness                  black panel (the cell's inside) up to the spring line
//   │   └── darknessTop           black half-disc filling the curved top
//   ├── arch                      StoneArch: pier.L/.R -> impost, spring -> voussoirs
//   └── hinge (J)                 ANIMATED: the gate creaks back and forth a little
//       └── gate (J)              (an open cell's gate is swung out on this hinge)
//           ├── stile.L / .R      thick end bars
//           ├── bar[0..n]         vertical bars; each one is as tall as the
//           │                     arch is at that x, so the gate fits the curve
//           ├── rail[0..1]        flat cross straps
//           │   └── rivet[...]    where each bar crosses the strap
//           └── lockBox           the lock, on the strap at the free end
//               └── keyhole
//
// Everything on the gate hangs off the hinge joint, so one rotation about Y
// swings all bars, straps, rivets and the lock together around the left pier.
class PrisonCell {
    constructor(kit, parent, rng, o) {
        var A = DG.range(rng, 0.65, 0.85);           // half width of the opening
        var B = A * DG.range(rng, 0.85, 1.05);       // height of the arch curve
        var spring = DG.range(rng, 1.3, 1.55);       // height where the curve starts
        var pier = 0.3, depth = 0.36;
        var iron = kit.materials.iron, black = [0.12, 0.11, 0.1];
        this.width = 2 * (A + pier) + 0.1;
        this.depth = depth + 0.1;
        this.phase = rng() * 6.28;

        this.root = DG.joint(parent, "cell", o.at, o.rot);

        // ---- the dark inside -----------------------------------------------------
        var dark = DG.box(kit, this.root, {
            name: "darkness", at: [0, 0, 0.01], size: [A * 2, spring, 0.02],
            color: [0.02, 0.025, 0.025], material: kit.materials.hollow
        });
        // A cylinder turned on its side (Rx 90 points its axis along Z) makes a
        // disc; its lower half hides inside the panel, the upper half fills the arch.
        DG.part(dark, {
            name: "darknessTop", mesh: kit.meshes.cylinder(1, 20), at: [0, spring, 0],
            rot: [90, 0, 0], scale: [A, 0.02, B], color: [0.02, 0.025, 0.025],
            material: kit.materials.hollow
        });

        // ---- stone arch -------------------------------------------------------------
        this.arch = new StoneArch(kit, this.root, {
            name: "cell.arch", at: [0, 0, depth / 2],
            span: A * 2, rise: B, spring: spring, block: 0.26, depth: depth,
            pierWidth: pier, color: [0.55, 0.64, 0.6], rng: rng
        });

        // ---- gate ---------------------------------------------------------------------
        // Open cells have the gate swung out into the room.
        this.open = rng() < 0.3 ? DG.range(rng, 50, 100) : 0;
        this.hinge = DG.joint(this.root, "hinge", [-A, 0, depth * 0.55], [0, -this.open, 0]);
        var gate = DG.joint(this.hinge, "gate");
        var heightAt = function (x) {               // x measured from the hinge
            var u = (x - A) / A;
            return spring + B * Math.sqrt(Math.max(0, 1 - u * u)) - 0.04;
        };
        [[0.02, "stile.L"], [A * 2 - 0.02, "stile.R"]].forEach(function (s) {
            DG.limb(kit, gate, {
                name: s[1], len: heightAt(s[0]), r: 0.03, segments: 6, at: [s[0], 0, 0],
                color: black, material: iron
            });
        });
        var nBars = Math.max(5, Math.round(A * 2 / 0.15));
        var barX = [];
        for (var i = 1; i < nBars; i++) {
            var x = A * 2 * i / nBars;
            barX.push(x);
            // A bent bar here and there (old cell!). The bend is on the bar's
            // own joint, so only that bar leans.
            var bent = rng() < 0.1;
            DG.limb(kit, gate, {
                name: "bar", len: heightAt(x), r: 0.018, segments: 5, at: [x, 0, 0],
                rot: bent ? [DG.jitter(rng, 4), 0, DG.jitter(rng, 4)] : [0, 0, 0],
                color: black, material: iron
            });
        }
        var rails = [0.18, spring - 0.15];
        var lockRail = null;
        rails.forEach(function (y, k) {
            var rail = DG.box(kit, gate, {
                name: "rail", at: [A, y, 0], size: [A * 2, 0.06, 0.03],
                color: black, material: iron
            });
            barX.forEach(function (bx) {
                DG.part(rail, {
                    name: "rivet", mesh: kit.meshes.sphere, at: [bx - A, 0.03, 0.018],
                    scale: [0.018, 0.018, 0.012], color: black, material: iron
                });
            });
            if (k === 1) lockRail = rail;
        });
        var lock = DG.box(kit, lockRail, {
            name: "lockBox", at: [A - 0.12, -0.12, 0.03], size: [0.14, 0.2, 0.05],
            color: [0.22, 0.18, 0.15], material: iron
        });
        DG.box(kit, lock, {
            name: "keyhole", at: [0, 0.06, 0.026], size: [0.02, 0.05, 0.005],
            color: [0.01, 0.01, 0.01], material: kit.materials.hollow
        });
    }

    // The gate creaks: a slow, small wobble on top of its open angle.
    update(time) {
        this.hinge.jointRotation.y = -this.open - 1.5 * (0.5 + 0.5 * Math.sin(time * 0.6 + this.phase));
    }
}
