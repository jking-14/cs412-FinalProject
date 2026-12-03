// zombie/ZombieModel.js — class Zombie (the hierarchical, mocap-ready zombie rig)
//
// Part of the zombie package (one file per class). See ZombieConfig.js for
// the load order.
//
// ===========================================================================
// ZOMBIE — hierarchical model
// ===========================================================================
//
// The look: a blocky voxel-style zombie. A cube head, a flat box torso, box
// arms that it holds straight out in front, and box legs. Every box is
// textured from one 64 x 64 skin. Each new zombie picks one of the skins in
// textures/zombieSkins_textures/ at random (ZombieKit.pickSkin); the UVs of
// every box point at that box's faces in the skin (ZombieKit.faceRects).
// There is also our own procedurally painted skin ("painted"), which has
// two small glowing eyes.
//
// Hierarchy (indentation = parent -> child). "(J)" marks an invisible joint
// Transform, everything else is a drawn Model. Every (J) joint is a joint
// that animation / motion capture can drive by name.
//
//   zombie                 ROOT Model (no triangles). Where the zombie stands
//   │                      in the world and which way it faces (game logic
//   │                      moves this; animation never touches it).
//   └── hips (J)           MOCAP ROOT. 12 px up. The clip's root position
//       │                  moves it (bob / sway / travel) and its rotation
//       │                  turns or tilts the whole body.
//       ├── spine (J)      at the waist: bends / twists the upper body
//       │   ├── torso      8x12x4 box, sits on top of the spine joint
//       │   ├── neck (J)   top of the torso: nods / turns / tilts the head
//       │   │   └── head   8x8x8 cube, sits on top of the neck joint
//       │   │       ├── eye.L   glowing pupil (emissive; only shown with
//       │   │       └── eye.R   the painted skin or opts.glowEyes)
//       │   ├── shoulder.L (J)   2 px below the top corner of the torso
//       │   │   ├── upperArm.L   4x6x4 box hanging DOWN from the shoulder
//       │   │   └── elbow.L (J)  6 px down the arm
//       │   │       └── forearm.L  4x6x4 box (its bottom face is the fist)
//       │   └── shoulder.R (J)   mirror image (-X side)
//       │       ├── upperArm.R
//       │       └── elbow.R (J)
//       │           └── forearm.R
//       ├── hip.L (J)      under the left half of the torso
//       │   ├── thigh.L    4x6x4 box hanging down
//       │   └── knee.L (J) 6 px down the leg
//       │       └── shin.L 4x6x4 box (its bottom face is the boot sole)
//       └── hip.R (J)      mirror image
//           ├── thigh.R
//           └── knee.R (J)
//               └── shin.R
//
// Why the boxes are LEAVES hanging off joints (instead of chaining box to
// box): every joint's world matrix is
//     world(joint) = world(parent joint) * T(at) * R(rotation)
// and a box only adds its own mesh offset / scale on top of the joint it
// hangs from. So rotating `shoulder.L` swings the upper arm, the elbow and
// the forearm together, while rotating `elbow.L` only bends the forearm. The
// boxes never pass their size down the chain, so a box can be resized
// without breaking the skeleton, and the skeleton is EXACTLY the list of
// joints in ZB_CONFIG.skeleton. That one-to-one match between named joints
// and the mocap skeleton is what makes the rig easy to drive.
//
// ---------------------------------------------------------------------------
// REST POSE (bind pose)
// ---------------------------------------------------------------------------
// With every joint rotation at (0, 0, 0) the zombie stands straight, faces
// +Z, and its arms and legs hang straight DOWN. All animation data is a
// rotation RELATIVE to this rest pose. The classic "arms held out in front"
// zombie look is therefore a pose, not the rest pose: shoulders at about
// -90 degrees about X. (See ZombieAnimations.js; a rest pose with straight
// limbs keeps the math for retargeting motion capture simple.)
//
// Rotation sign cheat sheet (rotations are about the joint's own axes):
//   shoulder X  -90 = arm straight forward, -180 = arm straight up
//   shoulder Z  +   = left arm out to the side (right arm uses -)
//   elbow X     -   = forearm bends up / forward
//   hip X       -   = leg swings forward,  + = backward
//   knee X      +   = shin bends backward (a normal knee bend)
//   spine X     +   = hunch / lean forward;  Y = twist;  Z = lean sideways
//   neck X      +   = head nods down;  Y = look left/right;  Z = tilt
//
// ---------------------------------------------------------------------------
// Driving it
// ---------------------------------------------------------------------------
//   var z = new Zombie(gl, { height: 1.95, position: [0, 0, 0], heading: 0 });
//   gModels.push(z.root);                       // draw it
//   z.play(ZombieAnimations.shamble());         // play a clip (keyframes,
//                                               //   frame arrays or .bvh)
//   z.update(dt);                               // every frame
//
//   // Or pose it directly, e.g. from a live mocap stream:
//   z.setJointRotation("shoulder.L", [-90, 0, 10]);   // Euler XYZ degrees
//   z.setJointQuaternion("neck", [x, y, z, w]);
//   z.setRootOffset([0, -0.05, 0]);                   // meters
//
class Zombie extends Monster{
    // opts:
    //   height    meters from sole to top of head (default 1.95)
    //   position  [x, y, z] where it stands
    //   heading   degrees about Y (0 = facing +Z)
    //   tint      [r, g, b] multiplier for the whole body (variety in a horde)
    //   skin      "random" (default): one of the skin PNGs at random,
    //             0 / 1 / 2: that skin, "painted": our procedural texture
    //   glowEyes  true = draw the glowing pupils (default: painted skin only)
    constructor(gl, opts) {
        // Zombie monster
        super("zombie");

        opts = opts || {};

        var kit = this.kit = ZombieKit.get(gl);
        this.height = opts.height || ZB_CONFIG.defaultHeight;

        // Meters per texture pixel. Every size below is written in pixels
        // and multiplied by px, so the zombie keeps its proportions at any
        // height.
        var px = this.px = this.height / ZB_CONFIG.totalHeightPx;
        // Clip root offsets are authored for a default-height zombie.
        this.rootScale = this.height / ZB_CONFIG.defaultHeight;

        var S = ZB_CONFIG.size;
        var J = ZB_CONFIG.joints;
        var tint = opts.tint || [1, 1, 1];

        // Pick this zombie's skin. Every box of the zombie uses the same
        // material, and the material holds the skin texture, so the whole
        // body changes skin together. The material is SHARED with every
        // other zombie wearing that skin (one texture upload per skin).
        var skin = kit.pickSkin(opts.skin);
        this.skinIndex = skin.index;          // -1 = painted
        var body = this.skinMaterial = skin.material;
        this.glowEyesOpt = opts.glowEyes;
        var glowEyes = opts.glowEyes !== undefined ? opts.glowEyes : skin.index === -1;

        function at(name) { return [J[name][0] * px, J[name][1] * px, J[name][2] * px]; }

        this.joints = {};          // name -> Transform (the animatable joints)
        this.parts = {};           // name -> Model (the boxes)
        this.markers = [];         // small debug cubes at every joint
        var self = this;

        // Helper: a named, animatable joint.
        function joint(parent, name) {
            var j = ZB.joint(parent, name, at(name));
            self.joints[name] = j;
            // Debug marker: a little glowing cube centered on the joint.
            // Hidden until setJointMarkersVisible(true).
            var mk = ZB.part(j, {
                name: name + ".marker", mesh: kit.meshes.cube,
                scale: [1.3 * px, 1.3 * px, 1.3 * px],
                material: kit.materials.marker, color: [1, 0.3, 0.2]
            });
            mk.transform.renderable = null;
            self.markers.push(mk);
            return j;
        }

        // Helper: a box part that rides on `parent` (a joint). `boxCenter`
        // is where the CENTER of the box sits in the joint's frame, in px.
        // The mesh is built in pixel units, so scaling by px turns it into
        // meters. at = [0,0,0]: the part's own frame IS the joint's frame.
        function box(parent, name, region, boxCenter) {
            var p = ZB.part(parent, {
                name: name,
                mesh: kit.meshes[region],
                offset: [boxCenter[0] * px, boxCenter[1] * px, boxCenter[2] * px],
                scale: [px, px, px],
                material: body,
                color: tint
            });
            self.parts[name] = p;
            return p;
        }

        // ---- ROOT -----------------------------------------------------------
        // A Model with an empty mesh, so it can go into gModels and be drawn
        // with gShader.renderModel just like every other model in the game.
        this.root = new Model(kit.meshes.empty);
        this.root.transform.setName("zombie").enableJointFrames();
        this.root.zombie = this;

        // ---- HIPS: the motion-capture root joint --------------------------
        // Rest translation is 12 px up (top of the legs). The animation root
        // offset is ADDED to this rest translation every frame.
        var hips = joint(this.root, "hips");
        this.hipsRest = at("hips");

        // ---- upper body -------------------------------------------------
        // The spine joint is AT the hips, so bending it pivots the torso
        // around the waist while the legs stay planted.
        var spine = joint(hips, "spine");
        // Torso is 12 px tall and its joint is at its bottom face, so the
        // box center is 6 px up.
        box(spine, "torso", "torso", [0, S.torso[1] / 2, 0]);

        // Neck at the top of the torso. The head cube sits ON the neck joint
        // (center 4 px up), so nodding pivots at the base of the head.
        var neck = joint(spine, "neck");
        var head = box(neck, "head", "head", [0, S.head[1] / 2, 0]);

        // Eyes: tiny emissive boxes in the middle of the painted sockets.
        // They are children of the HEAD part (whose frame is the neck frame),
        // so they follow every nod and turn. Sockets are texel columns 1-2
        // and 5-6 of the face, rows 3-4 -> x = +-2 px, y = 4 px above the
        // neck, z = just in front of the face (4 px).
        ["L", "R"].forEach(function (side) {
            var sx = side === "L" ? 1 : -1;     // zombie's left is +X
            self.parts["eye." + side] = ZB.part(head, {
                name: "eye." + side, mesh: kit.meshes.cube,
                offset: [sx * 2 * px, 4 * px, (S.head[2] / 2 + 0.05) * px],
                scale: [S.eye[0] * px, S.eye[1] * px, S.eye[2] * px],
                material: kit.materials.eye,
                color: ZB_CONFIG.eyeColor
            });
            // The image skins have their own eyes, so the glowing pupils are
            // kept in the hierarchy but not drawn (renderable = null tells
            // Shader.drawSubtree to skip this node's mesh).
            if (!glowEyes) self.parts["eye." + side].transform.renderable = null;
        });

        // Arms. The shoulder joint is 2 px below the top of the 12 px arm,
        // like a real shoulder pivot, so the upper-arm box (6 px) spans
        // +2 .. -4 px around the joint (center -1). The elbow is at -4 px and
        // the forearm box spans 0 .. -6 below it (center -3).
        ["L", "R"].forEach(function (side) {
            var shoulder = joint(spine, "shoulder." + side);
            box(shoulder, "upperArm." + side, "upperArm." + side, [0, 2 - S.upperArm[1] / 2, 0]);
            var elbow = joint(shoulder, "elbow." + side);
            box(elbow, "forearm." + side, "forearm." + side, [0, -S.forearm[1] / 2, 0]);
        });

        // ---- legs ---------------------------------------------------------
        // Hip joints at the bottom of the torso; thigh box hangs below
        // (center -3 px); knee 6 px down; shin box hangs below the knee and
        // its bottom face touches the ground in the rest pose.
        ["L", "R"].forEach(function (side) {
            var hip = joint(hips, "hip." + side);
            box(hip, "thigh." + side, "thigh." + side, [0, -S.thigh[1] / 2, 0]);
            var knee = joint(hip, "knee." + side);
            box(knee, "shin." + side, "shin." + side, [0, -S.shin[1] / 2, 0]);
        });

        // Optional placement.
        if (opts.position) this.setPosition(opts.position[0], opts.position[1], opts.position[2]);
        if (opts.heading) this.setHeading(opts.heading);

        // Every zombie owns a player for motion clips (ZombieAnimator.js).
        this.animator = new ZombieAnimator(this);


        // Compatability with Monster
        this.hbWidth = 0.6 * this.rootScale;
        this.hbHeight = this.height;
        this.hbDepth = 0.6 * this.rootScale;
        this.model = this.root;
        const jointTranslation = this.root.transform.jointTranslation;
        this.position =  {
            x: jointTranslation.x,
            y: jointTranslation.y,
            z: jointTranslation.z
        }
        this.tint = opts.tint || [1, 1, 1];
    }

    // ---- placement (game logic) ------------------------------------------
    setPosition(x, y, z) { 
        super.setPosition(x, y, z);
        this.root.transform.jointTranslation.set(x, y, z); 
        return this; 
    }

    getPosition() { 
        return this.root.transform.jointTranslation;
    }

    setHeading(deg) { 
        this.root.transform.jointRotation.set(0, deg, 0); 
        return this; 
    }

    getHeading() { 
        return this.root.transform.jointRotation.y; 
    }

    createModel(gl) {
        return this.root;
    }

    // ---- skeleton access ------------------------------------------------
    jointNames() { return ZB_CONFIG.skeleton.map(function (j) { return j.name; }); }

    // Put every joint back to the rest pose.
    resetPose() {
        for (var name in this.joints) this.joints[name].jointRotation.set(0, 0, 0);
        this.setRootOffset([0, 0, 0]);
        return this;
    }

    // Euler degrees in the Transform's XYZ order.
    setJointRotation(name, deg) {
        var j = this.joints[name];
        if (j) j.jointRotation.set(deg[0], deg[1], deg[2]);
        return this;
    }

    getJointRotation(name) {
        var r = this.joints[name].jointRotation;
        return [r.x, r.y, r.z];
    }

    // Quaternion [x, y, z, w] -> stored as XYZ Euler on the Transform.
    setJointQuaternion(name, q) {
        var j = this.joints[name];
        if (!j) return this;
        var e = ZB.quat.toEulerXYZ(q);
        j.jointRotation.set(e[0], e[1], e[2]);
        return this;
    }

    // Root offset in meters (authored for a default-height zombie, so it is
    // scaled by height / defaultHeight). Added to the hips' rest position.
    setRootOffset(off) {
        var k = this.rootScale, r = this.hipsRest;
        this.joints.hips.jointTranslation.set(r[0] + off[0] * k, r[1] + off[1] * k, r[2] + off[2] * k);
        return this;
    }

    // Apply a sampled pose: { rotations: { jointName: quat }, root: [x,y,z] }.
    // Joints missing from the pose keep whatever rotation they have.
    applyPose(pose) {
        for (var name in pose.rotations) this.setJointQuaternion(name, pose.rotations[name]);
        if (pose.root) this.setRootOffset(pose.root);
        return this;
    }

    // Snapshot of the current pose as Euler degrees (handy for authoring
    // keyframes with the manual-pose sliders in zombieTest.html).
    getPoseEuler() {
        var out = {};
        for (var name in this.joints) out[name] = this.getJointRotation(name).map(function (v) {
            return Math.round(v * 10) / 10;
        });
        return out;
    }

    // ---- skin ------------------------------------------------------------
    // Change skin after the zombie is built (same choices as opts.skin).
    // Only the material of each box changes; meshes and UVs stay the same
    // because every skin uses the same layout.
    setSkin(choice) {
        var skin = this.kit.pickSkin(choice);
        this.skinIndex = skin.index;
        this.skinMaterial = skin.material;
        var glowEyes = this.glowEyesOpt !== undefined ? this.glowEyesOpt : skin.index === -1;
        for (var name in this.parts) {
            var part = this.parts[name];
            if (name.indexOf("eye.") === 0) part.transform.renderable = glowEyes ? part : null;
            else part.setMaterial(skin.material);
        }
        return this;
    }

    setJointMarkersVisible(on) {
        this.markers.forEach(function (m) { m.transform.renderable = on ? m : null; });
        return this;
    }

    // ---- animation shortcuts ----------------------------------------------
    play(clip, opts) { this.animator.play(clip, opts); return this; }
    animateModel(dt) { 
        this.animator.update(dt); 
        return this; 
    }
    update(dt, player) {
        if (player) {
            const p = player.camera.position;
            const dx = p.x - this.position.x;
            const dz = p.z - this.position.z;

            if (dx !== 0 || dz !== 0) {
                this.setHeading(Math.atan2(dx, dz) * 180 / Math.PI);
            }
        }
        super.update(dt, player);
    }

    updateFlash(dt) {
        this.hitFlash = Math.max(0, this.hitFlash - dt);
        var c = this.hitFlash > 0 ? [1.0, 0.1, 0.1] : this.tint;
        for (var name in this.parts) {
            if (name.indexOf("eye.") === 0) continue;
            this.parts[name].color.set(c[0], c[1], c[2]);
        }
    }
}
