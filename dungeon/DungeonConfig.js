// dungeon/DungeonConfig.js — procedural dungeon room: options and size helpers.
//
// Based on visual_References/Dungeon.jpg: an underground stone cellar with
//   * slate stone walls and a flagstone floor,
//   * a low BARREL-VAULTED ceiling held up by stone arch ribs,
//   * a ragged HOLE broken through the ceiling with sickly green light
//     pouring in (and rubble on the floor underneath it),
//   * a barred, arched PRISON CELL set into the wall,
//   * a heavy wooden CABINET / workbench with a tool shelf above it,
//   * an iron RAIL along a wall with chains, shackles and hooks hanging off it,
//   * a small TABLE, a big wooden WHEEL and PLANKS leaning on the walls,
//   * crates, barrels and piles of rubble scattered on the floor,
//   * hanging LANTERNS giving off a dim, flickering light,
//   * and a doorway leading out of the room.
//
// The room size (side length in world units) drives how much stuff is made:
// wall props scale with the length of the walls, floor props with the floor
// area, and the number of lanterns and ceiling ribs grows with the size too.
//
// EVERYTHING in the room is one big hierarchy that hangs off a single root
// Model (the floor). Moving room.root moves the walls, ceiling and every prop,
// and the whole room is drawn with one gModels.push(room.root).
//
// The dungeon package is split into one file per class in dungeon/.
// Load these after math.js, transform.js, material.js, model.js,
// primitives.js, textures_util.js and lighting/light.js.
//
// Usage (same interface as GraveyardRoom, so Rooms.js can use it):
//   var room = new DungeonRoom(gl, { size: 16, seed: 7, gates: ["north"] });
//   gModels.push(room.root);                         // render it
//   room.lights.forEach(l => gLighting.addLight(l)); // lanterns + skylight
//   room.update(dt);                                 // each frame (chains sway, lights flicker)
//   room.collidesWithBox(box);                       // player collision
//
// Load order (each file uses globals defined by the ones before it):
//   dungeon/DungeonConfig.js
//   dungeon/DungeonHelpers.js
//   dungeon/DungeonKit.js
//   dungeon/StoneArch.js
//   dungeon/Chain.js
//   dungeon/Lantern.js
//   dungeon/CeilingHole.js
//   dungeon/DungeonShell.js
//   dungeon/Doorway.js
//   dungeon/PrisonCell.js
//   dungeon/Workbench.js
//   dungeon/ChainRail.js
//   dungeon/WorkTable.js
//   dungeon/WoodenWheel.js
//   dungeon/PlankStack.js
//   dungeon/Crate.js
//   dungeon/Barrel.js
//   dungeon/RubblePile.js
//   dungeon/DungeonRoom.js

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------
var DungeonDefaults = {
    size: 16,              // side length of the square room, walls included
    origin: [0, 0, 0],     // world position of the room's CENTER on the floor
    seed: null,            // number = repeatable layout, null = new every time

    // Shell
    wallThickness: 0.6,
    wallHeight: 3.2,       // height where the vaulted ceiling starts
    maxVaultRise: 2.2,     // how far the vault climbs above the walls
    ribSpacing: 3.6,       // distance between the stone arch ribs
    vaultAxis: null,       // "x" or "z" (direction the vault runs), null = random

    // Doorways (gates) — same names as the graveyard / maze use
    gates: [],             // any of "north", "south", "east", "west"
    gateWidth: 2.4,
    gateHeight: 2.7,

    // Density
    wallPropsPerUnit: 1 / 4.5,  // wall props per unit of inside wall length
    floorPropDensity: 1 / 18,   // crates + barrels per square unit of floor
    rubbleDensity: 1 / 45,      // rubble piles per square unit of floor
    minWallProps: 4,
    maxLanterns: 6,             // each lantern is a point light (16 max total)

    ceilingHole: true,
    corridors: false,      // short dead-end tunnel behind each doorway (standalone scene only)

    // Keep the middle of the room open so the player has somewhere to stand.
    clearRadius: 2.0,

    animate: true
};

// Rough guide for picking a size: returns how much a size makes.
function dungeonCountsForSize(size, options) {
    var o = Object.assign({}, DungeonDefaults, options || {});
    var inner = size - 2 * o.wallThickness;     // inside width of the room
    var area = inner * inner;
    return {
        wallProps: Math.max(o.minWallProps, Math.round(4 * inner * o.wallPropsPerUnit)),
        floorProps: Math.max(2, Math.round(area * o.floorPropDensity)),
        rubble: Math.max(1, Math.round(area * o.rubbleDensity)),
        lanterns: Math.max(2, Math.min(o.maxLanterns, Math.round(size / 5)))
    };
}
