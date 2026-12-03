// zombie/ZombieConfig.js — sizes, colors and the skeleton definition of the zombie
//
// Part of the zombie package (one file per class). Load order:
//   ZombieConfig.js, ZombieHelpers.js, ZombieKit.js, ZombieModel.js,
//   ZombieClip.js, ZombieBVH.js, ZombieAnimator.js, ZombieAnimations.js
//
// The zombie is a BLOCKY humanoid: every body part is a box, the same way a
// classic voxel-game zombie is built (cube head, box torso, box arms held
// straight out in front, box legs). Each zombie wears one of the skin PNGs
// in textures/zombieSkins_textures/ (picked at random); ZombieKit.js also
// paints a procedural fallback skin of our own.
//
// All sizes in this file are in "PIXELS" (texels of the body texture). One
// pixel of texture covers exactly one pixel-unit of box, which is what gives
// the chunky look. ZombieModel converts pixels to meters with
//     px = height / ZB_CONFIG.totalHeightPx
// so a 1.95 m zombie has px = 1.95 / 32 ≈ 0.061 m.

var ZB_CONFIG = {
    // Head 8 + torso 12 + legs 12 = 32 pixels from the soles to the top of
    // the head.
    totalHeightPx: 32,

    // Default height in meters (the player's eye height is 1.7 m).
    defaultHeight: 1.95,

    // Box sizes in pixels, [width (x), height (y), depth (z)].
    // Arms and legs are 12 pixels long but are SPLIT into two 6-pixel halves
    // (upper arm + forearm, thigh + shin). Straight, the two halves line up
    // and look like one block; bent, they give motion-capture data an
    // elbow and a knee to drive.
    size: {
        head:  [8, 8, 8],
        torso: [8, 12, 4],
        upperArm: [4, 6, 4],
        forearm:  [4, 6, 4],
        thigh: [4, 6, 4],
        shin:  [4, 6, 4],
        eye:   [1, 1, 0.4]
    },

    // Rest-pose joint positions, in pixels, in the PARENT joint's frame.
    // The rest pose (also called the bind pose) is the pose the model has
    // when every joint rotation is (0, 0, 0): standing straight up, facing
    // +Z, arms hanging straight down at the sides.
    //
    //   hips       12 px above the soles (top of the legs)
    //   spine      at the hips (the torso pivots at the waist)
    //   neck       on top of the torso
    //   shoulder   2 px below the top of the torso, at the outer edge,
    //              so the arm swings around a point INSIDE its top block
    //   elbow      6 px below the shoulder's arm block top (arm midpoint)
    //   hip.L/R    under each half of the torso
    //   knee       6 px below the hip (leg midpoint)
    joints: {
        hips:         [0, 12, 0],
        spine:        [0, 0, 0],
        neck:         [0, 12, 0],
        "shoulder.L": [ 6, 10, 0],
        "shoulder.R": [-6, 10, 0],
        "elbow.L":    [0, -4, 0],
        "elbow.R":    [0, -4, 0],
        "hip.L":      [ 2, 0, 0],
        "hip.R":      [-2, 0, 0],
        "knee.L":     [0, -6, 0],
        "knee.R":     [0, -6, 0]
    },

    // The skeleton, parent first. This is the list of names a motion clip
    // can drive (see ZombieClip.js). L = the zombie's own LEFT, which is the
    // +X side because the zombie faces +Z.
    skeleton: [
        { name: "hips",       parent: null },
        { name: "spine",      parent: "hips" },
        { name: "neck",       parent: "spine" },
        { name: "shoulder.L", parent: "spine" },
        { name: "elbow.L",    parent: "shoulder.L" },
        { name: "shoulder.R", parent: "spine" },
        { name: "elbow.R",    parent: "shoulder.R" },
        { name: "hip.L",      parent: "hips" },
        { name: "knee.L",     parent: "hip.L" },
        { name: "hip.R",      parent: "hips" },
        { name: "knee.R",     parent: "hip.R" }
    ],

    // Direction each joint's BONE points in the rest pose (from the joint
    // towards the next joint down the chain). Used when retargeting motion
    // capture that was recorded on a skeleton with a different rest pose
    // (most .bvh files use a T-pose with the arms straight out sideways).
    restBoneDirection: {
        hips:  [0, 1, 0],
        spine: [0, 1, 0],
        neck:  [0, 1, 0],
        "shoulder.L": [0, -1, 0], "elbow.L": [0, -1, 0],
        "shoulder.R": [0, -1, 0], "elbow.R": [0, -1, 0],
        "hip.L": [0, -1, 0], "knee.L": [0, -1, 0],
        "hip.R": [0, -1, 0], "knee.R": [0, -1, 0]
    },

    // Our own color palette (0-255). The texture painter in ZombieKit.js
    // mixes these with per-pixel noise.
    colors: {
        skin:      [126, 144, 110],   // ashen grey-green
        skinDark:  [ 92, 108,  80],
        rot:       [ 74,  86,  60],   // rotting patches
        bruise:    [104,  86, 112],   // purple bruising
        hair:      [ 40,  38,  34],
        socket:    [ 18,  16,  16],
        mouth:     [ 46,  14,  16],
        tooth:     [206, 198, 160],
        stitch:    [ 34,  30,  26],
        shirt:     [140,  58,  44],   // rust-red flannel
        shirtDark: [ 92,  34,  28],
        shirtLight:[172,  96,  74],
        belt:      [ 58,  40,  28],
        buckle:    [170, 160, 120],
        pants:     [ 64,  70,  76],   // dark slate work trousers
        pantsDark: [ 44,  48,  54],
        patch:     [ 96,  84,  62],
        boot:      [ 42,  32,  26],
        sole:      [ 22,  18,  16],
        blood:     [ 92,  16,  18]
    },

    // Glowing eyes (emissive, so they read in the dark rooms). Only used by
    // the "painted" skin (or with the glowEyes option): the image skins
    // have their own eyes drawn on.
    eyeColor: [0.85, 1.0, 0.35],

    // The zombie skins (64 x 64 skin layout, see ZombieKit.js). Paths are
    // relative to the HTML page. Every new Zombie picks one at random.
    skinPaths: [
        "textures/zombieSkins_textures/zombieSkinOne.png",
        "textures/zombieSkins_textures/zombieSkinTwo.png",
        "textures/zombieSkins_textures/zombieSkinThree.png"
    ],

    // Common motion-capture joint names -> our joint names. Used by the BVH
    // loader (ZombieBVH.js). For each zombie joint the FIRST name in its list
    // that exists in the file wins. Names are matched case-insensitively and
    // with any "prefix:" (like "mixamorig:") removed. Covers the CMU,
    // Mixamo and most "Biovision" style skeletons.
    bvhNames: {
        hips:  ["hips", "hip", "pelvis", "root"],
        // The torso box is driven by the HIGHEST spine bone, so the chest
        // orientation is what you see. Lower spine bones are folded in.
        spine: ["spine2", "chest2", "chest", "upperchest", "spine1", "spine", "lowerback", "abdomen"],
        // The head box follows the head bone; the neck bone is folded in.
        neck:  ["head", "neck1", "neck"],
        "shoulder.L": ["leftarm", "leftupperarm", "lshldr", "l_upperarm", "upperarm_l"],
        "elbow.L":    ["leftforearm", "leftlowerarm", "lforearm", "l_forearm", "lowerarm_l"],
        "shoulder.R": ["rightarm", "rightupperarm", "rshldr", "r_upperarm", "upperarm_r"],
        "elbow.R":    ["rightforearm", "rightlowerarm", "rforearm", "r_forearm", "lowerarm_r"],
        "hip.L":  ["leftupleg", "leftupperleg", "lthigh", "l_thigh", "thigh_l", "lefthip"],
        "knee.L": ["leftleg", "leftlowerleg", "lshin", "l_calf", "calf_l", "leftknee"],
        "hip.R":  ["rightupleg", "rightupperleg", "rthigh", "r_thigh", "thigh_r", "righthip"],
        "knee.R": ["rightleg", "rightlowerleg", "rshin", "r_calf", "calf_r", "rightknee"]
    }
};
