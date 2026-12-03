// dungeon/Chain.js — class Chain (hanging chain, a swinging joint hierarchy)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// A chain is the textbook example of a hierarchical model: every link is the
// CHILD of the link above it.
//
//   chain (J)                 anchor point (on a rail, bracket or ceiling)
//   └── link[0]               joint at the top of the link, ANIMATED swing
//       └── link[1]           hangs from the bottom of link[0], turned 90° about Y
//           └── link[2]       ...
//               └── ...
//                   └── end (J)   where the shackle / hook / lantern is attached
//
// Each link's joint sits `pitch` below the previous link's joint, and every
// other link is turned 90 degrees about Y so the rings interlock like a real
// chain (the 90 degrees is relative to the parent, so it is a FIXED rotation
// on every link after the first). Each link also gets a small swing rotation (about X and Z). Because
// world(link k) = world(link k-1) * T(0,-pitch,0) * R(swing k), the rotations
// ADD UP down the chain: a 3 degree swing on 6 links bends the bottom of the
// chain much further than the top, so the whole thing sways like a pendulum
// without any physics.
class Chain {
    // o: { at, links, pitch, size, color, swing (degrees), phase }
    constructor(kit, parent, o) {
        this.links = [];
        this.swing = o.swing === undefined ? 3 : o.swing;
        this.phase = o.phase || 0;
        this.speed = o.speed || 1.6;
        var s = o.size || 1;
        var pitch = this.pitch = (o.pitch || 0.1) * s;
        var color = o.color || [0.32, 0.3, 0.3];

        this.root = DG.joint(parent, "chain", o.at, o.rot);
        var prev = this.root;
        for (var i = 0; i < o.links; i++) {
            var link = DG.part(prev, {
                name: "link", mesh: kit.meshes.torus,
                // The first link hangs from the anchor, the rest from the
                // bottom of the previous link.
                at: [0, i === 0 ? 0 : -pitch, 0],
                // 90° relative to the parent link. Rotations accumulate down
                // the hierarchy, so the rings alternate 0, 90, 180 (= 0), ...
                fixed: [0, i === 0 ? 0 : 90, 0],
                // The torus is a ring in XY; stretch it in Y to make an oval link
                // and push it down so the joint is at its top.
                offset: [0, -pitch * 0.6, 0],
                scale: [0.035 * s, 0.065 * s, 0.035 * s],
                color: color, material: kit.materials.iron
            });
            this.links.push(link);
            prev = link;
        }
        // Attachment point for whatever hangs on the end of the chain.
        this.end = DG.joint(prev, "chain.end", [0, -pitch * 1.15, 0]);
        this.length = pitch * (o.links + 0.15);
    }

    // Pendulum-like sway: each link swings a little, with a delay that grows
    // down the chain so the motion ripples from top to bottom.
    update(time) {
        for (var i = 0; i < this.links.length; i++) {
            var t = time * this.speed + this.phase - i * 0.35;
            this.links[i].transform.jointRotation.set(
                this.swing * Math.sin(t), 0, this.swing * 0.6 * Math.cos(t * 0.8));
        }
    }
}
