import { Camera, Color, DataTexture, DoubleSide, HalfFloatType, LinearFilter, Mesh, RGBAFormat, Scene, ShaderMaterial, Vector3, WebGLRenderTarget } from "three";
import { getShaderConstantsFromEnum } from "./config";
import { BounceModes } from "./constants";

const vertexShader = /* glsl */`
    out vec3 vPos;
    out vec2 vUv;
    out vec3 vNormal;
    void main() {
        vPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vUv = uv;
        vNormal = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
        gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
    }
`;

const MAX_LAYER_DIMENSION = 1024;

const effectFragmentShader = /* glsl */`
    in vec3 vPos;
    in vec2 vUv;
    in vec3 vNormal;
    uniform vec3 otherActorPosition;
    uniform vec3 previousActorPosition;
    uniform sampler2D previousTexture;
    uniform bool bounced;
    uniform int bounceMode;
    uniform bool showTrace;
    ${getShaderConstantsFromEnum(BounceModes)}

    vec3 projectOnSurface(vec3 point) {
        vec3 normal = normalize(vNormal);
        return point - dot(point - vPos, normal) * normal;
    }
    float gaussian(float x) {
        return exp(-x * x / (2.0 * 0.2 * 0.2)) / (0.2 * 2.50662827);
    }
    void main() {
        vec3 previous = projectOnSurface(previousActorPosition);
        vec3 current = projectOnSurface(otherActorPosition);
        vec3 line = current - previous;
        float lengthSq = dot(line, line);
        vec3 diff = vPos - previous;
        bool inLine = false;
        if (lengthSq > 0.0001 && lengthSq <= 1.0) {
            float along = dot(diff, normalize(line));
            inLine = along >= 0.0 && along * along <= lengthSq &&
                dot(diff, diff) - along * along <= 0.02 * 0.02 * 4.0;
        }
        gl_FragColor = texture(previousTexture, vUv);
        if (bounceMode != HEATMAP && gl_FragColor.a <= 10.0) gl_FragColor.a *= 0.97;
        if (showTrace && inLine) gl_FragColor = vec4(0.0, 1.0, 1.0, 1.0);
        if (!bounced) return;
        diff = vPos - current;
        float distSq = dot(diff, diff);
        if (bounceMode == RIPPLE) {
            if (distSq <= 0.1) gl_FragColor = vec4(diff, -0.1);
        } else if (bounceMode == COLOR || bounceMode == COLOR_TEMP) {
            if (distSq <= 0.025 / 14.0 && bounceMode == COLOR) gl_FragColor = vec4(1.0, 0.0, 1.0, 11.0);
            else if (distSq <= 0.025 && gl_FragColor.a <= 10.0) gl_FragColor = vec4(1.0, 0.0, 1.0, 2.0);
        } else if (bounceMode == HEATMAP) {
            gl_FragColor += gaussian(sqrt(distSq)) * vec4(0.1, 0.0, 0.1, 0.1);
        }
    }
`;

const compositeFragmentShader = /* glsl */`
    in vec3 vPos;
    in vec2 vUv;
    in vec3 vNormal;
    uniform sampler2D previousTexture;
    uniform sampler2D layerTexture;
    uniform bool ripple;
    uniform float uTime;
    uniform int numMarkers;
    uniform vec3 markerPoses[10];

    mat3 rotationFromTo(vec3 v, vec3 e) {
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
    float bounceScore(vec3 pos) {
        if (numMarkers == 0) return 0.0;
        float nearest = 9999999.0;
        for (int i = 0; i < 10; i++) {
            if (i >= numMarkers) break;
            vec3 diff = markerPoses[i] - pos;
            nearest = min(nearest, dot(diff, diff));
        }
        return 1.0 / (1.0 + 15.0 * nearest);
    }
    void main() {
        vec4 previous = texture(previousTexture, vUv);
        vec4 layer = texture(layerTexture, vUv);
        if (ripple) {
            if (layer.a < 0.0) {
                vec3 diff = rotationFromTo(normalize(vNormal), vec3(0, 1, 0)) * layer.rgb;
                float r = max(length(diff.xz), 0.0001);
                float k = 2.0 * 3.141592653589793 / 0.1;
                float phase = k * r - 0.3 * k * uTime;
                float dhdr = -layer.a * exp(-10.0 * r) * (k * cos(phase) - 10.0 * sin(phase));
                previous.xy += diff.xz / r * dhdr;
                previous.a = 1.0;
            }
            gl_FragColor = previous;
            return;
        }
        float alpha = clamp(layer.a, 0.0, 1.0);
        vec3 color = layer.a >= 10.0 ? mix(vec3(1, 0, 0), vec3(0, 1, 0), bounceScore(vPos)) : layer.rgb;
        gl_FragColor = vec4(color * alpha + previous.rgb * (1.0 - alpha),
            alpha + previous.a * (1.0 - alpha));
    }
`;

export class SurfaceEffectLayers {
    constructor(surface, markerPoses, numMarkers) {
        this.surface = surface;
        this.layers = new Map();
        this.composites = new Map();
        this.blank = new DataTexture(new Uint8Array(4), 1, 1);
        this.blank.needsUpdate = true;
        this.effectMaterial = new ShaderMaterial({
            side: DoubleSide,
            uniforms: {
                otherActorPosition: { value: new Vector3() },
                previousActorPosition: { value: new Vector3() },
                previousTexture: { value: null },
                bounced: { value: false },
                bounceMode: { value: BounceModes.NONE },
                showTrace: { value: false },
            },
            vertexShader,
            fragmentShader: effectFragmentShader,
        });
        this.compositeMaterial = new ShaderMaterial({
            side: DoubleSide,
            uniforms: {
                previousTexture: { value: null },
                layerTexture: { value: null },
                ripple: { value: false },
                uTime: { value: 0 },
                markerPoses,
                numMarkers,
            },
            vertexShader,
            fragmentShader: compositeFragmentShader,
        });
        this.quad = new Mesh(surface.geometry.clone(), this.effectMaterial);
        this.quad.frustumCulled = false;
        this.scene = new Scene();
        this.scene.add(this.quad);
        this.camera = new Camera();
    }

    createTarget() {
        const scale = Math.min(1, MAX_LAYER_DIMENSION / Math.max(window.innerWidth, window.innerHeight));
        return new WebGLRenderTarget(Math.max(1, Math.round(window.innerWidth * scale)),
            Math.max(1, Math.round(window.innerHeight * scale)), {
            type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter,
            depthBuffer: false, stencilBuffer: false,
        });
    }

    disposePair(pair) {
        pair.read.dispose();
        pair.write.dispose();
    }

    removeRelationship(relationship) {
        const layer = this.layers.get(relationship);
        if (!layer) return;
        this.disposePair(layer);
        this.layers.delete(relationship);
    }

    update(renderer, anchor, entries, time, advance) {
        const active = new Set(entries.map(entry => entry.relationship));
        for (const relationship of this.layers.keys()) {
            if (!active.has(relationship)) this.removeRelationship(relationship);
        }
        anchor.getWorldScale(this.quad.scale);
        anchor.getWorldQuaternion(this.quad.quaternion);
        anchor.getWorldPosition(this.quad.position);

        const previousTarget = renderer.getRenderTarget();
        const previousClearColor = renderer.getClearColor(new Color()).clone();
        const previousClearAlpha = renderer.getClearAlpha();
        const clear = target => {
            renderer.setRenderTarget(target);
            renderer.clear(true, true, true);
        };
        const makePair = () => {
            const pair = { read: this.createTarget(), write: this.createTarget() };
            clear(pair.read);
            clear(pair.write);
            return pair;
        };
        try {
            renderer.setClearColor(0x000000, 0);
            for (const entry of entries) {
                let layer = this.layers.get(entry.relationship);
                if (layer && layer.mode !== entry.mode) {
                    this.removeRelationship(entry.relationship);
                    layer = null;
                }
                if (!layer) {
                    layer = { ...makePair(), mode: entry.mode };
                    this.layers.set(entry.relationship, layer);
                }
                if (!advance) continue;
                const uniforms = this.effectMaterial.uniforms;
                uniforms.otherActorPosition.value.copy(entry.position);
                uniforms.previousActorPosition.value.copy(entry.previous);
                uniforms.previousTexture.value = layer.read.texture;
                uniforms.bounced.value = entry.bounced;
                uniforms.bounceMode.value = entry.mode;
                uniforms.showTrace.value = entry.trace;
                this.quad.material = this.effectMaterial;
                clear(layer.write);
                renderer.render(this.scene, this.camera);
                [layer.read, layer.write] = [layer.write, layer.read];
            }
            for (const kind of ["color", "ripple"]) {
                const visible = entries.filter(entry => (entry.mode === BounceModes.RIPPLE) === (kind === "ripple"));
                let pair = this.composites.get(kind);
                if (!visible.length) {
                    if (pair) {
                        this.disposePair(pair);
                        this.composites.delete(kind);
                    }
                    continue;
                }
                if (!pair) {
                    pair = makePair();
                    this.composites.set(kind, pair);
                }
                clear(pair.read);
                this.quad.material = this.compositeMaterial;
                const uniforms = this.compositeMaterial.uniforms;
                uniforms.ripple.value = kind === "ripple";
                uniforms.uTime.value = time;
                for (const entry of visible) {
                    uniforms.previousTexture.value = pair.read.texture;
                    uniforms.layerTexture.value = this.layers.get(entry.relationship).read.texture;
                    clear(pair.write);
                    renderer.render(this.scene, this.camera);
                    [pair.read, pair.write] = [pair.write, pair.read];
                }
            }
            return {
                color: entries.some(entry => entry.mode !== BounceModes.RIPPLE) ?
                    this.composites.get("color").read.texture : this.blank,
                ripple: entries.some(entry => entry.mode === BounceModes.RIPPLE) ?
                    this.composites.get("ripple").read.texture : this.blank,
            };
        } finally {
            renderer.setClearColor(previousClearColor, previousClearAlpha);
            renderer.setRenderTarget(previousTarget);
        }
    }

    dispose() {
        for (const layer of this.layers.values()) this.disposePair(layer);
        for (const pair of this.composites.values()) this.disposePair(pair);
        this.layers.clear();
        this.composites.clear();
        this.quad.geometry.dispose();
        this.effectMaterial.dispose();
        this.compositeMaterial.dispose();
        this.blank.dispose();
    }
}
