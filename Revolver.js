class Revolver {
    constructor() {
        this.cooldown = 0.2;
        this.timer = 0;
        this.active = false;
        this.model = null;
        
        this.baseX = 0.30;
        this.baseY = -0.20;
        this.baseZ = -1.0;

        this.basePitch = 10;
        this.baseYaw = 20;
        this.baseRoll = 10;

        this.idleTime = 0;
        this.walkTime = 0;
        this.walkBlend = 0;

        this.recoilTime = 0;
        this.recoilDuration = 0.25;

        this.recoilDistance = 0.09;
        this.recoilPitch = 15;
        this.recoilRoll = 3;
        this.recoilLift = 0.025;

        this.stillTime = 0;
        this.spinDelay = 5.0;

        this.spinTime = 0;
        this.spinDuration = 0.8;
        this.spinning = false;
    }

    update(dt) {
        // Update cooldown timer
        if (this.timer > 0) {
            this.timer = Math.max(0, this.timer - dt);
        }

        this.active = false;
    }

    updateSpin(dt, walking) {
        if (walking || this.timer > 0) {
            this.stillTime = 0;
            this.spinTime = 0;
            this.spinning = false;
            return 0;
        }

        if (!this.spinning) {
            this.stillTime += dt;

            if (this.stillTime >= this.spinDelay) {
                this.spinning = true;
                this.spinTime = 0;
            }

            return 0;
        }

        this.spinTime += dt;

        const t = Math.min(this.spinTime / this.spinDuration, 1);

        const eased = t * t * (3 - 2 * t);

        const angle = eased * 360;

        if (t >= 1) {
            this.spinning = false;
            this.spinTime = 0;
            this.stillTime = 0;
            return 0;
        }

        return angle;
    }

    animate(dt, walking) {
        if (!this.model) return;

        this.idleTime += dt;

        const target = walking ? 1 : 0;

        this.walkBlend += (target - this.walkBlend) * (1 - Math.exp(-8 * dt));

        this.walkTime += dt * this.walkBlend;

        const idleX = Math.sin(this.idleTime * 1.5) * 0.003;
        const idleY = Math.sin(this.idleTime * 2.0) * 0.004;

        const bobX = Math.sin(this.walkTime * 7) * 0.015;
        const bobY = Math.cos(this.walkTime * 14) * 0.010;

        const offsetX = idleX + bobX * this.walkBlend;
        const offsetY = idleY + bobY * this.walkBlend;

        const pitch = Math.sin(this.walkTime * 14) * 1.0;
        const roll = Math.sin(this.walkTime * 7) * 2.0;

        let recoil = 0;

        if (this.recoilTime > 0) {
            this.recoilTime = Math.max(0, this.recoilTime - dt);

            const t = 1 - this.recoilTime / this.recoilDuration;

            const attack = 0.16;

            if (t < attack) {
                recoil = 1 - Math.pow(1 - t / attack, 2);
            } else {
                const recovery = (t - attack) / (1 - attack);

                recoil = Math.pow(1 - recovery, 3);
            }
        }

        const spin = this.updateSpin(dt, walking);

        const spinLift = this.spinning ? Math.sin(Math.PI * this.spinTime / this.spinDuration) * 0.06 : 0;

        this.model.setPosition(
            this.baseX + offsetX,
            this.baseY + offsetY + recoil * this.recoilLift + spinLift,
            this.baseZ + recoil * this.recoilDistance);

        this.model.setRotation(this.basePitch + pitch * this.walkBlend + recoil * this.recoilPitch + spin, this.baseYaw, this.baseRoll + roll * this.walkBlend + recoil * this.recoilRoll);
    }

    activate() {
        // Check whether the item is ready
        if (this.timer > 0) {
            return false;
        }

        this.timer = this.cooldown;
        this.active = true;

        this.recoilTime = this.recoilDuration;

        this.stillTime = 0;
        this.spinTime = 0;
        this.spinning = false;

        return true;
    }

    isReady() {
        return this.timer === 0;
    }

    createModel(gl) {
        const steel = new Material("steel").setDiffuse(0.45).setSpecularColor(0.9, 0.95, 1.0).setSpecularStrength(1.5).setShininess(96);
        const darkSteel = new Material("dark steel").setDiffuse(0.5).setSpecularStrength(0.8).setShininess(48);
        const wood = new Material("wood").setDiffuse(0.9).setSpecularStrength(0.12).setShininess(12);
        const brass = new Material("antique brass").setDiffuse(0.5).setSpecularColor(1.0,0.82,0.45).setSpecularStrength(1.3).setShininess(80);
        const walnut = new Material("walnut").setDiffuse(0.8).setSpecularStrength(0.25).setShininess(24);

        const root = Primitives.Cube.createModel(gl).setScale(0.09, 0.12, 0.20).setColor(0.28, 0.30, 0.33).setMaterial(darkSteel);

        root.transform.setName("revolver").enableJointFrames();

        const barrel = Primitives.Cylinder.createModel(gl, 0.035, 0.035, 0.32, 32, 0, 0, 0).setRotation(90, 0, 0).setPosition(0, 0.045, -0.23).setColor(0.65, 0.68, 0.72).setMaterial(steel);

        root.addChild(barrel);

        const cylinder = Primitives.Cylinder.createModel(gl, 0.065, 0.065, 0.13, 32, 0, 0, 0).setRotation(90, 0, 0).setPosition(0, 0.025, -0.015).setColor(0.55, 0.58, 0.62).setMaterial(steel);

        root.addChild(cylinder);

        const grip = Primitives.Sphere.createModel(gl, 1, 24, 32).setScale(0.048, 0.115, 0.060).setPosition(0, -0.12, 0.085).setRotation(-20, 0, 0).setColor(0.22, 0.10, 0.045).setMaterial(wood);

        root.addChild(grip);

        const sight = Primitives.Cube.createModel(gl).setScale(0.015, 0.025, 0.025).setPosition(0, 0.085, -0.35).setColor(0.12, 0.12, 0.14).setMaterial(darkSteel);

        root.addChild(sight);

        for (const side of [-1, 1]) {

            const panel = Primitives.Sphere.createModel(gl, 1, 16, 24).setScale(0.018, 0.089, 0.047).setPosition(side * 0.037, -0.12, 0.085).setRotation(-20, 0, 0).setColor(0.25, 0.105, 0.045).setMaterial(walnut);

            root.addChild(panel);

            const emblem = Primitives.Sphere.createModel(gl, 1, 12, 20).setScale(0.005, 0.018, 0.018).setPosition(side * 0.055, -0.105, 0.08).setColor(0.73, 0.49, 0.19).setMaterial(brass);

            root.addChild(emblem);

            const inlay = Primitives.Sphere.createModel(gl, 1, 12, 16).setScale(0.003, 0.008, 0.008).setPosition(side * 0.060, -0.105, 0.08).setColor(0.30, 0.17, 0.07).setMaterial(darkSteel);

            root.addChild(inlay);
        }

        root.setPosition(this.baseX, this.baseY, this.baseZ);
        root.setRotation(this.basePitch, this.baseYaw, this.baseRoll);

        this.model = root;

        return this.model;
    }
}
