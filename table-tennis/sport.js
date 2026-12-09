import { BackSide, Box3, BoxGeometry, DoubleSide, FrontSide, Matrix4, Mesh, MeshBasicMaterial, MeshPhongMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Scene, SkinnedMesh, SphereGeometry, Vector3 } from "three";
import { TableEffects } from "./tableEffects";
import { parseCsv } from "./utils";
import { Video } from "./video";
import { BounceModes, SelectorTypes, defaultContactCondition, dispose3, EnableModes, GlyphModes, MetaDataModes, ReferentsCharacteristics, SideMode, SportActorInterationTypes, SportName, sportSpecificAssets, sportTrees, webSocketClient, TrackingModes } from "./constants";
import { Physics } from "./physics";
import { config, configureSelector } from "./config";
import { SurfaceEffects } from "./surfaceEffects";
import { ObjectSelector } from "./editor";
import { createEnglobingShape, createExtendedReferent, planePosePresets, scoringExtensionVariants } from "./extendedReferents";
import { loadAsset } from "./asset-loader";
import { VolumeEffects } from "./volumeEffects";
import { VisualizationRegistry } from "./visualizationRegistry";
import { ScreenSpace } from "./screenSpace";


const Z = new Vector3(0, 0, 1);

class SportActor {
    constructor() {

    }
}

const dataFromCharacteristic = new Map([
    [ReferentsCharacteristics.ALWAYS_VISIBLE, {
        name: "Always Visible",
        params: {
            alwaysVisible: {
                enum: EnableModes,
                default: EnableModes.DISABLED
            }
        },
        defaultParam: "alwaysVisible"
    }],
    [ReferentsCharacteristics.CAMERA_FACING, {
        name: "Camera Facing",
        params: {
            cameraFacing: {
                enum: EnableModes,
                default: EnableModes.DISABLED
            }
        },
        defaultParam: "cameraFacing"
    }],
    [ReferentsCharacteristics.SCREEN_SPACE, {
        name: "Screen Space",
        params: {
            screenSpace: {
                enum: EnableModes,
                default: EnableModes.DISABLED
            }
        },
        defaultParam: "screenSpace"
    }],
    [ReferentsCharacteristics.FACE_CULLING, {
        name: "Face Culling",
        params: {
            faceCulling: {
                enum: SideMode,
                default: SideMode.FRONT
            }
        },
        defaultParam: "faceCulling"
    }],
])


const dataFromRelationship = new Map([
    [SportActorInterationTypes.CONTACT, {
        name: "Contact",
        params: {
            bounce: {
                enum: BounceModes,
                default: BounceModes.NONE
            }
        }
    }],
    [SportActorInterationTypes.PROJECTION, {
        name: "Projection",
        params: {
            instantaneous: {
                enum: EnableModes,
                default: EnableModes.DISABLED
            },
            trace: {
                enum: EnableModes,
                default: EnableModes.DISABLED
            }
        }
    }],
    [SportActorInterationTypes.TECHNIQUE, {
        name: "Technique",
        params: {
            technique: {
                enum: EnableModes,
                default: EnableModes.DISABLED
            }
        }

    }],
    [SportActorInterationTypes.METADATA, {
        name: "Meta-data",
        params: {
            metaData: {
                enum: MetaDataModes,
                default: MetaDataModes.NONE
            },
            glyph: {
                enum: GlyphModes,
                default: GlyphModes.TEXT
            }
        }
    }],
]);




export class SportActorCharacteristic {

    /**
     * 
     * @param {*} type 
     * @param {Mesh} actor 
     */
    constructor(type) {
        const characteristicData = dataFromCharacteristic.get(type);
        this.name = characteristicData.name;
        this.defaultParam = characteristicData.defaultParam;
        this.params = {};
        Object.entries(characteristicData.params).forEach(([paramName, param]) => {
            this.params[paramName] = {
                value: param.default,
                default: param.default,
                enum: param.enum
            }
        });

        this.type = type;
    }
}



export class SportActorRelationship {
    /**
     * 
     * @param {*} type 
     * @param {*} actor1 
     * @param {*} actor2 
     * @param {SurfaceEffects | VolumeEffects} effects 
     */
    constructor(type, actor1, actor2, effects, contactCondition) {
        this.actor1 = actor1;
        this.actor2 = actor2;

        this.contactCondition = contactCondition;

        const relationshipData = dataFromRelationship.get(type);
        this.name = relationshipData.name;
        this.params = {};
        Object.entries(relationshipData.params).forEach(([paramName, param]) => {
            this.params[paramName] = {
                value: param.default,
                default: param.default,
                enum: param.enum
            }
        });
        // this.enum = relationshipData.get(type).enum;
        // this.value = relationshipData.get(type).default;
        // this.name = relationshipData.get(type).name;
        this.type = type;

        if (effects) effects.addRelationship(this);
    }
}

class Sport {

    constructor() {
        this.directReferentSelection = true;
        this.scoringExtensionsEnabled = false;
        this.extensionPreviews = new Map();
        this.extensionSupportsVisible = true;
        this.hiddenSupportMaterials = new WeakMap();
        this.hiddenSupportTransparency = new WeakMap();
        this.screenSpace = new ScreenSpace();
    }

    /**
     * 
     * @param {Video} videoObj 
     */
    init(videoObj) {
        this.videoObject = videoObj;
        this.video_src = videoObj.webcamVideo;
        this.videoDuration = videoObj.duration;
    }


    async set(sportDescription) {

        this.cleanMess();

        if (sportDescription.numHumans) config.players.setNumPoseDetected(sportDescription.numHumans);

        if (sportDescription.video) await config.videoObject.init({ useMock: sportDescription.video != "webcam", source: sportDescription.video });
        else await config.videoObject.init({ noVideo: true });

        config.players.setVideo(config.videoObject);
        await config.cvHelper.init(config.videoObject);

        /**@type {Map<Mesh, Map<int, SportActorRelationship>} */
        this.visPreferences = new Map();

        /**@type {Mesh[]} */
        this.actors = [];

        /**@type {Mesh[]} */
        this.actorsNoBoundingBox = [];

        console.log("actors list empited");

        this.video_src = config.videoObject.webcamVideo;
        this.videoDuration = config.videoObject.duration;

        /**@type {TableEffects[]} */
        this.projections = [];
        /**@type {Map<string, Mesh>} */
        this.actorByName = new Map();

        this.sportDescription = sportDescription;

        this.trackingDataFromActor = new Map();

        /**@type {Map<Mesh, Mesh[]>} */
        this.extensionsFromActor = new Map();
        this.extensionCounters = new Map();
        this.scoringExtensions = new Set();

        /**@type {Map<Mesh, Map<Mesh, Map<int,SportActorRelationship>>>} */
        this.relationshipsFromActor = new Map();

        /**@type {Map<Mesh, Map<int,SportActorCharacteristic>>} */
        this.characteristicsFromActor = new Map();

        /**@type {Map<Mesh, SurfaceEffects>} */
        this.surfaceEffectsFromActor = new Map();

        /**@type {Map<Mesh, VolumeEffects>} */
        this.volumeEffectsFromActor = new Map();

        /**@type {Mesh[]} */
        this.cameraFacingExtendedReferents = [];

        await this.setAssets(this.sportDescription.assets);


        const parseChildren = async (children) => {
            for (const [name, child] of Object.entries(children)) {
                if (child.mesh) {
                    const actor = config.scene.getObjectByName(child.mesh);
                    this.#addActor(actor, child.keepName ? child.mesh : name, child, child.surfaceForEffects);
                }
                if (child.tracked) {
                    const trackingData = await parseCsv(child.tracking_file);
                    this.trackingDataFromActor.set(name, trackingData);
                }
                if (child.children) await parseChildren(child.children);
            }
        }

        await parseChildren(sportDescription.children);

        this.sportDescription.relationships.forEach(relationship => {
            const actor1Name = relationship.actors[0];
            const actor2Name = relationship.actors[1];

            const actor1 = this.actorByName.get(actor1Name);
            const actor2 = this.actorByName.get(actor2Name);

            if (!relationship.extensions) {
                this.#addRelationship(relationship.types, relationship.params, actor1, actor1Name, actor2, actor2Name);
            }

        });

        this.visualizations = new VisualizationRegistry(this.relationshipsFromActor);
        this.selector?.dispose();
        this.selector = new ObjectSelector();
        this.selector.updateObjectShaders();
        if (this.scoringExtensionsEnabled) this.#createScoringExtensions();

    }


    #addRelationship(relationshipTypes, relationshipParams, actor1, actor1Name, actor2, actor2Name) {
        // console.log("adding interacions : " + JSON.stringify(relationshipTypes));
        // console.log("for actors : " + actor1Name + " and " + actor2Name + "\n\n");
        const contactCondition = (relationshipParams && relationshipParams.contactCondition) ? relationshipParams.contactCondition : defaultContactCondition;
        relationshipTypes.forEach(relationshipType => {
            if (actor1 && actor2) {
                /**@type {SportActorRelationship} */
                let relationship = null;
                if (actor1.name.startsWith("Volume Extrusion")) {
                    if (!this.volumeEffectsFromActor.has(actor1)) this.volumeEffectsFromActor.set(actor1, new VolumeEffects(actor1));
                    relationship = new SportActorRelationship(relationshipType, actor1, actor2, this.volumeEffectsFromActor.get(actor1));
                    this.volumeEffectsFromActor.get(actor1).setOtherActor(actor2);
                }
                // console.log("")
                else {
                    if (!this.surfaceEffectsFromActor.has(actor1)) this.surfaceEffectsFromActor.set(actor1, new SurfaceEffects(actor1));
                    relationship = new SportActorRelationship(relationshipType, actor1, actor2, this.surfaceEffectsFromActor.get(actor1), contactCondition);
                    this.#updateEffectHelper(actor1);
                }
                if (!this.relationshipsFromActor.get(actor1).has(actor2)) this.relationshipsFromActor.get(actor1).set(actor2, new Map());
                if (!this.relationshipsFromActor.get(actor2).has(actor1)) this.relationshipsFromActor.get(actor2).set(actor1, new Map());
                this.relationshipsFromActor.get(actor1).get(actor2).set(relationshipType, relationship);
                this.relationshipsFromActor.get(actor2).get(actor1).set(relationshipType, relationship);

                if (!this.isExtension(actor1) && !this.visPreferences.get(actor1).has(relationshipType)) {
                    this.visPreferences.get(actor1).set(relationshipType, new SportActorRelationship(relationshipType, actor1, null, null));
                }
                if (!this.isExtension(actor2) && !this.visPreferences.get(actor2).has(relationshipType)) {
                    this.visPreferences.get(actor2).set(relationshipType, new SportActorRelationship(relationshipType, null, actor2, null));
                }
            }
            // if (relationshipType === SportActorInterationTypes.PROJECTION) {
            //     const effects = new TableEffects(actor1, actor2, config.renderer);
            //     this.projections.push(effects);
            // }
        });
    }

    /**
     * 
     * @param {Mesh} actor 
     */
    #initCharacteristics(actor) {
        Object.entries(ReferentsCharacteristics).forEach(([charName, charValue]) => {
            this.#addCharacteristic(charValue, actor);
        });
        const side = actor.material ?
            actor.material.side :
            FrontSide;
        this.setCharacteristic(actor, ReferentsCharacteristics.FACE_CULLING, side);
    }

    #addCharacteristic(type, actor) {
        if (!this.characteristicsFromActor.has(actor)) this.characteristicsFromActor.set(actor, new Map());
        this.characteristicsFromActor.get(actor).set(type, new SportActorCharacteristic(type));
    }


    cleanMess() {
        this.selector?.dispose();
        this.selector = null;
        for (const preview of [...this.extensionPreviews.keys()]) this.removeExtensionPreview(preview);
        if (this.extensionsFromActor) {
            for (const extensions of [...this.extensionsFromActor.values()]) {
                for (const extension of [...extensions]) this.removeExtension(extension);
            }
        }
        this.surfaceEffectsFromActor?.forEach(effects => effects.dispose());
        this.surfaceEffectsFromActor?.clear();
        if (this.actors) {
            for (const actor of this.actors) {
                if (this.hasCharacteristic(actor, ReferentsCharacteristics.SCREEN_SPACE)) {
                    this.setCharacteristic(actor, ReferentsCharacteristics.SCREEN_SPACE, false);
                }
                actor.userData = {};
            }
        }
        sportSpecificAssets.nonPhysics.forEach(asset => {
            if (this.hasCharacteristic(asset, ReferentsCharacteristics.SCREEN_SPACE)) {
                this.setCharacteristic(asset, ReferentsCharacteristics.SCREEN_SPACE, false);
            }
            if (asset.parent) asset.parent.remove(asset);
            console.log("removing : " + asset.name);
            dispose3(asset);
        });
        sportSpecificAssets.nonPhysics.splice(0, sportSpecificAssets.nonPhysics.length);
        sportSpecificAssets.physics.forEach(asset => config.physics.deleteBody(asset));
        sportSpecificAssets.physics.splice(0, sportSpecificAssets.physics.length);
    }

    /**
     * 
     * @param {*} assets 
     */
    async setAssets(assets) {
        if (!assets) return;
        for (const asset of assets) {
            let body;
            let mesh;
            switch (asset.collideShape) {
                case "box":
                    if (asset.physics) {
                        body = await config.physics.createBox({
                            position: asset.position,
                            rotation: asset.rotation,
                            // rotation: new Quaternion(0., 0., .02, 1.),
                            dimensions: new Vector3(asset.dimensions.width, asset.dimensions.height, asset.dimensions.depth),
                            restitution: asset.physicsConstants.restitution, // allows bounce
                            friction: asset.physicsConstants.friction,     // higher friction (grip)
                            model: asset.model,
                            modelOffset: asset.modelOffset
                        });
                        mesh = config.physics.bodyToMesh.get(body);
                    }
                    else if (asset.model) {
                        mesh = await loadAsset({
                            position: asset.position,
                            rotation: asset.rotation,
                            dimesions: asset.dimensions,
                            model: asset.model,
                            modelOffset: asset.modelOffset
                        })
                        config.scene.add(mesh);

                        // mesh.traverse(child => {
                        //     console.log("added : " + child.name);
                        // })

                        // mesh.traverse(child => {
                        //     if (child.isMesh) {
                        //         child.material.transparent = true;
                        //         child.material.opacity = 0.;
                        //     }
                        // })
                    }
                    else {
                        const material = new MeshPhongMaterial();
                        const geometry = new BoxGeometry(asset.dimensions.width, asset.dimensions.height, asset.dimensions.depth);
                        mesh = new Mesh(geometry, material);
                        mesh.position.copy(asset.position);
                        if (asset.rotation) mesh.applyQuaternion(asset.rotation);
                        mesh.name = asset.name;
                        config.scene.add(mesh);
                    }

                    break;
                case "sphere":
                    if (asset.physics) {
                        body = await config.physics.createSphere({
                            position: asset.position,
                            radius: asset.radius,
                            restitution: asset.physicsConstants.restitution,
                            friction: asset.physicsConstants.friction,
                            model: asset.model,
                            modelOffset: asset.modelOffset

                        });
                        mesh = config.physics.bodyToMesh.get(body);

                    }
                    else {
                        const material = new MeshStandardMaterial();
                        const geometry = new SphereGeometry(asset.dimensions.radius);
                        mesh = new Mesh(geometry, material);
                        mesh.position.copy(asset.position);
                        mesh.name = asset.name;
                        config.scene.add(mesh);
                    }
                    break;
                default:
                    console.warn("tried to add sport specific asset with invalid shape");
                    break;


            }

            if (asset.physics) sportSpecificAssets.physics.push(body);
            else sportSpecificAssets.nonPhysics.push(mesh);
        }
    }

    /**
     * 
     * @param {Mesh} actor 
     * @param {*} name 
     * @param {*} dimensions 
     */
    #addActor(actor, name, params = undefined, surfaceForEffects = false) {
        actor.userData.params = params;
        if (params?.cloneMaterial) actor.material = actor.material.clone();
        if (params?.useBoundingBox) actor.userData.useBoundingBox = true;
        if (params?.hitbox) actor.userData.hitbox = params.hitbox;
        actor.userData.tracked = params?.tracked;
        this.#initCharacteristics(actor);
        actor.userData.label = params?.label;
        const dimensions = params?.dimensions;
        this.actorByName.set(name, actor);
        if (dimensions) actor.userData.dimensions = dimensions;
        this.actors.push(actor);
        if (!actor.userData.useBoundingBox) this.actorsNoBoundingBox.push(actor);
        actor.name = name;
        if (actor.name === "Ball") config.cvHelper.ball = actor;
        if (!(params && params.keepMaterial) && actor.material) actor.material = actor.material.clone();
        this.display(actor, true);
        this.relationshipsFromActor.set(actor, new Map());
        if (!this.isExtension(actor)) {
            this.visPreferences.set(actor, new Map());

        }
        if (dimensions && surfaceForEffects && !this.isExtension(actor)) this.#addSurfaceForEffects(actor, dimensions);

    }

    #extensionDimensions(actor) {
        if (!this.actors.includes(actor) || this.isExtension(actor)) throw new Error("An extension must be based on a non-extension actor.");
        let dimensions = actor.userData.extensionDimensions || actor.userData.params?.dimensions;
        if (!dimensions) {
            const bounds = new Box3().setFromObject(actor);
            if (bounds.isEmpty()) throw new Error(`Cannot determine extension dimensions for ${actor.name}.`);
            const size = bounds.getSize(new Vector3());
            dimensions = { width: Math.max(size.x, 0.01), height: Math.max(size.y, 0.01), depth: Math.max(size.z, 0.01) };
            actor.userData.extensionDimensions = dimensions;
        }
        const dimensionsForExtensions = actor.userData.params?.dimensionsForExtensions ?? dimensions;
        return { dimensions, dimensionsForExtensions };
    }

    createExtensionPreview(actor, shape) {
        const { dimensions, dimensionsForExtensions } = this.#extensionDimensions(actor);
        const preview = createExtendedReferent(actor, shape, dimensionsForExtensions, dimensions);
        const sides = new Map();
        preview.traverse(child => {
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            for (const material of materials.filter(Boolean)) {
                if (sides.has(material)) continue;
                sides.set(material, material.side);
                material.side = DoubleSide;
                material.needsUpdate = true;
            }
        });
        preview.position.add(actor.getWorldPosition(new Vector3()));
        if (shape === "Proxy") config.scene.attach(preview);
        else actor.attach(preview);
        this.display(preview, true);
        this.extensionPreviews.set(preview, { actor, shape, sides });
        return preview;
    }

    removeExtensionPreview(preview) {
        if (!this.extensionPreviews.has(preview)) throw new Error("Cannot remove an unknown extension preview.");
        this.extensionPreviews.delete(preview);
        preview.removeFromParent();
        preview.traverse(child => { if (child.isSkinnedMesh) child.skeleton.dispose(); });
        dispose3(preview);
    }

    createExtension(actor, shape, options = {}) {
        console.log("actor : " + actor.name);
        console.log("params : " + JSON.stringify(actor.userData.params));
        const { dimensions, dimensionsForExtensions } = this.#extensionDimensions(actor);
        const preview = options.preview;
        if (preview) {
            const info = this.extensionPreviews.get(preview);
            if (!info || info.actor !== actor || info.shape !== shape) throw new Error("The preview does not match the requested extension.");
            info.sides.forEach((side, material) => {
                material.side = side;
                material.needsUpdate = true;
            });
            this.extensionPreviews.delete(preview);
        }
        const extension = preview || createExtendedReferent(actor, shape, dimensionsForExtensions, dimensions, options);
        const counts = this.extensionCounters.get(actor) || new Map();
        const number = (counts.get(shape) || 0) + 1;
        counts.set(shape, number);
        this.extensionCounters.set(actor, counts);
        extension.name = `${shape} - ${actor.name} - ${number}`;
        extension.userData.isExtension = true;
        extension.userData.extensionOwner = actor;
        extension.userData.extensionShape = shape;
        if (shape === "Plane Extrusion") extension.userData.planePreset = options.plane ?? 4;
        extension.userData.dimensions = dimensionsForExtensions;
        if (!preview) extension.position.add(actor.getWorldPosition(new Vector3()));
        this.#addActor(extension, extension.name, preview ? { keepMaterial: true } : {});
        const extensions = this.extensionsFromActor.get(actor) || [];
        extensions.push(extension);
        this.extensionsFromActor.set(actor, extensions);
        sportSpecificAssets.nonPhysics.push(extension);
        if (options.scoring) this.scoringExtensions.add(extension);

        try {
            if (shape === "Proxy") {
                extension.userData.params.screenSpaceRotation = actor.userData.params.screenSpaceRotation;
                extension.userData.actorFromProxyExtension = actor;
                if (dimensionsForExtensions.lookDirection) extension.userData.lookDirection = dimensionsForExtensions.lookDirection;
                if (actor.userData.params?.surfaceForEffects) this.#addSurfaceForEffects(extension, dimensions);
                actor.userData.proxy = extension;
                if (!preview) config.scene.attach(extension);
            } else if (!preview) {
                actor.attach(extension);
            }
            this.display(extension, !options.scoring);
            if (shape === "Plane Extrusion" && (options.plane ?? 4) >= 4) {
                this.#addRelationship([SportActorInterationTypes.METADATA], null, extension, extension.name, actor, actor.name);
            }
            for (const relationship of this.sportDescription.relationships) {
                if (!relationship.extensions || this.actorByName.get(relationship.actors[0]) !== actor) continue;
                const other = this.actorByName.get(relationship.actors[1]);
                let params = relationship.params;
                if (shape === "Proxy" && this.surfaceEffectsFromActor.has(actor)) {
                    const sourceContact = this.relationshipsFromActor.get(actor)?.get(other)?.get(SportActorInterationTypes.CONTACT);
                    if (sourceContact) params = { ...params, contactCondition: sourceContact.contactCondition };
                }
                this.#addRelationship(relationship.types, params, extension, extension.name, other, relationship.actors[1]);
            }
            this.selector?.updateObjectShaders([extension], false);
            this.#updateExtensionSupport(extension);
        } catch (error) {
            this.removeExtension(extension);
            throw error;
        }
        return extension;
    }

    setExtensionSupportsVisible(visible) {
        if (typeof visible !== "boolean") throw new Error("Support visibility must be a boolean.");
        this.extensionSupportsVisible = visible;
        if (this.actors) {
            for (const actor of this.actors) {
                if (!this.isExtension(actor)) this.#updateEffectHelper(actor);
            }
        }
        if (!this.extensionsFromActor) return;
        for (const extensions of this.extensionsFromActor.values()) {
            for (const extension of extensions) this.#updateExtensionSupport(extension);
        }
    }

    setExtensionSupportHighlight(actor) {
        if (actor && this.isExtension(actor) && !this.extensionSupportsVisible) {
            this.#updateExtensionSupport(actor);
        }
    }

    #updateExtensionSupport(extension) {
        this.#updateEffectHelper(extension);
        if (this.isProxyExtension(extension)) return;
        const effects = this.surfaceEffectsFromActor.get(extension);
        if (effects) this.#updateSurfaceEffectSupport(effects);
        const uniforms = extension.material?.uniforms;
        const highlighted = ["isPreSelected", "isSelected", "isHighLighted"]
            .some(name => uniforms?.[name]?.value);
        extension.traverse(child => {
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            for (const material of materials.filter(Boolean)) {
                if (effects && material === effects.surface.material) continue;
                if (this.extensionSupportsVisible) {
                    if (this.hiddenSupportMaterials.has(material)) {
                        material.visible = this.hiddenSupportMaterials.get(material);
                        this.hiddenSupportMaterials.delete(material);
                    }
                } else {
                    if (!this.hiddenSupportMaterials.has(material)) {
                        this.hiddenSupportMaterials.set(material, material.visible);
                    }
                    material.visible = this.hiddenSupportMaterials.get(material) && highlighted;
                }
            }
        });
    }

    #updateEffectHelper(actor) {
        const surface = actor.userData.proxyForSurfaceEffects;
        if (!surface) return;
        const material = surface.material;
        const effects = this.surfaceEffectsFromActor.get(actor);
        if (effects?.surface === surface) {
            if (this.hiddenSupportMaterials.has(material)) {
                material.visible = this.hiddenSupportMaterials.get(material);
                this.hiddenSupportMaterials.delete(material);
            }
            this.#updateSurfaceEffectSupport(effects);
        } else if (this.extensionSupportsVisible) {
            if (this.hiddenSupportMaterials.has(material)) {
                material.visible = this.hiddenSupportMaterials.get(material);
                this.hiddenSupportMaterials.delete(material);
            }
        } else {
            if (!this.hiddenSupportMaterials.has(material)) {
                this.hiddenSupportMaterials.set(material, material.visible);
            }
            material.visible = false;
        }
    }

    #updateSurfaceEffectSupport(effects) {
        const material = effects.surface.material;
        if (this.extensionSupportsVisible) {
            if (this.hiddenSupportTransparency.has(material)) {
                const transparent = this.hiddenSupportTransparency.get(material);
                this.hiddenSupportTransparency.delete(material);
                this.#setMaterialTransparency(material, transparent);
            }
        } else {
            if (!this.hiddenSupportTransparency.has(material)) {
                this.hiddenSupportTransparency.set(material, material.transparent);
            }
            if (!material.transparent) {
                material.transparent = true;
                material.needsUpdate = true;
            }
        }
        effects.setSupportVisible(this.extensionSupportsVisible);
    }

    #materialTransparency(material) {
        return this.hiddenSupportTransparency.has(material) ?
            this.hiddenSupportTransparency.get(material) : material.transparent;
    }

    #setMaterialTransparency(material, transparent) {
        if (this.hiddenSupportTransparency.has(material)) {
            this.hiddenSupportTransparency.set(material, transparent);
            transparent = true;
        }
        if (material.transparent !== transparent) {
            material.transparent = transparent;
            material.needsUpdate = true;
        }
    }

    getExtensionPosePresets(extension) {
        if (!this.isExtension(extension)) throw new Error("Pose presets require an extension.");
        if (extension.userData.extensionShape === "Plane Extrusion") return planePosePresets.map(preset => preset.name);
        return ["Center on actor"];
    }

    #replaceExtensionGeometry(extension, geometry) {
        const effects = this.surfaceEffectsFromActor.get(extension);
        if (effects?.surface === extension) {
            effects.setGeometry(geometry);
        }
        extension.geometry.dispose();
        extension.geometry = geometry;
    }

    applyExtensionPosePreset(extension, name) {
        if (!this.actors.includes(extension) || !this.isExtension(extension)) throw new Error("Pose presets require a registered extension.");
        const owner = extension.userData.extensionOwner;
        if (name === "Center on actor" && extension.userData.extensionShape !== "Plane Extrusion") {
            if (!this.hasCharacteristic(extension, ReferentsCharacteristics.SCREEN_SPACE)) {
                const position = owner.getWorldPosition(new Vector3());
                if (extension.parent) extension.parent.worldToLocal(position);
                extension.position.copy(position);
                extension.updateMatrix();
            }
            this.setCharacteristic(extension, ReferentsCharacteristics.CAMERA_FACING, EnableModes.DISABLED);
            return;
        }
        const preset = planePosePresets.find(item => item.name === name);
        if (!preset || extension.userData.extensionShape !== "Plane Extrusion") throw new Error(`Unknown pose preset: ${name}`);
        const { dimensions, dimensionsForExtensions } = this.#extensionDimensions(owner);
        const pose = createExtendedReferent(owner, "Plane Extrusion", dimensionsForExtensions, dimensions, preset);
        if (preset.heightOffset) pose.position.y += pose.geometry.parameters.height * preset.heightOffset;
        if (preset.heightScale !== undefined) pose.scale.y = preset.heightScale;
        const screenSpace = this.hasCharacteristic(extension, ReferentsCharacteristics.SCREEN_SPACE);
        if (screenSpace) {
            extension.quaternion.copy(pose.quaternion);
            extension.scale.copy(pose.scale);
        } else {
            pose.position.add(owner.getWorldPosition(new Vector3()));
            pose.updateMatrix();
            const local = pose.matrix.clone();
            if (extension.parent) {
                extension.parent.updateWorldMatrix(true, false);
                local.premultiply(new Matrix4().copy(extension.parent.matrixWorld).invert());
            }
            local.decompose(extension.position, extension.quaternion, extension.scale);
        }
        extension.matrixAutoUpdate = true;
        extension.updateMatrix();
        this.#replaceExtensionGeometry(extension, pose.geometry);
        if (screenSpace) this.screenSpace.updateActorSize(extension);
        this.setCharacteristic(extension, ReferentsCharacteristics.FACE_CULLING, pose.material.side);
        this.setCharacteristic(extension, ReferentsCharacteristics.CAMERA_FACING, preset.cameraFacing ?? EnableModes.DISABLED);
        this.setCharacteristic(extension, ReferentsCharacteristics.ALWAYS_VISIBLE, preset.alwaysVisible ?? EnableModes.DISABLED);
        pose.material.dispose();
        extension.userData.planePreset = preset.plane;
    }

    captureExtensionState(extension) {
        const characteristics = [];
        for (const [type, characteristic] of this.characteristicsFromActor.get(extension)) {
            for (const [name, param] of Object.entries(characteristic.params)) {
                characteristics.push({ type, name, value: param.value });
            }
        }
        const objects = [];
        extension.traverse(child => {
            const materials = (Array.isArray(child.material) ? child.material : [child.material]).filter(Boolean);
            const properties = new Map();
            for (const key of ["originalRenderOrder", "originalTransparence", "positionBeforeScreenSpace", "rotationBeforeScreenSpace", "scaleBeforeScreenSpace", "matrixBeforeScreenSpace", "matrixAutoUpdateBeforeScreenSpace", "parentBeforeScreenSpace", "display", "planePreset"]) {
                let value = child.userData[key];
                if (["positionBeforeScreenSpace", "rotationBeforeScreenSpace", "scaleBeforeScreenSpace", "matrixBeforeScreenSpace"].includes(key) && value) value = value.clone();
                properties.set(key, { present: Object.hasOwn(child.userData, key), value });
            }
            objects.push({
                child, properties, layerMask: child.layers.mask, renderOrder: child.renderOrder,
                materials: materials.map(material => ({
                    material, side: material.side, depthTest: material.depthTest, transparent: this.#materialTransparency(material),
                })),
            });
        });
        return {
            characteristics, objects, parent: extension.parent,
            position: extension.position.clone(), quaternion: extension.quaternion.clone(),
            scale: extension.scale.clone(), matrix: extension.matrix.clone(), matrixAutoUpdate: extension.matrixAutoUpdate,
            screenSpaceLength: this.screenSpace.actors.get(extension),
            geometry: extension.userData.extensionShape === "Plane Extrusion" ? extension.geometry.clone() : null,
        };
    }

    restoreExtensionState(extension, state) {
        for (const { type, name, value } of state.characteristics) {
            if (this.characteristicsFromActor.get(extension).get(type).params[name].value !== value) {
                this.setCharacteristic(extension, type, value, name);
            }
        }
        if (state.parent && extension.parent !== state.parent) state.parent.add(extension);
        extension.position.copy(state.position);
        extension.quaternion.copy(state.quaternion);
        extension.scale.copy(state.scale);
        extension.matrix.copy(state.matrix);
        extension.matrixAutoUpdate = state.matrixAutoUpdate;
        extension.matrixWorldNeedsUpdate = true;
        if (state.geometry) {
            this.#replaceExtensionGeometry(extension, state.geometry);
            state.geometry = null;
        }
        if (state.screenSpaceLength !== undefined) {
            this.screenSpace.actors.set(extension, state.screenSpaceLength);
            this.screenSpace.updateCamera();
        }
        for (const { child, properties, layerMask, renderOrder, materials } of state.objects) {
            child.layers.mask = layerMask;
            child.renderOrder = renderOrder;
            for (const [key, entry] of properties) {
                if (entry.present) child.userData[key] = entry.value;
                else delete child.userData[key];
            }
            for (const item of materials) {
                item.material.side = item.side;
                item.material.depthTest = item.depthTest;
                this.#setMaterialTransparency(item.material, item.transparent);
                item.material.needsUpdate = true;
            }
        }
    }

    discardExtensionState(state) {
        state?.geometry?.dispose();
        if (state) state.geometry = null;
    }

    removeExtension(extension) {
        if (!this.isExtension(extension) || !this.actors.includes(extension)) throw new Error("Cannot remove an unregistered extension.");
        this.selector?.forgetActor(extension);
        if (this.hasCharacteristic(extension, ReferentsCharacteristics.SCREEN_SPACE)) {
            this.setCharacteristic(extension, ReferentsCharacteristics.SCREEN_SPACE, false);
        }
        const owner = extension.userData.extensionOwner;
        const extensions = this.extensionsFromActor.get(owner);
        extensions.splice(extensions.indexOf(extension), 1);
        if (!extensions.length) this.extensionsFromActor.delete(owner);
        if (owner.userData.proxy === extension) {
            owner.userData.proxy = [...extensions].reverse().find(item => this.isProxyExtension(item));
        }
        for (const [other, types] of this.relationshipsFromActor.get(extension)) {
            for (const relationship of types.values()) {
                this.visualizations?.forget(relationship);
                this.surfaceEffectsFromActor.get(relationship.actor1)?.removeRelationship(relationship);
            }
            this.relationshipsFromActor.get(other)?.delete(extension);
        }
        this.relationshipsFromActor.delete(extension);
        const surfaceEffects = this.surfaceEffectsFromActor.get(extension);
        if (surfaceEffects) {
            surfaceEffects.dispose();
            this.surfaceEffectsFromActor.delete(extension);
        }
        const volumeEffects = this.volumeEffectsFromActor.get(extension);
        if (volumeEffects) {
            volumeEffects.line.removeFromParent();
            dispose3(volumeEffects.line);
            this.volumeEffectsFromActor.delete(extension);
        }
        const owned = [];
        extension.traverse(child => owned.push(child));
        for (const child of owned) {
            this.characteristicsFromActor.delete(child);
            if (child.isSkinnedMesh) child.skeleton.dispose();
            let index;
            while ((index = sportSpecificAssets.nonPhysics.indexOf(child)) !== -1) sportSpecificAssets.nonPhysics.splice(index, 1);
        }
        this.actorByName.delete(extension.name);
        this.actors.splice(this.actors.indexOf(extension), 1);
        const index = this.actorsNoBoundingBox.indexOf(extension);
        if (index !== -1) this.actorsNoBoundingBox.splice(index, 1);
        this.scoringExtensions.delete(extension);
        extension.removeFromParent();
        dispose3(extension);
    }

    setScoringExtensionsEnabled(enabled) {
        if (enabled === this.scoringExtensionsEnabled) return;
        if (enabled && this.actors) {
            this.#createScoringExtensions();
        } else if (!enabled && this.scoringExtensions) {
            for (const extension of [...this.scoringExtensions]) this.removeExtension(extension);
        }
        this.scoringExtensionsEnabled = enabled;
    }

    #createScoringExtensions() {
        try {
            for (const actor of [...this.actors].filter(item => !this.isExtension(item))) {
                for (const variant of scoringExtensionVariants) this.createExtension(actor, variant.shape, { ...variant, scoring: true });
            }
        } catch (error) {
            for (const extension of [...this.scoringExtensions]) this.removeExtension(extension);
            throw error;
        }
    }

    /**
     * 
     * @param {Mesh} actor 
     * @param {*} characteristic 
     * @param {*} value 
     */
    setCharacteristic(actor, characteristicType, value, param = null) {
        const characteristic = this.characteristicsFromActor.get(actor).get(characteristicType);
        if (param === null) {
            param = characteristic.defaultParam;
        }
        if (characteristicType === ReferentsCharacteristics.SCREEN_SPACE && Boolean(characteristic.params[param].value) === Boolean(value)) return;
        characteristic.params[param].value = value;
        switch (characteristicType) {
            case ReferentsCharacteristics.ALWAYS_VISIBLE:
                if (value) {
                    actor.material.depthTest = false;
                    actor.userData.originalRenderOrder = actor.renderOrder;
                    if (!this.renderOrderCounter) this.renderOrderCounter = 999;
                    actor.renderOrder = this.renderOrderCounter;
                    this.renderOrderCounter++;
                    actor.userData.originalTransparence = this.#materialTransparency(actor.material);
                    this.#setMaterialTransparency(actor.material, true);
                }
                else {
                    actor.material.depthTest = true;
                    actor.renderOrder = actor.userData.originalRenderOrder;
                    this.#setMaterialTransparency(actor.material, actor.userData.originalTransparence);
                }
                const surfaceForEffects = this.getSurfaceForEffects(actor);
                if (actor != surfaceForEffects) this.setCharacteristic(surfaceForEffects, characteristicType, value);

                break;
            case ReferentsCharacteristics.SCREEN_SPACE:
                this.#setScreenSpace(actor, value);
                break;
            case ReferentsCharacteristics.FACE_CULLING:
                if (actor.material) actor.material.side = value;
                // actor.material.side = value ? BackSide : actor.userData.referenceSide;
                break;
            default:
                break;
        }
    }

    /**
     * 
     * @param {Mesh} actor 
     * @param {*} value 
     */
    #setScreenSpace(actor, value) {
        console.log("Setting scrreen space : " + actor.name);
        if (value) {
            actor.userData.positionBeforeScreenSpace = actor.position.clone();
            actor.userData.rotationBeforeScreenSpace = actor.rotation.clone();
            actor.userData.scaleBeforeScreenSpace = actor.scale.clone();
            actor.userData.matrixBeforeScreenSpace = actor.matrix.clone();
            actor.userData.matrixAutoUpdateBeforeScreenSpace = actor.matrixAutoUpdate;
            actor.userData.parentBeforeScreenSpace = actor.parent;
            this.screenSpace.scene.add(actor);
            if (!actor.matrixAutoUpdate) actor.matrix.decompose(actor.position, actor.quaternion, actor.scale);
            actor.matrixAutoUpdate = true;
            actor.position.set(0, 0, 0);
            actor.quaternion.set(0, 0, 0, 1);
            const screenSpaceRotation = actor.userData.params.screenSpaceRotation;
            if (screenSpaceRotation) actor.quaternion.copy(screenSpaceRotation);
            actor.updateMatrix();
            const bounds = new Box3().setFromObject(actor);
            const size = bounds.isEmpty() ? new Vector3() : bounds.getSize(new Vector3());
            const dimensions = actor.userData.dimensions || {};
            let length = Math.max(size.x, size.y, size.z) ||
                Math.max((dimensions.radius ?? 0) * 2, dimensions.width ?? 0, dimensions.depth ?? 0, dimensions.height ?? 0);
            if (!length) {
                console.warn(`Cannot determine screen-space dimensions for ${actor.name}; using a size of 1.`);
                length = 1;
            }
            this.screenSpace.add(actor, length);
            actor.position.set(1, 0.4, -1).multiplyScalar(length * 1.5);
            actor.updateMatrix();
        }
        else {
            this.screenSpace.remove(actor);
            actor.removeFromParent();
            actor.userData.parentBeforeScreenSpace?.add(actor);
            actor.position.copy(actor.userData.positionBeforeScreenSpace);
            actor.rotation.copy(actor.userData.rotationBeforeScreenSpace);
            actor.scale.copy(actor.userData.scaleBeforeScreenSpace);
            actor.matrix.copy(actor.userData.matrixBeforeScreenSpace);
            actor.matrixAutoUpdate = actor.userData.matrixAutoUpdateBeforeScreenSpace;
            actor.matrixWorldNeedsUpdate = true;
        }
    }

    hasCharacteristic(actor, characteristicType, value = true, param = null) {
        if (!this.characteristicsFromActor.has(actor)) return;
        const characteristic = this.characteristicsFromActor.get(actor).get(characteristicType);
        if (param === null) {
            param = characteristic.defaultParam;
        }
        return characteristic.params[param].value == value;
    }

    isProxyExtension(actor) {
        return actor.userData.actorFromProxyExtension !== undefined;
    }

    isExtension(actor) {
        return actor.userData.isExtension;
    }

    /**
     * 
     * @param {*} proxy 
     * @returns {Mesh}
     */
    getActorFromProxyExtension(proxy) {
        return proxy.userData.actorFromProxyExtension;
    }

    /**
     * 
     * @param {Mesh} actor 
     * @param {*} dimensions 
     */
    #addSurfaceForEffects(actor, dimensions) {
        // return;
        const proxyForSurfaceEffects = new Mesh(createEnglobingShape(dimensions, 0.01), new MeshPhongMaterial());
        this.display(proxyForSurfaceEffects, this.isDisplayed(actor));
        actor.getWorldPosition(proxyForSurfaceEffects.position);
        if (dimensions.modelOffset) proxyForSurfaceEffects.position.sub(dimensions.modelOffset);
        proxyForSurfaceEffects.raycast = () => { };
        proxyForSurfaceEffects.material.opacity = 0.4;
        proxyForSurfaceEffects.material.transparent = true;
        actor.attach(proxyForSurfaceEffects);
        sportSpecificAssets.nonPhysics.push(proxyForSurfaceEffects);
        actor.userData.proxyForSurfaceEffects = proxyForSurfaceEffects;
        this.#initCharacteristics(proxyForSurfaceEffects);
        if (this.isProxyExtension(actor)) proxyForSurfaceEffects.userData.actorFromProxyExtension = this.getSurfaceForEffects(this.getActorFromProxyExtension(actor));
        this.#updateEffectHelper(actor);
    }

    /**
     * 
     * @param {Mesh} actor 
     * @returns {Mesh}
     */
    getSurfaceForEffects(actor) {
        return actor.userData.proxyForSurfaceEffects ? actor.userData.proxyForSurfaceEffects : actor;
    }

    isDisplayed(actor) {
        return actor.userData.display;
    }
    /**
     * 
     * @param {Mesh} actor 
     * @param {*} val 
     */
    display(actor, val) {
        actor.userData.display = val;
        actor.layers.set(val ? 0 : 1);
        actor.traverse(child => {
            child.layers.set(val ? 0 : 1);
        })

        if (actor.userData.proxyForSurfaceEffects) this.display(actor.userData.proxyForSurfaceEffects, val);
    }

    #updateProxies() {
        this.actors.forEach(actor => {
            if (actor.name.startsWith("Proxy")) {
                actor.traverse(child => {
                    if (child.isSkinnedMesh) {
                        /**@type {SkinnedMesh} */
                        const sourceSkinnedMesh = child.userData.sourceSkinnedMesh;
                        const sourceBones = sourceSkinnedMesh.skeleton.bones;
                        const bones = child.skeleton.bones;
                        for (let i = 0; i < bones.length; i++) {
                            bones[i].quaternion.copy(sourceBones[i].quaternion)
                        }
                        // child.position.set(0, 0, 0);
                        // child.traverse(granchild => granchild.position.set(0, 0, 0));
                        // child.parent.position.set(0, 0, 0);
                    }
                })
            }
        })
    }

    update(t, dt) {
        // this.projections.forEach(projection => projection.update(t, dt));
        this.surfaceEffectsFromActor.forEach((surfaceEffects, actor) => {
            // if (surfaceEffects.surface.material.userData.shader && surfaceEffects.surface.name == "vis-wall1") console.log("surface effects on : " + surfaceEffects.surface.material.userData.shader.fragmentShader);
            surfaceEffects.update(t, dt);
        });
        this.volumeEffectsFromActor.forEach((volumeEffects, actor) => {
            volumeEffects.update(dt);
        })
        this.actors.forEach(actor => {
            if (actor.userData.shader && actor.userData.shader.uniforms.uTime) actor.userData.shader.uniforms.uTime.value = t;
        });
        this.#updateProxies();
        // this.cameraFacingExtendedReferents.forEach(extension => {
        //     extension.lookAt(config.camera.position);
        // })
        this.#updateFromCharacteristics();

        this.trackingDataFromActor.forEach((tracking_data, actorName) => {
            if (!this.actorByName.has(actorName)) return;
            const actor = this.actorByName.get(actorName);
            if (config.trackingMode !== TrackingModes.OFFLINE_FILE) {
                config.getNextTrackingPosition(actor.position);
                return;
            }

            const tracking_data_index = Math.min(tracking_data.length, Math.round(tracking_data.length * (this.video_src.currentTime % this.videoDuration) / this.videoDuration));
            const traj = tracking_data[tracking_data_index % 290];
            // console.log("z : " + traj["z\r"]);
            const z = parseFloat(traj["z"]);

            if (this.actorByName.has(actorName)) this.actorByName.get(actorName).position.set(traj["x"], z, traj["y"]);
        });

        const climber = config.scene.getObjectByName("Climber");
        if (climber) console.log("climber pos :  " + JSON.stringify(climber.position));
    }



    #updateFromCharacteristics() {
        this.actors.forEach(actor => {
            if (this.hasCharacteristic(actor, ReferentsCharacteristics.CAMERA_FACING)) {
                this.#updateCameraFacing(actor);
            }
        })
        // this.actorsByCaracteristics.get(ReferentsCharacteristics.CAMERA_FACING).forEach(actor => this.#updateCameraFacing(actor));
    }

    /**
 * @param {Mesh} mesh
 * @param {THREE.Vector3} localV1
 * @param {THREE.Vector3} worldV2
 */
    #rotateLocalToWorld(mesh, localV1, worldV2) {
        mesh.updateWorldMatrix(true, false);

        // Current world direction of localV1.
        const worldV1 = localV1.clone()
            .transformDirection(mesh.matrixWorld)
            .normalize();

        const target = worldV2.clone().normalize();

        // Rotation in WORLD space.
        const delta = new Quaternion()
            .setFromUnitVectors(worldV1, target);

        const deltaMatrix = new Matrix4()
            .makeRotationFromQuaternion(delta);

        // Apply rotation to the complete world transform.
        const newWorldMatrix = deltaMatrix
            .clone()
            .multiply(mesh.matrixWorld);
        if (this.screenSpace.contains(mesh)) {
            newWorldMatrix.setPosition(new Vector3().setFromMatrixPosition(mesh.matrixWorld));
        }

        // Convert world transform back to local space.
        if (mesh.parent) {
            const parentInverse = mesh.parent.matrixWorld
                .clone()
                .invert();

            mesh.matrix.copy(
                parentInverse.multiply(newWorldMatrix)
            );
        } else {
            mesh.matrix.copy(newWorldMatrix);
        }

        if (this.screenSpace.contains(mesh)) {
            mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
            mesh.matrixAutoUpdate = true;
        } else {
            mesh.matrixAutoUpdate = false;
        }
    }

    /**
     * 
     * @param {Mesh} actor 
     */
    #updateCameraFacing(actor) {
        const camera = this.screenSpace.contains(actor) ? this.screenSpace.camera : config.camera;
        if (actor.userData.lookDirection) {
            this.#rotateLocalToWorld(actor, actor.userData.lookDirection, camera.getWorldDirection(new Vector3()));
            // actor.quaternion.setFromUnitVectors(actor.userData.lookDirection, new Vector3(0, 0, 1));
        }
        else if (camera.isOrthographicCamera) {
            actor.lookAt(actor.getWorldPosition(new Vector3()).sub(camera.getWorldDirection(new Vector3())));
        } else actor.lookAt(camera.position);
    }

    configureSelector() {
        configureSelector({
            selectorName: "Sport",
            category: "Sport",
            variableParent: config.params,
            variableName: "sport",
            variableEnum: SportName,
            selectorType: SelectorTypes.SELECT,
            callback: async (value) => {
                // this.sport = new Sport(sportTrees[value], config.renderer, config.scene, this.video);
                // await this.sport.init(physics);
                await sport.set(sportTrees[value]);
            }
        });
    }
}

export const sport = new Sport();
sport.configureSelector();