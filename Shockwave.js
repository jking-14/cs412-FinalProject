class Shockwave {
    constructor(gl) {
        this.active = false;

        this.radius = 0.5;
        this.maxRadius = 20.0;
        this.speed = 8.0;
        this.thickness = 0.5;

        this.position = new Vector3(0, 0, 0);

        this.model = this.createModel(gl);
    }

    createModel(gl) {
        const vertices = [];
        const normals = [];
        const indices = [];

        const segments = 128;
        const innerRadius = 0.90;
        const outerRadius = 1.0;

        for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;

            const x = Math.cos(angle);
            const z = Math.sin(angle);

            // Inner vertex
            vertices.push(
                x * innerRadius,
                0,
                z * innerRadius
            );

            // Outer vertex
            vertices.push(
                x * outerRadius,
                0,
                z * outerRadius
            );

            normals.push(0, 1, 0);
            normals.push(0, 1, 0);

            if (i < segments) {
                const index = i * 2;

                indices.push(
                    index,
                    index + 2,
                    index + 1,

                    index + 1,
                    index + 2,
                    index + 3
                );
            }
        }

        const mesh = gl.fCreateMeshVAO(
            "shockwave",
            indices,
            vertices,
            normals,
            null
        );

        const model = new Model(mesh)
            .setColor(1.0, 0.0, 0.0);

        model.material
            .setDiffuse(0.0)
            .setSpecularStrength(0.0)
            .setEmissive(1.0, 0.02, 0.02);

        return model;
    }

    trigger(x, y, z) {
        this.active = true;
        this.radius = 0.5;

        this.position.set(x, y, z);

        // Slightly above the floor to avoid z-fighting
        this.model.setPosition(x, y + 0.05, z);

        this.model.setScale(
            this.radius,
            1.0,
            this.radius
        );

        this.model.material.setEmissive(
            1.0, 0.02, 0.02
        );
    }

    update(dt) {
        if (!this.active) return;

        this.radius += this.speed * dt;

        if (this.radius >= this.maxRadius) {
            this.active = false;
            return;
        }

        this.model.setScale(
            this.radius,
            1.0,
            this.radius
        );

        // Gradually reduce brightness near the end
        const progress = this.radius / this.maxRadius;
        const brightness = 1.0 - Math.pow(progress, 4.0);

        this.model.material.setEmissive(
            brightness,
            0.02 * brightness,
            0.02 * brightness
        );
    }

    render(shader, lighting) {
        if (!this.active) return;

        shader.renderModel(
            this.model,
            null,
            (part) => lighting.applyMaterial(shader, part)
        );
    }
}
