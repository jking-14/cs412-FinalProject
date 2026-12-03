// dungeon/Lantern.js — class Lantern (wall bracket + chain + lantern + light)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The hanging lantern on the right side of Dungeon.jpg. It is a wall prop: it
// is built in a wall frame (x along the wall, +z into the room, z = 0 on the
// wall face).
//
// Hierarchy ("(J)" = invisible joint):
//
//   lantern (J)                  on the wall face
//   └── plate                    iron plate bolted to the wall
//       └── arm                  bracket arm sticking out of the wall (+Z)
//           ├── brace            diagonal strut under the arm
//           └── hook (J)         at the tip of the arm
//               └── Chain        3-4 swinging links (see Chain.js)
//                   └── chain.end (J)
//                       └── cap              cone roof of the lantern
//                           ├── ring         carry ring on top of the cap
//                           └── cage (J)     the body hangs under the cap
//                               ├── post[0..3]   iron corner posts
//                               ├── base         bottom plate
//                               └── glass        glowing glass (emissive)
//                                   └── flame    the flame (emissive) — the
//                                                Light is kept on this node
//
// The chain links swing, so the cap, cage, glass and flame all swing with
// them for free. Each frame update() reads the flame's world position from
// its joint matrix and moves the point light there, so the light really
// moves with the lantern, and flickers by changing the light's intensity.
class Lantern {
    constructor(kit, parent, rng, o) {
        o = o || {};
        this.kit = kit;
        var iron = kit.materials.iron;
        var dark = [0.25, 0.24, 0.24];
        this.width = 0.5;
        this.depth = 0.7;
        this.phase = rng() * 10;
        var height = o.height || DG.range(rng, 2.3, 2.6);

        this.root = DG.joint(parent, "lantern", o.at, o.rot);

        // ---- bracket --------------------------------------------------------------
        var plate = DG.box(kit, this.root, {
            name: "lantern.plate", at: [0, height - 0.2, 0.02],
            size: [0.16, 0.32, 0.04], color: dark, material: iron
        });
        // Rx(90) turns the limb's +Y into +Z: the arm grows out of the wall.
        var arm = DG.limb(kit, plate, {
            name: "lantern.arm", len: 0.55, r: 0.025, taper: 1, segments: 6,
            at: [0, 0.26, 0], rot: [90, 0, 0], color: dark, material: iron
        });
        DG.limb(kit, plate, {
            name: "lantern.brace", len: 0.34, r: 0.018, taper: 1, segments: 5,
            at: [0, 0.02, 0], rot: [45, 0, 0], color: dark, material: iron
        });
        // The hook joint undoes the arm's 90° so the chain hangs straight down.
        var hook = DG.joint(arm, "lantern.hook", [0, 0.52, 0], [-90, 0, 0]);

        // ---- chain ----------------------------------------------------------------
        this.chain = new Chain(kit, hook, {
            links: 3 + Math.floor(rng() * 2), size: 0.9, swing: 2.5,
            phase: this.phase, speed: 1.2
        });

        // ---- lantern body ----------------------------------------------------------
        // Cap: a 4-sided cone; flipped joint so its point is up.
        var cap = DG.limb(kit, this.chain.end, {
            name: "lantern.cap", len: 0.12, r: 0.13, taper: 0, segments: 4,
            at: [0, -0.12, 0], rot: [0, 45, 0], color: dark, material: iron
        });
        DG.part(cap, {
            name: "lantern.ring", mesh: kit.meshes.torus, at: [0, 0.13, 0],
            scale: [0.03, 0.03, 0.03], color: dark, material: iron
        });
        var cage = DG.joint(cap, "lantern.cage", [0, 0, 0], [0, -45, 0]);
        for (var i = 0; i < 4; i++) {
            var px = (i < 2 ? -1 : 1) * 0.075, pz = (i % 2 ? -1 : 1) * 0.075;
            DG.limb(kit, cage, {
                name: "lantern.post", len: 0.24, r: 0.012, taper: 1, segments: 4,
                at: [px, -0.24, pz], color: dark, material: iron
            });
        }
        DG.box(kit, cage, {
            name: "lantern.base", at: [0, -0.27, 0], size: [0.2, 0.03, 0.2],
            color: dark, material: iron
        });
        var glass = DG.limb(kit, cage, {
            name: "lantern.glass", len: 0.22, r: 0.07, taper: 0.8, segments: 8,
            at: [0, -0.24, 0], color: [1, 0.85, 0.55], material: kit.materials.glass
        });
        this.flame = DG.part(glass, {
            name: "lantern.flame", mesh: kit.meshes.sphere, at: [0, 0.08, 0],
            scale: [0.025, 0.05, 0.025], color: [1, 0.8, 0.4], material: kit.materials.flame
        });

        // Warm point light that follows the flame (positioned in update()).
        this.light = new Light(LightType.POINT)
            .setColor(1.0, 0.75, 0.45)
            .setIntensity(1.3)
            .setRange(o.range || 10.0);
        this.baseIntensity = 1.3;
    }

    update(time) {
        this.chain.update(time);
        // Flicker: two sine waves at odd speeds look less regular than one.
        this.light.intensity = this.baseIntensity *
            (0.85 + 0.1 * Math.sin(time * 9.0 + this.phase) + 0.05 * Math.sin(time * 23.0 + this.phase * 3));
        DG.worldPosition(this.flame, this.light.position);
    }
}
