// wall.js — the "wall" room: one solid brick cube that fills a maze block.
//
// The maze from LevelMaker.js is a grid of square blocks. Every block that is
// not part of a path is a Wall: a box exactly one block wide and deep and
// `height` tall, so neighbouring walls join up into solid maze walls.
//
// The bricks use two textures from textures/brick_textures/:
//   * mossy_brick_diff_1k.jpg  -> the color (diffuse) texture
//   * mossy_brick_disp_1k.png  -> a height map used as a BUMP MAP
//
// Bump mapping doesn't move any vertices. Instead, the fragment shader reads
// the height map around each pixel, works out which way the surface "slopes",
// and tilts the normal used for lighting (see applyBumpMap() in
// lighting/lighting_shaders.js). So the mortar lines catch light and shadow
// like they are recessed, even though every face is a flat quad.
//
// (The folder also has a _nor_gl_ normal map, but it is an .exr file, which
// browsers can't load as an image, so the height map is used instead.)
//
// Textures are loaded from files, so the page has to be served over http
// (e.g. `python -m http.server`), not opened as file://.
//
// Usage:
//   var wall = new Wall(gl, { size: 12, height: 6, origin: [x, 0, z] });
//   gModels.push(wall.root);
//   wall.collidesWithBox(player.getHitbox(pos));

var WallDefaults = {
    size: 12,            // width and depth of the block (world units)
    height: 6,           // how tall the wall is
    origin: [0, 0, 0],   // world position of the CENTER of the block's floor
    tileSize: 3          // world units covered by one copy of the brick texture
};

// ---------------------------------------------------------------------------
// Shared textures, material and meshes (made once per GL context, then every
// Wall reuses them, so a maze with 100 walls still only loads 2 images).
// ---------------------------------------------------------------------------
class WallKit {
    static get(gl) {
        if (!gl.mWallKit) gl.mWallKit = new WallKit(gl);
        return gl.mWallKit;
    }

    constructor(gl) {
        this.gl = gl;
        this.meshes = {};
        this.ready = false;

        // One material shared by every wall. Bricks are rough, so only a
        // tiny bit of specular highlight.
        this.material = new Material("wall_brick")
            .setSpecularStrength(0.08)
            .setShininess(8);

        // Placeholder: a flat brick-brown 1x1 texture so the walls aren't
        // white while the real images download.
        var c = document.createElement("canvas");
        c.width = c.height = 1;
        var ctx = c.getContext("2d");
        ctx.fillStyle = "#6b5a4a";
        ctx.fillRect(0, 0, 1, 1);
        this.material.setTexture(gl.fLoadTexture("wall_placeholder", c, false));

        var kit = this;
        Promise.all([
            TexturesUtil.loadImage(WallKit.paths.diffuse),
            TexturesUtil.loadImage(WallKit.paths.height)
        ]).then(function (images) {
            // The material object is shared, so swapping its textures updates
            // every wall at once.
            kit.material.setTexture(gl.fLoadTexture("wall_brick_diff", images[0], false));
            kit.material.setBumpMap(gl.fLoadTexture("wall_brick_disp", images[1], false),
                WallKit.bumpStrength);
            kit.ready = true;
        }).catch(function (err) {
            console.warn(err.message + " -- brick textures need the page to be " +
                "served over http (python -m http.server), not opened as file://");
        });
    }

    // Box meshes are cached by size, so all walls of one maze share one VAO.
    getMesh(width, height, depth, tileSize) {
        var key = [width, height, depth, tileSize].join("x");
        if (!this.meshes[key]) {
            this.meshes[key] = WallKit.createBoxMesh(this.gl, width, height, depth, tileSize);
        }
        return this.meshes[key];
    }

    // Box with its BOTTOM at y = 0, centered on x/z.
    //
    // A box needs 24 vertices (4 per face), not 8: each face needs its own
    // normal and its own UVs. UVs are in "tiles" rather than 0..1 so the
    // bricks keep the same size on every face instead of stretching. The tile
    // count is rounded to a whole number, so a face always ends on a tile
    // edge and the bricks line up between neighbouring wall blocks.
    static createBoxMesh(gl, w, h, d, tileSize) {
        var hx = w / 2, hz = d / 2;
        var tilesX = Math.max(1, Math.round(w / tileSize));
        var tilesY = Math.max(1, Math.round(h / tileSize));
        var tilesZ = Math.max(1, Math.round(d / tileSize));

        // Each face: its outward normal, its corners listed bottom-left,
        // bottom-right, top-right, top-left AS SEEN FROM OUTSIDE (so the
        // triangles wind counter-clockwise and survive back-face culling),
        // and how many tiles it spans across (u) and up (v).
        var faces = [
            { n: [0, 0, 1], u: tilesX, v: tilesY,          // +Z (south)
              c: [[-hx, 0, hz], [hx, 0, hz], [hx, h, hz], [-hx, h, hz]] },
            { n: [0, 0, -1], u: tilesX, v: tilesY,         // -Z (north)
              c: [[hx, 0, -hz], [-hx, 0, -hz], [-hx, h, -hz], [hx, h, -hz]] },
            { n: [1, 0, 0], u: tilesZ, v: tilesY,          // +X (east)
              c: [[hx, 0, hz], [hx, 0, -hz], [hx, h, -hz], [hx, h, hz]] },
            { n: [-1, 0, 0], u: tilesZ, v: tilesY,         // -X (west)
              c: [[-hx, 0, -hz], [-hx, 0, hz], [-hx, h, hz], [-hx, h, -hz]] },
            { n: [0, 1, 0], u: tilesX, v: tilesZ,          // +Y (top)
              c: [[-hx, h, hz], [hx, h, hz], [hx, h, -hz], [-hx, h, -hz]] },
            { n: [0, -1, 0], u: tilesX, v: tilesZ,         // -Y (bottom)
              c: [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz]] }
        ];

        var verts = [], norms = [], uvs = [], idx = [];
        for (var f = 0; f < faces.length; f++) {
            var face = faces[f];
            var base = f * 4;
            var faceUV = [[0, 0], [face.u, 0], [face.u, face.v], [0, face.v]];
            for (var k = 0; k < 4; k++) {
                verts.push(face.c[k][0], face.c[k][1], face.c[k][2]);
                norms.push(face.n[0], face.n[1], face.n[2]);
                uvs.push(faceUV[k][0], faceUV[k][1]);
            }
            idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        return gl.fCreateMeshVAO("wall_box_" + w + "x" + h + "x" + d, idx, verts, norms, uvs);
    }
}

WallKit.paths = {
    diffuse: "textures/brick_textures/mossy_brick_diff_1k.jpg",
    height: "textures/brick_textures/mossy_brick_disp_1k.png"
};
// Bigger = deeper looking mortar lines. The height map's values change by
// small amounts between texels, so this needs to be fairly large.
WallKit.bumpStrength = 14.0;

// ---------------------------------------------------------------------------
// The wall room itself
// ---------------------------------------------------------------------------
class Wall {
    constructor(gl, options) {
        var o = this.options = Object.assign({}, WallDefaults, options || {});
        var origin = Array.isArray(o.origin) ? o.origin : [o.origin.x, o.origin.y, o.origin.z];
        this.origin = origin;
        this.size = o.size;
        this.height = o.height;

        var kit = WallKit.get(gl);

        // A wall is a single Model (no children). The color multiplies the
        // brick texture; slightly above 1 brightens the fairly dark bricks
        // for the night-time lighting.
        this.root = new Model(kit.getMesh(o.size, o.height, o.size, o.tileSize))
            .setPosition(origin[0], origin[1], origin[2])
            .setColor(1.25, 1.25, 1.25)
            .setMaterial(kit.material);

        // Same interface as GraveyardRoom so Rooms.js can treat them alike
        this.lights = [];

        var h = o.size / 2;
        this.bounds = {
            minX: origin[0] - h, maxX: origin[0] + h,
            minY: origin[1], maxY: origin[1] + o.height,
            minZ: origin[2] - h, maxZ: origin[2] + h
        };
    }

    // Walls don't animate
    update(dt) {}

    // Player.getHitbox()-style box. Solid everywhere inside the block.
    collidesWithBox(box) {
        var b = this.bounds;
        return box.minX < b.maxX && box.maxX > b.minX &&
               box.minZ < b.maxZ && box.maxZ > b.minZ &&
               box.minY < b.maxY && box.maxY > b.minY;
    }
}
