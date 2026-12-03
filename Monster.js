class Monster {
    constructor(sprite) {
        this.sprite = sprite;
        this.health = 0;
        this.damage = 0;
        this.speed = 0;
        this.position = { x: 0, y: 0, z: 0 }; // Placeholder for the monster's position

        this.hitFlash = 0;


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
                this.health -= 25;
                break;
            case 'shotgun':
                this.health -= 25;
                break;
            default:
                this.health -= 5;
        }
        this.hitFlash = 0.1;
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
    
    getHitboxAt(x, y, z) {
        return {
            minX: x - this.hbWidth / 2,
            maxX: x + this.hbWidth / 2,
            minY: y,
            maxY: y + this.hbHeight,
            minZ: z - this.hbDepth / 2,
            maxZ: z + this.hbDepth / 2
        };
    }

    blockedAt(x, z) {
        if (typeof gLevel === "undefined" || gLevel === null) return false;
        return gLevel.collidesWithBox(this.getHitboxAt(x, this.position.y, z));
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

    // Slab-method ray vs. AABB. Returns distance t along the ray, or null on a miss.
    intersectRay(origin, dir) {
        const box = this.getHitbox();
        const axes = [["x", box.minX, box.maxX], ["y", box.minY, box.maxY], ["z", box.minZ, box.maxZ]];

        let tMin = 0;          // t >= 0 means anything behind the player is ignored
        let tMax = Infinity;

        for (const [axis, lo, hi] of axes) {
            const o = origin[axis];
            const d = dir[axis];

            if (Math.abs(d) < 1e-8) {
                // Ray is parallel to this slab: miss unless the origin is inside it
                if (o < lo || o > hi) { 
                    return null;
                }
            } else {
                let t1 = (lo - o) / d;
                let t2 = (hi - o) / d;
                if (t1 > t2) {
                    [t1, t2] = [t2, t1]; 
                }
                tMin = Math.max(tMin, t1);
                tMax = Math.min(tMax, t2);
                if (tMin > tMax) return null;
            }
        }
        return tMin;
    }

    isDead() {
        return this.health <= 0;
    }

    // Red flash on hit, fading back to green
    updateFlash(dt) {
        if (!this.model) return;
        this.hitFlash = Math.max(0, this.hitFlash - dt);
        if (this.hitFlash > 0) {
            this.model.setColor(1.0, 0.1, 0.1);
        } else {
            this.model.setColor(...(this.sprite === "boss" ? [0.35, 0.08, 0.08] : [0.2, 0.7, 0.2]));
        }
    }

    setHeading(deg) { 
        this.model.transform.jointRotation.set(0, deg, 0); 
        return this; 
    }

    getHeading() { 
        return this.model.transform.jointRotation.y; 
    }
    
    getHitboxAt(x, y, z) {
        return {
            minX: x - this.hbWidth / 2,
            maxX: x + this.hbWidth / 2,
            minY: y,
            maxY: y + this.hbHeight,
            minZ: z - this.hbDepth / 2,
            maxZ: z + this.hbDepth / 2
        };
    }

    blockedAt(x, z) {
        if (typeof gLevel === "undefined" || gLevel === null) return false;
        return gLevel.collidesWithBox(this.getHitboxAt(x, this.position.y, z));
    }

    update(dt, player) {
        this.updateFlash(dt);
        this.attackTimer = Math.max(0, this.attackTimer - dt);

        if (!player) {
            this.animateModel(dt);
            return this;
        }
        
        if (this.touchesPlayer(player)) {
            if (this.attackTimer === 0) {
                player.takeDamage(this.damage);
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

        if (dx !== 0 || dz !== 0) {
            this.setHeading(Math.atan2(dx, dz) * 180 / Math.PI);
        }

        // Stop when close to the player
        if (distance === 0.0) {
            return;
        }

        // Normalize direction
        dx /= distance;
        dz /= distance;

        // Limit movement to avoid overshooting
        const step = Math.min(this.speed * dt, distance);
        const nx = this.position.x + dx * step;
        const nz = this.position.z + dz * step;

        // If already inside a wall (e.g. spawned there), let it walk out.
        const stuck = this.blockedAt(this.position.x, this.position.z);

        let fx = this.position.x, fz = this.position.z;

        if (!this.blockedAt(nx, nz)) {
            fx = nx; fz = nz;
        } else {
            // Slide along whichever axis is free instead of sticking.
            if (!this.blockedAt(nx, this.position.z)) fx = nx;
            if (!this.blockedAt(this.position.x, nz)) fz = nz;
            if (stuck && fx === this.position.x && fz === this.position.z) {
                fx = nx; fz = nz; // escape hatch so a wall-spawned monster isn't frozen
            }
        }

        this.setPosition(fx, this.position.y, fz);

        this.animateModel(dt);
        return this;
    }

    // "Abstract" methods
    animateModel(dt) {

    }
}