import { Quaternion, Vector3 } from "three";
import { BounceModes, GlyphModes, MetaDataModes, MetaDataValueFromModeAndActor, SportActorInterationTypes } from "./constants";
import { config } from "./config";
import { sport } from "./sport";
import { CanvasTextTexture, projectVectorOnSurface } from "./canvasTextTexture";
import { startExplosion } from "./explosion";
import { SurfaceEffectLayers } from "./surfaceEffectLayers";

const MAX_NUM_MARKERS = 10;

export class SurfaceEffects {
    constructor(actor) {
        this.originalActor = actor;
        this.surface = sport.getSurfaceForEffects(actor);
        this.relationships = new Map([
            [SportActorInterationTypes.PROJECTION, []],
            [SportActorInterationTypes.CONTACT, []],
            [SportActorInterationTypes.METADATA, []],
        ]);
        this.samples = new Map();
        this.projectionCapacity = 1;
        this.projectionPositions = [new Vector3()];
        this.numProjections = { value: 0 };
        this.markerPoses = { value: Array.from({ length: MAX_NUM_MARKERS }, () => new Vector3()) };
        this.numMarkers = { value: 0 };
        this.supportVisibility = { value: true };
        this.metadataDirection = new Vector3();
        this.metadataRotation = new Quaternion();
        this.canvasTextTexture = new CanvasTextTexture({
            width: 512, height: 512, font: "700 64px Inter", color: "#f00",
        });
        this.layers = new SurfaceEffectLayers(this.surface, this.markerPoses, this.numMarkers);
        this.displayTexture = { value: this.layers.blank };
        this.rippleTexture = { value: this.layers.blank };
        this.surfaceScaling = { value: this.surface.scale };
        this.time = null;
        this.#installShader();
    }

    #installShader() {
        const material = this.surface.material;
        const previousCompile = material.onBeforeCompile;
        const previousCacheKey = material.customProgramCacheKey;
        this.restoreMaterial = () => {
            material.onBeforeCompile = previousCompile;
            material.customProgramCacheKey = previousCacheKey;
            delete material.userData.surfaceEffects;
            delete material.userData.shader;
            material.needsUpdate = true;
        };
        material.customProgramCacheKey = () => `${previousCacheKey.call(material)}|surface-projections:${this.projectionCapacity}`;
        material.onBeforeCompile = shader => {
            if (previousCompile) previousCompile.call(material, shader);
            this.time ??= shader.uniforms.uTime ?? { value: 0 };
            shader.uniforms.uTime = this.time;
            shader.uniforms.displayTexture = this.displayTexture;
            shader.uniforms.rippleTexture = this.rippleTexture;
            shader.uniforms.metaDataTexture = { value: this.canvasTextTexture.texture };
            shader.uniforms.surfaceScaling = this.surfaceScaling;
            shader.uniforms.showExtensionSupport = this.supportVisibility;
            shader.uniforms.otherActorPositions = { value: this.projectionPositions };
            shader.uniforms.numProjections = this.numProjections;
            shader.uniforms.markerPoses = this.markerPoses;
            shader.uniforms.numMarkers = this.numMarkers;
            const highlighted = material.uniforms?.isHighLighted ?
                "(isPreSelected || isSelected || isHighLighted)" : "false";

            shader.vertexShader = shader.vertexShader.replace("#include <common>", /* glsl */`
                #include <common>
                out vec3 vSurfaceEffectsWorldPosition;
                out vec3 vSurfaceEffectsNormal;
                out vec2 vSurfaceEffectsUv;
            `);
            shader.vertexShader = shader.vertexShader.replace("#include <worldpos_vertex>", /* glsl */`
                #include <worldpos_vertex>
                vSurfaceEffectsWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
                vSurfaceEffectsUv = uv;
                vSurfaceEffectsNormal = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
            `);
            shader.fragmentShader = shader.fragmentShader.replace("#include <common>", /* glsl */`
                #include <common>
                uniform sampler2D displayTexture;
                uniform sampler2D rippleTexture;
                uniform sampler2D metaDataTexture;
                uniform vec3 surfaceScaling;
                uniform bool showExtensionSupport;
                uniform int numProjections;
                uniform vec3 otherActorPositions[${this.projectionCapacity}];
                uniform int numMarkers;
                uniform vec3 markerPoses[${MAX_NUM_MARKERS}];
                in vec3 vSurfaceEffectsWorldPosition;
                in vec3 vSurfaceEffectsNormal;
                in vec2 vSurfaceEffectsUv;

                mat3 surfaceRotationFromTo(vec3 v, vec3 e) {
                    float c = dot(v, e);
                    if (c > 0.999999) return mat3(1.0);
                    if (c < -0.999999) {
                        vec3 axis = normalize(abs(v.x) < 0.9 ? cross(v, vec3(1, 0, 0)) : cross(v, vec3(0, 1, 0)));
                        return 2.0 * outerProduct(axis, axis) - mat3(1.0);
                    }
                    vec3 x = cross(v, e);
                    mat3 k = mat3(0.0, x.z, -x.y, -x.z, 0.0, x.x, x.y, -x.x, 0.0);
                    return mat3(1.0) + k + k * k * (1.0 / (1.0 + c));
                }
                bool isInMarker(vec3 pos) {
                    for (int i = 0; i < ${MAX_NUM_MARKERS}; i++) {
                        if (i >= numMarkers) break;
                        vec3 diff = markerPoses[i] - pos;
                        float distSq = dot(diff, diff);
                        if (distSq <= 0.03 * 0.03 ||
                            (distSq >= 0.09 * 0.09 && distSq <= 0.11 * 0.11)) return true;
                    }
                    return false;
                }
            `);
            shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", /* glsl */`
                #include <normal_fragment_maps>
                vec4 ripple = texture(rippleTexture, vSurfaceEffectsUv);
                if (ripple.a > 0.0) {
                    mat3 rotation = surfaceRotationFromTo(normalize(vSurfaceEffectsNormal), vec3(0, 1, 0));
                    vec3 rippleNormal = transpose(rotation) * normalize(vec3(-ripple.x, 1.0, -ripple.y));
                    normal = normalize(mat3(viewMatrix) * rippleNormal);
                }
            `);
            shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */`
                #include <opaque_fragment>
                vec4 visualization = texture(displayTexture, vSurfaceEffectsUv);
                gl_FragColor.rgb = visualization.rgb + (1.0 - visualization.a) * gl_FragColor.rgb;
                gl_FragColor.a = opacity;
                if (!showExtensionSupport && !${highlighted}) {
                    gl_FragColor.a = max(visualization.a, clamp(length(ripple.xy), 0.0, 1.0));
                    if (visualization.a > 0.0) gl_FragColor.rgb = visualization.rgb / visualization.a;
                }
                for (int i = 0; i < ${this.projectionCapacity}; i++) {
                    if (i >= numProjections) break;
                    vec3 fragToOther = otherActorPositions[i] - vSurfaceEffectsWorldPosition;
                    vec3 normalizedVNormal = normalize(vSurfaceEffectsNormal);
                    vec3 projection = otherActorPositions[i] - dot(fragToOther, normalizedVNormal) * normalizedVNormal;
                    float distanceToProjection = length(projection - vSurfaceEffectsWorldPosition);
                    float intensity = pow(max(0.0, 1.0 - distanceToProjection), 30.0);
                    gl_FragColor = (1.0 - intensity) * gl_FragColor + intensity * vec4(0, 0, 0, 1);
                    if (distanceToProjection <= 0.06 && distanceToProjection >= 0.04)
                        gl_FragColor = vec4(1, 1, 0, 1);
                }
                vec4 metadata = texture(metaDataTexture, vSurfaceEffectsUv * surfaceScaling.xy +
                    vec2(0, -1) * surfaceScaling.xy + vec2(0, 1));
                if (metadata.a > 0.1) gl_FragColor = metadata;
                if (isInMarker(vSurfaceEffectsWorldPosition)) gl_FragColor = vec4(1, 0, 0, 1);
                if (!showExtensionSupport && !${highlighted} && gl_FragColor.a <= 0.0) discard;
            `);
            this.shader = shader;
            material.userData.shader = shader;
        };
        material.userData.surfaceEffects = true;
        material.needsUpdate = true;
    }

    setSupportVisible(visible) {
        this.supportVisibility.value = visible;
    }

    setGeometry(geometry) {
        this.layers.quad.geometry.dispose();
        this.layers.quad.geometry = geometry.clone();
    }

    addRelationship(relationship) {
        const relationships = this.relationships.get(relationship.type);
        if (!relationships) throw new Error(`Unsupported surface relationship type: ${relationship.type}`);
        relationships.push(relationship);
    }

    removeRelationship(relationship) {
        const relationships = this.relationships.get(relationship.type);
        const index = relationships?.indexOf(relationship) ?? -1;
        if (index >= 0) relationships.splice(index, 1);
        this.layers.removeRelationship(relationship);
    }

    #sampleActors(relationships, dt, advance) {
        const actors = new Set(relationships.map(relationship => relationship.actor2));
        for (const actor of this.samples.keys()) {
            if (!actors.has(actor)) this.samples.delete(actor);
        }
        for (const actor of actors) {
            let sample = this.samples.get(actor);
            if (!sample) {
                const position = actor.getWorldPosition(new Vector3());
                sample = { position, previous: position.clone(), speed: new Vector3(), previousSpeed: new Vector3() };
                this.samples.set(actor, sample);
            } else if (advance) {
                sample.previous.copy(sample.position);
                actor.getWorldPosition(sample.position);
                sample.speed.subVectors(sample.position, sample.previous).divideScalar(dt);
            } else {
                actor.getWorldPosition(sample.position);
                sample.previous.copy(sample.position);
            }
        }
    }

    #metadataEntry(relationship) {
        const actor = relationship.actor2;
        const mode = relationship.params.metaData.value;
        const glyph = relationship.params.glyph.value;
        let value, unit;
        if (mode === MetaDataModes.SPEED) {
            value = this.samples.get(actor).speed.clone().multiplyScalar(3.6);
            unit = "km/h";
        } else {
            ({ value, unit } = MetaDataValueFromModeAndActor.get(mode)(actor));
        }
        if (value === undefined) return null;
        if (glyph === GlyphModes.ARROW) {
            if (!value.isVector3) return { text: "Arrow requires position or speed" };
            this.metadataDirection.copy(value);
            if (mode === MetaDataModes.POSITION && actor.parent) {
                this.metadataDirection.applyQuaternion(actor.parent.getWorldQuaternion(this.metadataRotation));
            }
            return { vector: projectVectorOnSurface(this.metadataDirection, this.surface), magnitude: value.length(), unit };
        }
        if (value.isVector3) value = value.length();
        if (typeof value === "number") value = Math.round(value * 10) / 10;
        return { text: `${value}${unit}` };
    }

    update(t, dt) {
        const projections = this.relationships.get(SportActorInterationTypes.PROJECTION)
            .filter(relationship => relationship.params.instantaneous.value || relationship.params.trace.value);
        const contacts = this.relationships.get(SportActorInterationTypes.CONTACT)
            .filter(relationship => relationship.params.bounce.value !== BounceModes.NONE);
        const metadata = this.relationships.get(SportActorInterationTypes.METADATA)
            .filter(relationship => relationship.params.metaData.value !== MetaDataModes.NONE);
        const instantaneousCount = projections.filter(relationship => relationship.params.instantaneous.value).length;
        if (instantaneousCount > this.projectionCapacity) {
            while (this.projectionPositions.length < instantaneousCount) this.projectionPositions.push(new Vector3());
            this.projectionCapacity = instantaneousCount;
            this.surface.material.needsUpdate = true;
        }
        const advance = !config.paused && dt > 0;
        this.#sampleActors([...projections, ...contacts, ...metadata], dt, advance);
        let projectionCount = 0;
        const entries = [];
        for (const relationship of projections) {
            const sample = this.samples.get(relationship.actor2);
            if (relationship.params.instantaneous.value) {
                this.projectionPositions[projectionCount++].copy(sample.position);
            }
            if (relationship.params.trace.value) entries.push({
                relationship, position: sample.position, previous: sample.previous,
                bounced: false, mode: BounceModes.NONE, trace: true,
            });
        }
        this.numProjections.value = projectionCount;
        for (const relationship of contacts) {
            const sample = this.samples.get(relationship.actor2);
            const mode = relationship.params.bounce.value;
            const bounced = advance && relationship.contactCondition({
                prevPos: sample.previous, pos: sample.position, speed: sample.speed,
                prevSpeed: sample.previousSpeed, surface: this.surface, mesh: this.originalActor,
            });
            if (mode === BounceModes.EXPLOSION) {
                if (bounced) startExplosion(sample.position, 0.2, { particleSize: 0.2, duration: 0.8 });
            } else {
                entries.push({ relationship, position: sample.position, previous: sample.previous, bounced, mode, trace: false });
            }
        }
        this.canvasTextTexture.setEntries(metadata.map(relationship => {
            const entry = this.#metadataEntry(relationship);
            return entry && { ...entry, label: relationship.actor2.userData.label || relationship.actor2.name };
        }).filter(Boolean));
        if (this.shader && config.renderer) {
            const anchor = sport.isProxyExtension(this.surface) ?
                sport.getSurfaceForEffects(sport.getActorFromProxyExtension(this.surface)) : this.surface;
            const result = this.layers.update(config.renderer, anchor, entries, t, advance);
            this.displayTexture.value = result.color;
            this.rippleTexture.value = result.ripple;
            this.surfaceScaling.value = this.layers.quad.scale;
            if (advance) this.time.value = t;
        }
        if (advance) {
            for (const sample of this.samples.values()) {
                if (sample.speed.lengthSq() >= 0.01) sample.previousSpeed.copy(sample.speed);
            }
        }
    }

    dispose() {
        this.restoreMaterial();
        this.layers.dispose();
        this.canvasTextTexture.texture.dispose();
        this.samples.clear();
    }
}
