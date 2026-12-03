// graveyard/GraveyardKit.js — class GraveyardKit (shared meshes, textures, materials)
//
// Part of the graveyard package (one file per class). Load order:
//   GraveyardConfig.js, GraveyardHelpers.js, GraveyardKit.js, SpookyTree.js,
//   Gravestone.js, SpikedFence.js, GraveyardRoom.js

// ---------------------------------------------------------------------------
// Shared meshes, textures and materials (built once per GL context)
// ---------------------------------------------------------------------------
class GraveyardKit {
    static get(gl) {
        if (!gl.mGraveyardKit) gl.mGraveyardKit = new GraveyardKit(gl);
        return gl.mGraveyardKit;
    }

    constructor(gl) {
        this.gl = gl;
        var cylCache = {};

        // Every part is drawn with one of a handful of UNIT meshes and sized
        // with meshScale, so a whole graveyard only uploads ~10 meshes.
        this.meshes = {
            cube: Primitives.Cube.createMesh(gl, 1, 1, 1, 0, 0, 0),
            sphere: Primitives.Sphere.createMesh(gl, 1, 10, 12),
            // Unit cylinder: bottom radius 1, top radius `taper`, height 1.
            cylinder: function (taper, segments) {
                // Snap taper to a few values so the cache stays tiny.
                var t = Math.round(Math.max(0, Math.min(1, taper)) * 10) / 10;
                var key = t + ":" + segments;
                if (!cylCache[key]) {
                    cylCache[key] = Primitives.Cylinder.createMesh(gl, t, 1, 1, segments);
                }
                return cylCache[key];
            }
        };

        // ---- textures ------------------------------------------------------
        // Start with the small procedural canvases so the room is never
        // white while the image files download, then swap in our texture
        // files (GraveyardKit.paths) as each one arrives. Every material is
        // SHARED by all the trees / graves / pillars of every room, so
        // swapping a material's texture updates all of them at once, and
        // each image is loaded and uploaded only ONCE (gl.js doesn't check
        // its texture cache, so loading per object would upload copies).
        // Unit cubes whose UVs repeat the texture to match a box of size
        // sx x sy x sz (see tiledCube). The plain cube stretches 0..1 over
        // every face, which smears the marble on tall thin fence pillars.
        var tiledCache = {};
        this.meshes.tiledCube = function (sx, sy, sz, tile) {
            var key = [sx, sy, sz, tile].map(function (n) { return n.toFixed(2); }).join("x");
            if (!tiledCache[key]) tiledCache[key] = GraveyardKit.createTiledCube(gl, sx, sy, sz, tile, key);
            return tiledCache[key];
        };

        this.textures = {
            bark: gl.fLoadTexture("gy_bark", GraveyardKit.barkCanvas(), false),
            stone: gl.fLoadTexture("gy_stone", GraveyardKit.stoneCanvas(), false),
            dirt: gl.fLoadTexture("gy_dirt", GraveyardKit.dirtCanvas(), false)
        };
        this.textures.grass = this.textures.dirt;   // placeholder until grass loads

        this.materials = {
            bark: new Material("gy_bark").setSpecularStrength(0.04).setShininess(4)
                .setTexture(this.textures.bark),
            moss: new Material("gy_moss").setSpecularStrength(0.02).setShininess(2),
            hollow: new Material("gy_hollow").setSpecularStrength(0).setDiffuse(0.2),
            stone: new Material("gy_stone").setSpecularStrength(0.12).setShininess(10)
                .setTexture(this.textures.stone),
            iron: new Material("gy_iron").setSpecularStrength(0.7).setShininess(28),
            dirt: new Material("gy_dirt").setSpecularStrength(0.02).setShininess(2)
                .setTexture(this.textures.dirt),
            grass: new Material("gy_grass").setSpecularStrength(0.02).setShininess(2)
                .setTexture(this.textures.grass)
        };

        var kit = this;
        Object.keys(GraveyardKit.paths).forEach(function (key) {
            TexturesUtil.loadImage(GraveyardKit.paths[key]).then(function (img) {
                var tex = gl.fLoadTexture("gy_" + key + "_file", img, false);
                kit.textures[key] = tex;
                kit.materials[key].setTexture(tex);
            }).catch(function (err) {
                console.warn(err.message + " -- graveyard textures need the page to be " +
                    "served over http (python -m http.server), not opened as file://");
            });
        });
    }

    // A 1 x 1 x 1 cube centered on the origin (like Primitives.Cube) that is
    // meant to be scaled to sx x sy x sz with meshScale. Each face's UVs run
    // from 0 to (face size / tile) instead of 0..1, so one copy of the
    // texture covers `tile` world units on every face and nothing stretches.
    // Corners are listed bottom-left, bottom-right, top-right, top-left as
    // seen from OUTSIDE (counter-clockwise, survives back-face culling).
    static createTiledCube(gl, sx, sy, sz, tile, key) {
        var h = 0.5;
        var faces = [
            { n: [0, 0, 1],  u: sx, v: sy, c: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
            { n: [0, 0, -1], u: sx, v: sy, c: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]] },
            { n: [1, 0, 0],  u: sz, v: sy, c: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]] },
            { n: [-1, 0, 0], u: sz, v: sy, c: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]] },
            { n: [0, 1, 0],  u: sx, v: sz, c: [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]] },
            { n: [0, -1, 0], u: sx, v: sz, c: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]] }
        ];
        var verts = [], norms = [], uvs = [], idx = [];
        faces.forEach(function (f, i) {
            var U = f.u / tile, V = f.v / tile;
            var faceUV = [[0, 0], [U, 0], [U, V], [0, V]];
            for (var k = 0; k < 4; k++) {
                verts.push(f.c[k][0], f.c[k][1], f.c[k][2]);
                norms.push(f.n[0], f.n[1], f.n[2]);
                uvs.push(faceUV[k][0], faceUV[k][1]);
            }
            idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
        });
        return gl.fCreateMeshVAO("gy_tiledCube_" + key, idx, verts, norms, uvs);
    }

    // --- procedural placeholder textures (grayscale; Model.color tints them)
    static barkCanvas() {
        var c = document.createElement("canvas");
        c.width = c.height = 256;
        var g = c.getContext("2d");
        g.fillStyle = "#c8c8c8";
        g.fillRect(0, 0, 256, 256);
        // Long wavy vertical cracks: the cylinder's v coordinate runs along
        // the branch, so vertical streaks read as bark grain.
        for (var i = 0; i < 70; i++) {
            var x = Math.random() * 256;
            var shade = Math.floor(40 + Math.random() * 90);
            g.strokeStyle = "rgb(" + shade + "," + shade + "," + shade + ")";
            g.lineWidth = 1 + Math.random() * 4;
            g.beginPath();
            g.moveTo(x, 0);
            for (var y = 0; y <= 256; y += 16) {
                x += (Math.random() * 2 - 1) * 5;
                g.lineTo(x, y);
            }
            g.stroke();
        }
        // A few knots.
        for (var k = 0; k < 6; k++) {
            g.fillStyle = "rgba(30,30,30,0.6)";
            g.beginPath();
            g.ellipse(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 6,
                8 + Math.random() * 10, 0, 0, Math.PI * 2);
            g.fill();
        }
        return c;
    }

    static stoneCanvas() {
        var c = document.createElement("canvas");
        c.width = c.height = 128;
        var g = c.getContext("2d");
        var img = g.createImageData(128, 128);
        for (var p = 0; p < 128 * 128; p++) {
            var v = 175 + Math.random() * 60;
            img.data[p * 4] = v;
            img.data[p * 4 + 1] = v;
            img.data[p * 4 + 2] = v;
            img.data[p * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        // Lichen blotches and a crack or two.
        for (var i = 0; i < 18; i++) {
            g.fillStyle = "rgba(90,110,80," + (0.15 + Math.random() * 0.25) + ")";
            g.beginPath();
            g.arc(Math.random() * 128, Math.random() * 128, 3 + Math.random() * 10, 0, Math.PI * 2);
            g.fill();
        }
        g.strokeStyle = "rgba(40,40,40,0.7)";
        for (var j = 0; j < 2; j++) {
            var x = Math.random() * 128, y = Math.random() * 40;
            g.beginPath();
            g.moveTo(x, y);
            for (var s = 0; s < 6; s++) {
                x += (Math.random() * 2 - 1) * 12;
                y += 10 + Math.random() * 10;
                g.lineTo(x, y);
            }
            g.stroke();
        }
        return c;
    }

    static dirtCanvas() {
        var c = document.createElement("canvas");
        c.width = c.height = 256;
        var g = c.getContext("2d");
        g.fillStyle = "#8a8a8a";
        g.fillRect(0, 0, 256, 256);
        for (var i = 0; i < 900; i++) {
            var v = Math.floor(60 + Math.random() * 140);
            g.fillStyle = "rgba(" + v + "," + v + "," + v + ",0.35)";
            g.beginPath();
            g.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 7, 0, Math.PI * 2);
            g.fill();
        }
        return c;
    }
}

// Our texture files, one per material (key = material name). Paths are
// relative to the HTML page. Only the color ("diff") maps are used.
//   bark  -> every tree part except the eyes, sockets and mouth
//   stone -> gravestones and the fence's stone pillars (not the plaques)
//   grass -> the ground of the room
//   dirt  -> the dirt mounds in front of the graves
GraveyardKit.paths = {
    bark: "textures/bark_textures/bark_brown_02_diff_1k.jpg",
    stone: "textures/tombstone_textures/marble_rock_02_diff_1k.jpg",
    grass: "textures/grass_textures/grass_ground_diff_1k.jpg",
    dirt: "textures/dirt_textures/farm_soil_diff_1k.jpg"
};
