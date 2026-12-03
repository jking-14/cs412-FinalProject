var Primitives = {};

Primitives.Cube = class {
    static createModel(gl) {
        return new Model(Primitives.Cube.createMesh(gl, 1, 1, 1, 0, 0, 0));
    }

    static createMesh(gl, width, height, depth, x, y, z) {
        var w = width * 0.5,
            h = height * 0.5,
            d = depth * 0.5;
        var x0 = x - w, 
            x1 = x + w, 
            y0 = y - h, 
            y1 = y + h, 
            z0 = z - d, 
            z1 = z + d;

        var aVert = [
			x0, y1, z1, 0,	//0 Front
			x0, y0, z1, 0,	//1
			x1, y0, z1, 0,	//2
			x1, y1, z1, 0,	//3 

			x1, y1, z0, 1,	//4 Back
			x1, y0, z0, 1,	//5
			x0, y0, z0, 1,	//6
			x0, y1, z0, 1,	//7 

			x0, y1, z0, 2,	//7 Left
			x0, y0, z0, 2,	//6
			x0, y0, z1, 2,	//1
			x0, y1, z1, 2,	//0

			x0, y0, z1, 3,	//1 Bottom
			x0, y0, z0, 3,	//6
			x1, y0, z0, 3,	//5
			x1, y0, z1, 3,	//2

			x1, y1, z1, 4,	//3 Right
			x1, y0, z1, 4,	//2 
			x1, y0, z0, 4,	//5
			x1, y1, z0, 4,	//4

			x0, y1, z0, 5,	//7 Top
			x0, y1, z1, 5,	//0
			x1, y1, z1, 5,	//3
			x1, y1, z0, 5	//4
		];

		//Build the index of each quad [0,1,2, 2,3,0]
		var aIndex = [];
		for(var i=0; i < aVert.length / 4; i+=2) aIndex.push(i, i+1, (Math.floor(i/4)*4)+((i+2)%4));

		//Build UV data for each vertex
		var aUV = [];
		for(var i=0; i < 6; i++) aUV.push(0,0,	0,1,  1,1,  1,0);

		//Build Normal data for each vertex
		var aNorm = [
			 0, 0, 1,	 0, 0, 1,	 0, 0, 1,	 0, 0, 1,		//Front
			 0, 0,-1,	 0, 0,-1,	 0, 0,-1,	 0, 0,-1,		//Back
			-1, 0, 0,	-1, 0, 0,	-1, 0,0 ,	-1, 0, 0,		//Left
			 0,-1, 0,	 0,-1, 0,	 0,-1, 0,	 0,-1, 0,		//Bottom
			 1, 0, 0,	 1, 0, 0,	 1, 0, 0,	 1, 0, 0,		//Right
			 0, 1, 0,	 0, 1, 0,	 0, 1, 0,	 0, 1, 0		//Top
		]

        const name = "Cube_" + width + "_" + height + "_" + depth + "_" + x + "_" + y + "_" + z;
		var mesh = gl.fCreateMeshVAO(name, aIndex, aVert, aNorm, aUV, 4);
		return mesh;
    }
}

Primitives.Sphere = class {
    static createModel(gl, radius, latitudeBands, longitudeBands) {
        return new Model(Primitives.Sphere.createMesh(gl, radius, latitudeBands, longitudeBands));
    }

    static createMesh(gl, radius = 1.0, latitudeBands = 30, longitudeBands = 30) {
        const name = "Sphere_" + radius + "_" + latitudeBands + "_" + longitudeBands;

        if (gl.mMeshCache[name]) {
            return gl.mMeshCache[name];
        }


        var aVert = [],
            aNorm = [],
            aUV = [],
            aIndex = [];

        for (var lat = 0; lat <= latitudeBands; lat++) {
            var theta = lat * Math.PI / latitudeBands, 
                sinTheta = Math.sin(theta),
                cosTheta = Math.cos(theta);

            for (var lon = 0; lon <= longitudeBands; lon++) {
                var phi = lon * 2 * Math.PI / longitudeBands,
                    sinPhi = Math.sin(phi),
                    cosPhi = Math.cos(phi);

                var x = cosPhi * sinTheta,
                    y = cosTheta,
                    z = sinPhi * sinTheta;

                //Duplicate the seam (lon == longitudeBands) so the UVs wrap cleanly
                aUV.push(lon / longitudeBands, 1 - (lat / latitudeBands));
                
                aNorm.push(x, y, z);
                aVert.push(radius * x, radius * y, radius * z);
            }
        }

        //Build the index of each quad [topleft, topright, bottomleft, bottomright]
        for (var lat = 0; lat < latitudeBands; lat++) {
            for (var lon = 0; lon < longitudeBands; lon++) {
                var first = (lat * (longitudeBands + 1)) + lon,
                    second = first + longitudeBands + 1;

                aIndex.push(first, first + 1, second);
                aIndex.push(first + 1, second + 1, second);
            }
        }

        var mesh = gl.fCreateMeshVAO(name, aIndex, aVert, aNorm, aUV);
        return mesh;
    }
}

Primitives.Cylinder = class {
    static createModel(gl, radiusTop, radiusBottom, height, radialSegments, x, y, z) {
        return new Model(Primitives.Cylinder.createMesh(gl, radiusTop, radiusBottom, height, radialSegments, x, y, z));
    }

    static createMesh(gl, radiusTop = 1.0, radiusBottom = 1.0, height = 2.0, radialSegments = 30, x = 0, y = 0, z = 0) {
        const name = "Cylinder_" + radiusTop + "_" + radiusBottom + "_" + height + "_" +
           radialSegments + "_" + x + "_" + y + "_" + z;

        if (gl.mMeshCache[name]) {
            return gl.mMeshCache[name];
        }

        var aVert = [],
            aNorm = [],
            aUV = [],
            aIndex = [];
        var halfH = height * 0.5;

        //Push a single vertex and return its index
        var addVert = function(vx, vy, vz, nx, ny, nz, u, v) {
            aVert.push(vx + x, vy + y, vz + z);
            aNorm.push(nx, ny, nz);
            aUV.push(u, v);
            return (aVert.length / 3) - 1;
        };

        //The side wall can slant (a cone), so tilt the normal to match the slope
        var slope = (radiusBottom - radiusTop) / height,
            nLen = Math.sqrt(1 + slope * slope),
            nx = 1 / nLen,
            ny = slope / nLen;

        //Build two rings of vertices (top & bottom) for each segment
        for (var i = 0; i <= radialSegments; i++) {
            var angle = i / radialSegments * 2 * Math.PI,
                cosA = Math.cos(angle),
                sinA = Math.sin(angle);

            addVert(radiusTop * cosA, halfH, radiusTop * sinA,
                cosA * nx, ny, sinA * nx, i / radialSegments, 1);
            addVert(radiusBottom * cosA, -halfH, radiusBottom * sinA,
                cosA * nx, ny, sinA * nx, i / radialSegments, 0);
        }

        //Build the index of each quad of the side wall [top_i, top_i+1, bottom_i, bottom_i+1]
        for (var i = 0; i < radialSegments; i++) {
            var t0 = i * 2,
                b0 = t0 + 1,
                t1 = (i + 1) * 2,
                b1 = t1 + 1;

            aIndex.push(t0, t1, b0);
            aIndex.push(t1, b1, b0);
        }

        //Top cap (skipped for a cone that comes to a point)
        if (radiusTop > 0) {
            var centerTop = addVert(0, halfH, 0, 0, 1, 0, 0.5, 0.5);
            var topRing = [];
            for (var i = 0; i <= radialSegments; i++) {
                var angle = i / radialSegments * 2 * Math.PI,
                    cosA = Math.cos(angle),
                    sinA = Math.sin(angle);

                topRing.push(addVert(radiusTop * cosA, halfH, radiusTop * sinA, 0, 1, 0,
                    0.5 + cosA * 0.5, 0.5 + sinA * 0.5));
            }
            for (var i = 0; i < radialSegments; i++) {
                aIndex.push(centerTop, topRing[i + 1], topRing[i]);
            }
        }

        //Bottom cap (skipped for a cone that comes to a point)
        if (radiusBottom > 0) {
            var centerBottom = addVert(0, -halfH, 0, 0, -1, 0, 0.5, 0.5);
            var bottomRing = [];
            for (var i = 0; i <= radialSegments; i++) {
                var angle = i / radialSegments * 2 * Math.PI,
                    cosA = Math.cos(angle),
                    sinA = Math.sin(angle);

                bottomRing.push(addVert(radiusBottom * cosA, -halfH, radiusBottom * sinA, 0, -1, 0,
                    0.5 + cosA * 0.5, 0.5 - sinA * 0.5));
            }
            for (var i = 0; i < radialSegments; i++) {
                aIndex.push(centerBottom, bottomRing[i], bottomRing[i + 1]);
            }
        }

        var mesh = gl.fCreateMeshVAO(name, aIndex, aVert, aNorm, aUV);
        return mesh;
    }
}

Primitives.Cone = class {
    static createModel(gl, radiusBottom, height, radialSegments, x, y, z) {
        return new Model(Primitives.Cylinder.createMesh(gl, 0, radiusBottom, height, radialSegments, x, y, z));
    }
}

Primitives.Tetrahedron = class {
    static createModel(gl, centerX = 0, centerY = 0, centerZ = 0, height = 1, depth = 1, width = 1) {
        return new Model(Primitives.Tetrahedron.createMesh(gl, centerX, centerY, centerZ, height, depth, width));
    }

    static createMesh(gl, centerX = 0, centerY = 0, centerZ = 0, height = 1, depth = 1, width = 1) {
        const name = "Tetrahedron_" + centerX + "_" + centerY + "_" + centerZ + "_" +
           height + "_" + depth + "_" + width;

        if (gl.mMeshCache[name]) {
            return gl.mMeshCache[name];
        }
        
        var aVert = [],
            aNorm = [],
            aUV = [],
            aIndex = [];

        const halfheight = 0.5 * height,
              halfdepth = 0.5 * depth,
              halfwidth = 0.5 * width;

        // Apex, back-base, left-front-base, right-front-base.
        const vertices = [
            [centerX, centerY + halfheight, centerZ],
            [centerX, centerY - halfheight, centerZ - halfdepth],
            [centerX - halfwidth, centerY - halfheight, centerZ + halfdepth],
            [centerX + halfwidth, centerY - halfheight, centerZ + halfdepth]
        ];

        // Counter-clockwise when viewed from outside. The last face is the flat base.
        const faces = [
            [0, 1, 2],
            [0, 3, 1],
            [0, 2, 3],
            [1, 3, 2]
        ];

        const faceUVs = [[0.5, 1], [0, 0], [1, 0]];

        for (var face of faces) {
            var p0 = vertices[face[0]],
                p1 = vertices[face[1]],
                p2 = vertices[face[2]],
                ux = p1[0] - p0[0],
                uy = p1[1] - p0[1],
                uz = p1[2] - p0[2],
                vx = p2[0] - p0[0],
                vy = p2[1] - p0[1],
                vz = p2[2] - p0[2],
                nx = uy * vz - uz * vy,
                ny = uz * vx - ux * vz,
                nz = ux * vy - uy * vx,
                len = Math.sqrt(nx * nx + ny * ny + nz * nz);

            nx /= len;
            ny /= len;
            nz /= len;

            var start = aVert.length / 3,
                faceVerts = [p0, p1, p2];

            for (var i = 0; i < 3; i++) {
                aVert.push(faceVerts[i][0], faceVerts[i][1], faceVerts[i][2]);
                aNorm.push(nx, ny, nz);
                aUV.push(faceUVs[i][0], faceUVs[i][1]);
            }

            aIndex.push(start, start + 1, start + 2);
        }

        // Vertex normals point away from the centroid, so they sit on the
        // outside of the solid instead of pointing back into it.
        var centroid = [0, 0, 0];
        for (var vertex of vertices) {
            centroid[0] += vertex[0] / 4;
            centroid[1] += vertex[1] / 4;
            centroid[2] += vertex[2] / 4;
        }

        var mesh = gl.fCreateMeshVAO(name, aIndex, aVert, aNorm, aUV);
        return mesh;
    }
}