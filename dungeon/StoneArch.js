// dungeon/StoneArch.js — class StoneArch (hierarchical masonry arch)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// Used three times in the room: the RIBS that hold up the vaulted ceiling,
// the arch around the PRISON CELL, and nowhere else needs to know how arches
// are built — it just asks for one.
//
// Hierarchy ("(J)" = invisible joint, everything else is a drawn Model):
//
//   arch (J)                  base center of the opening, on the floor
//   ├── pier.L                stone pillar, joint at its foot
//   │   └── impost.L          wider cap stone on top of the pier
//   ├── pier.R                (mirror)
//   │   └── impost.R
//   └── spring (J)            the "springing line": where the curve starts
//       ├── voussoir[0..n-1]  wedge stones placed around a half ellipse
//       └── keystone          the bigger center stone at the very top
//
// How the curve is laid out: the inside edge of the arch (the intrados) is the
// half ellipse  x = A cos t,  y = B sin t  (t from 0 to 180 degrees) in the
// spring joint's frame. Each voussoir's joint sits on that curve pushed out by
// half a block, and is rotated about Z so its local +Y points straight out
// from the curve (along the ellipse normal). The stone mesh is then a box
// scaled [chord length, block thickness, depth], so the stones fan out around
// the opening the way real masonry does.
//
// Because every stone hangs off `spring`, moving or rotating the arch's root
// joint carries the whole arch (piers + curve) with it, and changing the
// spring height lifts only the curve.
class StoneArch {
    // o: {
    //   at, rot        placement of the arch joint in the parent's frame
    //   span           inside width of the opening (2A)
    //   rise           height of the curve above the spring line (B)
    //   spring         height of the spring line above the floor
    //   block          thickness of the stones (radially)
    //   depth          thickness of the arch front-to-back (local Z)
    //   pierWidth      width of each pier (0 = no piers, e.g. ceiling ribs on a gate)
    //   count          number of voussoirs (odd numbers give a center keystone)
    //   color, material, rng (optional: small random color variation per stone)
    //   piers          ["L", "R"] which piers to build (default both)
    // }
    constructor(kit, parent, o) {
        this.kit = kit;
        var A = o.span / 2, B = o.rise, b = o.block, d = o.depth;
        var mat = o.material || kit.materials.block;
        var color = o.color || [0.7, 0.78, 0.74];
        var rng = o.rng;
        var n = o.count || Math.max(5, Math.round(Math.PI * (A + B) / 2 / 0.45) | 1);

        this.root = DG.joint(parent, o.name || "arch", o.at, o.rot);
        this.stones = [];

        // ---- piers (with impost caps) -------------------------------------------
        var piers = o.piers || ["L", "R"];
        if (o.pierWidth > 0) {
            for (var p = 0; p < piers.length; p++) {
                var sideSign = piers[p] === "L" ? -1 : 1;
                var px = sideSign * (A + o.pierWidth / 2);
                var pier = DG.box(kit, this.root, {
                    name: "pier." + piers[p], at: [px, 0, 0],
                    size: [o.pierWidth, o.spring, d], color: color, material: mat
                });
                // Impost: overhangs the pier a little on every side.
                DG.box(kit, pier, {
                    name: "impost." + piers[p], at: [0, o.spring - 0.12, 0],
                    size: [o.pierWidth + 0.1, 0.14, d + 0.08],
                    color: DG.shade(color, 0.92), material: mat
                });
            }
        }

        // ---- the curve ----------------------------------------------------------
        this.spring = DG.joint(this.root, "spring", [0, o.spring, 0]);
        for (var i = 0; i < n; i++) {
            var t0 = Math.PI * i / n, t1 = Math.PI * (i + 1) / n, t = (t0 + t1) / 2;
            // Chord length of this piece of the curve (measured half a block out).
            var ax = (A + b / 2), by = (B + b / 2);
            var chord = Math.hypot(ax * (Math.cos(t1) - Math.cos(t0)), by * (Math.sin(t1) - Math.sin(t0)));
            // Outward normal of the ellipse x = A cos t, y = B sin t.
            var nx = Math.cos(t) / A, ny = Math.sin(t) / B, nl = Math.hypot(nx, ny);
            nx /= nl; ny /= nl;
            // Rz(angle) turns +Y into (-sin, cos); make that equal the normal.
            var angle = Math.atan2(-nx, ny) * Transform.rad2Deg;
            var isKey = (n % 2 === 1) && i === (n - 1) / 2 && o.keystone !== false;
            var k = rng ? DG.range(rng, 0.85, 1.05) : 1;
            var stone = DG.part(this.spring, {
                name: isKey ? "keystone" : "voussoir",
                mesh: kit.meshes.cube,
                // Joint on the intrados; the box is pushed out half a block.
                at: [A * Math.cos(t), B * Math.sin(t), 0],
                rot: [0, 0, angle],
                offset: [0, b / 2 + (isKey ? 0.04 : 0), 0],
                scale: [chord * 1.03, b + (isKey ? 0.08 : 0), d + (isKey ? 0.06 : 0)],
                color: DG.shade(color, k), material: mat
            });
            this.stones.push(stone);
        }
    }
}
