// zombie/ZombieKit.js — class ZombieKit (box meshes, skin textures, materials)
//
// Part of the zombie package (one file per class). See ZombieConfig.js for
// the load order.
//
// Built once per GL context and shared by every zombie, so a horde of
// zombies only uploads one texture per skin and a handful of meshes.
//
// ---------------------------------------------------------------------------
// How the texturing works (box UV "unwrap")
// ---------------------------------------------------------------------------
// Each body part is a box that is W x H x D pixels. Its six faces are laid
// out flat in a 64 x 64 texture like an unfolded cardboard box:
//
//            u      u+D     u+D+W   u+2D+W  u+2D+2W
//        v   +-------+-------+-------+
//            |       |  TOP  |BOTTOM |
//      v+D   +-------+-------+-------+-------+
//            | RIGHT | FRONT | LEFT  | BACK  |
//            | (-X)  | (+Z)  | (+X)  | (-Z)  |
//      v+D+H +-------+-------+-------+-------+
//
// Walking along the bottom row is walking around the box (right side, front,
// left side, back), so neighbouring faces share an edge in the texture too.
// "Left" and "right" are the ZOMBIE's left and right: it faces +Z, so its
// left side is +X.
//
// Because 1 texel = 1 pixel-unit of box and the texture uses NEAREST
// filtering, every texel shows up as a crisp square on the model.
//
// ---------------------------------------------------------------------------
// The skin layout (textures/zombieSkins_textures/*.png)
// ---------------------------------------------------------------------------
// The skins use the common 64 x 64 blocky-character skin layout. It has six
// "blocks" (head, body, two arms, two legs), each unwrapped as above:
//
//     0        16        32        48       64
//   0 +--------+---------+--------+--------+
//     |  HEAD 8x8x8      | head OVERLAY    |    each cell is 8 x 8 texels
//  16 +----+---+---------+---+----+--------+
//     |leg.R   | torso 8x12x4    | arm.R   |
//     |4x12x4  |                 | 4x12x4  |
//  32 +--------+-----------------+---------+
//     |leg.R   | torso OVERLAY   | arm.R   |
//     |overlay |                 | overlay |
//  48 +--------+--------+--------+---------+
//     |leg.L   | leg.L  | arm.L  | arm.L   |
//     |overlay | 4x12x4 | 4x12x4 | overlay |
//  64 +--------+--------+--------+---------+
//
// The OVERLAY blocks are a second, transparent layer (jacket, glasses, the
// brain poking out of skin Three, the tie on skin One...). Our lighting
// shader is opaque, so instead of drawing a second slightly bigger box we
// FLATTEN each skin once when it loads: every overlay block is painted on
// top of its base block in a canvas (alpha blending does the masking), and
// that canvas becomes the texture. See flattenSkin().
//
// Our zombie splits each 12-pixel arm and leg into TWO 6-pixel boxes so the
// rig has elbows and knees. The two halves share their block in the skin:
//   * the UPPER half (upperArm / thigh) uses rows 0-5 of the four side faces
//     plus the block's TOP face (the shoulder / top of the leg),
//   * the LOWER half (forearm / shin) uses rows 6-11 of the side faces plus
//     the block's BOTTOM face (the fist / the boot sole).
// The faces where the halves meet (upper's bottom, lower's top) are inside
// the limb and never seen, so they just reuse the top / bottom texels.
// faceRects() works all of this out; the same rectangles are used to build
// the mesh UVs and to paint the fallback texture, so they always agree.

class ZombieKit {
    static get(gl) {
        if (!gl.mZombieKit) gl.mZombieKit = new ZombieKit(gl);
        return gl.mZombieKit;
    }

    constructor(gl) {
        this.gl = gl;
        this.atlasSize = 64;

        // Every zombie PART -> the skin block it takes its texels from and
        // which half of that block it is (null = the whole block).
        var S = ZB_CONFIG.size;
        this.regions = {
            head:         { block: "head",  half: null,    size: S.head },
            torso:        { block: "torso", half: null,    size: S.torso },
            "upperArm.L": { block: "arm.L", half: "upper", size: S.upperArm },
            "upperArm.R": { block: "arm.R", half: "upper", size: S.upperArm },
            "forearm.L":  { block: "arm.L", half: "lower", size: S.forearm },
            "forearm.R":  { block: "arm.R", half: "lower", size: S.forearm },
            "thigh.L":    { block: "leg.L", half: "upper", size: S.thigh },
            "thigh.R":    { block: "leg.R", half: "upper", size: S.thigh },
            "shin.L":     { block: "leg.L", half: "lower", size: S.shin },
            "shin.R":     { block: "leg.R", half: "lower", size: S.shin }
        };

        // One mesh per part, with UVs that point straight into the skin
        // layout. Every skin uses the same layout, so all three skins share
        // these meshes; only the texture changes. The meshes are built in
        // PIXEL units and centered on the origin; ZombieModel scales them.
        this.meshes = {};
        for (var name in this.regions) {
            var r = this.regions[name];
            this.meshes[name] = ZombieKit.createBoxMesh(gl, "zb_" + name,
                r.size[0], r.size[1], r.size[2], ZombieKit.faceRects(r), this.atlasSize);
        }
        // Plain unit cube for the glowing eyes and the joint markers.
        this.meshes.cube = Primitives.Cube.createMesh(gl, 1, 1, 1, 0, 0, 0);
        // A mesh with no triangles: the zombie's root Model uses it so the
        // root can be pushed into gModels and drawn like any other model.
        this.meshes.empty = gl.fCreateMeshVAO("zb_empty", null, [], null, null);

        // Our own procedurally painted texture, in the same layout. It is
        // the "painted" skin, and it is also what the image skins show for
        // the moment while their PNGs download.
        var canvas = ZombieKit.paintAtlas(this.regions, this.atlasSize, 412);
        this.atlasCanvas = canvas;
        this.textures = { body: ZombieKit.loadPixelTexture(gl, "zb_body", canvas) };

        var e = ZB_CONFIG.eyeColor;
        this.materials = {
            body: ZombieKit.skinMaterial("zb_body", this.textures.body),
            eye: new Material("zb_eye").setSpecularStrength(0).setDiffuse(0.3)
                .setEmissive(e[0], e[1], e[2]),
            marker: new Material("zb_marker").setSpecularStrength(0).setDiffuse(0.2)
                .setEmissive(1.0, 0.25, 0.15)
        };

        // ---- the image skins ------------------------------------------
        // One Material per skin file. Each PNG is loaded ONCE here and its
        // texture is shared by every zombie wearing that skin (gl.js doesn't
        // check its texture cache, so loading per zombie would upload a new
        // copy every time). The materials start with the painted texture and
        // swap in the real one when the image arrives; zombies keep a
        // reference to the material, so they update automatically.
        this.skins = [];
        var kit = this;
        ZB_CONFIG.skinPaths.forEach(function (path, i) {
            var mat = ZombieKit.skinMaterial("zb_skin" + i, kit.textures.body);
            kit.skins.push(mat);
            TexturesUtil.loadImage(path).then(function (img) {
                var flat = ZombieKit.flattenSkin(img, kit.atlasSize);
                mat.setTexture(ZombieKit.loadPixelTexture(gl, "zb_skin" + i, flat));
            }).catch(function (err) {
                console.warn(err.message + " -- zombie skins need the page to be " +
                    "served over http (python -m http.server), not opened as file://");
            });
        });
    }

    // Pick a skin: a number picks that skin, "painted" is our procedural
    // texture, anything else (default "random") picks one of the image skins
    // at random. Returns { index, material } (index -1 = painted).
    pickSkin(choice) {
        if (choice === "painted" || this.skins.length === 0) {
            return { index: -1, material: this.materials.body };
        }
        var i = (typeof choice === "number")
            ? ((Math.floor(choice) % this.skins.length) + this.skins.length) % this.skins.length
            : Math.floor(Math.random() * this.skins.length);
        return { index: i, material: this.skins[i] };
    }

    static skinMaterial(name, texture) {
        return new Material(name).setSpecularStrength(0.06).setShininess(6).setTexture(texture);
    }

    // Upload an image/canvas with NEAREST filtering (crisp pixels) and
    // clamped edges (so the texels at the edge of a face don't blend with
    // the other side of the atlas).
    static loadPixelTexture(gl, name, source) {
        var tex = gl.fLoadTexture(name, source, false);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, null);
        return tex;
    }

    // -----------------------------------------------------------------------
    // Skin layout: which rectangle of the texture each face of a part uses
    // -----------------------------------------------------------------------
    // region: one entry of this.regions. Returns, for each face, the
    // rectangle [u, v, width, height] in texels, and hidden = true for the
    // inner faces of a split limb.
    static faceRects(region) {
        var b = ZombieKit.SKIN_BLOCKS[region.block];
        var u = b.uv[0], v = b.uv[1];
        var w = b.size[0], h = b.size[1], d = b.size[2];

        // The whole block, unwrapped as in the diagram at the top.
        var rects = {
            top:    { rect: [u + d, v, w, d] },
            bottom: { rect: [u + d + w, v, w, d] },
            right:  { rect: [u, v + d, d, h] },
            front:  { rect: [u + d, v + d, w, h] },
            left:   { rect: [u + d + w, v + d, d, h] },
            back:   { rect: [u + 2 * d + w, v + d, w, h] }
        };
        if (!region.half) return rects;

        // Half a limb: keep only `ph` rows of each side face, starting at
        // the top of the block (upper half) or ph rows above its bottom
        // (lower half). The cap at the other end is inside the limb.
        var ph = region.size[1];
        var y0 = region.half === "upper" ? 0 : h - ph;
        ["right", "front", "left", "back"].forEach(function (f) {
            var r = rects[f].rect;
            rects[f].rect = [r[0], r[1] + y0, r[2], ph];
        });
        if (region.half === "upper") rects.bottom.hidden = true;
        else rects.top.hidden = true;
        return rects;
    }

    // Flatten a skin: copy it into a canvas, then paint every OVERLAY block
    // on top of its base block (normal alpha blending, so only the overlay's
    // opaque texels show). The result has everything on the base blocks,
    // which is where our meshes' UVs point.
    static flattenSkin(img, size) {
        var c = document.createElement("canvas");
        c.width = c.height = size;
        var g = c.getContext("2d");
        g.imageSmoothingEnabled = false;
        if (img.height !== img.width) {
            console.warn("Zombie skin " + img.src + " is " + img.width + "x" + img.height +
                "; expected a square 64x64 skin");
        }
        // Draw the skin at 64x64 (a 128x128 HD skin would be scaled down).
        g.drawImage(img, 0, 0, size, size);
        var k = img.width / size;   // source texels per atlas texel
        for (var name in ZombieKit.SKIN_BLOCKS) {
            var b = ZombieKit.SKIN_BLOCKS[name];
            // A block's unwrap is (2D + 2W) wide and (D + H) tall.
            var bw = 2 * b.size[2] + 2 * b.size[0];
            var bh = b.size[2] + b.size[1];
            g.drawImage(img,
                b.overlay[0] * k, b.overlay[1] * k, bw * k, bh * k,   // from: overlay block
                b.uv[0], b.uv[1], bw, bh);                            // to:   base block
        }
        return c;
    }

    // -----------------------------------------------------------------------
    // Box mesh with per-face UVs
    // -----------------------------------------------------------------------
    // w, h, d:  box size in pixels (box is centered on the origin)
    // rects:    faceRects() result: each face's rectangle in the texture
    static createBoxMesh(gl, name, w, h, d, rects, atlas) {
        var x = w / 2, y = h / 2, z = d / 2;

        // Each face: its 4 corners as seen from OUTSIDE the box in the order
        // top-left, bottom-left, bottom-right, top-right (counter-clockwise,
        // the front-facing winding WebGL keeps with back-face culling on)
        // and the face normal. The corners are listed so that the face's
        // top-left corner gets the top-left texel of its rectangle.
        var faces = [
            { n: [0, 0, 1],  f: "front",                       // front (+Z)
              c: [[-x, y, z], [-x, -y, z], [x, -y, z], [x, y, z]] },
            { n: [0, 0, -1], f: "back",                        // back (-Z)
              c: [[x, y, -z], [x, -y, -z], [-x, -y, -z], [-x, y, -z]] },
            { n: [-1, 0, 0], f: "right",                       // right side (-X)
              c: [[-x, y, -z], [-x, -y, -z], [-x, -y, z], [-x, y, z]] },
            { n: [1, 0, 0],  f: "left",                        // left side (+X)
              c: [[x, y, z], [x, -y, z], [x, -y, -z], [x, y, -z]] },
            { n: [0, 1, 0],  f: "top",                         // top (+Y), back edge up
              c: [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]] },
            { n: [0, -1, 0], f: "bottom",                      // bottom (-Y), front edge up
              c: [[-x, -y, z], [-x, -y, -z], [x, -y, -z], [x, -y, z]] }
        ];

        var verts = [], norms = [], uvs = [], idx = [];
        faces.forEach(function (f, i) {
            var r = rects[f.f].rect;
            // Texel rectangle -> 0..1 texture coordinates. v grows DOWN the
            // image because the texture is uploaded without a Y flip.
            var u0 = r[0] / atlas, v0 = r[1] / atlas;
            var u1 = (r[0] + r[2]) / atlas, v1 = (r[1] + r[3]) / atlas;
            var faceUV = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];   // TL, BL, BR, TR
            for (var k = 0; k < 4; k++) {
                verts.push(f.c[k][0], f.c[k][1], f.c[k][2]);
                norms.push(f.n[0], f.n[1], f.n[2]);
                uvs.push(faceUV[k][0], faceUV[k][1]);
            }
            var b = i * 4;
            idx.push(b, b + 1, b + 2, b + 2, b + 3, b);
        });
        return gl.fCreateMeshVAO(name, idx, verts, norms, uvs, 3);
    }

    // -----------------------------------------------------------------------
    // Procedural pixel-art texture (our own design)
    // -----------------------------------------------------------------------
    // For every part we walk its six face rectangles and ask a paint
    // function for the color of each texel. The paint functions get the face
    // name and the texel's (x, y) inside that face, with (0, 0) at the face's
    // top-left as seen from outside.
    static paintAtlas(regions, size, seed) {
        var c = document.createElement("canvas");
        c.width = c.height = size;
        var g = c.getContext("2d");
        var img = g.createImageData(size, size);
        var rng = ZB.makeRng(seed);
        var C = ZB_CONFIG.colors;

        // Color helpers: jitter the brightness of every texel a little so the
        // flat colors look worn and dirty.
        function noisy(col, amount) {
            var k = 1 + (rng() * 2 - 1) * (amount === undefined ? 0.07 : amount);
            return [col[0] * k, col[1] * k, col[2] * k];
        }
        function mix(a, b, t) {
            return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        }
        function put(px, py, col) {
            var i = (py * size + px) * 4;
            img.data[i] = Math.max(0, Math.min(255, col[0]));
            img.data[i + 1] = Math.max(0, Math.min(255, col[1]));
            img.data[i + 2] = Math.max(0, Math.min(255, col[2]));
            img.data[i + 3] = 255;
        }

        // Rotting skin: mostly ashen green with random darker rot texels.
        function skin(dark) {
            var r = rng();
            if (r < 0.08) return noisy(C.rot);
            if (r < 0.11) return noisy(C.bruise);
            return noisy(dark ? C.skinDark : C.skin);
        }
        // Rust-red flannel: a plaid of darker bands every 4 texels.
        function plaid(x, y) {
            var vx = (x % 4) === 1, hy = (y % 4) === 1;
            if (vx && hy) return noisy(mix(C.shirtDark, [0, 0, 0], 0.25));
            if (vx || hy) return noisy(C.shirtDark);
            if ((x % 4) === 3 && (y % 4) === 3) return noisy(C.shirtLight);
            return noisy(C.shirt);
        }
        function pants() { return rng() < 0.12 ? noisy(C.pantsDark) : noisy(C.pants); }
        function hair(p) { return rng() < p ? noisy(C.hair, 0.15) : skin(true); }

        // ---- one paint function per part --------------------------------
        var painters = {
            head: function (face, x, y) {
                if (face === "front") {
                    // Our zombie's face (8 x 8):
                    //   row 0     thinning hair line
                    //   row 2     heavy brow
                    //   rows 3-4  sunken eye sockets (the glowing pupils are
                    //             separate little boxes, see ZombieModel)
                    //   row 5     bruised bags under the eyes + nose shadow
                    //   row 6     torn mouth with two crooked teeth
                    //   col 7     stitched scar down the cheek
                    if (y === 0) return hair(0.75);
                    if (x === 7 && y >= 2 && y <= 6) return y % 2 ? noisy(C.stitch) : skin(true);
                    if (y === 2) return noisy(C.skinDark);
                    if ((y === 3 || y === 4) && (x === 1 || x === 2 || x === 5 || x === 6)) return noisy(C.socket, 0.2);
                    if (y === 5 && (x === 1 || x === 2 || x === 5 || x === 6)) return noisy(C.bruise);
                    if (y === 5 && (x === 3 || x === 4)) return noisy(C.skinDark);
                    if (y === 6 && x >= 2 && x <= 5) return (x === 3 || x === 5) ? noisy(C.tooth) : noisy(C.mouth);
                    if (y === 7 && x === 4) return noisy(C.blood);
                    if (y === 7 && x >= 2 && x <= 5) return noisy(C.skinDark);
                    return skin(false);
                }
                if (face === "top") return hair(0.62);
                if (face === "bottom") return skin(true);
                if (face === "back") return y < 5 ? hair(0.85 - y * 0.12) : skin(false);
                // left / right sides: hair at the top, an ear in the middle
                if (y < 3) return hair(0.7 - y * 0.15);
                if (y === 4 && (x === 3 || x === 4)) return noisy(C.skinDark);
                if (y === 5 && x === 4) return noisy(C.rot);
                return skin(false);
            },

            torso: function (face, x, y) {
                if (face === "bottom") return pants();
                if (face === "top") {
                    // neck hole in the middle of the shoulders
                    if (x >= 2 && x <= 5 && (y === 1 || y === 2)) return skin(true);
                    return plaid(x, y);
                }
                // Every side: shirt down to row 9, belt on row 10, trousers row 11.
                if (y === 10) {
                    if (face === "front" && (x === 3 || x === 4)) return noisy(C.buckle, 0.1);
                    return noisy(C.belt);
                }
                if (y === 11) return pants();
                if (face === "front") {
                    // open collar
                    if (y === 0 && x >= 2 && x <= 5) return skin(false);
                    if (y === 1 && (x === 3 || x === 4)) return skin(false);
                    // a hole torn in the shirt showing ribs
                    if (y >= 5 && y <= 8 && x >= 5 && x <= 6) {
                        return (y % 2) ? noisy(C.skinDark) : noisy(C.rot);
                    }
                    if ((y === 4 || y === 9) && x >= 4 && x <= 7) return rng() < 0.6 ? noisy(C.blood) : plaid(x, y);
                    // dried blood dribbled down from the mouth
                    if (x === 3 && y >= 2 && y <= 5 && rng() < 0.7) return noisy(C.blood);
                    return plaid(x, y);
                }
                if (face === "back" && y >= 3 && y <= 4 && x >= 1 && x <= 2) return skin(true);
                return plaid(x, y);
            },

            upperArm: function (side) {
                return function (face, x, y) {
                    if (face === "bottom") return skin(true);
                    // Ragged, torn sleeve hem on the last row.
                    if (y === 5 && face !== "top") return (x + (side === "L" ? 0 : 1)) % 2 ? skin(false) : plaid(x, y);
                    if (side === "R" && face === "front" && y >= 2 && y <= 3 && x >= 1) return noisy(C.blood);
                    return plaid(x + (side === "L" ? 0 : 2), y);
                };
            },

            forearm: function (side) {
                return function (face, x, y) {
                    // The bottom face is the fist / fingertips: dark, with
                    // yellowed nails.
                    if (face === "bottom") {
                        // row 0 is the front edge: knuckles with cracked nails
                        if (y === 0 && x % 2 === 0) return noisy(mix(C.tooth, C.skinDark, 0.45), 0.1);
                        return y === 3 ? noisy(C.rot) : noisy(C.skinDark);
                    }
                    if (face === "top") return skin(true);
                    // The right forearm wears a filthy bandage.
                    if (side === "R" && (y === 1 || y === 2)) {
                        return (x + y) % 3 === 0 ? noisy([150, 138, 104]) : noisy([182, 172, 140]);
                    }
                    // rows 4-5: the hand (a little darker), with finger gaps
                    if (y >= 4) {
                        if (face === "front" && y === 5 && x % 2 === 1) return noisy(C.socket, 0.2);
                        return skin(true);
                    }
                    return skin(false);
                };
            },

            thigh: function (side) {
                return function (face, x, y) {
                    if (side === "L" && face === "front" && y >= 1 && y <= 3 && x >= 1 && x <= 2) {
                        // a sewn-on patch
                        return noisy(C.patch);
                    }
                    if (side === "R" && face === "front" && x === 2 && y >= 2) return rng() < 0.75 ? noisy(C.blood) : pants();
                    return pants();
                };
            },

            shin: function (side) {
                return function (face, x, y) {
                    if (face === "bottom") return noisy(C.sole);
                    if (face === "top") return pants();
                    if (y <= 2) return pants();
                    // ragged trouser hem: the left one is ripped up to the skin
                    if (y === 3) {
                        if (side === "L") return (x % 2) ? skin(true) : pants();
                        return (x % 2) ? noisy(C.pantsDark) : pants();
                    }
                    // rows 4-5: old work boots
                    if (face === "front" && y === 4 && (x === 1 || x === 2)) return noisy(C.patch);
                    return noisy(C.boot);
                };
            }
        };
        painters["upperArm.L"] = painters.upperArm("L");
        painters["upperArm.R"] = painters.upperArm("R");
        painters["forearm.L"] = painters.forearm("L");
        painters["forearm.R"] = painters.forearm("R");
        painters["thigh.L"] = painters.thigh("L");
        painters["thigh.R"] = painters.thigh("R");
        painters["shin.L"] = painters.shin("L");
        painters["shin.R"] = painters.shin("R");

        // ---- walk every visible face of every part ------------------------
        for (var name in regions) {
            var rects = ZombieKit.faceRects(regions[name]);
            var paint = painters[name];
            for (var face in rects) {
                if (rects[face].hidden) continue;   // inside a limb, never seen
                var fr = rects[face].rect;
                for (var yy = 0; yy < fr[3]; yy++) {
                    for (var xx = 0; xx < fr[2]; xx++) {
                        put(fr[0] + xx, fr[1] + yy, paint(face, xx, yy));
                    }
                }
            }
        }

        g.putImageData(img, 0, 0);
        return c;
    }
}

// The six blocks of the 64 x 64 skin layout: where the base block's unwrap
// starts (uv), where its overlay layer starts (overlay), and the block's
// size in pixels [W, H, D]. L / R are the zombie's own left / right.
ZombieKit.SKIN_BLOCKS = {
    head:    { uv: [0, 0],   overlay: [32, 0],  size: [8, 8, 8] },
    torso:   { uv: [16, 16], overlay: [16, 32], size: [8, 12, 4] },
    "arm.R": { uv: [40, 16], overlay: [40, 32], size: [4, 12, 4] },
    "arm.L": { uv: [32, 48], overlay: [48, 48], size: [4, 12, 4] },
    "leg.R": { uv: [0, 16],  overlay: [0, 32],  size: [4, 12, 4] },
    "leg.L": { uv: [16, 48], overlay: [0, 48],  size: [4, 12, 4] }
};
