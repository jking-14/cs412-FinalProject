// dungeon/CeilingHole.js — class CeilingHole (broken hole in the vault + green light)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The ragged hole at the top of Dungeon.jpg, with sickly green light coming
// through it. The hole itself is CUT OUT of the vault mesh (DungeonShell asks
// contains() for every little patch of ceiling and leaves out the ones inside
// the hole). This class adds everything around it:
//
// Hierarchy ("(J)" = invisible joint), built in the VAULT frame (the vault
// runs along local Z, see DungeonShell):
//
//   hole (J)                    center of the hole, on the ceiling surface
//   ├── sky                     glowing green dome just above the hole (emissive),
//   │                           what you see when you look up through it
//   ├── rimRock[0..n]           broken stones sitting around the ragged edge,
//   │                           each one placed on the curved ceiling surface
//   └── root[0..m] (J)          ANIMATED: roots / vines dangling through the hole
//       └── rootSeg             each root is 2-3 limb segments, each a child
//           └── rootSeg         of the one above, bent a little at each joint
//               └── ...
//
// Lights (returned in this.lights): a downward green SPOT light that makes
// the pool of light on the floor, and a weak POINT light just under the hole
// that lights the ceiling around it.
class CeilingHole {
    // o: { x, z, radius, yAt: function(x) -> ceiling height, rng }
    constructor(kit, parent, o) {
        var rng = this.rng = o.rng;
        this.x = o.x;
        this.z = o.z;
        this.radius = o.radius;
        this.time = 0;

        // Ragged outline: radius(θ) = R * (1 + a sum of a few random sine waves).
        this.waves = [];
        for (var k = 2; k <= 5; k++) {
            this.waves.push({ k: k, a: DG.range(rng, 0.04, 0.12), p: rng() * Math.PI * 2 });
        }

        var y0 = o.yAt(o.x);
        this.root = DG.joint(parent, "ceilingHole", [o.x, y0, o.z]);

        // ---- sky glow --------------------------------------------------------------
        // A squashed sphere above the hole. Its underside faces down into the
        // room, so it shows through the hole.
        DG.part(this.root, {
            name: "hole.sky", mesh: kit.meshes.sphere, at: [0, 0.55, 0],
            scale: [o.radius * 1.5, 0.5, o.radius * 1.5],
            color: [0.4, 1.0, 0.75], material: kit.materials.sky
        });

        // ---- rocks around the rim --------------------------------------------------
        var rocks = Math.round(o.radius * 9);
        for (var i = 0; i < rocks; i++) {
            var th = (i + rng() * 0.6) / rocks * Math.PI * 2;
            var r = this.edgeRadius(th) * DG.range(rng, 0.95, 1.12);
            var rx = r * Math.cos(th), rz = r * Math.sin(th);
            var s = DG.range(rng, 0.08, 0.18);
            DG.part(this.root, {
                name: "hole.rimRock", mesh: rng() < 0.5 ? kit.meshes.cube : kit.meshes.sphere,
                at: [rx, o.yAt(o.x + rx) - y0 - s * 0.2, rz],
                rot: [DG.jitter(rng, 40), rng() * 360, DG.jitter(rng, 40)],
                scale: [s * DG.range(rng, 0.8, 1.6), s, s * DG.range(rng, 0.8, 1.4)],
                color: DG.shade([0.62, 0.74, 0.7], DG.range(rng, 0.75, 1.0)),
                material: kit.materials.block
            });
        }

        // ---- dangling roots ---------------------------------------------------------
        this.roots = [];
        var nRoots = 3 + Math.floor(rng() * 4);
        for (var j = 0; j < nRoots; j++) {
            var a = rng() * Math.PI * 2;
            var rr = this.edgeRadius(a) * DG.range(rng, 0.85, 1.0);
            // Rx(180) flips the limb so it grows DOWN from the edge of the hole.
            var anchor = DG.joint(this.root, "hole.root",
                [rr * Math.cos(a), o.yAt(o.x + rr * Math.cos(a)) - y0 + 0.05, rr * Math.sin(a)],
                [180 + DG.jitter(rng, 15), 0, DG.jitter(rng, 15)]);
            anchor.phase = rng() * 6.28;
            anchor.baseZ = anchor.jointRotation.z;
            this.roots.push(anchor);
            var prev = anchor, segs = 2 + Math.floor(rng() * 2), rad = DG.range(rng, 0.02, 0.035);
            for (var sg = 0; sg < segs; sg++) {
                var len = DG.range(rng, 0.25, 0.5);
                prev = DG.limb(kit, prev, {
                    name: "hole.rootSeg", len: len, r: rad, taper: 0.7, segments: 5,
                    at: [0, sg === 0 ? 0 : prev.len, 0],
                    rot: sg === 0 ? [0, 0, 0] : [DG.jitter(rng, 25), 0, DG.jitter(rng, 25)],
                    color: [0.22, 0.2, 0.15], material: kit.materials.wood
                });
                rad *= 0.7;
            }
        }

        // ---- lights -----------------------------------------------------------------
        var p = DG.worldPosition(this.root);
        this.spot = new Light(LightType.SPOT)
            .setPosition(p.x, p.y + 0.3, p.z)
            .setDirection(0, -1, 0)
            .setColor(0.4, 1.0, 0.7)
            .setIntensity(3.0)
            .setRange(14.0)
            .setSpotAngles(18, 38)
            .setAttenuation(1.0, 0.04, 0.01);
        this.glow = new Light(LightType.POINT)
            .setPosition(p.x, p.y - 0.4, p.z)
            .setColor(0.35, 0.9, 0.65)
            .setIntensity(0.9)
            .setRange(6.0);
        this.lights = [this.spot, this.glow];
    }

    // Distance from the hole center to its ragged edge in direction θ.
    edgeRadius(th) {
        var k = 1;
        for (var i = 0; i < this.waves.length; i++) {
            var w = this.waves[i];
            k += w.a * Math.sin(w.k * th + w.p);
        }
        return this.radius * k;
    }

    // Is the vault-frame point (x, z) inside the hole? (DungeonShell uses this
    // to leave those ceiling patches out.)
    contains(x, z) {
        var dx = x - this.x, dz = z - this.z;
        return Math.hypot(dx, dz) < this.edgeRadius(Math.atan2(dz, dx));
    }

    update(time) {
        // Slow shimmer of the green light, and the roots sway a little.
        this.spot.intensity = 3.0 + 0.35 * Math.sin(time * 0.9) + 0.15 * Math.sin(time * 2.3);
        for (var i = 0; i < this.roots.length; i++) {
            var r = this.roots[i];
            r.jointRotation.z = r.baseZ + 4 * Math.sin(time * 0.7 + r.phase);
        }
    }
}
