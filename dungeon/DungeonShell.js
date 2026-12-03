// dungeon/DungeonShell.js — class DungeonShell (walls, vaulted ceiling, ribs, hole)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// The "box" of the room: four thick stone walls (split around any doorways),
// a barrel-vaulted ceiling with stone arch ribs, and the broken hole in it.
//
// Hierarchy ("(J)" = invisible joint):
//
//   floor (room root, made by DungeonRoom)
//   ├── wall.north (J)            WALL FRAME: on the inside face of the wall,
//   │   ├── wallBlock[...]        +X along the wall, +Z into the room.
//   │   │                         One block, or three around a doorway
//   │   │                         (left, right and the lintel above it).
//   │   └── (wall props)          DungeonRoom hangs the cell, cabinet, rail,
//   │                             lanterns, ... on these same wall frames.
//   ├── wall.east (J)  ...        the same, turned -90° about Y
//   ├── wall.south (J) ...        turned 180°
//   ├── wall.west (J)  ...        turned 90°
//   └── vault (J)                 VAULT FRAME: the vault always runs along this
//       │                         frame's local Z; turning the joint 90° about
//       │                         Y makes it run east-west instead.
//       ├── ceiling               the curved vault surface (one mesh, hole cut out)
//       ├── lunette.front/back    half-ellipse wall pieces that close the ends
//       │                         of the vault above the end walls
//       ├── rib[0..n]             StoneArch: pier.L / pier.R / spring -> voussoirs
//       └── ceilingHole           CeilingHole: sky glow, rim rocks, roots
//
// Vault shape: the cross-section is a half ellipse that starts on top of the
// long walls (at wallHeight) and rises `rise` units at the middle:
//     x = hi * cos t,   y = wallHeight + rise * sin t,    t in [0, 180°]
// where hi is half the inside width of the room. yAt(x) gives the ceiling
// height at any x across the vault.
class DungeonShell {
    constructor(kit, root, o, rng) {
        var gl = kit.gl;
        var S = o.size, T = o.wallThickness, h = S / 2;
        var hi = this.hi = h - T;                       // inside half width
        var H = this.H = o.wallHeight;
        var R = this.R = Math.min(o.maxVaultRise, hi * 0.6);
        var axis = this.axis = o.vaultAxis || (rng() < 0.5 ? "x" : "z");
        var gw = Math.min(o.gateWidth, hi * 2 - 2), gh = Math.min(o.gateHeight, H - 0.4);
        this.gateWidth = gw;
        this.gateHeight = gh;

        var wallColor = [0.62, 0.74, 0.7];              // greenish slate (see reference)
        this.colliders = [];                            // [minX, minZ, maxX, maxZ] room space
        this.blocked = { north: [], east: [], south: [], west: [] };  // wall-frame u ranges
        this.sides = {};
        var self = this;

        // ---- walls ---------------------------------------------------------------
        DG.SIDE_NAMES.forEach(function (side) {
            var at = DG.wallToRoom(side, hi, 0, 0);
            var frame = DG.joint(root, "wall." + side, [at[0], 0, at[1]], [0, DG.SIDES[side].yaw, 0]);
            self.sides[side] = frame;

            // North / south walls cover the corners; east / west fit between them.
            var len = (side === "north" || side === "south") ? S : hi * 2;
            var pieces = [[-len / 2, len / 2, 0, H]];     // [u0, u1, y0, y1]
            if (o.gates.indexOf(side) !== -1) {
                pieces = [[-len / 2, -gw / 2, 0, H], [gw / 2, len / 2, 0, H], [-gw / 2, gw / 2, gh, H]];
                self.blocked[side].push([-gw / 2 - 0.6, gw / 2 + 0.6]);
            }
            pieces.forEach(function (p) {
                var w = p[1] - p[0], ht = p[3] - p[2];
                // Box mesh has its bottom at y = 0; push it back so its inside
                // face is exactly on the wall frame's z = 0.
                DG.part(frame, {
                    name: "wallBlock", mesh: kit.meshes.box(w, ht, T, 2.4),
                    at: [(p[0] + p[1]) / 2, p[2], -T / 2], scale: [1, 1, 1],
                    color: wallColor, material: kit.materials.wall
                });
                if (p[2] === 0) self.colliders.push(DG.wallRectToRoom(side, hi, p[0], p[1], -T, 0.05));
            });
        });

        // ---- vault frame -------------------------------------------------------
        // Ry(90) turns local +Z into room +X, so axis "x" = vault runs east-west.
        this.vault = DG.joint(root, "vault", [0, 0, 0], [0, axis === "x" ? 90 : 0, 0]);
        this.yAt = function (x) {
            var k = Math.max(0, 1 - (x / hi) * (x / hi));
            return H + R * Math.sqrt(k);
        };

        // Which walls are the long walls (the vault rests on them) and which are
        // the end walls (closed by the lunettes)? In the vault frame, -X is the
        // "L" side and +X the "R" side.
        //   axis z: local X = room X     -> L = west, R = east
        //   axis x: local X = room -Z    -> L = south, R = north
        this.sideL = axis === "z" ? "west" : "south";
        this.sideR = axis === "z" ? "east" : "north";

        // ---- ceiling hole ------------------------------------------------------
        this.hole = null;
        this.lights = [];
        if (o.ceilingHole && hi > 2.5) {
            var hr = Math.max(0.8, Math.min(1.8, S * 0.07));
            // Keep the hole (and the rubble heap under it) out of the middle of
            // the room, where the player starts.
            var zmax = Math.max(0, hi - hr - 1.2);
            var zmin = Math.min(zmax, o.clearRadius + hr * 1.2);
            this.hole = new CeilingHole(kit, this.vault, {
                x: DG.jitter(rng, hi * 0.12), z: (rng() < 0.5 ? -1 : 1) * DG.range(rng, zmin, zmax),
                radius: hr, yAt: this.yAt, rng: rng
            });
            this.lights = this.hole.lights.slice();
        }

        // ---- ceiling surface + end lunettes -------------------------------------
        var ceiling = DG.part(this.vault, {
            name: "ceiling", mesh: DungeonShell.createVaultMesh(gl, hi, H, R, this.hole),
            scale: [1, 1, 1], color: DG.shade(wallColor, 0.9), material: kit.materials.wall
        });
        var lunMesh = DungeonShell.createLunetteMesh(gl, hi, H, R, T);
        DG.part(this.vault, {
            name: "lunette.front", mesh: lunMesh, at: [0, 0, -hi], scale: [1, 1, 1],
            color: wallColor, material: kit.materials.wall
        });
        DG.part(this.vault, {
            name: "lunette.back", mesh: lunMesh, at: [0, 0, hi], rot: [0, 180, 0], scale: [1, 1, 1],
            color: wallColor, material: kit.materials.wall
        });

        // ---- ribs ------------------------------------------------------------------
        // Stone arches across the vault every ~ribSpacing. Each rib's piers
        // stand against the long walls, so their spots are marked as blocked
        // for wall props. A pier that would land in a doorway is left out
        // (the arch then springs straight out of the wall above the door).
        var pw = 0.35, block = pw + 0.05;
        var nR = Math.max(1, Math.round(hi * 2 / o.ribSpacing));
        this.ribs = [];
        for (var k = 0; k < nR; k++) {
            var z = -hi + (k + 0.5) * (hi * 2 / nR);
            if (this.hole && Math.abs(z - this.hole.z) < this.hole.radius * 1.35 + 0.3) continue;
            var piers = [];
            [["L", this.sideL, -1], ["R", this.sideR, 1]].forEach(function (pr) {
                var u = self.vaultToWallU(pr[1], pr[2] * (hi - pw / 2), z);
                if (o.gates.indexOf(pr[1]) !== -1 && Math.abs(u) < gw / 2 + pw) return;
                piers.push(pr[0]);
                self.blocked[pr[1]].push([u - 0.5, u + 0.5]);
                var c = self.vaultToRoom(pr[2] * (hi - pw / 2), z);
                var ex = axis === "z" ? pw / 2 : 0.3, ez = axis === "z" ? 0.3 : pw / 2;
                self.colliders.push([c[0] - ex, c[1] - ez, c[0] + ex, c[1] + ez]);
            });
            this.ribs.push(new StoneArch(kit, this.vault, {
                name: "rib", at: [0, 0, z],
                span: (hi - pw) * 2, rise: R - block + 0.06, spring: H,
                block: block, depth: 0.5, pierWidth: pw, piers: piers,
                color: DG.shade(wallColor, 0.95), rng: rng
            }));
        }
    }

    // Vault-frame point (x, z) -> room-space [x, z].
    // Ry(90) maps (x, z) to (z, -x); no rotation leaves it alone.
    vaultToRoom(x, z) {
        return this.axis === "x" ? [z, -x] : [x, z];
    }

    // Vault-frame point -> position along `side`'s wall (its local u).
    vaultToWallU(side, x, z) {
        var p = this.vaultToRoom(x, z);
        var r = DG.SIDES[side].yaw * Math.PI / 180;
        return p[0] * Math.cos(r) - p[1] * Math.sin(r);   // dot with local +X
    }

    // -------------------------------------------------------------------------
    // Meshes
    // -------------------------------------------------------------------------

    // The curved ceiling, seen from INSIDE (normals point down / in), as a grid
    // of small quads. Quads whose center is inside the ceiling hole are left
    // out, which gives the hole its ragged, broken edge.
    // need to fix so we see from outside the room as well
    static createVaultMesh(gl, hi, H, R, hole) {
        var cell = Math.max(0.3, hi / 50);
        var na = Math.max(16, Math.ceil(Math.PI * (hi + R) / 2 / cell));  // around
        var nz = Math.max(4, Math.ceil(hi * 2 / cell));                    // along
        var tile = 2.4;
        var verts = [], norms = [], uvs = [], idx = [];

        // Arc length around the curve, for the u texture coordinate.
        var arc = [0];
        for (var i = 1; i <= na; i++) {
            var t0 = Math.PI * (i - 1) / na, t1 = Math.PI * i / na;
            arc.push(arc[i - 1] + Math.hypot(hi * (Math.cos(t1) - Math.cos(t0)), R * (Math.sin(t1) - Math.sin(t0))));
        }
        for (i = 0; i <= na; i++) {
            var t = Math.PI * i / na, c = Math.cos(t), s = Math.sin(t);
            // Inward normal = -(outward ellipse normal (cos t / hi, sin t / R)).
            var nx = -c / hi, ny = -s / R, nl = Math.hypot(nx, ny);
            // Outward normal = (outward ellipse normal (cos t / hi, sin t / R)).
            //var nx_out = c / hi, ny_out = s / R;
            
            for (var j = 0; j <= nz; j++) {
                var z = -hi + hi * 2 * j / nz;
                verts.push(hi * c, H + R * s, z);
                //need outward normals for outside of room
                //verts.push(hi * c + nx_out * 0.05, H + R * s + ny_out * 0.05, z);
                norms.push(nx / nl, ny / nl, 0);
                uvs.push(arc[i] / tile, z / tile);
            }
        }
        var row = nz + 1;
        for (i = 0; i < na; i++) {
            var tm = Math.PI * (i + 0.5) / na, xm = hi * Math.cos(tm);
            for (j = 0; j < nz; j++) {
                var zm = -hi + hi * 2 * (j + 0.5) / nz;
                if (hole && hole.contains(xm, zm)) continue;
                var p = i * row + j, q = (i + 1) * row + j;

                // Wound so the front faces point down into the room.
                idx.push(p, p + 1, q, q, p + 1, q + 1);
                // Wound so the front faces point up out of the room.
                //idx.push(p + 1, p, q + 1, q + 1, q, p);
            }
        }
        // ---- outer skin: same curve, pushed out, faces pointing up/out ----
        var th = 0.3, base = verts.length / 3;
        for (i = 0; i <= na; i++) {
            var t = Math.PI * i / na, c = Math.cos(t), s = Math.sin(t);
            var ox = c / hi, oy = s / R, ol = Math.hypot(ox, oy);
            ox /= ol; oy /= ol;                       // outward unit normal
            for (var j = 0; j <= nz; j++) {
                var z = -hi + hi * 2 * j / nz;
                verts.push(hi * c + ox * th, H + R * s + oy * th, z);
                norms.push(ox, oy, 0);
                uvs.push(arc[i] / tile, z / tile);
            }
        }
        for (i = 0; i < na; i++) {
            var tm = Math.PI * (i + 0.5) / na, xm = hi * Math.cos(tm);
            for (j = 0; j < nz; j++) {
                var zm = -hi + hi * 2 * (j + 0.5) / nz;
                if (hole && hole.contains(xm, zm)) continue;
                var p = base + i * row + j, q = base + (i + 1) * row + j;
                idx.push(p, q, p + 1, q, q + 1, p + 1);   // reversed winding
            }
        }
        var key = [hi, H, R].map(function (v) { return v.toFixed(3); }).join("_");
        // Hole geometry varies with random edge waves even at identical size,
        // so give each hole a stable id to keep cutouts from being reused.
        if (hole) {
            if (!hole.meshCacheKey) hole.meshCacheKey = "h" + (DungeonShell.nextHoleId++);
            key += "_" + hole.meshCacheKey;
        }
        return gl.fCreateMeshVAO("dg_vault_" + key, idx, verts, norms, uvs);
    }

    // Half-ellipse slab that fills the end wall between the wall top (y = H)
    // and the vault: a triangle fan facing +Z (into the room) at z = 0 and a
    // second fan facing -Z at z = -T (the outside of the wall).
    static createLunetteMesh(gl, hi, H, R, T) {
        var n = 24, tile = 2.4;
        var verts = [], norms = [], uvs = [], idx = [];
        [[0, 1], [-T, -1]].forEach(function (f) {
            var base = verts.length / 3;
            verts.push(0, H, f[0]); norms.push(0, 0, f[1]); uvs.push(0, H / tile);
            for (var i = 0; i <= n; i++) {
                var t = Math.PI * i / n, x = hi * Math.cos(t), y = H + R * Math.sin(t);
                verts.push(x, y, f[0]);
                norms.push(0, 0, f[1]);
                uvs.push(x / tile, y / tile);
            }
            for (i = 0; i < n; i++) {
                // Counter-clockwise seen from the side the face points to.
                if (f[1] > 0) idx.push(base, base + 1 + i, base + 2 + i);
                else idx.push(base, base + 2 + i, base + 1 + i);
            }
        });
        var name = "dg_lunette_" + [hi, H, R, T].map(function (v) { return v.toFixed(3); }).join("_");
        return gl.fCreateMeshVAO(name, idx, verts, norms, uvs);
    }
}

DungeonShell.nextHoleId = 0;
