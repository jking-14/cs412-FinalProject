function primsLevelMaker(numBlocks, difficulty) {
    const rows = numBlocks / 2;
    const cols = rows; 

    const grid = initializeGrid(rows, cols);
    const visited = new Set();
    const frontier = new Set();

    const startRow = Math.floor(Math.random() * rows);
    const startCol = Math.floor(Math.random() * cols);
    const startBlock= grid[startRow][startCol];

    frontier.add(startBlock);
    let currentBlock = startBlock;

    recursiveSpanningTree(currentBlock, visited, frontier, grid, difficulty);

}

function initializeGrid(rows, cols) {
    const grid = Array.from({ length: rows}, () => new Array(cols).fill(null));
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

function recursiveSpanningTree(currentBlock, visited, frontier, grid, difficulty) {
    visited.add(currentBlock);
    frontier.delete(currentBlock);
    currentBlock.status = 'visited';
    roomNum = Math.floor(Math.random() * 6) + 1;
    grid[currentBlock.row * 2 + 1][currentBlock.col * 2 + 1].room = new Room(difficulty, roomNum);
    for (const adjacentBlock of currentBlock.adjacentBlocks) {
        if (adjacentBlock.status === 'unvisited') {
            frontier.add(adjacentBlock);
            adjacentBlock.status = 'frontier';
            adjacentBlock.connections.push(currentBlock);
        }else if (adjacentBlock.status === 'frontier') {
            adjacentBlock.connections.push(currentBlock);
        }
    }

    let iteratable = [...frontier.values()];
    let randomIndex = Math.floor(Math.random() * iteratable.length);
    let nextBlock = iteratable[randomIndex];

    if (nextBlock) {
        let randomConnectionIndex = Math.floor(Math.random() * nextBlock.connections.length);
        let connectX = nextBlock.row + nextBlock.connections[randomConnectionIndex].row;
        let connectY = nextBlock.col + nextBlock.connections[randomConnectionIndex].col;
        grid[connectX][connectY].room = new Room(difficulty, Math.floor(Math.random() * 6) + 1);
    }
    currentBlock = nextBlock;
    // if we are doing a live update, we can use setTimeout to create a delay before the next iteration
    // else, we can just call the function recursively without delay
    // we clear canvas and redraw the grid here if we are doing a live update
    // in the if statement below, it would look like this:
    // if (frontier.size > 0) {
    //     window.setTimeout(recursiveSpanningTree(currentBlock, visited, frontier, grid, difficulty), 1);
    if (frontier.size > 0) {
        recursiveSpanningTree(currentBlock, visited, frontier, grid, difficulty);
    }
}

