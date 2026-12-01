class Monster {
    constructor(sprite) {
        this.sprite = sprite;
        this.health = 0;
        this.damage = 0;
        this.speed = 0;
        this.position = { x: 0, y: 0, z: 0 }; // Placeholder for the monster's position
        // Dimensions of hitbox
        this.hbWidth = 1.0;
        this.hbHeight = 2.0;
        this.hbDepth = 1.0;
        this.model = null;
        this.#makeMonster(sprite);
        // Placeholder for the monster's sprite or model

        this.attackCooldown = 1.0;
        this.attackTimer = 0;
    }
    // TODO: 
    #makeMonster(sprite) {
        switch (sprite) {
            case 'zombie':
                this.health = 100;
                this.damage = 10;
                this.speed = 1;
                break;
            case 'skeleton':
                this.health = 80;
                this.damage = 5;
                this.speed = 2;
                break;
            case 'ghost':
                this.health = 50;
                this.damage = 15;
                this.speed = 3;
                break;
            default:
                this.health = 100;
                this.damage = 0;
                this.speed = 0;
        }
    }
    damageMonster(weapon) {
        switch (weapon) {
            case 'pistol':
                this.health -= 10;
                break;
            case 'shotgun':
                this.health -= 25;
                break;
            default:
                this.health -= 5;
        }
    }
    setPosition(x, y, z) {
        this.position = { x, y, z };

        // Move the visible model with the hitbox
        if (this.model !== null) {
            this.model.setPosition(x, y, z);
        }
    }

    //gets the boundaries of the hitbox based off the position of the monster
    getHitbox() {
        return {
            minX: this.position.x - this.hbWidth / 2,
            maxX: this.position.x + this.hbWidth / 2,

            minY: this.position.y,
            maxY: this.position.y + this.hbHeight,

            minZ: this.position.z - this.hbDepth / 2,
            maxZ: this.position.z + this.hbDepth / 2
        };
    }

    touchesPlayer(player) {
        const monsterBox = this.getHitbox();
        const playerBox = player.getHitbox();

        return (
            monsterBox.minX <= playerBox.maxX &&
            monsterBox.maxX >= playerBox.minX &&
            monsterBox.minY <= playerBox.maxY &&
            monsterBox.maxY >= playerBox.minY &&
            monsterBox.minZ <= playerBox.maxZ &&
            monsterBox.maxZ >= playerBox.minZ
        );
    }

    // Collision detection, if a given point is in the hitbox this function returns true
    containsPoint(point) {
        const box = this.getHitbox();
        return (
            point.x >= box.minX &&
            point.x <= box.maxX &&
            point.y >= box.minY &&
            point.y <= box.maxY &&
            point.z >= box.minZ &&
            point.z <= box.maxZ
        );
    }

    // Place holder for future monster models
    createModel(gl) {
        const vertices = [
            // Front
            -0.5, 0, 0.5,
            0.5, 0, 0.5,
            0.5, 1, 0.5,
            -0.5, 1, 0.5,

            // Back
            0.5, 0, -0.5,
            -0.5, 0, -0.5,
            -0.5, 1, -0.5,
            0.5, 1, -0.5,

            // Left
            -0.5, 0, -0.5,
            -0.5, 0, 0.5,
            -0.5, 1, 0.5,
            -0.5, 1, -0.5,

            // Right
            0.5, 0, 0.5,
            0.5, 0, -0.5,
            0.5, 1, -0.5,
            0.5, 1, 0.5,

            // Top
            -0.5, 1, 0.5,
            0.5, 1, 0.5,
            0.5, 1, -0.5,
            -0.5, 1, -0.5,

            // Bottom
            -0.5, 0, -0.5,
            0.5, 0, -0.5,
            0.5, 0, 0.5,
            -0.5, 0, 0.5
        ];

        const indices = [
            0, 1, 2, 0, 2, 3,
            4, 5, 6, 4, 6, 7,
            8, 9, 10, 8, 10, 11,
            12, 13, 14, 12, 14, 15,
            16, 17, 18, 16, 18, 19,
            20, 21, 22, 20, 22, 23
        ];

        const normals = [
            // Front
            0, 0, 1, 0, 0, 1,
            0, 0, 1, 0, 0, 1,

            // Back
            0, 0, -1, 0, 0, -1,
            0, 0, -1, 0, 0, -1,

            // Left
            -1, 0, 0, -1, 0, 0,
            -1, 0, 0, -1, 0, 0,

            // Right
            1, 0, 0, 1, 0, 0,
            1, 0, 0, 1, 0, 0,

            // Top
            0, 1, 0, 0, 1, 0,
            0, 1, 0, 0, 1, 0,

            // Bottom
            0, -1, 0, 0, -1, 0,
            0, -1, 0, 0, -1, 0
        ];

        const mesh = gl.fCreateMeshVAO("monster", indices, vertices, normals, null);

        this.model = new Model(mesh)
            .setColor(0.2, 0.7, 0.2)
            .setScale(this.hbWidth, this.hbHeight, this.hbDepth)
            .setPosition(this.position.x, this.position.y, this.position.z);
        return this.model;
    }

    update(dt, player) {

        this.attackTimer = Math.max(0, this.attackTimer - dt);

        if (this.touchesPlayer(player)) {
            if (this.attackTimer === 0) {
                player.takeDamage(10);
                this.attackTimer = this.attackCooldown;
            }

            return;
        }

        const playerPos = player.camera.position;

        // Direction toward the player
        let dx = playerPos.x - this.position.x;
        let dz = playerPos.z - this.position.z;

        // Distance from the player
        const distance = Math.sqrt(dx * dx + dz * dz);

        // Stop when close to the player
        if (distance === 0.0) {
            return;
        }

        // Normalize direction
        dx /= distance;
        dz /= distance;

        // Limit movement to avoid overshooting
        const step = Math.min(this.speed * dt, distance);

        // Move toward the player
        this.setPosition(
            this.position.x + dx * step,
            this.position.y,
            this.position.z + dz * step
        );
    }
}