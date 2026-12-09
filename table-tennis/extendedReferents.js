import { BackSide, BoxGeometry, DoubleSide, Mesh, MeshPhongMaterial, PlaneGeometry, SphereGeometry } from "three";
import { SkeletonUtils } from "three/examples/jsm/Addons.js";

export const extensionShapes = Object.freeze([
    "Plane Extrusion",
    "Volume Extrusion",
    "Enclosing",
    "Inflated",
    "Proxy",
]);

export const planePosePresets = Object.freeze([
    { name: "Border +X", plane: 0 },
    { name: "Border -X", plane: 1 },
    { name: "Border +Z", plane: 2 },
    { name: "Border -Z", plane: 3 },
    { name: "Half X", plane: 4 },
    { name: "Half Z", plane: 5 },
    { name: "Label pose", plane: 4, heightOffset: 1., heightScale: 0.25, cameraFacing: true, alwaysVisible: true },
]);

export const scoringExtensionVariants = Object.freeze([
    ...Array.from({ length: 6 }, (_, plane) => ({ shape: "Plane Extrusion", plane })),
    { shape: "Volume Extrusion" },
    { shape: "Enclosing" },
    { shape: "Enclosing", backFace: true },
    { shape: "Inflated" },
    { shape: "Proxy" },
]);

function cloneMaterial(material) {
    if (Array.isArray(material)) return material.map(cloneMaterial);
    const clone = material.clone();
    if (clone.map) clone.map = clone.map.clone();
    return clone;
}

export function createExtendedReferent(actor, shape, dimensionsForExtensions, dimensions, options = {}) {
    const depth = dimensionsForExtensions.depth ?? dimensionsForExtensions.radius * 2;
    const width = dimensionsForExtensions.width ?? dimensionsForExtensions.radius * 2;
    const height = dimensionsForExtensions.height ?? dimensionsForExtensions.radius * 2;
    const material = () => new MeshPhongMaterial({ transparent: true, opacity: 0.4 });

    switch (shape) {
        case "Plane Extrusion": {
            const plane = options.plane ?? 4;
            if (!Number.isInteger(plane) || plane < 0 || plane > 5) throw new Error(`Invalid plane variant: ${plane}`);
            const alongX = plane === 0 || plane === 1 || plane === 5;
            const geometry = new PlaneGeometry(alongX ? depth : width, height);
            if (alongX) geometry.rotateY(-Math.PI / 2);
            const extension = new Mesh(geometry, material());
            if (plane === 0) extension.position.x = width / 2;
            if (plane === 1) { extension.position.x = -width / 2; extension.rotateY(Math.PI); }
            if (plane === 2) { extension.position.z = depth / 2; extension.rotateY(Math.PI); }
            if (plane === 3) extension.position.z = -depth / 2;
            if (plane >= 4) extension.material.side = DoubleSide;
            return extension;
        }
        case "Volume Extrusion": {
            const extension = new Mesh(new BoxGeometry(width, height, depth), material());
            extension.material.wireframe = true;
            return extension;
        }
        case "Enclosing": {
            const extension = new Mesh(createEnglobingShape(dimensionsForExtensions, 1), material());
            if (options.backFace) extension.material.side = BackSide;
            return extension;
        }
        case "Inflated": {
            const extension = new Mesh(createEnglobingShape(dimensions, 1), material());
            extension.material.side = BackSide;
            return extension;
        }
        case "Proxy": {
            let proxy;
            if (actor.isSkinnedMesh || actor.userData.params.inSkinnedMesh) {
                if (!actor.parent) throw new Error(`Cannot create a skinned proxy for ${actor.name} without a parent.`);
                proxy = new Mesh();
                proxy.position.set(1, 1, 1);
                const userData = new Map();
                actor.parent.traverse(child => {
                    userData.set(child, child.userData);
                    child.userData = {};
                });
                let cloneRoot;
                try {
                    cloneRoot = SkeletonUtils.clone(actor.parent);
                } finally {
                    userData.forEach((value, child) => { child.userData = value; });
                }
                const pruneExtensions = (source, clone) => {
                    for (let i = source.children.length - 1; i >= 0; i--) {
                        const child = source.children[i];
                        const copy = clone.children[i];
                        if (child.userData.isExtension || source.userData.proxyForSurfaceEffects === child) clone.remove(copy);
                        else pruneExtensions(child, copy);
                    }
                };
                pruneExtensions(actor.parent, cloneRoot);
                cloneRoot.traverse(child => {
                    if (child.isMesh) {
                        child.geometry = child.geometry.clone();
                        child.material = cloneMaterial(child.material);
                    }
                    if (child.isSkinnedMesh) {
                        const source = actor.parent.getObjectByName(child.name);
                        child.userData.sourceSkinnedMesh = source;
                        if (child.name === actor.name) proxy.material = child.material;
                    }
                    child.name += "clone";
                });
                proxy.add(cloneRoot);
            } else {
                if (!actor.geometry || !actor.material) throw new Error(`Cannot create a proxy for ${actor.name} without geometry and material.`);
                proxy = new Mesh(actor.geometry.clone(), cloneMaterial(actor.material));
                proxy.position.set(2, 0, 2.5);
                proxy.scale.copy(actor.scale);
                actor.getWorldQuaternion(proxy.quaternion);
            }
            proxy.userData.dimensions = dimensionsForExtensions;
            return proxy;
        }
        default:
            throw new Error(`Unknown extension shape: ${shape}`);
    }
}

function makeBoxAtlasUVs(geometry) {
    const uv = geometry.attributes.uv;
    const cells = [[2, 1], [0, 1], [1, 2], [1, 0], [1, 1], [3, 1]];
    for (let face = 0; face < 6; face++) {
        const [cx, cy] = cells[face];
        const u0 = cx / 4;
        const v0 = cy / 3;
        const u1 = (cx + 1) / 4;
        const v1 = (cy + 1) / 3;
        uv.setXY(face * 4, u0, v1);
        uv.setXY(face * 4 + 1, u1, v1);
        uv.setXY(face * 4 + 2, u0, v0);
        uv.setXY(face * 4 + 3, u1, v0);
    }
    uv.needsUpdate = true;
}

export function createEnglobingShape(dimensions, delta) {
    if (dimensions.radius) return new SphereGeometry(dimensions.radius + delta);
    const geometry = new BoxGeometry(dimensions.width + delta, dimensions.height + delta, dimensions.depth + delta);
    makeBoxAtlasUVs(geometry);
    return geometry;
}
