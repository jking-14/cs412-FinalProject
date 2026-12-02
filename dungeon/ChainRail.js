// dungeon/ChainRail.js — class ChainRail (iron bar on the wall with hanging chains)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The iron bar running along the right wall of Dungeon.jpg with shackles,
// rings and hooks dangling from it on chains.
//
// Built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall's inside face).
//
// Hierarchy ("(J)" = invisible joint):
//
//   rail (J)                      on the wall face at the bar's height
//   ├── bracket[0..k]             iron arms sticking out of the wall
//   ├── bar                       the long round bar (a limb turned to run along X)
//   └── hang[0..m] (J)            points along the bar
//       └── Chain                 links, each a child of the one above (Chain.js)
//           └── chain.end (J)
//               └── shackle | ring | hook
//                   (shackle = cuff -> hinge pin -> second cuff)
//                   (hook    = shank -> bend -> point)
//
// Swinging is done by the Chain objects; whatever hangs on the end of a chain
// is its child, so it swings along automatically.
class ChainRail {
    constructor(kit, parent, rng, o) {
        var len = this.width = o.width || DG.range(rng, 1.8, 3.2);
        this.depth = 0.4;
        var y = DG.range(rng, 2.3, 2.7), out = 0.16;
        var iron = kit.materials.iron, black = [0.2, 0.19, 0.19];
        this.chains = [];

        this.root = DG.joint(parent, "rail", o.at ? [o.at[0], y, o.at[2]] : [0, y, 0], o.rot);

        var nBr = Math.max(2, Math.round(len / 1.4));
        for (var b = 0; b < nBr; b++) {
            DG.box(kit, this.root, {
                name: "bracket", at: [-len / 2 + 0.1 + (len - 0.2) * b / (nBr - 1), -0.03, out / 2],
                size: [0.04, 0.06, out], color: black, material: iron
            });
        }
        // Rz(-90) turns the limb's +Y into +X, so the bar grows along the wall.
        DG.limb(kit, this.root, {
            name: "bar", len: len, r: 0.022, segments: 8, at: [-len / 2, 0, out],
            rot: [0, 0, -90], color: black, material: iron
        });

        var n = Math.max(2, Math.round(len / 0.55));
        for (var i = 0; i < n; i++) {
            if (rng() < 0.2) continue;
            var x = -len / 2 + len * (i + 0.5) / n + DG.jitter(rng, 0.08);
            var hang = DG.joint(this.root, "hang", [x, -0.01, out]);
            var chain = new Chain(kit, hang, {
                links: 3 + Math.floor(rng() * 10), swing: DG.range(rng, 1.5, 3.5),
                phase: rng() * 6.28, speed: DG.range(rng, 1.0, 1.8)
            });
            this.chains.push(chain);
            var kind = DG.pick(rng, ["shackle", "shackle", "ring", "hook"]);
            if (kind === "shackle") this.shackle(kit, chain.end, rng);
            else if (kind === "ring") {
                DG.part(chain.end, {
                    name: "ring", mesh: kit.meshes.torus, at: [0, -0.07, 0], rot: [0, 90, 0],
                    scale: [0.07, 0.07, 0.07], color: black, material: iron
                });
            } else this.hook(kit, chain.end);
        }
    }

    // Two cuffs joined by a pin: cuff -> pin -> cuff2 (each a child of the last).
    shackle(kit, at, rng) {
        var c = [0.22, 0.2, 0.19], iron = kit.materials.iron;
        var cuff = DG.part(at, {
            name: "shackle.cuff", mesh: kit.meshes.torus, at: [0, -0.06, 0], rot: [0, 90, 0],
            offset: [0, -0.04, 0], scale: [0.06, 0.06, 0.12], color: c, material: iron
        });
        var pin = DG.limb(kit, cuff, {
            name: "shackle.pin", len: 0.05, r: 0.012, segments: 5, at: [0, -0.1, 0], rot: [180, 0, 0],
            color: c, material: iron
        });
        DG.part(pin, {
            name: "shackle.cuff2", mesh: kit.meshes.torus, at: [0, 0.05, 0], rot: [DG.jitter(rng, 30), 0, 0],
            offset: [0, 0.06, 0], scale: [0.06, 0.06, 0.12], color: c, material: iron
        });
    }

    // Meat hook: shank -> bend (J) -> point.
    hook(kit, at) {
        var c = [0.25, 0.22, 0.2], iron = kit.materials.iron;
        var shank = DG.limb(kit, at, {
            name: "hook.shank", len: 0.18, r: 0.012, segments: 5, at: [0, 0, 0], rot: [180, 0, 0],
            color: c, material: iron
        });
        var bend = DG.limb(kit, shank, {
            name: "hook.bend", len: 0.07, r: 0.012, segments: 5, at: [0, 0.18, 0], rot: [-70, 0, 0],
            color: c, material: iron
        });
        DG.limb(kit, bend, {
            name: "hook.point", len: 0.08, r: 0.012, taper: 0, segments: 5, at: [0, 0.07, 0], rot: [-80, 0, 0],
            color: c, material: iron
        });
    }

    update(time) {
        for (var i = 0; i < this.chains.length; i++) this.chains[i].update(time);
    }
}
