// Rooms.js — one Room per maze block.
//
// Creating a Room is cheap: it only decides WHAT the room is (its type and
// how many monsters). The geometry is made later by build(), once LevelMaker
// knows where the block is and which neighbours it opens onto (those become
// the graveyard's fence gates). That way the maze generator can create and
// overwrite rooms freely without building trees that get thrown away.
//
// After build(), every room offers the same interface no matter its type:
//   room.root                 Model to render (null if nothing to draw)
//   room.lights               lights the room would like added
//   room.update(dt)           per-frame animation
//   room.collidesWithBox(box) player collision (Player.getHitbox() format)

// Room numbers used by LevelMaker
const RoomType = {
    WALL: 0,
    LIBRARY: 1,
    DUNGEON: 2,
    HALLWAY: 3,
    GRAVEYARD: 4,
    BEDROOM: 5,
    DINING_ROOM: 6
};

class Room {
    constructor(difficulty, roomNumber, gl) {
        this.gl = gl;
        this.difficulty = difficulty;
        this.roomNumber = roomNumber;
        this.roomType = null;          // name, e.g. "wall" or "graveyard"
        this.numMonsters = 0;
        this.chest = null;
        this.monsters = [];

        // Filled in by build()
        this.content = null;           // the Wall / GraveyardRoom object
        this.root = null;
        this.lights = [];
        this.origin = [0, 0, 0];
        this.size = 0;

        this.#setRoomType(roomNumber);
        this.#setNumMonsters(difficulty);
    }

    // True for blocks you can't walk into
    get isWall() {
        return this.roomNumber === RoomType.WALL;
    }

    // Build the room's geometry.
    //   options.origin  [x, y, z] center of the block on the ground
    //   options.size    side length of the block
    //   options.gates   sides that open onto a neighbouring room
    //                   (any of "north", "south", "east", "west")
    //   options.height  wall height (wall rooms only)
    //   options.seed    number for a repeatable layout, or null
    build(options) {
        var o = Object.assign({ origin: [0, 0, 0], size: 12, gates: [], height: 6, seed: null },
            options || {});
        this.origin = o.origin;
        this.size = o.size;

        switch (this.roomType) {
            case "wall":        this.content = this.#wall(o); break;
            case "graveyard":   this.content = this.#graveYard(o); break;
            case "library":     this.content = this.#library(o); break;
            case "dungeon":     this.content = this.#dungeon(o); break;
            case "hallway":     this.content = this.#hallway(o); break;
            case "bedroom":     this.content = this.#bedroom(o); break;
            case "dinningRoom": this.content = this.#dinningRoom(o); break;
        }

        this.root = this.content ? this.content.root : null;
        this.lights = this.content ? this.content.lights : [];
        return this;
    }

    update(dt) {
        if (this.content) this.content.update(dt);
    }

    collidesWithBox(box) {
        return this.content ? this.content.collidesWithBox(box) : false;
    }

    // --- room builders ------------------------------------------------------

    // Solid bump-mapped brick cube (wall.js)
    #wall(o) {
        return new Wall(this.gl, { size: o.size, height: o.height, origin: o.origin });
    }

    // Fenced graveyard with trees and gravestones (graveyard/ package).
    // The fence is pulled in half a unit from the block edge so two graveyards
    // next to each other don't draw their fences in the same spot. The ground
    // is 1 unit bigger than the fence, so it still covers the whole block.
    #graveYard(o) {
        return new GraveyardRoom(this.gl, {
            size: o.size - 1,
            origin: o.origin,
            gates: o.gates,
            seed: o.seed
        });
    }
    #dungeon(o) {
        return new DungeonRoom(this.gl, {
            size: o.size - 1,
            origin: o.origin,
            gates: o.gates,
            seed: o.seed
        });
    }

    // Not built yet: these get a plain floor so the maze stays walkable.
    #library(o) { return this.#placeholder(o, [0.35, 0.25, 0.15]); }
    #hallway(o) { return this.#placeholder(o, [0.4, 0.4, 0.45]); }
    #bedroom(o) { return this.#placeholder(o, [0.45, 0.3, 0.35]); }
    #dinningRoom(o) { return this.#placeholder(o, [0.4, 0.3, 0.2]); }

    #placeholder(o, color) {
        var floor = Environment.createFloor(this.gl, o.size)
            .setPosition(o.origin[0], o.origin[1], o.origin[2])
            .setColor(color[0], color[1], color[2]);
        return {
            root: floor,
            lights: [],
            update: function () {},
            collidesWithBox: function () { return false; }
        };
    }

    #setRoomType(roomNumber) {
        switch (roomNumber) {
            case RoomType.WALL:        this.roomType = "wall"; break;
            case RoomType.LIBRARY:     this.roomType = "library"; break;
            case RoomType.DUNGEON:     this.roomType = "dungeon"; break;
            case RoomType.HALLWAY:     this.roomType = "hallway"; break;
            case RoomType.GRAVEYARD:   this.roomType = "graveyard"; break;
            case RoomType.BEDROOM:     this.roomType = "bedroom"; break;
            case RoomType.DINING_ROOM: this.roomType = "dinningRoom"; break;
            default:
                this.roomNumber = RoomType.LIBRARY;
                this.roomType = "library";
        }
    }

    #setNumMonsters(difficulty) {
        // Walls never have monsters in them
        if (this.isWall) {
            this.numMonsters = 0;
            return;
        }
        switch (difficulty) {
            case 'easy':
                this.numMonsters = Math.floor(Math.random() * 3); // 0 to 2 monsters
                break;
            case 'medium':
                this.numMonsters = Math.floor(Math.random() * 4); // 0 to 3 monsters
                break;
            case 'hard':
                this.numMonsters = Math.floor(Math.random() * 5); // 0 to 4 monsters
                break;
            default:
                this.numMonsters = 1;
        }
    }
}
