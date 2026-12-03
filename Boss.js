class Boss extends Monster {
    constructor(shockwave) {
        super("boss");

        this.shockwave = shockwave;

        // Boss stats
        this.health = 1000;
        this.maxHealth = 1000;
        this.damage = 25;
        this.speed = 0.5;

        // Hitbox
        this.hbWidth = 2.5;
        this.hbHeight = 4.0;
        this.hbDepth = 2.5;

        // Attack states
        this.state = "idle";
        this.stateTimer = 0;

        // Attack timing
        this.slamCooldown = 5.0;
        this.slamTimer = this.slamCooldown;
        this.chargeDuration = 1.5;
        this.recoveryDuration = 2.0;

        // Jump settings
        this.groundY = 0.0;
        this.jumpHeight = 3.0;
    }

    createModel(gl) {
        super.createModel(gl);

        this.model.setColor(0.35, 0.08, 0.08);

        this.model.material
            .setSpecularStrength(0.2)
            .setShininess(16);

        return this.model;
    }

    update(dt, player) {
        switch (this.state) {
            case "idle":
                this.slamTimer -= dt;

                if (this.slamTimer <= 0) {
                    this.state = "charge";
                    this.stateTimer = this.chargeDuration;
                    this.groundY = this.position.y;
                }
                break;

            case "charge": {
                this.stateTimer -= dt;

                const progress = Math.min(
                    1.0,
                    1.0 - this.stateTimer / this.chargeDuration
                );

                // Temporary parabolic jump animation
                const height = 4.0 * this.jumpHeight *
                    progress * (1.0 - progress);

                this.setPosition(
                    this.position.x,
                    this.groundY + height,
                    this.position.z
                );

                if (this.stateTimer <= 0) {
                    this.slam();
                }

                break;
            }

            case "slam":
                if (!this.shockwave.active) {
                    this.state = "recovery";
                    this.stateTimer = this.recoveryDuration;
                }
                break;

            case "recovery":
                this.stateTimer -= dt;

                if (this.stateTimer <= 0) {
                    this.state = "idle";
                    this.slamTimer = this.slamCooldown;
                }
                break;
        }

        this.updateAppearance();
        this.updateFlash(dt);
    }

    slam() {
        // Land on the ground
        this.setPosition(
            this.position.x,
            this.groundY,
            this.position.z
        );

        this.state = "slam";

        // Trigger the expanding red shockwave
        this.shockwave.trigger(
            this.position.x,
            this.groundY,
            this.position.z
        );
    }

    updateAppearance() {
        if (!this.model) return;

        switch (this.state) {
            case "idle":
                this.model.material.setEmissive(0, 0, 0);
                break;

            case "charge": {
                const progress =
                    1.0 - this.stateTimer / this.chargeDuration;

                const pulse =
                    0.5 + 0.5 * Math.sin(progress * 30.0);

                this.model.material.setEmissive(
                    progress * pulse,
                    0.0,
                    0.0
                );
                break;
            }

            case "slam":
                this.model.material.setEmissive(1.0, 0, 0);
                break;

            case "recovery":
                this.model.material.setEmissive(0, 0, 0);
                break;
        }
    }
}
