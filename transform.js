class Transform {
    constructor() {
       this.name = "";

       // Joint-space pose. Degrees match the rest of the project's transform API.
       this.jointTranslation = new Vector3(0, 0, 0);
       this.jointRotation = new Vector3(0, 0, 0);
       this.fixedRotation = new Vector3(0, 0, 0);

       // Mesh-space placement stays separate from the joint so a parent's mesh
       // offset and scale cannot distort its children's joint spacing.
       this.meshOffset = new Vector3(0, 0, 0);
       this.meshScale = new Vector3(1, 1, 1);
       this.useJointFrames = false;

       this.matView = new Matrix4();       // local joint matrix
       this.matMeshLocal = new Matrix4();  // T(meshOffset) * S(meshScale)
       this.matJoint = new Float32Array(16);
       this.matModel = new Float32Array(16);
       this.matNormal = new Float32Array(9);

       this.forward = new Float32Array(4);
       this.up = new Float32Array(4);
       this.right = new Float32Array(4);

       this.children = [];
       this.parent = null;
       this.matWorld = new Float32Array(16);
    }

    // Legacy names are aliases for the joint pose. Model, Tree, and Person all
    // mutate these vectors directly, so they keep working during the migration.
    get position() { return this.jointTranslation; }
    set position(v) { this.jointTranslation.copy(v); }
    get rotation() { return this.jointRotation; }
    set rotation(v) { this.jointRotation.copy(v); }
    get scale() { return this.meshScale; }
    set scale(v) { this.meshScale.copy(v); }

    // Hierarchy methods
    addChild(child) {
        if(child === this) return null;
        if(child.parent) child.parent.removeChild(child);

        child.parent = this;
        this.children.push(child);
        return child;
    }

    removeChild(child) {
        var i = this.children.indexOf(child);
        if(i === -1) return null;
        this.children.splice(i, 1);
        child.parent = null;
        return child;
    }

    // Joint/mesh helpers. Existing models stay on the legacy path until they
    // opt in with enableJointFrames() or setMeshFrame().
    setName(name) {
        this.name = name;
        return this;
    }

    enableJointFrames() {
        this.useJointFrames = true;
        return this;
    }

    setMeshFrame(offset, scale) {
        if (offset) this.meshOffset.copy(offset);
        if (scale) this.meshScale.copy(scale);
        this.useJointFrames = true;
        return this;
    }

    setFixedRotation(x, y, z) {
        this.fixedRotation.set(x, y, z);
        this.useJointFrames = true;
        return this;
    }

    // Transformations
    // parentWorldOverride lets an explicit DFS pass the parent's joint matrix
    // down instead of walking the ancestor chain again for every node.
    updateMatrix(parentWorldOverride) {
       var parentWorld = arguments.length > 0
           ? parentWorldOverride
           : (this.parent ? this.parent.updateMatrix() : null);

       if (this.useJointFrames) {
          // Joint frame = T(parent -> joint) * R(fixed) * R(joint).
          this.matView.reset()
              .vtranslate(this.jointTranslation)
              .rotateX(this.fixedRotation.x * Transform.deg2Rad)
              .rotateY(this.fixedRotation.y * Transform.deg2Rad)
              .rotateZ(this.fixedRotation.z * Transform.deg2Rad)
              .rotateX(this.jointRotation.x * Transform.deg2Rad)
              .rotateY(this.jointRotation.y * Transform.deg2Rad)
              .rotateZ(this.jointRotation.z * Transform.deg2Rad);

          if (parentWorld) {
              Matrix4.mult(this.matJoint, parentWorld, this.matView.raw);
          } else {
              this.matJoint.set(this.matView.raw);
          }

          // Mesh frame = joint frame * T(joint -> mesh) * S(mesh).
          this.matMeshLocal.reset()
              .vtranslate(this.meshOffset)
              .vscale(this.meshScale);
          Matrix4.mult(this.matModel, this.matJoint, this.matMeshLocal.raw);

          // Children inherit the joint frame, never the mesh offset or scale.
          this.matWorld.set(this.matJoint);
       } else {
          // Legacy path: one local TRS matrix is both the draw matrix and the
          // frame passed down to children. Preserves existing models.
          this.matView.reset()
              .vtranslate(this.jointTranslation)
              .rotateX(this.jointRotation.x * Transform.deg2Rad)
              .rotateY(this.jointRotation.y * Transform.deg2Rad)
              .rotateZ(this.jointRotation.z * Transform.deg2Rad)
              .vscale(this.meshScale);

          if (parentWorld) {
              Matrix4.mult(this.matWorld, parentWorld, this.matView.raw);
          } else {
              this.matWorld.set(this.matView.raw);
          }

          this.matJoint.set(this.matWorld);
          this.matModel.set(this.matWorld);
       }

       // Normal matrix comes from the mesh model matrix, including mesh scale.
       Matrix4.normalMat3(this.matNormal, this.matModel);

       // Basis vectors describe the joint frame, not the scaled mesh.
       Matrix4.transformVec4(this.forward, [0, 0, 1, 0], this.matJoint);
       Matrix4.transformVec4(this.up, [0, 1, 0, 0], this.matJoint);
       Matrix4.transformVec4(this.right, [1, 0, 0, 0], this.matJoint);

       return this.matWorld;
    }

    updateDirection() {
        Matrix4.transformVec4(this.forward, [0, 0, 1, 0], this.matView.raw);
        Matrix4.transformVec4(this.up, [0, 1, 0, 0], this.matView.raw);
        Matrix4.transformVec4(this.right, [1, 0, 0, 0], this.matView.raw);
        return this;
    }

    getJointMatrix() {
        return this.matJoint;
    }

    getMeshMatrix() {
        return this.matModel;
    }

    getViewMatrix() {
        return this.matModel;
    }

    getNormalMatrix() {
        return this.matNormal;
    }

    reset() {
        this.jointTranslation.set(0, 0, 0);
        this.jointRotation.set(0, 0, 0);
        this.fixedRotation.set(0, 0, 0);
        this.meshOffset.set(0, 0, 0);
        this.meshScale.set(1, 1, 1);
    }
}

Transform.deg2Rad = Math.PI / 180;
Transform.rad2Deg = 180 / Math.PI;
