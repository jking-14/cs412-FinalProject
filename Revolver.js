class Revolver {
    constructor() {
        this.cooldown = 0.5;
        this.timer = 0;
        this.active = false;
    }

    update(dt) {
        // Update cooldown timer
        if (this.timer > 0) {
            this.timer = Math.max(0, this.timer - dt);
        }

        this.active = false;
    }

    activate() {
        // Check whether the item is ready
        if (this.timer > 0) {
            return false;
        }

        this.timer = this.cooldown;
        this.active = true;

        return true;
    }

    isReady() {
        return this.timer === 0;
    }
}