// dungeon/DungeonRoom.js — class DungeonRoom (ties the dungeon package together)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order and usage.
//
// Room-level hierarchy ("(J)" = invisible joint):
//
//   floor                          ROOT of the whole room (flagstone floor),
//   │                              its joint is at the room's origin
//   ├── wall.north/east/south/west (J)   wall frames (DungeonShell)
//   │   ├── wallBlock[...]
//   │   ├── doorway                Doorway on gate sides
//   │   └── wall props             PrisonCell, Workbench, ChainRail, WorkTable,
//   │                              WoodenWheel, PlankStack, Lantern, Doorway(door)
//   ├── vault (J)                  ceiling, lunettes, StoneArch ribs, CeilingHole
//   ├── crate / barrel (J) ...     floor props
//   └── rubble (J) ...             rubble piles (one big one under the hole)
//
// Wall props are hung on the wall frames, so each prop only has to know where
// it is ALONG its wall (u) — the wall frame turns it to face into the room,
// whichever of the four walls it is on.
//
// Same interface as GraveyardRoom / Wall, so Rooms.js can use it:
//   root, lights, update(dt), collidesWithBox(box)
class DungeonRoom {
    constructor(gl, options) {
        var o = this.options = Object.assign({}, DungeonDefaults, options || {});
        o.size = Math.max(8, o.size);
        var size = this.size = o.size;
        var origin = Array.isArray(o.origin) ? o.origin : [o.origin.x, o.origin.y, o.origin.z];
        this.origin = origin;

        var rng = this.rng = DG.makeRng(o.seed);
        var kit = this.kit = DungeonKit.get(gl);
        this.time = 0;
        this.animated = [];          // anything with update(time)
        this.lanterns = [];

        // ---- ROOT: the floor ---------------------------------------------------
        this.root = new Model(DungeonRoom.createFloorMesh(gl, size, 3.0));
        this.root.transform.setName("dungeon").enableJointFrames();
        this.root.transform.jointTranslation.set(origin[0], origin[1], origin[2]);
        this.root.setColor(0.5, 0.6, 0.56).setMaterial(kit.materials.floor);

        // ---- walls, vault, ribs, ceiling hole -----------------------------------
        var shell = this.shell = new DungeonShell(kit, this.root, o, rng);
        var hi = this.hi = shell.hi;
        this.colliders = shell.colliders.slice();
        this.lights = shell.lights.slice();
        if (shell.hole) this.animated.push(shell.hole);

        // Free stretches of each wall, in that wall's u coordinate.
        this.free = {};
        var self = this;
        DG.SIDE_NAMES.forEach(function (side) {
            self.free[side] = DungeonRoom.subtract([[-hi + 0.15, hi - 0.15]], shell.blocked[side]);
        });

        // Footprints of everything placed so far (room space AABBs), used to
        // keep floor props from landing on top of wall props.
        this.placedBoxes = [];

        // ---- doorways in the gate openings ----------------------------------------
        o.gates.forEach(function (side) {
            if (!shell.sides[side]) return;
            new Doorway(kit, shell.sides[side], {
                at: [0, 0, 0], width: shell.gateWidth, height: shell.gateHeight,
                wallThickness: o.wallThickness, corridor: o.corridors, rng: rng
            });
            // Keep the way in from each gate clear of props.
            self.placedBoxes.push(DG.wallRectToRoom(side, hi, -shell.gateWidth / 2 - 0.3,
                shell.gateWidth / 2 + 0.3, 0, 3.0));
        });

        // ---- wall props ---------------------------------------------------------------
        var counts = this.counts = dungeonCountsForSize(size, o);

        // Lanterns first (they are the room's light), spread over the walls.
        for (var l = 0; l < counts.lanterns; l++) {
            var lantern = this.placeWallProp(function (frame, at) {
                return new Lantern(kit, frame, rng, { at: at });
            }, 0.6, DG.SIDE_NAMES[l % 4]);
            if (lantern) {
                this.lanterns.push(lantern);
                this.animated.push(lantern);
                this.lights.push(lantern.light);
            }
        }

        // Then the big props: one cell and one cabinet always, the rest random.
        var makers = {
            cell: function (f, at) { return new PrisonCell(kit, f, rng, { at: at }); },
            bench: function (f, at) { return new Workbench(kit, f, rng, { at: at }); },
            rail: function (f, at, w) { return new ChainRail(kit, f, rng, { at: at, width: w }); },
            table: function (f, at) { return new WorkTable(kit, f, rng, { at: at }); },
            wheel: function (f, at) { return new WoodenWheel(kit, f, rng, { at: at }); },
            planks: function (f, at) { return new PlankStack(kit, f, rng, { at: at }); },
            door: function (f, at) {
                return new Doorway(kit, f, { at: at, width: 1.2, height: 2.2, wallThickness: o.wallThickness,
                    door: true, rng: rng });
            }
        };
        // Approximate widths used to look for a free spot before building.
        var widths = { cell: 2.4, bench: 2.1, rail: 2.6, table: 1.6, wheel: 1.6, planks: 2.2, door: 1.9 };
        var weights = [["cell", 2], ["bench", 2], ["rail", 3], ["table", 2], ["wheel", 1.2],
            ["planks", 2], ["door", 0.6]];
        var list = ["cell", "bench"];
        while (list.length < counts.wallProps) list.push(DungeonRoom.weightedPick(rng, weights));
        var doors = 0;
        list.forEach(function (kind) {
            if (kind === "door" && doors++ > 0) kind = "rail";
            var w = kind === "rail" ? DG.range(rng, 1.8, 3.2) : widths[kind];
            var prop = self.placeWallProp(function (frame, at) {
                return makers[kind](frame, at, w);
            }, w);
            if (prop && prop.update) self.animated.push(prop);
        });

        // ---- floor props ----------------------------------------------------------------
        this.floorProps = [];
        // The big rubble heap under the ceiling hole.
        if (shell.hole) {
            var hp = shell.vaultToRoom(shell.hole.x, shell.hole.z);
            var heap = new RubblePile(kit, this.root, hp, rng, 1.4);
            // Solid only if it is clear of the spawn spot (tiny rooms can't
            // keep the hole away from the middle).
            var solid = Math.hypot(hp[0], hp[1]) > o.clearRadius + heap.radius;
            this.addFloorProp(heap, hp, solid ? heap.radius * 0.6 : 0);
        }
        for (var c = 0; c < counts.floorProps; c++) {
            var r = rng() < 0.55 ? 0.5 : 0.4;
            // Crates and barrels mostly huddle near the walls, like in storage.
            var p = this.findSpot(r, rng() < 0.75 ? 2.2 : null);
            if (!p) continue;
            var prop = r === 0.5 ? new Crate(kit, this.root, p, rng) : new Barrel(kit, this.root, p, rng);
            this.addFloorProp(prop, p, prop.radius);
        }
        for (var k = 0; k < counts.rubble; k++) {
            var rp = this.findSpot(0.7, null);
            if (!rp) continue;
            var pile = new RubblePile(kit, this.root, rp, rng, DG.range(rng, 0.5, 1.0));
            // Small piles are walkable (no collider); just reserve the spot.
            this.addFloorProp(pile, rp, 0);
        }
    }

    // Find a free stretch of wall `width` wide and build a prop there.
    //   build(frame, at) creates the prop on the wall frame at wall-frame
    //   position `at` = [u, 0, 0]. Returns the prop, or null if no room.
    placeWallProp(build, width, preferSide) {
        var rng = this.rng;
        for (var attempt = 0; attempt < 30; attempt++) {
            var side = (preferSide && attempt < 10) ? preferSide : DG.pick(rng, DG.SIDE_NAMES);
            var gaps = this.free[side].filter(function (g) { return g[1] - g[0] >= width; });
            if (!gaps.length) continue;
            var g = DG.pick(rng, gaps);
            var u = DG.range(rng, g[0] + width / 2, g[1] - width / 2);
            // Near a corner the prop could run into one on the next wall over.
            var guess = DG.wallRectToRoom(side, this.hi, u - width / 2, u + width / 2, 0, 0.9);
            if (this.overlapsPlaced(guess)) continue;
            var prop = build(this.shell.sides[side], [u, 0, 0]);
            var pw = prop.width || width, pd = prop.depth || 0.5;
            this.free[side] = DungeonRoom.subtract(this.free[side], [[u - pw / 2 - 0.15, u + pw / 2 + 0.15]]);
            var box = DG.wallRectToRoom(side, this.hi, u - pw / 2, u + pw / 2, 0, pd);
            this.placedBoxes.push(box);
            if (!(prop instanceof Lantern)) this.colliders.push(box);
            return prop;
        }
        return null;
    }

    // Random spot on the floor for something of radius r. If nearWall is set,
    // the spot is within that distance of a wall. Dart throwing: try up to 60
    // random positions and keep the first one that doesn't overlap anything.
    findSpot(r, nearWall) {
        var rng = this.rng, lim = this.hi - r - 0.1;
        var clear = Math.min(this.options.clearRadius, this.hi * 0.3);
        for (var attempt = 0; attempt < 60; attempt++) {
            var x = DG.range(rng, -lim, lim), z = DG.range(rng, -lim, lim);
            if (nearWall && nearWall < lim && attempt < 40) {
                // Push the dart toward a random wall.
                var s = rng() < 0.5 ? 1 : -1;
                if (rng() < 0.5) x = s * DG.range(rng, lim - nearWall, lim);
                else z = s * DG.range(rng, lim - nearWall, lim);
            }
            if (Math.hypot(x, z) < clear + r) continue;
            var ok = true;
            for (var i = 0; i < this.placedBoxes.length; i++) {
                var b = this.placedBoxes[i];
                if (x + r > b[0] && x - r < b[2] && z + r > b[1] && z - r < b[3]) { ok = false; break; }
            }
            if (ok) return [x, z];
        }
        return null;
    }

    overlapsPlaced(b) {
        for (var i = 0; i < this.placedBoxes.length; i++) {
            var q = this.placedBoxes[i];
            if (b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) return true;
        }
        return false;
    }

    addFloorProp(prop, p, colliderRadius) {
        this.floorProps.push(prop);
        var r = prop.radius;
        this.placedBoxes.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
        if (colliderRadius > 0) {
            var c = colliderRadius;
            this.colliders.push([p[0] - c, p[1] - c, p[0] + c, p[1] + c]);
        }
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
        for (var i = 0; i < this.animated.length; i++) this.animated[i].update(this.time);
    }

    // ---- small static helpers ------------------------------------------------------

    // Intervals minus intervals: [[a, b], ...] with the `cut` ranges removed.
    static subtract(intervals, cuts) {
        var out = intervals.slice();
        cuts.forEach(function (c) {
            var next = [];
            out.forEach(function (iv) {
                if (c[1] <= iv[0] || c[0] >= iv[1]) { next.push(iv); return; }
                if (c[0] > iv[0]) next.push([iv[0], c[0]]);
                if (c[1] < iv[1]) next.push([c[1], iv[1]]);
            });
            out = next;
        });
        return out;
    }

    static weightedPick(rng, weights) {
        var total = 0;
        weights.forEach(function (w) { total += w[1]; });
        var x = rng() * total;
        for (var i = 0; i < weights.length; i++) {
            x -= weights[i][1];
            if (x <= 0) return weights[i][0];
        }
        return weights[weights.length - 1][0];
    }

    // Floor quad covering the whole block, with UVs that repeat every `tile` units.
    static createFloorMesh(gl, size, tile) {
        var h = size / 2, uv = size / tile;
        return gl.fCreateMeshVAO("dungeon_floor_" + size.toFixed(3) + "_" + tile.toFixed(3),
            [0, 1, 2, 0, 2, 3],
            [-h, 0, -h, -h, 0, h, h, 0, h, h, 0, -h],
            [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
            [0, 0, 0, uv, uv, uv, uv, 0]);
    }
}
