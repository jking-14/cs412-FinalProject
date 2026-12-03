class Material {
    constructor(name = "custom") {
        this.name = name;

        this.diffuseCoeff = 1.0;
        this.specularColor = new Vector3(1, 1, 1);
        this.specularStrength = 1.0;
        this.shininess = 32;
        this.emissive = new Vector3(0, 0, 0);
        this.opacity = 1.0;
        this.flatShading = false;
        this.texture = null;

        // Optional bump map (a grayscale HEIGHT map, white = raised).
        // The lighting shader reads it on texture unit 1 and tilts the
        // surface normal using the slope of the height map. See wall.js.
        this.bumpMap = null;
        this.bumpStrength = 1.0;
    }

    setDiffuse(value) {
        this.diffuseCoeff = value;
        return this;
    }

    setSpecularColor(r, g, b) {
        this.specularColor.set(r, g, b);
        return this;
    }

    setSpecularStrength(value) {
        this.specularStrength = value;
        return this;
    }

    setShininess(value) {
        this.shininess = value;
        return this;
    }

    setEmissive(r, g, b) {
        this.emissive.set(r, g, b);
        return this;
    }

    setOpacity(value) {
        this.opacity = value;
        return this;
    }

    setFlatShading(value) {
        this.flatShading = value;
        return this;
    }

    setTexture(texture) {
        this.texture = texture;
        return this;
    }

    // texture: a WebGL texture holding the height map
    // strength: how steep the bumps look (0 = flat)
    setBumpMap(texture, strength = this.bumpStrength) {
        this.bumpMap = texture;
        this.bumpStrength = strength;
        return this;
    }

    copy(other) {
        this.diffuseCoeff = other.diffuseCoeff;
        this.specularColor.copy(other.specularColor);
        this.specularStrength = other.specularStrength;
        this.shininess = other.shininess;
        this.emissive.copy(other.emissive);
        this.opacity = other.opacity;
        this.flatShading = other.flatShading;
        this.texture = other.texture;
        this.bumpMap = other.bumpMap;
        this.bumpStrength = other.bumpStrength;
        return this;
    }
    
    clone() {
        var material = new Material(this.name + " (copy)");
        material.copy(this);
        return material;
    }
}