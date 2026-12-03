// graveyard/GraveyardRoom.js — class GraveyardRoom (ties the package together)
//
// Part of the graveyard package (one file per class). Load order:
//   GraveyardConfig.js, GraveyardHelpers.js, GraveyardKit.js, SpookyTree.js,
//   Gravestone.js, SpikedFence.js, GraveyardRoom.js

// ===========================================================================
// GRAVEYARD ROOM — ties it all together
// ===========================================================================
class GraveyardRoom {
    constructor(gl, options) {
        var o = this.options = Object.assign({}, GraveyardDefaults, options || {});
        o.size = Math.max(6, o.size);
        var size = this.size = o.size;
        var origin = Array.isArray(o.origin) ? o.origin : [o.origin.x, o.origin.y, o.origin.z];
        this.origin = origin;

        var rng = this.rng = GY.makeRng(o.seed);
        var kit = this.kit = GraveyardKit.get(gl);
        this.time = 0;

        // ---- ROOT: the graveyard ground --------------------------------------
        // The ground is the root Model of the whole room. Its joint sits at
        // the room center; every other piece of the room is a descendant.
        this.root = new Model(GraveyardRoom.createGroundMesh(gl, size + 1.0));
        this.root.transform.setName("graveyard").enableJointFrames();
        this.root.transform.jointTranslation.set(origin[0], origin[1], origin[2]);
        this.root.setColor(0.7, 0.72, 0.68).setMaterial(kit.materials.grass);

        // ---- fence ------------------------------------------------------------
        this.fence = new SpikedFence(kit, this.root, size, rng, o);
        this.colliders = this.fence.colliders.slice();

        // ---- trees and gravestones ---------------------------------------------
        var counts = graveyardCountsForSize(size, o);
        this.placed = [];
        this.trees = [];
        this.graves = [];

        for (var t = 0; t < counts.trees; t++) {
            var tp = this.findSpot(1.6);
            if (!tp) break;
            var tree = new SpookyTree(kit, this.root, tp, rng);
            this.trees.push(tree);
            this.addCircleCollider(tp, tree.radius + 0.1);
        }

        // Graves mostly face the same way (like rows in a real cemetery) with
        // some random jitter so it doesn't look too tidy.
        var facing = Math.floor(rng() * 4) * 90;
        for (var g = 0; g < counts.graves; g++) {
            var gp = this.findSpot(0.75);
            if (!gp) break;
            var grave = new Gravestone(kit, this.root, gp, rng, facing + GY.jitter(rng, 18));
            this.graves.push(grave);
            this.addCircleCollider(gp, grave.radius * 0.7);
        }

        // ---- lights: a few will-o'-wisps (optional for the scene to use) -------
        this.lights = [];
        var wisps = Math.min(6, 1 + Math.floor(size / 10));
        for (var l = 0; l < wisps; l++) {
            var lx = GY.range(rng, -size * 0.4, size * 0.4);
            var lz = GY.range(rng, -size * 0.4, size * 0.4);
            var light = new Light(LightType.POINT)
                .setPosition(origin[0] + lx, origin[1] + 1.2, origin[2] + lz)
                .setColor(0.35, 1.0, 0.55)
                .setIntensity(1.6)
                .setRange(9.0);
            light.baseY = origin[1] + 1.2;
            light.phase = rng() * 6.28;
            this.lights.push(light);
        }
    }

    // Random spot inside the fence that doesn't overlap anything placed yet.
    // Simple dart throwing: try up to 60 positions, keep the first that fits.
    findSpot(radius) {
        var o = this.options, half = this.size / 2 - 0.9 - radius * 0.6;
        for (var attempt = 0; attempt < 60; attempt++) {
            var x = GY.range(this.rng, -half, half);
            var z = GY.range(this.rng, -half, half);
            // The clear spawn area shrinks in small rooms so there is still
            // space left for trees and graves.
            var clear = Math.min(o.clearRadius, this.size * 0.12);
            if (Math.hypot(x, z) < clear + radius) continue;
            if (this.blocksGate(x, z, radius)) continue;
            var ok = true;
            for (var i = 0; i < this.placed.length; i++) {
                var p = this.placed[i];
                if (Math.hypot(p[0] - x, p[1] - z) < p[2] + radius) { ok = false; break; }
            }
            if (ok) {
                this.placed.push([x, z, radius]);
                return [x, z];
            }
        }
        return null;
    }

    // Keep a walkway clear in front of each gate.
    blocksGate(x, z, radius) {
        var h = this.size / 2, gw = this.options.gateWidth / 2 + radius;
        var g = this.options.gates;
        if (g.indexOf("north") !== -1 && Math.abs(x) < gw && z < -h + 3) return true;
        if (g.indexOf("south") !== -1 && Math.abs(x) < gw && z > h - 3) return true;
        if (g.indexOf("east") !== -1 && Math.abs(z) < gw && x > h - 3) return true;
        if (g.indexOf("west") !== -1 && Math.abs(z) < gw && x < -h + 3) return true;
        return false;
    }

    addCircleCollider(p, r) {
        this.colliders.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
    }

    // Player.getHitbox()-style box ({minX,maxX,minZ,maxZ} in world space).
    collidesWithBox(box) {
        var ox = this.origin[0], oz = this.origin[2];
        for (var i = 0; i < this.colliders.length; i++) {
            var c = this.colliders[i];
            if (box.minX < c[2] + ox && box.maxX > c[0] + ox &&
                box.minZ < c[3] + oz && box.maxZ > c[1] + oz) return true;
        }
        return false;
    }

    update(dt) {
        this.time += dt;
        if (!this.options.animate) return;
        for (var i = 0; i < this.trees.length; i++) this.trees[i].update(this.time);
        for (var l = 0; l < this.lights.length; l++) {
            var light = this.lights[l];
            light.position.y = light.baseY + 0.25 * Math.sin(this.time * 1.3 + light.phase);
            light.intensity = 1.3 + 0.4 * Math.sin(this.time * 2.1 + light.phase * 2);
        }
    }

    // Ground quad with UVs that repeat the grass texture every 2 units.
    static createGroundMesh(gl, size) {
        var h = size / 2, uv = size / 2;
        return gl.fCreateMeshVAO("graveyard_ground",
            [0, 1, 2, 0, 2, 3],
            [-h, 0, -h, -h, 0, h, h, 0, h, h, 0, -h],
            [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
            [0, 0, 0, uv, uv, uv, uv, 0]);
    }
}
