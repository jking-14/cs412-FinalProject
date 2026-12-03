// LevelMaker.js — builds a maze level with a randomized Prim's algorithm.
//
// Two grids are involved:
//
//   cells  (rows x cols)  the maze "nodes" that Prim's algorithm connects.
//   level  (2*rows+1 square)  the actual blocks of the level. Every block
//          starts as a wall. Cell (r, c) lives at level[2r+1][2c+1], and
//          when two neighbouring cells get connected, the block BETWEEN them
//          (at level[r1+r2+1][c1+c2+1]) is opened up as well. The odd
//          indexing guarantees the outside ring of the level is always wall.
//
//   numBlocks = 9  ->  4x4 cells  ->  9x9 level
//
//   # # # # # # # # #      # = wall    C = cell    . = opened connection
//   # C . C # C . C #
//   # . # . # # # . #
//   # C # C . C . C #
//   ...
//
// primsLevelMaker() only decides WHICH room goes in each block (cheap). Call
// buildLevel() on the result to make the geometry; it works out each room's
// position and which sides open onto a neighbour (the graveyard fence gates).

// roomTypes: the room numbers (see RoomType in Rooms.js) that open blocks may
// use. Defaults to just graveyards while the other room types are unbuilt.
function primsLevelMaker(numBlocks, difficulty, gl ) {
    roomTypes = [RoomType.GRAVEYARD, RoomType.DUNGEON]
    const rows = Math.max(1, Math.floor(numBlocks / 2));
    const cols = rows;

    const cells = initializeGrid(rows, cols);
    const level = initializeLevel(rows * 2 + 1, cols * 2 + 1, difficulty, gl);
    const visited = new Set();
    const frontier = new Set();

    const startRow = Math.floor(Math.random() * rows);
    const startCol = Math.floor(Math.random() * cols);
    const startBlock = cells[startRow][startCol];

    frontier.add(startBlock);
    let currentBlock = startBlock;

    recursiveSpanningTree(currentBlock, visited, frontier, cells, level, difficulty, gl, roomTypes);

    return level;
}

// The maze cells. No rooms here: these are only used by Prim's algorithm.
function initializeGrid(rows, cols) {
    const grid = Array.from({ length: rows }, () => new Array(cols).fill(null));
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const block = new LevelBlock();
            block.setPosition(row, col);
            grid[row][col] = block;
            if (row > 0) {
                const topBlock = grid[row - 1][col];
                block.adjacentBlocks.push(topBlock);
                topBlock.adjacentBlocks.push(block);
            }
            if (col > 0) {
                const leftBlock = grid[row][col - 1];
                block.adjacentBlocks.push(leftBlock);
                leftBlock.adjacentBlocks.push(block);
            }
        }
    }
    return grid;
}

// The level blocks. Every one starts as a wall room.
function initializeLevel(rows, cols, difficulty, gl) {
    const level = Array.from({ length: rows }, () => new Array(cols).fill(null));
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const block = new LevelBlock();
            block.setPosition(row, col);
            block.setRoom(new Room(difficulty, RoomType.WALL, gl));
            level[row][col] = block;
        }
    }
    return level;
}

function randomRoomType(roomTypes) {
    return roomTypes[Math.floor(Math.random() * roomTypes.length)];
}

function recursiveSpanningTree(currentBlock, visited, frontier, cells, level, difficulty, gl, roomTypes) {
    visited.add(currentBlock);
    frontier.delete(currentBlock);
    currentBlock.status = 'visited';

    // Open up the level block that this cell lives in
    const roomNum = randomRoomType(roomTypes);
    level[currentBlock.row * 2 + 1][currentBlock.col * 2 + 1].setRoom(new Room(difficulty, roomNum, gl));

    for (const adjacentBlock of currentBlock.adjacentBlocks) {
        if (adjacentBlock.status === 'unvisited') {
            frontier.add(adjacentBlock);
            adjacentBlock.status = 'frontier';
            adjacentBlock.connections.push(currentBlock);
        } else if (adjacentBlock.status === 'frontier') {
            adjacentBlock.connections.push(currentBlock);
        }
    }

    let iteratable = [...frontier.values()];
    let randomIndex = Math.floor(Math.random() * iteratable.length);
    let nextBlock = iteratable[randomIndex];

    if (nextBlock) {
        // Connect the next cell to one of its already-visited neighbours by
        // opening the level block between them. Cell (r, c) is level block
        // (2r+1, 2c+1), so the block between cells a and b is
        // (a.row + b.row + 1, a.col + b.col + 1).
        let randomConnectionIndex = Math.floor(Math.random() * nextBlock.connections.length);
        let connectTo = nextBlock.connections[randomConnectionIndex];
        let connectRow = nextBlock.row + connectTo.row + 1;
        let connectCol = nextBlock.col + connectTo.col + 1;
        level[connectRow][connectCol].setRoom(new Room(difficulty, randomRoomType(roomTypes), gl));
    }
    currentBlock = nextBlock;
    // if we are doing a live update, we can use setTimeout to create a delay before the next iteration
    // else, we can just call the function recursively without delay
    // we clear canvas and redraw the grid here if we are doing a live update
    // in the if statement below, it would look like this:
    // if (frontier.size > 0) {
    //     window.setTimeout(recursiveSpanningTree(currentBlock, visited, frontier, grid, difficulty), 1);
    if (frontier.size > 0) {
        recursiveSpanningTree(currentBlock, visited, frontier, cells, level, difficulty, gl, roomTypes);
    }
}

// ---------------------------------------------------------------------------
// Turning the grid into geometry
// ---------------------------------------------------------------------------

// options: blockSize (world units per block), wallHeight, seed (number for
// repeatable graveyards, or null)
function buildLevel(level, gl, options) {
    return new Level(level, gl, options);
}

class Level {
    constructor(grid, gl, options) {
        const o = Object.assign({ blockSize: 12, wallHeight: 6, seed: null }, options || {});
        this.grid = grid;
        this.rows = grid.length;
        this.cols = grid[0].length;
        this.blockSize = o.blockSize;
        this.rooms = [];
        this.lights = [];
        this.monsters = [];
        this.startBlock = null;

        // The level is centered on the world origin. Rows run along +Z
        // (row 0 is the north edge), columns along +X (col 0 is the west edge).
        for (let row = 0; row < this.rows; row++) {
            for (let col = 0; col < this.cols; col++) {
                const room = grid[row][col].room;
                room.build({
                    origin: this.blockCenter(row, col),
                    size: o.blockSize,
                    height: o.wallHeight,
                    gates: room.isWall ? [] : this.openSides(row, col),
                    seed: o.seed === null ? null : o.seed + row * 1000 + col
                });
                this.rooms.push(room);
                for (const light of room.lights) this.lights.push(light);
            }
        }
    }

    // World position of the center of a block, on the ground
    blockCenter(row, col) {
        return [
            (col - (this.cols - 1) / 2) * this.blockSize,
            0,
            (row - (this.rows - 1) / 2) * this.blockSize
        ];
    }

    // Which sides of a block lead into another (non-wall) block
    openSides(row, col) {
        const sides = [];
        if (this.isOpen(row - 1, col)) sides.push("north");
        if (this.isOpen(row + 1, col)) sides.push("south");
        if (this.isOpen(row, col + 1)) sides.push("east");
        if (this.isOpen(row, col - 1)) sides.push("west");
        return sides;
    }

    isOpen(row, col) {
        return row >= 0 && row < this.rows && col >= 0 && col < this.cols &&
            !this.grid[row][col].room.isWall;
    }

    // Block under a world position (or null outside the level)
    blockAt(x, z) {
        const col = Math.floor(x / this.blockSize + this.cols / 2);
        const row = Math.floor(z / this.blockSize + this.rows / 2);
        if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return null;
        return this.grid[row][col];
    }

    // All blocks that aren't walls
    openBlocks() {
        const result = [];
        for (const line of this.grid) {
            for (const block of line) {
                if (!block.room.isWall) result.push(block);
            }
        }
        return result;
    }

    update(dt) {
        for (const room of this.rooms) room.update(dt);
    }

    // Only the rooms the box touches are checked. Leaving the level counts
    // as a collision so you can't walk off the edge.
    collidesWithBox(box) {
        const corners = [[box.minX, box.minZ], [box.maxX, box.minZ],
                         [box.minX, box.maxZ], [box.maxX, box.maxZ]];
        const checked = new Set();
        for (const [x, z] of corners) {
            const block = this.blockAt(x, z);
            if (!block) return true;
            if (checked.has(block)) continue;
            checked.add(block);
            if (block.room.collidesWithBox(box)) return true;
        }
        return false;
    }

    // Creates the monsters for every open room except the player's start room.
    // Call after buildLevel(), once the player's start block is known. Every
    // other open room is guaranteed at least one monster; the room's difficulty
    // count only adds extras. Returns the monsters; the caller adds them to
    // gMonsters / gModels.
    populateMonsters(gl, startBlock) {
        this.monsters = [];
        const blocks = this.openBlocks();
        const MAX_MONSTERS = Math.max(blocks.length, 24);

        const spawn = (block) => {
            const room = block.room;
            const center = this.blockCenter(block.row, block.col);
            const spread = Math.min(1.2, this.blockSize * 0.1);

            // Both room types keep a clear circle in the middle, so monsters
            // spawn inside it instead of among the props.
            let x = center[0];
            let z = center[2];
            for (let attempt = 0; attempt < 10; attempt++) {
                x = center[0] + (Math.random() - 0.5) * 2 * spread;
                z = center[2] + (Math.random() - 0.5) * 2 * spread;
                if (!this.collidesWithBox({
                    minX: x - 0.5, maxX: x + 0.5,
                    minY: 0, maxY: 2,
                    minZ: z - 0.5, maxZ: z + 0.5
                })) break;
            }

            let monster;
            if (room.roomType === "graveyard" && Math.random() < 0.35) {
                monster = new Ghost();
            } else {
                monster = new Zombie(gl, { height: 1.95, position: [x, 0, z] });
                monster.play(ZombieAnimations.shamble());
            }

            monster.createModel(gl);          // no-op for Zombie, needed for Ghost
            monster.setPosition(x, 0, z);
            if (monster.model) monster.setHeading(Math.random() * 360);
            monster.spawn = { x: x, y: 0, z: z };   // restart uses this
            this.monsters.push(monster);
        };

        // Pass 1: one guaranteed monster in every open room except the start.
        for (const block of blocks) {
            if (block === startBlock) continue;
            spawn(block);
        }

        // Pass 2: the rest of each room's difficulty count. Only these extras
        // are limited by the budget, so no room can end up empty.
        for (const block of blocks) {
            if (block === startBlock) continue;
            const extra = Math.max(0, block.room.numMonsters - 1);
            for (let i = 0; i < extra && this.monsters.length < MAX_MONSTERS; i++) {
                spawn(block);
            }
        }

        return this.monsters;
    }
}
