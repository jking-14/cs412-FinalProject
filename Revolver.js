class Revolver {
    constructor() {
        this.cooldown = 0.5;
        this.timer = 0;
        this.active = false;
        this.model = null;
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

    createModel(gl) {
        const steel = new Material("steel").setDiffuse(0.45).setSpecularColor(0.9, 0.95, 1.0).setSpecularStrength(1.5).setShininess(96);
        const darkSteel = new Material("dark steel").setDiffuse(0.5).setSpecularStrength(0.8).setShininess(48);
        const wood = new Material("wood").setDiffuse(0.9).setSpecularStrength(0.12).setShininess(12);

        const root = Primitives.Cube.createModel(gl).setScale(0.09, 0.12, 0.20).setColor(0.28, 0.30, 0.33).setMaterial(darkSteel);

        root.transform.setName("revolver").enableJointFrames();

        const barrel = Primitives.Cylinder.createModel(gl, 0.035, 0.035, 0.32, 32, 0, 0, 0).setRotation(90, 0, 0).setPosition(0, 0.045, -0.23).setColor(0.65, 0.68, 0.72).setMaterial(steel);

        root.addChild(barrel);

        const cylinder = Primitives.Cylinder.createModel(gl, 0.065, 0.065, 0.13, 32, 0, 0, 0).setRotation(90, 0, 0).setPosition(0, 0.025, -0.015).setColor(0.55, 0.58, 0.62).setMaterial(steel);

        root.addChild(cylinder);

        const grip = Primitives.Cube.createModel(gl).setScale(0.085, 0.19, 0.10).setPosition(0, -0.12, 0.085).setRotation(-20, 0, 0).setColor(0.32, 0.17, 0.08).setMaterial(wood);

        root.addChild(grip);

        const sight = Primitives.Cube.createModel(gl).setScale(0.015, 0.025, 0.025).setPosition(0, 0.085, -0.35).setColor(0.12, 0.12, 0.14).setMaterial(darkSteel);

        root.addChild(sight);

        root.setPosition(0.30, -0.20, -1.0);
        root.setRotation(5, 20, 10);

        this.model = root;

        return this.model;
    }
}
