import { Camera, Color, FloatType, Float32BufferAttribute, LinearFilter, Mesh, MeshNormalMaterial, MeshPhongMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RGBAFormat, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, DoubleSide } from "three";
import { configureSelector, getShaderConstantsFromEnum } from "./config";
import { BounceModes, GlyphModes, MetaDataModes, MetaDataValueFromModeAndActor, SportActorInterationTypes } from "./constants";
import { Scene } from "three";
import { tableDimensions } from "./constants";
import { config } from "./config";
import { sport, SportActorRelationship } from "./sport";
import { CanvasTextTexture, projectVectorOnSurface } from "./canvasTextTexture";
import { startExplosion } from "./explosion";


const MAX_NUM_MARKERS = 10;

export class SurfaceEffects {
    /**
     * 
     * @param {Mesh} actor 
     */
    constructor(actor) {
        this.originalActor = actor;
        /**@type {Mesh} */
        this.otherActor = null;

        /**@type {Map<int, SportActorRelationship[]>} */
        this.relationships = new Map([
            [SportActorInterationTypes.PROJECTION, []],
            [SportActorInterationTypes.CONTACT, []],
            [SportActorInterationTypes.METADATA, []],
        ]);

        this.canvasTextTexture = new CanvasTextTexture({
            width: 512,
            height: 512,
            font: "700 64px Inter",
            color: "#f00"
        });

        /**@type {(args: {prevPos: Vector3, pos: Vector3, prevSpeed: Vector3, speed: Vector3, surface: Mesh, actor: Mesh}) => bool} */
        this.contactCondition = null;

        this.originalActor = actor;
        this.surface = sport.getSurfaceForEffects(actor);
        this.otherActorPos = new Vector3();
        this.prevPos = new Vector3();
        this.speed = new Vector3();
        this.prevSpeed = new Vector3();
        this.tmpvec3 = new Vector3();
        this.metadataDirection = new Vector3();
        this.metadataRotation = new Quaternion();
        this.metadataSpeeds = new WeakMap();
        this.supportVisibility = { value: true };
        // surface.material = new MeshStandardMaterial();
        let prevOnBeforeCompile = null;
        if (this.surface.material.onBeforeCompile) prevOnBeforeCompile = this.surface.material.onBeforeCompile;
        this.surface.material.onBeforeCompile = /**@param {ShaderMaterial} shader*/(shader) => {
            if (prevOnBeforeCompile) prevOnBeforeCompile(shader);
            // this.surface.material.onBeforeCompile2(shader);
            if (!shader.fragmentShader.includes("uTime")) {
                shader.fragmentShader = shader.fragmentShader.replace(
                    "#include <common>",
                            /*glsl */ `
                            #include <common>
                            uniform float uTime;

                        `);
            }
            shader.uniforms.uTime ??= { value: 0 };
            shader.uniforms.displayTexture = { value: null };
            shader.uniforms.bounceMode = { value: config.params.visualizations.bounce };
            shader.uniforms.tableDimensions = { value: new Vector2(tableDimensions.depth, tableDimensions.width) };
            shader.uniforms.otherActorPosition = { value: new Vector3() };
            shader.uniforms.showShadow = { value: false };
            shader.uniforms.metaDataTexture = { value: this.canvasTextTexture.texture };
            shader.uniforms.surfaceScaling = { value: this.surface.scale };
            shader.uniforms.showExtensionSupport = this.supportVisibility;
            const highlighted = this.surface.material.uniforms?.isHighLighted ?
                "(isPreSelected || isSelected || isHighLighted)" : "false";


            const markerPosesArray = [];
            for (let i = 0; i < MAX_NUM_MARKERS; i++) markerPosesArray.push(new Vector3());
            shader.uniforms.markerPoses = { value: markerPosesArray };
            shader.uniforms.numMarkers = { value: 0 };
            // shader.uniforms.opacity = { value: 1. };
            shader.vertexShader = shader.vertexShader.replace(
                "#include <common>",
                /*glsl */ `
                #include <common>
                
                out vec3 vWorldPos;
                out vec2 vUv;
                out vec2 vScreenUv;
                // out vec3 vNormal;
                uniform vec2 tableDimensions;


                
                `
            );
            shader.vertexShader = shader.vertexShader.replace(
                "#include <worldpos_vertex>",
                /*glsl */ `
                #include <worldpos_vertex>
                
                // vWorldPos = worldPosition.xyz;
                vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
                // vUv = vec2(vWorldPos.x, -vWorldPos.z) / tableDimensions + .5;
                // vNormal = normal;
                vUv = uv;
                vNormal = normalize(mat3(modelMatrix) * normal);
                
                `
            );

            shader.vertexShader = shader.vertexShader.replace(
                "#include <project_vertex>",
                /*glsl */ `
                #include <project_vertex>
                
                vScreenUv = gl_Position.xy / gl_Position.w;
                vScreenUv = vScreenUv * 0.5 + 0.5;
                
                `
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                "#include <common>",
                /*glsl */ `
                #include <common>
                
                uniform sampler2D displayTexture;
                uniform sampler2D metaDataTexture;
                uniform vec3 surfaceScaling;
                in vec3 vWorldPos;
                in vec2 vUv;
                in vec2 vScreenUv;
                // in vec3 vNormal;
                uniform int bounceMode;
                uniform vec3 otherActorPosition;
                uniform bool showShadow;
                uniform bool showExtensionSupport;

                #define MAX_NUM_MARKERS `+ MAX_NUM_MARKERS +/*glsl */`

                const vec4 RED = vec4(1., 0., 0., 1.);
                const vec4 GREEN = vec4(0., 1., 0., 1.);
                uniform int numMarkers;
                uniform vec3 markerPoses[MAX_NUM_MARKERS];
                // uniform float opacity;


                `+ getShaderConstantsFromEnum(BounceModes) + /*glsl */`


                float attenuation = 10.;
                // float PI = 3.141592654;

                // TODO pos n'a pas l'air bon faire un test en faisant une courbure simple sur toute la table (par exemple en forme de cuve)


                float rippleFunction(vec2 pos, vec2 center, float speed, float waveLength, float time) {
                    float dist = length(pos - center);
                    float amplitude = exp(-dist*attenuation);

                    float k = 2.*PI / waveLength;
                    float w = speed * k;

                    return amplitude * sin(dist*k + time*w);
                }

                vec3 getRippleNormal(vec2 diff, float speed, float waveLength, float time, float amplitude0) {

                    float r = length(diff);

                    // avoid singularity
                    r = max(r, 0.0001);

                    float a = attenuation;

                    float k = 2.0 * PI / waveLength;
                    float w = speed * k;

                    float phase = k * r - w * time;

                    float expTerm = amplitude0*exp(-a * r);

                    float dhdr = expTerm * (k * cos(phase) - a * sin(phase));

                    vec2 grad = (diff / r) * dhdr;

                    return normalize(vec3(
                        -grad.x,
                        1.0,
                        -grad.y
                    ));
                }

                mat3 rotationFromTo(vec3 v, vec3 e) {
                    float c = dot(v, e);

                    // Parallel vectors
                    if (c > 0.999999)
                        return mat3(1.0);

                    // Opposite vectors
                    if (c < -0.999999)
                    {
                        // Choose any perpendicular axis
                        vec3 axis = normalize(abs(v.x) < 0.9
                                            ? cross(v, vec3(1,0,0))
                                            : cross(v, vec3(0,1,0)));

                        float x = axis.x, y = axis.y, z = axis.z;

                        // 180° rotation: R = 2uu^T - I
                        return mat3(
                            2.*x*x-1., 2.*x*y,   2.*x*z,
                            2.*x*y,   2.*y*y-1., 2.*y*z,
                            2.*x*z,   2.*y*z,   2.*z*z-1.
                        );
                    }

                    vec3 vCross = cross(v, e);

                    mat3 K = mat3(
                        0.0,      vCross.z, -vCross.y,
                        -vCross.z, 0.0,       vCross.x,
                        vCross.y,-vCross.x,  0.0
                    );

                    return mat3(1.0) + K + K*K * (1.0 / (1.0 + c));
                }

                bool isInMarker(vec3 pos) {
                    float d = 0.03;
                    float r = 0.09;
                    float R = 0.11;

                    bool res = false;
                    for (int i = 0; i < MAX_NUM_MARKERS; i++) {
                        if (i >= numMarkers) break;
                        vec3 markerPos = markerPoses[i];
                        vec3 diff = markerPos - pos;
                        float distSq = dot(diff, diff);
                        bool m = distSq <= d*d ||
                            distSq >= r*r && distSq <= R*R;
                        res = res || m;
                    }
                    return res;
                }

                float getBounceScore(vec3 pos) {
                    if (numMarkers == 0) return 0.;
                    float dsqMin = 9999999.;
                    for (int i = 0; i < MAX_NUM_MARKERS; i++) {
                        if (i >= numMarkers) break;
                        vec3 markerPos = markerPoses[i];
                        vec3 diff = markerPos - pos;
                        float distSq = dot(diff, diff);
                        dsqMin = min(dsqMin, distSq);
                    }
                    return 1./(1.+ 15.*dsqMin);
                }
                
                `
            );
            shader.fragmentShader = shader.fragmentShader.replace(
                "#include <normal_fragment_maps>",
                /*glsl */ `
                #include <normal_fragment_maps>

                // vec3 perturb = vec3(
                //     sin(vViewPosition.x * 40.0 + uTime * 4.0) * .5,
                //     0.0,
                //     cos(vViewPosition.z * 40.0 + uTime * 4.0) * .5);
                //     normal = normalize(normal + perturb);
                //     // normal = normal ;

                if(bounceMode == RIPPLE) { 

                    vec2 center = vec2(-0.3, 0.4);
                    center = vec2(0., 0.);
                    float speed = .3;
                    float waveLength = .1;

                    vec4 info = texture(displayTexture, vUv);

                    float amplitude0 = -info.a;
                    vec3 diff = info.rgb;
                    mat3 rotation = rotationFromTo(normal, vec3(0., 1., 0.));
                    mat3 inverseRotation = transpose(rotation);
                    diff = rotation * diff;


                    normal = getRippleNormal(diff.xz, speed, waveLength, uTime, amplitude0).xzy;
                    normal = inverseRotation * normal;
                }

                
                    `
            );
            shader.fragmentShader = shader.fragmentShader.replace(
                "#include <opaque_fragment>",
                /*glsl */ `
                #include <opaque_fragment>


                if (bounceMode != NONE || true) {
                

                    vec4 col = texture(displayTexture, vUv);

                    
                    if (col.a > 0.) {
                        float score = getBounceScore(vWorldPos);
                        // gl_FragColor.rgb = col.a*col.rgb + (1.-col.a)*gl_FragColor.rgb;
                        if (col.a >= 10.) {
                            col.a = 1.;
                            col.rgb = mix(RED, GREEN, score).rgb;
                        }
                        gl_FragColor.rgb = col.a*col.rgb + (1.-col.a)*gl_FragColor.rgb;
                        // gl_FragColor = vec4(0., 1., 1., 1.);
                    }
                    // if (col.a > 0.) gl_FragColor.rgb = vec3(vUv, 0.);
                }
                
                if (bounceMode == RIPPLE) {
                    // gl_FragColor = col;
                }
                // gl_FragColor = vec4(vUv, 0., 1.);

                gl_FragColor.a = opacity;
                if (!showExtensionSupport && !` + highlighted + /*glsl */`) {
                    vec4 visualization = texture(displayTexture, vUv);
                    gl_FragColor.a = clamp(visualization.a, 0., 1.);
                    if (bounceMode == RIPPLE && visualization.a < 0.) {
                        gl_FragColor.a = clamp(-visualization.a * 10., 0., 1.);
                    } else if (visualization.a > 0.) {
                        gl_FragColor.rgb = visualization.a >= 10. ?
                            mix(RED, GREEN, getBounceScore(vWorldPos)).rgb : visualization.rgb;
                    }
                }
                if (showShadow) {
                    vec3 fragToOther = otherActorPosition - vWorldPos;
                    vec3 normalizedVNormal = normalize(vNormal);
                    vec3 projection = otherActorPosition - dot(fragToOther, normalizedVNormal)*normalizedVNormal;
                    float l = length(projection - vWorldPos);
                    float shadowIntensity = pow(max(0.,1.-l),30.);
                    gl_FragColor = (1.-shadowIntensity)*gl_FragColor + shadowIntensity*vec4(0., 0., 0., 1.);
                    float shadowRadiusExt = .06;
                    float shadowRadiusIn = .04;
                    if (l <= shadowRadiusExt && l >= shadowRadiusIn ) gl_FragColor = vec4(1., 1., 0., 1.);
                }
                // gl_FragColor = vec4(1., 0., 0., 1.);

                vec4 metaDataColor = texture(metaDataTexture, vUv*surfaceScaling.xy + vec2(0, -1.) * surfaceScaling.xy + vec2(0., 1.));
                if(metaDataColor.a > 0.1) gl_FragColor = metaDataColor;
                if (isInMarker(vWorldPos)) gl_FragColor = vec4(1., 0., 0., 1.);
                if (!showExtensionSupport && !` + highlighted + /*glsl */` && gl_FragColor.a <= 0.) discard;

                // gl_FragColor = vec4(1., 0., 0., 1.);


                    `
            );
            this.shader = shader;
            this.surface.material.userData.shader = shader;

        };

        this.surface.material.userData.surfaceEffects = true;


        this.surface.material.needsUpdate = true;

        this.#initTexturePass();
    }

    setOtherActor(actor) {
        this.otherActor = actor;
        this.otherActor.userData.speed = this.prevSpeed;
    }

    setSupportVisible(visible) {
        this.supportVisibility.value = visible;
    }


    #initTexturePass() {
        const planeGeometry = new PlaneGeometry(tableDimensions.depth, tableDimensions.width).rotateX(-Math.PI / 2);
        const rtA = new WebGLRenderTarget(window.innerWidth, window.innerHeight, {
            type: FloatType,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            format: RGBAFormat,
        });

        const rtB = new WebGLRenderTarget(window.innerWidth, window.innerHeight, {
            type: FloatType,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            format: RGBAFormat,
        });


        this.currentRenderingTarget = rtA;
        this.previousRenderingTarget = rtB;

        this.texturePassMaterial = new ShaderMaterial({
            // transparent: true,
            uniforms: {
                otherActorPosition: { value: new Vector3() },
                prevotherActorPosition: { value: new Vector3() },
                lineDirection: { value: new Vector3() },
                lineStroke: { value: .02 },
                bounced: { value: false },
                previousTexture: { value: null },
                bounceMode: { value: config.params.visualizations.bounce },
                showTrace: { value: false }
            },
            vertexShader: /*glsl */ `
                out vec3 vPos;
                out vec2 vUv;
                out vec3 vNormal;
                void main() {
                    vPos = (modelMatrix * vec4(position, 1.0)).xyz;
                    // vPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
                    vUv = uv;
                    vNormal = normalize(mat3(modelMatrix) * normal);
                    // vNormal = vec3(0., 0., 1.);
                    gl_Position = vec4(uv*2.-1., 0., 1.);
                    // gl_Position = vec4(uv*2.-1., 0., 1.);

                }
            `,
            fragmentShader: /*glsl */ `
                in vec3 vPos;
                in vec2 vUv;
                in vec3 vNormal;
                uniform vec3 otherActorPosition;
                uniform vec3 prevotherActorPosition;
                uniform vec3 lineDirection;
                uniform sampler2D previousTexture;
                uniform float lineStroke;
                uniform bool bounced;
                uniform int bounceMode;
                uniform bool showTrace;
                
                const float contactRadius = .025;

                `+ getShaderConstantsFromEnum(BounceModes) + /*glsl */`

                #define sqrt_2_PI 2.50662827
                float gaussian_distribution(float x, float mean, float std) {
                    return exp(-(x - mean) * (x - mean) / (2. * std * std)) / (std * sqrt_2_PI);
                }
                vec3 project(vec3 X) {
                    // vec3 fragToOther = otherActorPosition - vWorldPos;
                    // vec3 normalizedVNormal = normalize(vNormal);
                    // vec3 projection = otherActorPosition - dot(fragToOther, normalizedVNormal)*normalizedVNormal;

                    vec3 fragToX = X - vPos;
                    vec3 normalizedVNormal = normalize(vNormal);
                    // normalizedVNormal = vec3(1., 0., 0.);
                    return X - dot(fragToX, normalizedVNormal)*normalizedVNormal;
                }

                
                void main() {
                    // gl_FragColor = vec4(vUv, 0., 1.);
                    // return;
                    vec3 projectionPrev = project(prevotherActorPosition);
                    vec3 projectionCurr = project(otherActorPosition);

                    vec3 line = projectionCurr - projectionPrev; //P1P2
                    float lineLengthSq = dot(line, line);
                    vec3 diffToPrev = vPos - projectionPrev; //P1X
                    float distToPrevSq = dot(diffToPrev, diffToPrev); // ||P1X||²
                    
                    bool isInLine = false;
                    
                    // Only check line intersection if line has meaningful length
                    if (lineLengthSq > 0.0001 && lineLengthSq <= 1.*1./*TODO prendre en compte le temps */) {
                        vec3 lineDir = normalize(line);
                        float coordinateOnLine = dot(diffToPrev, lineDir); // P1X . d
                        float lengthProjOnLineSq = coordinateOnLine*coordinateOnLine; // (P1X . d)²
                        bool isAfterPrevotherActor = coordinateOnLine >= 0.; // P1X . d >= 0
                        bool isBeforeotherActor = lengthProjOnLineSq <= lineLengthSq; // (P1X . d)² <= ||P1P2||²
                        bool isInRadius = distToPrevSq - lengthProjOnLineSq <= lineStroke*lineStroke*4.; // ||P1X||² - (P1X . d)² <= r²
                        isInLine = isAfterPrevotherActor && isBeforeotherActor && isInRadius;
                    }
                    
                    gl_FragColor = texture(previousTexture, vUv); //vec2(0.0, 0.002) to have moving effect
                    if (bounceMode != HEATMAP && gl_FragColor.a <= 10.) gl_FragColor.a *= 0.97;
                    // isInLine = length(vPos - vec3(0.75, 0.5, 0.5)) <= 1.5;
                    if (isInLine && showTrace) {
                        gl_FragColor = vec4(0., 1., 1., 1.);
                    }
                    if (bounced && bounceMode != NONE) {
                        vec3 diff = vPos - projectionCurr;
                        float diffSq = dot(diff, diff);
                        if (bounceMode == RIPPLE) {
                            if (diffSq <= .1) {
                                gl_FragColor = vec4(diff, -.1);
                            }
                            return;
                        }
                        if (bounceMode == COLOR || bounceMode == COLOR_TEMP) {
                            if (diffSq <= contactRadius/14. && bounceMode == COLOR) gl_FragColor = vec4(1., 0., 1., 11.);
                            if (diffSq <= contactRadius && gl_FragColor.a <= 10.) gl_FragColor = vec4(1., 0., 1., 2.);
                            return;
                        }
                        
                        if (bounceMode == HEATMAP) {
                            // if (diffSq <= contactRadius) gl_FragColor += vec4(0.1, 0., 0.1, 0.1); //TODO ajouter avec ponderation gaussienne par rapport à la distance, et else changer alpha quand même.
                            //TODO vérifier la méthode de alpha blending
                            gl_FragColor += gaussian_distribution(sqrt(diffSq), 0., 0.2) * vec4(0.1, 0., 0.1, 0.1);
                        }

                        // gl_FragColor = vec4(1.);
                        // return;
                    }
                    // gl_FragColor.a = 0.;
                }
            `
        });


        // Use the same geometry as the surface for the texture-pass mesh.
        // Clone it so the surface and the texture-pass mesh do not share the same geometry instance.
        const texturePassGeometry = this.surface.geometry.clone();
        this.texturePassQuad = new Mesh(texturePassGeometry, this.texturePassMaterial);
        this.texturePassQuad.frustumCulled = false;
        this.texturePassQuad.material.side = DoubleSide;

        this.surface.getWorldPosition(this.texturePassQuad.position);
        this.surface.getWorldQuaternion(this.texturePassQuad.quaternion);

        this.texturePassScene = new Scene();
        this.texturePassScene.add(this.texturePassQuad);
        this.texturePassCamera = new Camera();

        if (this.shader) this.shader.uniforms.surfaceScaling.value = this.texturePassQuad.scale;


        // const debug = this.texturePassQuad.clone();
        // debug.material = new MeshPhongMaterial({ color: 0xff0000 });
        // debug.material.needsUpdate = true;
        // if (this.originalActor.name == "Wall") {
        //     console.log("surface name : " + JSON.stringify(texturePassGeometry));
        //     const r = new Quaternion();
        //     const d = new Vector3();
        //     console.log("rot : " + JSON.stringify(this.surface.quaternion));
        //     this.surface.getWorldDirection(d);
        //     this.surface.getWorldQuaternion(r);
        //     console.log("world rot : " + JSON.stringify(d));
        //     config.scene.add(debug);
        //     // this.surface.visible = false;
        // }
    }

    #updateTextureQuad() {
        const anchorObject = sport.isProxyExtension(this.surface) ?
            sport.getSurfaceForEffects(sport.getActorFromProxyExtension(this.surface)) :
            this.surface;

        this.texturePassQuad.scale.copy(this.surface.scale);
        anchorObject.getWorldScale(this.texturePassQuad.scale);
        anchorObject.getWorldQuaternion(this.texturePassQuad.rotation);
        anchorObject.getWorldPosition(this.texturePassQuad.position);

        this.shader.uniforms.surfaceScaling.value = this.texturePassQuad.scale;
        // if (!sport.isProxyExtension(this.surface)) this.surface.getWorldPosition(this.texturePassQuad.position);
    }
    #texturePass(dt) {
        if (!this.shader) return;

        this.#updateTextureQuad();


        this.otherActor.getWorldPosition(this.otherActorPos);
        this.speed.subVectors(this.otherActorPos, this.prevPos).divideScalar(dt);
        // this.texturePassQuad.material.uniforms.otherActorPosition.value.x = this.otherActorPos.x;
        // this.texturePassQuad.material.uniforms.otherActorPosition.value.z = this.otherActorPos.z;
        this.texturePassQuad.material.uniforms.otherActorPosition.value.copy(this.otherActorPos);
        // this.shader.uniforms.otherActorPosition.value.x = this.otherActorPos.x;
        // this.shader.uniforms.otherActorPosition.value.z = this.otherActorPos.z;
        this.shader.uniforms.otherActorPosition.value.copy(this.otherActorPos);
        // this.texturePassQuad.material.uniforms.prevotherActorPosition.value.x = this.prevPos.x;
        // this.texturePassQuad.material.uniforms.prevotherActorPosition.value.z = this.prevPos.z;
        this.texturePassQuad.material.uniforms.prevotherActorPosition.value.copy(this.prevPos);
        // this.tmp1.copy(this.otherActorPos).sub(this.prevPos).normalize();
        this.tmpvec3.copy(this.texturePassQuad.material.uniforms.otherActorPosition.value);
        this.tmpvec3.sub(this.texturePassQuad.material.uniforms.prevotherActorPosition.value);
        this.tmpvec3.normalize();
        this.texturePassQuad.material.uniforms.lineDirection.value.copy(this.tmpvec3);

        // this.texturePassQuad.material.uniforms.bounced.value = this.prevSpeed.y < 0 && this.speed.y > 0;
        if (this.contactCondition) {
            const bounced = this.contactCondition({
                prevPos: this.prevPos,
                pos: this.otherActorPos,
                speed: this.speed,
                prevSpeed: this.prevSpeed,
                surface: this.surface,
                mesh: this.originalActor
            });
            this.texturePassQuad.material.uniforms.bounced.value = bounced;
            if (this.bounceMode == BounceModes.EXPLOSION) {
                this.texturePassQuad.material.uniforms.bounced.value = false;
                if (bounced) startExplosion(this.otherActorPos, 0.2, { particleSize: 0.2, duration: 0.8 });
            }
        }

        // if (this.texturePassQuad.material.uniforms.bounced.value && (this.bounceMode != BounceModes.NONE)) console.log("BOUNCED : " + this.otherActor.name);

        this.texturePassQuad.material.uniforms.previousTexture.value = this.previousRenderingTarget.texture;
        config.renderer.setRenderTarget(this.currentRenderingTarget);
        if (![BounceModes.NONE, BounceModes.EXPLOSION].includes(this.bounceMode) ||
            this.showTrace
        ) {
            config.renderer.render(this.texturePassScene, config.camera);
        }
        // config.renderer.setRenderTarget(null);
        this.shader.uniforms.displayTexture.value = this.currentRenderingTarget.texture;
        [this.previousRenderingTarget, this.currentRenderingTarget] = [this.currentRenderingTarget, this.previousRenderingTarget];

        this.prevPos.copy(this.otherActorPos);
        if (this.speed.dot(this.speed) >= .01) this.prevSpeed.copy(this.speed);

    }

    #cleanTextures() {
        if (!config.renderer) return;
        const previousClearColor = new Color();
        config.renderer.getClearColor(previousClearColor);
        const previousClearAlpha = config.renderer.getClearAlpha();

        const clearTarget = (target) => {
            if (!target) return;
            config.renderer.setClearColor(0x000000, 0);
            config.renderer.setRenderTarget(target);
            config.renderer.clear(true, true, true);
            config.renderer.setRenderTarget(null);
        };

        clearTarget(this.currentRenderingTarget);
        clearTarget(this.previousRenderingTarget);

        config.renderer.setClearColor(previousClearColor, previousClearAlpha);

        // if (this.shader) {
        //     this.shader.uniforms.displayTexture.value = null;
        // }

        // if (this.texturePassQuad?.material?.uniforms) {
        //     this.texturePassQuad.material.uniforms.previousTexture.value = null;
        // }
    }

    #updateProjections() {
        let projectionInstantaneousEnabled = false;
        this.prevShowTrace = this.texturePassQuad.material.uniforms.showTrace.value;
        this.showTrace = false;

        this.relationships.get(SportActorInterationTypes.PROJECTION).forEach(projectionRelationship => {
            if (projectionRelationship.params.instantaneous.value) {
                projectionInstantaneousEnabled = true;
                this.otherActor = projectionRelationship.actor2;
            }
            if (projectionRelationship.params.trace.value) {
                this.showTrace = true;
                this.otherActor = projectionRelationship.actor2;
            }

        });
        // if (this.originalActor.name == "Proxy") console.log("other actor : " + this.otherActor.name);
        if (this.shader) this.shader.uniforms.showShadow.value = projectionInstantaneousEnabled;
        this.texturePassQuad.material.uniforms.showTrace.value = this.showTrace;
        if (this.showTrace != this.prevShowTrace) this.#cleanTextures();
    }

    #updateContacts() {
        const prevBouceMode = this.bounceMode;
        this.bounceMode = BounceModes.NONE;
        this.relationships.get(SportActorInterationTypes.CONTACT).forEach(contactRelationship => {
            if (contactRelationship.params.bounce.value != BounceModes.NONE) {
                this.bounceMode = contactRelationship.params.bounce.value;
                if (prevBouceMode != this.bounceMode) this.#cleanTextures();
                this.otherActor = contactRelationship.actor2;
                this.contactCondition = contactRelationship.contactCondition;
            }
        });
        this.texturePassQuad.material.uniforms.bounceMode.value = this.bounceMode;
        if (this.shader) this.shader.uniforms.bounceMode.value = this.bounceMode;
        if (prevBouceMode != this.bounceMode) this.#cleanTextures();
    }

    #updateInformations(dt) {
        const relationships = this.relationships.get(SportActorInterationTypes.METADATA);
        relationships.forEach(relationship => {
            if (relationship.params.glyph.value !== GlyphModes.ARROW ||
                relationship.params.metaData.value !== MetaDataModes.SPEED) this.metadataSpeeds.delete(relationship);
        });
        const active = relationships.filter(relationship => relationship.params.metaData.value !== MetaDataModes.NONE);
        if (!active.length) {
            if (this.canvasTextTexture.text) this.canvasTextTexture.setText("");
            return;
        }
        const otherActor = this.otherActor;
        active.forEach(relationship => this.#updateMetaDataRelationship(relationship, dt));
        this.otherActor = otherActor;
    }

    update(t, dt) {
        // if (this.projectionRelationship) {
        //     if (this.shader) this.shader.uniforms.showShadow.value = this.projectionRelationship.params.instantaneous.value;
        //     const prevTraceValue = this.texturePassQuad.material.uniforms.showTrace.value;
        //     this.texturePassQuad.material.uniforms.showTrace.value = this.projectionRelationship.params.trace.value;
        //     if (this.texturePassQuad.material.uniforms.showTrace.value != prevTraceValue) this.#cleanTextures();
        // }
        // if (this.bounceRelationship) {
        //     const prevBounceMode = this.bounceMode;
        //     this.bounceMode = this.bounceRelationship.params.bounce.value;
        //     if (prevBounceMode != this.bounceMode) this.#cleanTextures();
        //     this.texturePassQuad.material.uniforms.bounceMode.value = this.bounceMode;
        //     if (this.shader) this.shader.uniforms.bounceMode.value = this.bounceMode;
        // }
        // if (this.metaDataRelationship) {
        //     this.#updateMetaDataRelationship();
        // }
        this.#updateProjections();
        this.#updateContacts();
        this.#updateInformations(dt);
        if (config.paused) return;
        this.#texturePass(dt);
        if (this.shader) this.shader.uniforms.uTime.value = t;
        // else console.log("shader does not exist");
    }

    /**
     * 
     * @param {SportActorRelationship} informationRelationship 
     */
    #updateMetaDataRelationship(informationRelationship, dt) {
        this.otherActor = informationRelationship.actor2;
        const mode = informationRelationship.params.metaData.value;
        const glyph = informationRelationship.params.glyph.value;
        let value, unit;
        if (glyph === GlyphModes.ARROW && mode === MetaDataModes.SPEED) {
            let sample = this.metadataSpeeds.get(informationRelationship);
            if (!sample) {
                sample = { position: this.otherActor.getWorldPosition(new Vector3()), velocity: new Vector3() };
                this.metadataSpeeds.set(informationRelationship, sample);
            }
            const position = this.otherActor.getWorldPosition(this.metadataDirection);
            if (!config.paused && dt > 0) sample.velocity.subVectors(position, sample.position).multiplyScalar(3.6 / dt);
            sample.position.copy(position);
            value = sample.velocity;
            unit = "km/h";
        } else {
            ({ value, unit } = MetaDataValueFromModeAndActor.get(mode)(this.otherActor));
        }
        if (informationRelationship.params.metaData.value == MetaDataModes.SCORE) {
            console.log("SCORE METADATA : " + value + ", actor name : " + this.otherActor.name + ", userdata score : " + this.otherActor.userData.score);
        }
        let val = value;
        if (val === undefined) return;

        switch (glyph) {
            case GlyphModes.TEXT:
                this.otherActor = informationRelationship.actor2;
                if (val.isVector3) val = val.length();
                // console.log("val : " + JSON.stringify(value));
                // val = this.speed.length(); // TODO ça devrait degager, le haut devrait suffire, pourquoi le haut n'est pas bon ?
                if (typeof (val) === "number") val = Math.round(val * 10) / 10;
                this.canvasTextTexture.setText("" + val + "" + unit);
                break;
            case GlyphModes.ARROW:
                if (!val.isVector3) {
                    this.canvasTextTexture.setText("Arrow requires position or speed");
                    break;
                }
                this.metadataDirection.copy(val);
                if (informationRelationship.params.metaData.value === MetaDataModes.POSITION && this.otherActor.parent) {
                    this.metadataDirection.applyQuaternion(this.otherActor.parent.getWorldQuaternion(this.metadataRotation));
                }
                this.canvasTextTexture.setArrow(projectVectorOnSurface(this.metadataDirection, this.surface), val.length(), unit);
                break;
            default:
                break;
        }
    }

    /**
     * 
     * @param {SportActorRelationship} relationship 
     */
    addRelationship(relationship) {
        this.relationships.get(relationship.type).push(relationship);
    }
}