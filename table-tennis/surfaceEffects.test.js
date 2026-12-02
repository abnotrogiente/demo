import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { Color, HalfFloatType, Mesh, MeshPhongMaterial, PlaneGeometry, Vector3 } from 'three';

test('surface effects render independent relationships and release their resources', {
    skip: !nodeModule.registerHooks && 'Node module hooks are unavailable',
}, async () => {
    const calls = [];
    const draws = [];
    const ctx = {};
    for (const name of ['clearRect', 'fillText', 'beginPath', 'arc', 'fill', 'moveTo', 'lineTo',
        'stroke', 'save', 'restore', 'translate', 'scale', 'fillRect']) {
        ctx[name] = (...args) => draws.push([name, ...args]);
    }
    const previousDocument = globalThis.document;
    const previousWindow = globalThis.window;
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    globalThis.window = { innerWidth: 32, innerHeight: 32 };
    const renderer = {
        target: null,
        clearColor: new Color(0x123456),
        clearAlpha: 0.5,
        getRenderTarget() { return this.target; },
        setRenderTarget(target) { this.target = target; },
        getClearColor(color) { return color.copy(this.clearColor); },
        getClearAlpha() { return this.clearAlpha; },
        setClearColor(color, alpha) { this.clearColor.set(color); this.clearAlpha = alpha; },
        clear() {},
        render(scene) {
            const uniforms = scene.children[0].material.uniforms;
            if (uniforms.otherActorPosition) {
                calls.push({
                    position: uniforms.otherActorPosition.value.clone(),
                    previous: uniforms.previousActorPosition.value.clone(),
                    mode: uniforms.bounceMode.value,
                    trace: uniforms.showTrace.value,
                    bounced: uniforms.bounced.value,
                });
            }
        },
    };
    const config = { renderer, paused: false };
    const sport = {
        getSurfaceForEffects: actor => actor,
        isProxyExtension: () => false,
    };
    const explosions = [];
    globalThis.__surfaceEffectsMocks = { config, sport, explosions };
    const mocks = {
        './config': `export const config = globalThis.__surfaceEffectsMocks.config;
            export function getShaderConstantsFromEnum(e) {
                return Object.entries(e).map(([key, value]) => '#define ' + key + ' ' + value + '\\n').join('');
            }`,
        './sport': 'export const sport = globalThis.__surfaceEffectsMocks.sport;',
        './explosion': 'export function startExplosion(position) { globalThis.__surfaceEffectsMocks.explosions.push(position.clone()); }',
    };
    const hooks = nodeModule.registerHooks({
        resolve(specifier, context, nextResolve) {
            if (context.parentURL?.includes('/table-tennis/') && mocks[specifier]) {
                return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
            }
            if (context.parentURL?.includes('/table-tennis/') && /^\.\/[^.]+$/.test(specifier)) {
                return nextResolve(`${specifier}.js`, context);
            }
            return nextResolve(specifier, context);
        },
    });
    try {
        const { SurfaceEffects } = await import('./surfaceEffects.js');
        const { BounceModes, GlyphModes, MetaDataModes, SportActorInterationTypes: Types } = await import('./constants.js');
        const surface = new Mesh(new PlaneGeometry(2, 2), new MeshPhongMaterial());
        const actors = Array.from({ length: 11 }, (_, i) => {
            const actor = new Mesh();
            actor.name = `Actor ${i}`;
            actor.position.set(i, 0, 0);
            return actor;
        });
        const effects = new SurfaceEffects(surface);
        globalThis.window.innerWidth = 3840;
        globalThis.window.innerHeight = 2160;
        const target = effects.layers.createTarget();
        assert.deepEqual([target.width, target.height, target.texture.type], [1024, 576, HalfFloatType]);
        target.dispose();
        globalThis.window.innerWidth = 32;
        globalThis.window.innerHeight = 32;
        const projection = actor => ({
            actor2: actor, type: Types.PROJECTION,
            params: { instantaneous: { value: true }, trace: { value: true } },
        });
        const projections = actors.map(projection);
        projections.forEach(relationship => effects.addRelationship(relationship));
        for (let i = 0; i < 20; i++) {
            const inactive = projection(actors[0]);
            inactive.params.instantaneous.value = false;
            inactive.params.trace.value = false;
            effects.addRelationship(inactive);
        }
        assert.equal(effects.projectionCapacity, 1);
        const contactCalls = [];
        const contact = (actor, mode) => ({
            actor2: actor, type: Types.CONTACT, params: { bounce: { value: mode } },
            contactCondition: ({ pos, prevPos, speed, prevSpeed }) => {
                contactCalls.push([pos.clone(), prevPos.clone(), speed.clone(), prevSpeed.clone()]);
                return speed.x > 0;
            },
        });
        const first = contact(actors[0], BounceModes.HEATMAP);
        const second = contact(actors[1], BounceModes.RIPPLE);
        const explosion = contact(actors[2], BounceModes.EXPLOSION);
        [first, second, explosion].forEach(relationship => effects.addRelationship(relationship));
        const metadata = actors.slice(0, 2).map(actor => ({
            actor2: actor, type: Types.METADATA,
            params: { metaData: { value: MetaDataModes.SPEED }, glyph: { value: GlyphModes.TEXT } },
        }));
        metadata.forEach(relationship => effects.addRelationship(relationship));

        const shader = {
            uniforms: {},
            vertexShader: '#include <common>\n#include <worldpos_vertex>',
            fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <opaque_fragment>',
        };
        surface.material.onBeforeCompile(shader);
        effects.update(0, 1);
        assert.equal(shader.uniforms.numProjections.value, 11);
        assert.deepEqual(shader.uniforms.otherActorPositions.value.map(position => position.x),
            actors.map(actor => actor.position.x));
        assert.equal(calls.length, 13);
        assert.equal(effects.layers.layers.size, 13);
        assert.equal(effects.samples.get(actors[0]).speed.length(), 0);
        const alternateShader = {
            uniforms: {},
            vertexShader: '#include <common>\n#include <worldpos_vertex>',
            fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <opaque_fragment>',
        };
        surface.material.onBeforeCompile(alternateShader);
        assert.match(alternateShader.fragmentShader, /otherActorPositions\[11\]/);
        assert.equal(alternateShader.uniforms.displayTexture, shader.uniforms.displayTexture);
        assert.equal(alternateShader.uniforms.rippleTexture, shader.uniforms.rippleTexture);
        assert.equal(alternateShader.uniforms.surfaceScaling, shader.uniforms.surfaceScaling);
        assert.equal(alternateShader.uniforms.uTime, shader.uniforms.uTime);
        assert.ok(draws.some(draw => draw[0] === 'fillText' && draw[1] === 'Actor 0: 0km/h'));
        assert.ok(draws.some(draw => draw[0] === 'fillText' && draw[1] === 'Actor 1: 0km/h'));
        assert.ok(draws.some(draw => draw[0] === 'scale' && draw[1] === 0.5 && draw[2] === 0.5));

        calls.length = 0;
        actors[0].position.x += 2;
        actors[1].position.x += 3;
        actors[2].position.x += 4;
        effects.update(1, 1);
        assert.equal(calls.filter(call => call.trace).length, 11);
        assert.deepEqual(calls.filter(call => call.mode !== BounceModes.NONE).map(call => [call.mode, call.position.x, call.bounced]),
            [[BounceModes.HEATMAP, 2, true], [BounceModes.RIPPLE, 4, true]]);
        assert.deepEqual(contactCalls.slice(-3).map(([pos, previous, speed]) => [pos.x, previous.x, speed.x]),
            [[2, 0, 2], [4, 1, 3], [6, 2, 4]]);
        assert.deepEqual(explosions.map(position => position.x), [6]);
        assert.ok(draws.some(draw => draw[0] === 'fillText' && draw[1] === 'Actor 0: 7.2km/h'));
        assert.ok(draws.some(draw => draw[0] === 'fillText' && draw[1] === 'Actor 1: 10.8km/h'));

        const retained = effects.layers.layers.get(second);
        const trace = effects.layers.layers.get(projections[0]);
        first.params.bounce.value = BounceModes.COLOR;
        effects.update(2, 1);
        assert.equal(effects.layers.layers.get(first).mode, BounceModes.COLOR);
        assert.equal(effects.layers.layers.get(projections[0]), trace);
        assert.equal(effects.layers.layers.get(second), retained);
        metadata[1].params.glyph.value = GlyphModes.ARROW;
        actors[1].position.x += 1;
        effects.update(3, 1);
        assert.ok(draws.some(draw => draw[0] === 'stroke'));
        let disposed = false;
        effects.layers.layers.get(first).read.addEventListener('dispose', () => { disposed = true; });
        first.params.bounce.value = BounceModes.NONE;
        config.paused = true;
        const contactCount = contactCalls.length;
        effects.update(4, 1);
        assert.equal(contactCalls.length, contactCount);
        assert.equal(disposed, true);
        assert.equal(effects.layers.layers.get(second), retained);
        assert.equal(renderer.target, null);
        assert.equal(renderer.clearColor.getHex(), 0x123456);
        assert.equal(renderer.clearAlpha, 0.5);

        effects.removeRelationship(second);
        assert.equal(effects.layers.layers.has(second), false);
        let retainedDisposed = false;
        const remaining = effects.layers.layers.get(projections[0]);
        remaining.read.addEventListener('dispose', () => { retainedDisposed = true; });
        projections.forEach(relationship => { relationship.params.trace.value = false; });
        effects.update(5, 1);
        assert.equal(retainedDisposed, true);
        assert.equal(effects.layers.layers.size, 0);
        assert.equal(effects.layers.composites.size, 0);
        assert.equal(effects.displayTexture.value, effects.layers.blank);
        assert.equal(effects.rippleTexture.value, effects.layers.blank);
        effects.dispose();
        surface.geometry.dispose();
        surface.material.dispose();
    } finally {
        hooks.deregister();
        globalThis.document = previousDocument;
        globalThis.window = previousWindow;
        delete globalThis.__surfaceEffectsMocks;
    }
});
