class LevelBlock {
    constructor() {
        this.row = null;
        this.col = null;
        this.index = null;
        this.status = 'unvisited';
        this.adjacentBlocks = [];
        this.connections = [];
        this.room = null;
    }

    setPosition(row, col) {
        this.row = row;
        this.col = col;
        this.index = { row: row, col: col };
    }
    getPosition() {
        return this.index;
    }

    setRoom(room) {
        this.room = room;
    }
}