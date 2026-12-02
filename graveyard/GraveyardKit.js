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

        this.textures = {
            bark: gl.fLoadTexture("gy_bark", GraveyardKit.barkCanvas(), false),
            stone: gl.fLoadTexture("gy_stone", GraveyardKit.stoneCanvas(), false),
            dirt: gl.fLoadTexture("gy_dirt", GraveyardKit.dirtCanvas(), false)
        };

        this.materials = {
            bark: new Material("gy_bark").setSpecularStrength(0.04).setShininess(4)
                .setTexture(this.textures.bark),
            moss: new Material("gy_moss").setSpecularStrength(0.02).setShininess(2),
            hollow: new Material("gy_hollow").setSpecularStrength(0).setDiffuse(0.2),
            stone: new Material("gy_stone").setSpecularStrength(0.12).setShininess(10)
                .setTexture(this.textures.stone),
            iron: new Material("gy_iron").setSpecularStrength(0.7).setShininess(28),
            dirt: new Material("gy_dirt").setSpecularStrength(0.02).setShininess(2)
                .setTexture(this.textures.dirt)
        };
    }

    // --- procedural canvas textures (grayscale; Model.color tints them) -----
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
