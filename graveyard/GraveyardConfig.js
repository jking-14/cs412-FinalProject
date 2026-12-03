// graveyard/GraveyardConfig.js — procedural graveyard room: options and size helpers.
//
// A square room with:
//   * a spiked wrought-iron fence (with stone pillars) as the border,
//   * randomly placed gravestones (headstones, crosses, obelisks, broken slabs),
//   * randomly placed "spooky trees" — hierarchical models with a face,
//     grasping arms, clawed hands, a crown of gnarled branches and hanging moss
//     (based on the trees in visual_References/spookyTreeReference.mp4).
//
// The room size (side length in world units) drives how many trees and
// gravestones get generated, so a bigger room is a denser, fuller graveyard.
//
// EVERYTHING in the room is one big hierarchy that hangs off a single root
// Model (the ground plane). That means:
//   * the whole room can be added to the render loop with one gModels.push(),
//   * moving room.root moves the fence, graves and trees with it,
//   * Shader.renderModel() walks the tree for us (depth first), so no special
//     render call is needed.
//
// The graveyard package is split into one file per class in graveyard/.
// Load these after math.js, transform.js, material.js, model.js, primitives.js and
// lighting/light.js.
//
// Usage:
//   var room = new GraveyardRoom(gl, { size: 24, seed: 7 });
//   gModels.push(room.root);           // render it
//   room.lights.forEach(l => gLighting.addLight(l));   // optional wisp lights
//   room.update(dt);                   // each frame, animates the trees
//   room.collidesWithBox(box);         // optional player collision
//
// Load order (each file uses globals defined by the ones before it):
//   graveyard/GraveyardConfig.js
//   graveyard/GraveyardHelpers.js
//   graveyard/GraveyardKit.js
//   graveyard/SpookyTree.js
//   graveyard/Gravestone.js
//   graveyard/SpikedFence.js
//   graveyard/GraveyardRoom.js

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------
var GraveyardDefaults = {
    size: 24,              // side length of the square room (world units)
    origin: [0, 0, 0],     // world position of the room's CENTER on the ground
    seed: null,            // number = repeatable layout, null = new every time

    // Density: objects per square unit of floor. count = size * size * density.
    treeDensity: 1 / 60,
    graveDensity: 1 / 18,
    minTrees: 1,
    minGraves: 3,

    // Fence
    fenceHeight: 1.6,
    barSpacing: 0.3,       // distance between iron bars
    postSpacing: 3.0,      // distance between stone pillars (approximate)
    gates: [],             // any of "north", "south", "east", "west" -> opening
    gateWidth: 3.0,

    // Keep the middle of the room open so the player has somewhere to stand.
    clearRadius: 2.5,

    animate: true
};

// Rough guide for picking a size: returns how many trees/graves a size makes.
function graveyardCountsForSize(size, options) {
    var o = Object.assign({}, GraveyardDefaults, options || {});
    var area = size * size;
    return {
        trees: Math.max(o.minTrees, Math.round(area * o.treeDensity)),
        graves: Math.max(o.minGraves, Math.round(area * o.graveDensity))
    };
}
