class Shader {
    constructor(gl, verShaderSrc, fragShaderSrc) {
        this.program = ShaderUtil.createProgramFromText(gl, verShaderSrc, fragShaderSrc, true);
        
        if (this.program != null) {
            this.gl = gl;
            gl.useProgram(this.program);
            this.attribLoc = ShaderUtil.getStandardAttribLocations(gl, this.program);
            this.uniformLoc = ShaderUtil.getStandardUniformLocations(gl, this.program);
        }
    }

    activate() {
        this.gl.useProgram(this.program);
        return this;
    }

    deactivate() {
        this.gl.useProgram(null);
        return this;
    }

    setPerspective(matData) {
        this.gl.uniformMatrix4fv(this.uniformLoc.perspective, false, matData);
        return this;
    }

    setModelMatrix(matData) {
        this.gl.uniformMatrix4fv(this.uniformLoc.modelMatrix, false, matData);
        return this;
    }

    setCameraMatrix(matData) {
        this.gl.uniformMatrix4fv(this.uniformLoc.cameraMatrix, false, matData);
        return this;
    }

    // helps clean up shader resources when not needed
    dispose() {
        //unbind program if active
        if (this.gl.getParameter(this.gl.CURRENT_PROGRAM) === this.program)
            this.gl.useProgram(null);
        
        this.gl.deleteProgram(this.program);
    }

    // Draws a whole part tree. beforeDraw(part) is called for each visible part
    // so lighting, color, and normal matrices can be uploaded per part.
    renderModel(model, parentWorld, beforeDraw) {
        var world = parentWorld || null;
        this.drawSubtree(model.transform, model, world, beforeDraw);
        return this;
    }

    drawSubtree(node, part, parentWorld, beforeDraw) {
        // updateMatrix uses the supplied parent joint matrix instead of walking
        // the ancestor chain again. Children inherit this node's joint frame.
        node.updateMatrix(parentWorld);
        var jointWorld = node.getJointMatrix();

        if (part) {
            if (beforeDraw) beforeDraw(part);
            this.setModelMatrix(node.getViewMatrix());
            this.drawMesh(part);
        }

        for (var child of node.children) {
            this.drawSubtree(child, child.renderable, jointWorld, beforeDraw);
        }

        return this;
    }

    drawMesh(part) {
        const mesh = part.mesh;
        if (part.material.opacity < 1) mesh.doBlending = true;

        this.gl.bindVertexArray(mesh.vao); // enable vao to set all predef attrib for shader

        if (mesh.noCulling) {
            this.gl.disable(this.gl.CULL_FACE);
        }
        if (mesh.doBlending) {
            this.gl.enable(this.gl.BLEND);
            // this.gl.depthMask(false);
        }

        if (mesh.indexCount) {
            this.gl.drawElements(mesh.drawMode, mesh.indexCount, this.gl.UNSIGNED_SHORT, 0);
        } else {
            this.gl.drawArrays(mesh.drawMode, 0, mesh.vertexCount);
        }

        this.gl.bindVertexArray(null);
        if (mesh.noCulling) {
            this.gl.enable(this.gl.CULL_FACE);
        }
        if (mesh.doBlending) {
            // this.gl.depthMask(true);
            this.gl.disable(this.gl.BLEND);
        }

        return this;
    }
}

class ShaderUtil {
    // get the text of a script tag that are storing shader code
    static domShaderSrc(elmID) {
        var elm = document.getElementById(elmID);
        if (!elm || elm.text == "") {
            console.log(elmID + " shader not found or no text.");
        }

        return elm.text;
    }

    // create a shader by passing in its code and what type
    static createShader(gl, src, type) {
        var shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error("Error compiling shader: " + src, gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }

        return shader;
    }

    // link the two compiled shdaers to create rendering program
    static createProgram(gl, vShader, fShader, doValidate) {
        // link shaders together
        var prog = gl.createProgram()
        gl.attachShader(prog, vShader);
        gl.attachShader(prog, fShader);

        // force predefined locations for attributes
        gl.bindAttribLocation(prog, ATTR_POSITION_LOC, ATTR_POSITION_NAME);
        gl.bindAttribLocation(prog, ATTR_NORMAL_LOC, ATTR_NORMAL_NAME);
        gl.bindAttribLocation(prog, ATTR_UV_LOC, ATTR_UV_NAME);
        gl.linkProgram(prog);
        
        // check if successfull
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            console.error("Error creating shader program. ", gl.getProgramInfoLog(prog));
            gl.deleteProgram(prog);
            return null;
        }

        // Only do this for additional debugging
        if (doValidate) {
            gl.validateProgram(prog);
            if (!gl.getProgramParameter(prog, gl.VALIDATE_STATUS)) {
                console.error("Error validating program ", gl.getProgramInfoLog(prog));
                gl.deleteProgram(prog);
                return null;
            }
        }

        // Can delete shaders since program has been made
        gl.detachShader(prog, vShader); // may cause issues on some browsers
        gl.detachShader(prog, fShader);
        gl.deleteShader(fShader);
        gl.deleteShader(vShader);

        return prog;
    }

    // create program from 2 shader script tag ids
    static domShaderProgram(gl, vectID, fragID, doValidate) {
        // get vertex and fragment shader text
        var vShaderText = ShaderUtil.domShaderSrc(vectID);
        if (!vShaderText) return null;
        var fShaderText = ShaderUtil.domShaderSrc(fragID);
        if (!fShaderText) return null;

        // compile text and validate
        var vShader = ShaderUtil.createShader(gl, vShaderText, gl.VERTEX_SHADER);
        if (!vShader) return null;
        var fShader = ShaderUtil.createShader(gl, fShaderText, gl.FRAGMENT_SHADER);
        if (!fShader) {
            gl.deleteShader(vShader);
            return null;
        }

        // link shaders together
        return ShaderUtil.createProgram(gl, vShader, fShader, true);
    }

    static createProgramFromText(gl, vShaderText, fShaderText, doValidate) {
        var vShader = ShaderUtil.createShader(gl, vShaderText, gl.VERTEX_SHADER);
        if (!vShader) return null;
        var fShader = ShaderUtil.createShader(gl, fShaderText, gl.FRAGMENT_SHADER);
        if (!fShader) {
            gl.deleteShader(vShader);
            return null;
        }

        // link shaders together
        return ShaderUtil.createProgram(gl, vShader, fShader, true);
    }

    static getStandardAttribLocations(gl, program) {
        return {
            position: gl.getAttribLocation(program, ATTR_POSITION_NAME),
            normal: gl.getAttribLocation(program, ATTR_NORMAL_NAME),
            uv: gl.getAttribLocation(program, ATTR_UV_NAME)
        };
    }

    static getStandardUniformLocations(gl, program) {
        return {
            perspective: gl.getUniformLocation(program, "uPMatrix"),
            modelMatrix: gl.getUniformLocation(program, "uMVMatrix"),
            cameraMatrix: gl.getUniformLocation(program, "uCameraMatrix"),
            maintexture: gl.getUniformLocation(program, "uMainTex")
        };
    }
}


const environmentVertexShader = `#version 300 es

in vec3 aPosition;

uniform mat4 uPMatrix;
uniform mat4 uMVMatrix;
uniform mat4 uCameraMatrix;

out vec3 vWorldPosition;

void main() {
    vec4 worldPosition =
        uMVMatrix * vec4(aPosition, 1.0);

    vWorldPosition = worldPosition.xyz;

    gl_Position =
        uPMatrix *
        uCameraMatrix *
        worldPosition;
}
`;

const environmentFragmentShader = `#version 300 es

precision highp float;

in vec3 vWorldPosition;

uniform vec3 uColor;

out vec4 fragColor;

void main() {
    vec2 coord = vWorldPosition.xz;

    vec2 grid = abs(
        fract(coord - 0.5) - 0.5
    ) / max(fwidth(coord), vec2(0.0001));

    float line = min(grid.x, grid.y);

    float brightness = mix(
        0.65, 1.0, min(line, 1.0)
    );

    fragColor = vec4(
        uColor * brightness,
        1.0
    );
}
`;

