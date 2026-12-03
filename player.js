class Player {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;

    this.speed = 5.0;
    this.sensitivity = 0.002;
    this.keys = {};

    // jump physics
    this.eyeHeight = 1.7;
    this.groundY = 0.0;
    this.jumpSpeed = 6.0;
    this.gravity = 20.0;
    this.verticalVelocity = 0.0;
    this.isGrounded = true;

    // Player health
    this.maxHealth = 100;
    this.health = this.maxHealth;

    // Player hitbox
    this.hbWidth = 0.6;
    this.hbHeight = 1.8;
    this.hbDepth = 0.6;

    this.initControls();
  }

  // Reduce player health
  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
  }

  // Restore player health
  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  initControls() {
    this.canvas.addEventListener("click", () => {
      this.canvas.requestPointerLock();
    });

    document.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
      if (e.code == "Space" && document.pointerLockElement == this.canvas) {
        e.preventDefault();
      }
    });

    document.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener("blur", () => {
      this.keys = {};
    });

    document.addEventListener("pointerlockchange", () => {
      this.keys = {};
      if (document.pointerLockElement === this.canvas) {
        gGameState.resume();
      } else {
        gGameState.pause();
      }
    });

    document.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== this.canvas) {
        return;
      }

      this.camera.spin += e.movementX * this.sensitivity;

      this.camera.elevation -= e.movementY * this.sensitivity;

      const limit = 89 * Math.PI / 180;

      this.camera.elevation = Math.max(-limit, Math.min(limit, this.camera.elevation));
    });
  }

  update(dt) {
    if (document.pointerLockElement !== this.canvas) {
      return;
    }

    const forward = this.camera.getFlatFront();
    const right = this.camera.getRight();

    const movement = new Vector3();

    if (this.keys["KeyW"]) {
      movement.x += forward.x;
      movement.z += forward.z;
    }

    if (this.keys["KeyS"]) {
      movement.x -= forward.x;
      movement.z -= forward.z;
    }

    if (this.keys["KeyD"]) {
      movement.x += right.x;
      movement.z += right.z;
    }

    if (this.keys["KeyA"]) {
      movement.x -= right.x;
      movement.z -= right.z;
    }

    if (this.keys["Space"] && this.isGrounded) {
        this.verticalVelocity = this.jumpSpeed;
        this.isGrounded = false;
    }
    this.updateJump(dt);

    if (movement.magnitude() > 0) {
      movement.normalize();

      // Calculate the proposed position
      const newPosition = new Vector3(
        this.camera.position.x + movement.x * this.speed * dt,
        this.camera.position.y,
        this.camera.position.z + movement.z * this.speed * dt
      );

      // Only move if hitboxes dont overlap
      if (!this.checkCollision(newPosition)) {
        this.camera.position.x = newPosition.x;
        this.camera.position.z = newPosition.z;
      }
    }
  }

  updateJump(dt) {
    if (this.isGrounded) { return; }

    this.camera.position.y += this.verticalVelocity * dt - 0.5 * this.gravity * dt * dt;
    this.verticalVelocity -= this.gravity * dt;

    const groundEyeY = this.groundY + this.eyeHeight;

    if (this.camera.position.y <= groundEyeY) {
        this.camera.position.y = groundEyeY;
        this.verticalVelocity = 0;
        this.isGrounded = true;
    }
  }

  // Gets hitbox position based off camera position
  getHitbox(position = this.camera.position) {
    return {
      minX: position.x - this.hbWidth / 2,
      maxX: position.x + this.hbWidth / 2,

      minY: position.y - this.eyeHeight,
      maxY: position.y - this.eyeHeight + this.hbHeight,

      minZ: position.z - this.hbDepth / 2,
      maxZ: position.z + this.hbDepth / 2
    };
  }

  checkCollision(position) {
    const playerBox = this.getHitbox(position);
    for (const monster of gMonsters) {
            if (monster.isDead()) continue;
      const monsterBox = monster.getHitbox();
      // Check for overlap on all three axes
      if (playerBox.minX < monsterBox.maxX &&
        playerBox.maxX > monsterBox.minX &&

        playerBox.minY < monsterBox.maxY &&
        playerBox.maxY > monsterBox.minY &&

        playerBox.minZ < monsterBox.maxZ &&
        playerBox.maxZ > monsterBox.minZ) {
        return false;
      }
    }
    return false;
  }
  // Places the player in the middle of a random open block. Used at level
  // generation and on restart. Falls back to the origin if no level exists.
  spawnPlayerAtStart(gLevel) {
    if (!gLevel) {
      gCamera.position.set(0, this.eyeHeight, 5);
      gCamera.spin = 0;
      gCamera.elevation = 0;
      return;
    }

    // Keep the level's original start block. populateMonsters() leaves this
    // room empty, so restarting here is safe.
    if (!gLevel.startBlock) {
      var open = gLevel.openBlocks();
      gLevel.startBlock = open[Math.floor(Math.random() * open.length)];
    }

    var start = gLevel.startBlock;
    var c = gLevel.blockCenter(start.row, start.col);

    gCamera.position.set(c[0], this.eyeHeight, c[2]);
    gCamera.spin = 0;
    gCamera.elevation = 0;

    // Reset jump/movement state so the spawn is clean.
    gPlayer.verticalVelocity = 0;
    gPlayer.isGrounded = true;

    return start;
  }

}