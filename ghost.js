class Ghost extends Monster {
    constructor() {
        super("ghost");
        this.time = 0;

        // Ghost dimenstion params
        this.bodyHeight = 1.5;
        this.bodyRadius = 0.7;
        this.legHeight = 0.3;
        this.bodyCenterY = this.legHeight + this.bodyHeight * 0.5;

        //Ghost hitbox update
        this.hbWidth = this.bodyRadius * 2;
        this.hbHeight = this.bodyHeight + this.legHeight;
        this.hbDepth = this.bodyRadius * 2;

        this.leftArm = null;
        this.rightArm = null;
        this.leftArmAngle = -65;
        this.rightArmAngle = 65;
    }

    setPosition(x, y, z) {
        super.setPosition(x, y, z);

        if (this.model) {
            this.model.setPosition(
                x,
                y + this.bodyCenterY,
                z
            );
        }

        return this;
    }

    createModel(gl) {
        // The body and limbs use the same translucent material so the whole
        // ghost reads as one soft, ghostly shape.
        const ghostBody = new Material("ghost body")
            .setDiffuse(0.9)
            .setSpecularColor(0.75, 0.92, 1.0)
            .setSpecularStrength(0.55)
            .setShininess(80)
            .setEmissive(0.06, 0.15, 0.21)
            .setOpacity(0.5);

        const ghostFace = new Material("ghost face")
            .setDiffuse(0.02)
            .setSpecularColor(0.15, 0.18, 0.2)
            .setSpecularStrength(0.25)
            .setShininess(16)
            .setEmissive(0, 0, 0);
            
        const root = Primitives.Cone
            .createModel(gl, this.bodyRadius, this.bodyHeight, 28)
            .setPosition(0, this.bodyCenterY, 0)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        root.transform.setName("ghost").enableJointFrames();
        root.mesh.doBlending = true;

        // Eyes sit on the front (+Z) of the cone.
        const leftEye = Primitives.Sphere
            .createModel(gl, 0.075, 16, 16)
            .setScale(1.0, 1.2, 0.5)
            .setPosition(-0.11, 0.18, 0.26)
            .setColor(0.02, 0.02, 0.02)
            .setMaterial(ghostFace);

        leftEye.transform.setName("ghost.eye.left");
        root.addChild(leftEye);

        const rightEye = Primitives.Sphere
            .createModel(gl, 0.075, 16, 16)
            .setScale(1.0, 1.2, 0.5)
            .setPosition(0.11, 0.18, 0.26)
            .setColor(0.02, 0.02, 0.02)
            .setMaterial(ghostFace);

        rightEye.transform.setName("ghost.eye.right");
        root.addChild(rightEye);

        // Wide black mouth.
        const mouth = Primitives.Sphere
            .createModel(gl, 0.11, 16, 16)
            .setScale(1.3, 0.7, 0.4)
            .setPosition(0, -0.08, 0.39)
            .setColor(0.0, 0.0, 0.0)
            .setMaterial(ghostFace);

        mouth.transform.setName("ghost.mouth");
        root.addChild(mouth);

        // Arms hang outward from the cone at roughly its midpoint.
        this.leftArm = Primitives.Cylinder
            .createModel(gl, 0.09, 0.05, 0.6, 16, 0, 0, 0)
            .setPosition(-0.42, 0.02, 0.02)
            .setRotation(0, 0, this.leftArmAngle)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        this.leftArm.transform.setName("ghost.arm.left");
        this.leftArm.mesh.doBlending = true;
        root.addChild(this.leftArm);

        const leftHand = Primitives.Sphere
            .createModel(gl, 0.08, 16, 16)
            .setPosition(0, -0.3, 0)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        leftHand.transform.setName("ghost.hand.left");
        leftHand.mesh.doBlending = true;
        this.leftArm.addChild(leftHand);

        this.rightArm = Primitives.Cylinder
            .createModel(gl, 0.09, 0.05, 0.6, 16, 0, 0, 0)
            .setPosition(0.42, 0.02, 0.02)
            .setRotation(0, 0, this.rightArmAngle)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        this.rightArm.transform.setName("ghost.arm.right");
        this.rightArm.mesh.doBlending = true;
        root.addChild(this.rightArm);

        const rightHand = Primitives.Sphere
            .createModel(gl, 0.08, 16, 16)
            .setPosition(0, -0.3, 0)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        rightHand.transform.setName("ghost.hand.right");
        rightHand.mesh.doBlending = true;
        this.rightArm.addChild(rightHand);

        // Short legs connect the cone's base to the ground.
        const leftLeg = Primitives.Cylinder
            .createModel(gl, 0.09, 0.07, this.legHeight, 12, 0, 0, 0)
            .setPosition(-0.18, -0.9, 0.02)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        leftLeg.transform.setName("ghost.leg.left");
        leftLeg.mesh.doBlending = true;
        root.addChild(leftLeg);

        const leftFoot = Primitives.Sphere
            .createModel(gl, 0.09, 12, 12)
            .setScale(1.1, 0.45, 1.4)
            .setPosition(-0.18, -1.01, 0.08)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        leftFoot.transform.setName("ghost.foot.left");
        leftFoot.mesh.doBlending = true;
        root.addChild(leftFoot);

        const rightLeg = Primitives.Cylinder
            .createModel(gl, 0.09, 0.07, this.legHeight, 12, 0, 0, 0)
            .setPosition(0.18, -0.9, 0.02)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        rightLeg.transform.setName("ghost.leg.right");
        rightLeg.mesh.doBlending = true;
        root.addChild(rightLeg);

        const rightFoot = Primitives.Sphere
            .createModel(gl, 0.09, 12, 12)
            .setScale(1.1, 0.45, 1.4)
            .setPosition(0.18, -1.01, 0.08)
            .setColor(0.78, 0.9, 1.0)
            .setMaterial(ghostBody);

        rightFoot.transform.setName("ghost.foot.right");
        rightFoot.mesh.doBlending = true;
        root.addChild(rightFoot);

        root.setPosition(
            this.position.x, 
            this.position.y + this.bodyCenterY, 
            this.position.z
        );

        this.model = root;
        return this.model;
    }

    // Gentle bob and arm sway. Call once per frame after the model exists.
    animateModel(dt) {
        if (!this.model) return;

        this.time += dt;

        const bob = Math.sin(this.time * 1.8) * 0.09;

        this.model.setPosition(
            this.position.x,
            this.position.y + this.bodyCenterY + bob,
            this.position.z
        );

        if (this.leftArm) {
            this.leftArm.setRotation(
                0,
                0,
                this.leftArmAngle - Math.sin(this.time * 1.3) * 5.0
            );
        }

        if (this.rightArm) {
            this.rightArm.setRotation(
                0,
                0,
                this.rightArmAngle + Math.sin(this.time * 1.3) * 5.0
            );
        }
    }
}