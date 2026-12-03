class Person {
    constructor(gl) {
        var thigh1 = this._buildLeg(gl),
            thigh2 = this._buildLeg(gl);
        return thigh1.root;
    }

    _buildLeg(gl) {
        // Limb meshes are centered on their own geometry, so meshOffset stays
        // at zero and attachment points become the joint translations. Angles
        // passed to Transform are degrees, matching the rest of the project.
        var thigh = Primitives.Tetrahedron
            .createModel(gl, 0, 0, 0, 1, 0.15, 0.15)
            .setPosition(0, 1, 0)
            .setRotation(150, 0, 0);
        thigh.transform.setName("thigh").enableJointFrames();

        var knee = Primitives.Sphere
            .createModel(gl, 0.05, 16, 16);
        knee.transform.setName("knee").enableJointFrames();

        var shin = Primitives.Tetrahedron
            .createModel(gl, 0, 0, 0, 0.5, 0.15, 0.15)
            .setRotation(0, 0, 0);
        shin.transform.setName("shin").enableJointFrames();

        Primitives.fAttachAt(knee, "top", shin, "baseCenter");
        Primitives.fAttachAt(thigh, "apex", knee, "bottom");

        return {
            root: thigh,
            attachments: {
                thighBase: thigh.mesh.attachments.baseCenter
            }
        };
    }
}