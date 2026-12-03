// dungeon/DungeonKit.js — class DungeonKit (shared meshes, textures, materials)
//
// Part of the dungeon package (one file per class). See DungeonConfig.js for
// the load order.
//
// Built once per GL context and shared by every DungeonRoom, so a maze full
// of dungeons still only uploads a handful of meshes and loads each image once.
//
// Textures come from image files in textures/, so the page has to be served
// over http (e.g. `python -m http.server`), not opened as file://. Until the
// images arrive each material shows a flat placeholder color, then the shared
// Material objects get their real textures swapped in (which updates every
// room at once).
class DungeonKit {
    static get(gl) {
        if (!gl.mDungeonKit) gl.mDungeonKit = new DungeonKit(gl);
        return gl.mDungeonKit;
    }

    constructor(gl) {
        this.gl = gl;
        var cylCache = {};
        var boxCache = {};
        var kit = this;

        // Props are drawn with a few UNIT meshes sized with meshScale.
        this.meshes = {
            cube: Primitives.Cube.createMesh(gl, 1, 1, 1, 0, 0, 0),
            sphere: Primitives.Sphere.createMesh(gl, 1, 8, 10),
            // Unit cylinder: bottom radius 1, top radius `taper`, height 1, centered.
            cylinder: function (taper, segments) {
                var t = Math.round(Math.max(0, Math.min(1, taper)) * 10) / 10;
                var key = t + ":" + segments;
                if (!cylCache[key]) cylCache[key] = Primitives.Cylinder.createMesh(gl, t, 1, 1, segments);
                return cylCache[key];
            },
            // Ring in the XY plane (radius 1, tube radius 0.28) for chain links,
            // shackles and the wheel rim.
            torus: DungeonKit.createTorusMesh(gl, 0.28, 14, 6),
            // Thin ring (tube radius 0.1) for iron bands: barrel hoops, wheel tire.
            thinTorus: DungeonKit.createTorusMesh(gl, 0.1, 24, 6),
            // Box with its bottom at y = 0 and UVs in world units / tile, so the
            // stone texture keeps the same size on walls of any length.
            box: function (w, h, d, tile) {
                var key = [w, h, d, tile].map(function (v) { return v.toFixed(3); }).join("x");
                if (!boxCache[key]) boxCache[key] = DungeonKit.createTiledBoxMesh(gl, w, h, d, tile);
                return boxCache[key];
            }
        };

        // ---- materials ---------------------------------------------------------
        this.materials = {
            // Walls, vault and floor get a bump map so the slate / flagstone
            // joints catch the light (see wall.js for how bump mapping works).
            wall: new Material("dg_wall").setSpecularStrength(0.08).setShininess(8),
            floor: new Material("dg_floor").setSpecularStrength(0.15).setShininess(12),
            // Loose stone pieces (arch blocks, rubble) use the same slate color
            // texture but no bump map (unit cube UVs would stretch it anyway).
            block: new Material("dg_block").setSpecularStrength(0.06).setShininess(6),
            wood: new Material("dg_wood").setSpecularStrength(0.05).setShininess(4),
            iron: new Material("dg_iron").setSpecularStrength(0.5).setShininess(24),
            // Darkness inside the prison cell / behind the doorway.
            hollow: new Material("dg_hollow").setSpecularStrength(0).setDiffuse(0.15),
            // Self-lit materials: the sky through the ceiling hole and lantern flames.
            sky: new Material("dg_sky").setSpecularStrength(0).setDiffuse(0.2)
                .setEmissive(0.35, 0.95, 0.7),
            flame: new Material("dg_flame").setSpecularStrength(0).setDiffuse(0.2)
                .setEmissive(1.0, 0.65, 0.25),
            glass: new Material("dg_glass").setSpecularStrength(0.9).setShininess(40)
                .setEmissive(0.45, 0.32, 0.12),
            candle: new Material("dg_candle").setSpecularStrength(0.1).setShininess(6)
        };

        // Flat placeholder colors until the images load.
        this.materials.wall.setTexture(DungeonKit.solidTexture(gl, "dg_wall_ph", "#7d8a86"));
        this.materials.block.setTexture(this.materials.wall.texture);
        this.materials.floor.setTexture(DungeonKit.solidTexture(gl, "dg_floor_ph", "#6f7470"));
        this.materials.wood.setTexture(DungeonKit.solidTexture(gl, "dg_wood_ph", "#7a6a55"));
        this.materials.iron.setTexture(DungeonKit.solidTexture(gl, "dg_iron_ph", "#6a5a50"));

        this.ready = false;
        var P = DungeonKit.paths;
        Promise.all([
            TexturesUtil.loadImage(P.wallDiffuse),
            TexturesUtil.loadImage(P.wallHeight),
            TexturesUtil.loadImage(P.woodDiffuse),
            TexturesUtil.loadImage(P.ironDiffuse)
        ]).then(function (img) {
            var M = kit.materials;
            var wallTex = gl.fLoadTexture("dg_wall_diff", img[0], false);
            M.wall.setTexture(wallTex)
                .setBumpMap(gl.fLoadTexture("dg_wall_disp", img[1], false), DungeonKit.wallBump);
            M.block.setTexture(wallTex);
            // The floor reuses the slate wall images (they read as worn flagstones,
            // like the floor in the reference) at a different scale and tint.
            M.floor.setTexture(wallTex).setBumpMap(M.wall.bumpMap, DungeonKit.floorBump);
            M.wood.setTexture(gl.fLoadTexture("dg_wood_diff", img[2], false));
            M.iron.setTexture(gl.fLoadTexture("dg_iron_diff", img[3], false));
            kit.ready = true;
        }).catch(function (err) {
            console.warn(err.message + " -- dungeon textures need the page to be " +
                "served over http (python -m http.server), not opened as file://");
        });
    }

    // 1x1 texture of one color (placeholder while images download).
    static solidTexture(gl, name, css) {
        var c = document.createElement("canvas");
        c.width = c.height = 1;
        var g = c.getContext("2d");
        g.fillStyle = css;
        g.fillRect(0, 0, 1, 1);
        return gl.fLoadTexture(name, c, false);
    }

    // Torus around the Z axis (ring lying in the XY plane), main radius 1.
    //   u = angle around the ring, v = angle around the tube.
    static createTorusMesh(gl, tube, ringSeg, tubeSeg) {
        var verts = [], norms = [], uvs = [], idx = [];
        for (var i = 0; i <= ringSeg; i++) {
            var u = i / ringSeg * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
            for (var j = 0; j <= tubeSeg; j++) {
                var v = j / tubeSeg * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v);
                verts.push(cu * (1 + tube * cv), su * (1 + tube * cv), tube * sv);
                norms.push(cu * cv, su * cv, sv);
                uvs.push(i / ringSeg * 4, j / tubeSeg);
            }
        }
        var row = tubeSeg + 1;
        for (var a = 0; a < ringSeg; a++) {
            for (var b = 0; b < tubeSeg; b++) {
                var p = a * row + b, q = (a + 1) * row + b;
                // Counter-clockwise when seen from outside the tube.
                idx.push(p, q, p + 1, q, q + 1, p + 1);
            }
        }
        var name = "dg_torus_" + [tube, ringSeg, tubeSeg].map(function (v) { return v.toFixed(3); }).join("_");
        return gl.fCreateMeshVAO(name, idx, verts, norms, uvs);
    }

    // Box with its BOTTOM at y = 0, centered on x / z, 4 vertices per face so
    // every face gets its own normal and its own UVs. UVs are measured in
    // tiles (world units / tile) so the texture is the same size everywhere.
    static createTiledBoxMesh(gl, w, h, d, tile) {
        var hx = w / 2, hz = d / 2;
        var tx = w / tile, ty = h / tile, tz = d / tile;
        // Corners listed bottom-left, bottom-right, top-right, top-left as seen
        // from OUTSIDE the face, so the triangles are counter-clockwise.
        var faces = [
            { n: [0, 0, 1], u: tx, v: ty, c: [[-hx, 0, hz], [hx, 0, hz], [hx, h, hz], [-hx, h, hz]] },
            { n: [0, 0, -1], u: tx, v: ty, c: [[hx, 0, -hz], [-hx, 0, -hz], [-hx, h, -hz], [hx, h, -hz]] },
            { n: [1, 0, 0], u: tz, v: ty, c: [[hx, 0, hz], [hx, 0, -hz], [hx, h, -hz], [hx, h, hz]] },
            { n: [-1, 0, 0], u: tz, v: ty, c: [[-hx, 0, -hz], [-hx, 0, hz], [-hx, h, hz], [-hx, h, -hz]] },
            { n: [0, 1, 0], u: tx, v: tz, c: [[-hx, h, hz], [hx, h, hz], [hx, h, -hz], [-hx, h, -hz]] },
            { n: [0, -1, 0], u: tx, v: tz, c: [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz]] }
        ];
        var verts = [], norms = [], uvs = [], idx = [];
        for (var f = 0; f < faces.length; f++) {
            var face = faces[f], base = f * 4;
            var fuv = [[0, 0], [face.u, 0], [face.u, face.v], [0, face.v]];
            for (var k = 0; k < 4; k++) {
                verts.push(face.c[k][0], face.c[k][1], face.c[k][2]);
                norms.push(face.n[0], face.n[1], face.n[2]);
                uvs.push(fuv[k][0], fuv[k][1]);
            }
            idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        var name = "dg_box_" + [w, h, d, tile].map(function (v) { return v.toFixed(3); }).join("x");
        return gl.fCreateMeshVAO(name, idx, verts, norms, uvs);
    }
}

DungeonKit.paths = {
    wallDiffuse: "textures/dungeon_wall_textures/castle_wall_slates_diff_1k.jpg",
    wallHeight: "textures/dungeon_wall_textures/castle_wall_slates_disp_1k.png",
    woodDiffuse: "textures/wood_textures/weathered_peeling_timber_diff_1k.jpg",
    ironDiffuse: "textures/metal_textures/rusty_metal_04_diff_1k.jpg"
};
// Bump strengths (bigger = deeper looking joints between the stones).
DungeonKit.wallBump = 12.0;
DungeonKit.floorBump = 8.0;
