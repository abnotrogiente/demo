import { BackSide, DoubleSide, FrontSide, Mesh, PlaneGeometry, Quaternion, RED_GREEN_RGTC2_Format, Vector3 } from "three";
import { depth } from "three/tsl";
import { WebSocketClient } from "./webSocketClient.js";

export function dispose3(obj) {
    /**
     *  @author Marco Sulla (marcosullaroma@gmail.com)
     *  @date Mar 12, 2016
     */

    if (!obj) return;
    var children = obj.children;
    var child;

    if (children) {
        for (var i = 0; i < children.length; i += 1) {
            child = children[i];

            dispose3(child);
        }
    }

    var geometry = obj.geometry;
    var material = obj.material;

    if (geometry) {
        geometry.dispose();
    }

    if (material) {
        const materials = Array.isArray(material) ? material : [material];
        materials.forEach(item => {
            if (item.map) item.map.dispose();
            item.dispose();
        });
    }
}

export const ReferentsCharacteristics = Object.freeze({
    CAMERA_FACING: 0,
    SCREEN_SPACE: 1,
    FACE_CULLING: 2,
    ALWAYS_VISIBLE: 3
});

export const SportActorInterationTypes = Object.freeze({
    CONTACT: 0,
    PROJECTION: 1,
    TECHNIQUE: 2,
    RULE: 3,
    METADATA: 4
});

export const SelectorTypes = Object.freeze({
    CHECKBOX: 0,
    SELECT: 1,
    NUMBER: 2
});

export const SportName = Object.freeze({
    TABLE_TENNIS: 0,
    BOXING: 1,
    CLIMBING: 2,
    GENERIC: 4,
    TABLE_TENNIS2: 5
});


export const tableDimensions = {
    width: 2.74,
    depth: 1.525,
    height: 0.04, // minimum
    altitude: 0.76,
    netHeight: 0.1525
};

export const TrackingModes = Object.freeze({
    REAL_TIME: 0,
    OFFLINE_WEBSOCKET: 1,
    OFFLINE_FILE: 2
});

export const SideMode = Object.freeze({
    FRONT: FrontSide,
    BACK: BackSide,
    DOUBLE: DoubleSide
});

export const BounceModes = Object.freeze({
    NONE: 0,
    COLOR: 1,
    COLOR_TEMP: 2,
    RIPPLE: 3,
    EXPLOSION: 4,
    HEATMAP: 5
});

export const ProjectionModes = Object.freeze({
    INSTANTANEOUS: 0,
    TRACE: 1
})

export const EnableModes = Object.freeze({
    ENABLED: true,
    DISABLED: false
});

export const MetaDataModes = Object.freeze({
    NONE: 0,
    POSITION: 1,
    SPEED: 2,
    ACCELERATION: 3,
    NAME: 4,
    SCORE: 5
});

const tmpVec = new Vector3();
export const MetaDataValueFromModeAndActor = new Map([
    [MetaDataModes.NONE, (actor) => { return { value: undefined, unit: "" } }],
    [MetaDataModes.POSITION, (actor) => { return { value: actor.position, unit: "m" } }],
    [MetaDataModes.SPEED, (actor) => { return { value: tmpVec.copy(actor.userData.speed).multiplyScalar(3.6), unit: "km/h" } }],
    [MetaDataModes.NAME, (actor) => { return { value: actor.userData.label, unit: "" } }],
    [MetaDataModes.SCORE, (actor) => { return { value: score, unit: "" } }]
]);

export const GlyphModes = Object.freeze({
    TEXT: 0,
    ARROW: 1
});

export const sportToAssets = {
    [SportName.TABLE_TENNIS]: [
        {
            name: "Table",
            visPannels: true,
            visPannelSmallHalf: true,
            collideShape: "box",
            dimensions: { width: tableDimensions.depth, height: tableDimensions.height, depth: tableDimensions.width },
            position: new Vector3(0, 0, 0),
            physics: false,
            physicsConstants: {
                restitution: .9, // allows bounce
                friction: .6,     // higher friction (grip)}
            },
            model: "ping_pong_table.glb",
            modelOffset: new Vector3(0, -tableDimensions.altitude + tableDimensions.height + .015, 0)
        },
        // TODO add ball
        {
            name: "Ball",
            collideShape: "sphere",
            dimensions: { radius: 0.01381 * 3 },
            position: new Vector3(),
            physicsConstants: {
                restitution: .9,
                friction: .2,
                mass: .0027
            }
        },
        // {
        //     name: "vis-wall1",
        //     collideShape: "box",
        //     dimensions: { width: .01, height: 2.5, depth: tableDimensions.width },
        //     position: new Vector3(tableDimensions.depth / 2, 0, 0),
        //     physics: false,

        // }
    ],
    [SportName.BOXING]: [
        {
            name: "ring",
            collideShape: "box",
            physics: true,
            dimensions: { width: 7.8, height: 1., depth: 7.8 },
            position: new Vector3(0, -.5, 0),
            physicsConstants: {
                restitution: .3,
                friction: .7,
            },
            model: "boxing_ring.glb",
            modelOffset: new Vector3(0, -1.5, 0)
        },
    ],
    [SportName.CLIMBING]: [
        {
            name: "Climbing",
            collideShape: "box",
            dimensions: { width: 10., height: 10., depth: 10. },
            position: new Vector3(0, -.5, 0),
            rotation: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2),
            physics: false,
            model: "speed1.glb",
            modelOffset: new Vector3(0, -tableDimensions.altitude + tableDimensions.height + .015, 0)
        },
    ],
    [SportName.TABLE_TENNIS2]: [
        {
            name: "Table Tennis",
            collideShape: "box",
            dimensions: { width: 10., height: 10., depth: 10. },
            position: new Vector3(0, 0, 0),
            rotation: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2),
            physics: false,
            model: "table-tennis2.glb",
            modelOffset: new Vector3(0, -tableDimensions.altitude + tableDimensions.height + .015, 0)
        },
    ],
    [SportName.GENERIC]: [
        {
            name: "cube",
            collideShape: "box",
            dimensions: { width: 1, height: 0.75, depth: 1 },
            position: new Vector3(0, 1., 0),
            // rotation: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 4)
        },

        {
            name: "sphere",
            collideShape: "sphere",
            dimensions: { radius: 0.5 },
            position: new Vector3(2, 1., 0),
        },
    ]
}

export const defaultContactCondition = ({ prevPos, pos, prevSpeed, speed, surface, mesh }) => {
    return prevSpeed.y < 0 && speed.y > 0;
}

export let score = 0;

const target1 = new Vector3(0., 0., 0.5);
const target2 = new Vector3(0., 0., -0.5);
const customContactCondition = ({ prevPos, pos, prevSpeed, speed, surface, mesh }) => {
    const contact = prevSpeed.y < 0 && speed.y > 0;

    target1.y = pos.y;
    target2.y = pos.y;

    const d1 = tmpVec.subVectors(target1, pos).length();
    const d2 = tmpVec.subVectors(target2, pos).length();
    const d = Math.min(d1, d2)
    if (contact) score += 1 / (1 + 15 * d * d);
    // console.log("SCORE : " + score + " actor name : " + mesh.name);
    return contact;
}

const target3 = new Vector3(0, 0.4, 0);
const customContactCondition2 = ({ prevPos, pos, prevSpeed, speed, surface, mesh }) => {
    const contact = bounceContactCondition({ prevPos: prevPos, pos: pos, surface: surface });

    target3.z = pos.z;

    const d = tmpVec.subVectors(target3, pos).length();
    if (contact) score += 1 / (1 + 15 * d * d);
    console.log("SCORE : " + score + " actor name : " + mesh.name);
    return contact;
}


/**
 * 
 * @param {{prevPos: Vector3, pos: Vector3, prevSpeed: Vector3, speed: Vector3,surface: Mesh, actor: Mesh}} param0 
 */
const bounceContactCondition = ({ prevPos, pos, prevSpeed, speed, surface, mesh }) => {
    /**@param {PlaneGeometry} */
    const geometry = surface.geometry;

    const p = new Vector3();
    surface.getWorldPosition(p);

    const worldNormal = new Vector3();
    const N = geometry.attributes.normal.array.slice(0, 3)
    worldNormal.set(N[0], N[1], N[2]); // or set(0,0,1)
    worldNormal.transformDirection(surface.matrixWorld);


    return (new Vector3().subVectors(prevPos, p).dot(worldNormal) * new Vector3().subVectors(pos, p).dot(worldNormal) < 0)


}

export const webSocketClient = new WebSocketClient();

export const sportTrees = {
    [SportName.TABLE_TENNIS]: {
        video: './assets/rally.mp4',
        numHumans: 2,
        children: {
            "Player": {
                properties: [],
                attributes: [],
                // mesh: "pelvis1",
                // mesh: "player1mixamorigHips",
                mesh: "player1skinned mesh",
                label: "Fan Zhendong",
                hitbox: { width: 1, height: 2, depth: 1, delta: new Vector3(0, 1, 0) },
                useBoundingBox: true,
                keepName: true,
                keepMaterial: true,
                dimensions: { radius: 1 },
                children: [
                    {
                        name: "Racket",
                        properties: [],
                        attributes: [],
                    }
                ]
            },

            "Table": {
                children: {
                    "Plane": {
                        properties: [],
                        attributes: [],
                        mesh: "Object_3",
                        dimensions: { width: tableDimensions.depth, height: tableDimensions.height, depth: tableDimensions.width, modelOffset: new Vector3(0, -tableDimensions.altitude + tableDimensions.height + .015, 0) },
                        dimensionsForExtensions: { width: tableDimensions.depth, height: 4, depth: tableDimensions.width },
                        surfaceForEffects: true
                    },
                    "Net": {
                        properties: [],
                        attributes: [],
                        mesh: "Object_8",
                        useBoundingBox: true
                    }
                }
            },

            "Ball": {
                properties: [],
                attributes: [],
                tracked: true,
                tracking_file: "./assets/ball_traj_3D.csv",
                mesh: "Ball",
                dimensions: { radius: .3, height: 1 },
            },
            "ground": {
                properties: [],
                attributes: [],
                mesh: "ground",
                dimensions: { width: 20, height: 1.01, depth: 20 },
                dimensionsForExtensions: { width: 4, height: 25, depth: 2, lookDirection: new Vector3(0, -1, 0) },
                surfaceForEffects: true
            }
        },
        relationships: [
            {
                actors: ["Racket", "Ball"],
                types: ["technique", SportActorInterationTypes.CONTACT]
            },
            {
                actors: ["Net", "Ball"],
                types: [SportActorInterationTypes.CONTACT]
            },
            {
                actors: ["Plane", "Ball"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION],
                params: {
                    contactCondition: customContactCondition
                }
            },
            {
                actors: ["ground", "player1skinned mesh"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION]
            },
            {
                extensions: true,
                actors: ["Plane", "Ball"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION],
                params: {
                    contactCondition: bounceContactCondition
                }
            }

        ],
        assets: sportToAssets[SportName.TABLE_TENNIS]
    },

    [SportName.BOXING]: {
        video: './assets/videos/round1.mp4',
        numHumans: 2,
        children: {
            "Player": {
                properties: [],
                attributes: [],
                children: [
                    {
                        name: "Glove",
                        properties: [],
                        attributes: [],
                    }
                ]
            },

            "Ring": {
                children: {
                    "Plane": {
                        properties: [],
                        attributes: [],
                        mesh: "Boxing_Ring_Boxing_Ring_0",
                        cloneMaterial: true
                    },
                    "Net": {
                        properties: [],
                        attributes: [],
                        mesh: "Boxing_Ring_Boxing_Ring_0_1",
                        cloneMaterial: true
                    }
                }
            }
        },
        relationships: [
            {
                actors: ["Glove", "Player"],
                types: ["technique", "Bounce"]
            },
            {
                actors: ["Net", "Player"],
                types: ["Bounce"]
            },
            {
                actors: ["plane", "Player"],
                types: ["Bounce", "Projection", "step"]
            }
        ],
        assets: sportToAssets[SportName.BOXING]
    },
    [SportName.CLIMBING]: {
        numHumans: 0,
        children: {
            "Climber": {
                properties: [],
                attributes: [],
                mesh: "rABDO",
                label: "Aleksandra Miroslaw",
                // mesh: "ground",
                keepMaterial: true,
                dimensions: { radius: 1 },
            },
            "Right Hand": {
                mesh: "rRHND",
                dimensions: { radius: .1 }
            },
            "Left Hand": {
                mesh: "rLHND",
                dimensions: { radius: .1 }
            },
            "Right Foot": {
                mesh: "rRFOO",
                dimensions: { radius: .1 }
            },
            "Left Foot": {
                mesh: "rLFOO",
                dimensions: { radius: .1 }
            },
            "Wall": {
                mesh: "wall",
                dimensions: { width: 4, height: 8, depth: 0.1 },
                dimensionsForExtensions: { width: 4, height: 25, depth: 2, lookDirection: new Vector3(0, -1, 0) },
                surfaceForEffects: true,
                screenSpaceRotation: new Quaternion().setFromAxisAngle(
                    new Vector3(1, 0, 0),
                    Math.PI / 2
                )
            },
            "ground": {
                properties: [],
                attributes: [],
                mesh: "ground",
                dimensions: { width: 20, height: 1.01, depth: 20 },
                dimensionsForExtensions: { width: 4, height: 25, depth: 2, lookDirection: new Vector3(0, -1, 0) },
                surfaceForEffects: true
            }
        },
        relationships: [
            {
                actors: ["Wall", "Climber"],
                types: [SportActorInterationTypes.PROJECTION],
                params: {},
            },
            {
                actors: ["Wall", "Right Hand"],
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["Wall", "Left Hand"],
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["Wall", "Right Foot"],
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["Wall", "Left Foot"],
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["Wall", "Climber"],
                extensions: true,
                types: [SportActorInterationTypes.PROJECTION],
                params: {},
            },
            {
                actors: ["Wall", "Right Hand"],
                extensions: true,
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["Wall", "Left Hand"],
                extensions: true,
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["Wall", "Right Foot"],
                extensions: true,
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["Wall", "Left Foot"],
                extensions: true,
                types: [SportActorInterationTypes.CONTACT],
                params: {},
            },
            {
                actors: ["ground", "Climber"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION]
            },
        ],
        assets: sportToAssets[SportName.CLIMBING]
    },
    [SportName.TABLE_TENNIS2]: {
        // video: './assets/rally.mp4',
        numHumans: 0,
        children: {
            "Player1": {
                properties: [],
                attributes: [],
                // mesh: "pelvis1",
                // mesh: "player1mixamorigHips",
                mesh: "Pelvis",
                label: "Fan Zhendong",
                hitbox: { width: 1, height: 2, depth: 1, delta: new Vector3(0, 1, 0) },
                useBoundingBox: true,
                inSkinnedMesh: true,
                // keepName: true,
                keepMaterial: true,
                dimensions: { radius: 1 },
                children: [
                    {
                        name: "Racket",
                        properties: [],
                        attributes: [],
                    }
                ]
            },
            "Player2": {
                properties: [],
                attributes: [],
                // mesh: "pelvis1",
                // mesh: "player1mixamorigHips",
                mesh: "Pelvis_1",
                label: "Felix Lebrun",
                hitbox: { width: 1, height: 2, depth: 1, delta: new Vector3(0, 1, 0) },
                useBoundingBox: true,
                // keepName: true,
                keepMaterial: true,
                dimensions: { radius: 1 },
                children: [
                    {
                        name: "Racket",
                        properties: [],
                        attributes: [],
                    }
                ]
            },

            "Table": {
                children: {
                    "Plane": {
                        properties: [],
                        attributes: [],
                        mesh: "Table",
                        dimensions: { width: tableDimensions.depth, height: tableDimensions.height, depth: tableDimensions.width, modelOffset: new Vector3(0, -tableDimensions.altitude + tableDimensions.height + .015, 0) },
                        dimensionsForExtensions: { width: tableDimensions.depth, height: 4, depth: tableDimensions.width },
                        screenSpaceRotation: new Quaternion().setFromAxisAngle(
                            new Vector3(1, 0, 0),
                            Math.PI / 2
                        )
                        // surfaceForEffects: true
                    }
                }
            },

            "Ball": {
                properties: [],
                attributes: [],
                mesh: "Ball",
                dimensions: { radius: .3, height: 1 },
            },
            "ground": {
                properties: [],
                attributes: [],
                mesh: "ground",
                dimensions: { width: 20, height: 1.01, depth: 20 },
                dimensionsForExtensions: { width: 4, height: 25, depth: 2, lookDirection: new Vector3(0, -1, 0) },
                surfaceForEffects: true
            }
        },
        relationships: [
            {
                actors: ["Racket", "Ball"],
                types: ["technique", SportActorInterationTypes.CONTACT]
            },
            {
                actors: ["Net", "Ball"],
                types: [SportActorInterationTypes.CONTACT]
            },
            {
                actors: ["Plane", "Ball"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION],
                params: {
                    contactCondition: customContactCondition
                }
            },
            {
                actors: ["ground", "Player2"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION]
            },
            {
                actors: ["ground", "Player1"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION]
            },
            {
                extensions: true,
                actors: ["Plane", "Ball"],
                types: [SportActorInterationTypes.CONTACT, SportActorInterationTypes.PROJECTION],
                params: {
                    contactCondition: bounceContactCondition
                }
            }

        ],
        assets: sportToAssets[SportName.TABLE_TENNIS2]
    },
    [SportName.GENERIC]: {
        children: {
            "Cube": {
                properties: [],
                attributes: [],
                dimensions: { width: 1, height: 0.75, depth: 1 },
                dimensionsForExtensions: { width: 1, height: 2, depth: 1 },
                mesh: "cube"
            },

            "Sphere": {
                properties: [],
                attributes: [],
                dimensions: { radius: 0.5 },
                dimensionsForExtensions: { width: 1, height: 2, depth: 1 },
                mesh: "sphere"
                // surfaceForEffects: true
            },
            "ground": {
                mesh: ""
            },
            "Player": {
                properties: [],
                attributes: [],
                mesh: "pelvis1",
                keepName: true,
                keepMaterial: true,
                dimensions: { radius: 1 }
            },
        },
        relationships: [
            {
                actors: ["ground", "pelvis1"],
                types: [SportActorInterationTypes.PROJECTION],
                params: {},
            },
        ],
        assets: sportToAssets[SportName.GENERIC]
    }
}



export const sportSpecificAssets = {
    physics: [],
    nonPhysics: []
};




