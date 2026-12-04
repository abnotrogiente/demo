import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three';
import { ScreenSpace } from './screenSpace.js';

test('direct selection prioritizes screen-space objects and falls back to the main scene', {
    skip: !nodeModule.registerHooks && 'Node module hooks are unavailable',
}, async () => {
    const listeners = {};
    const canvas = {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
        addEventListener: (type, listener) => { listeners[type] = listener; },
        removeEventListener() {},
    };
    const scene = new Scene();
    const camera = new PerspectiveCamera(60, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const screenSpace = new ScreenSpace();
    const world = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial());
    const overlay = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial());
    world.position.z = -2;
    overlay.position.z = -1;
    world.userData.display = overlay.userData.display = true;
    scene.add(world);
    scene.updateMatrixWorld(true);
    screenSpace.add(overlay, 1);
    const sport = {
        actors: [world, overlay], actorsNoBoundingBox: [world, overlay], screenSpace,
        isDisplayed: actor => actor.userData.display,
        setExtensionSupportHighlight() {},
    };
    globalThis.__screenInteractionMocks = {
        sport, config: { scene, camera, renderer: { domElement: canvas, compile() {} } },
    };
    const mocks = {
        './config': 'export const config = globalThis.__screenInteractionMocks.config;',
        './sport': 'export const sport = globalThis.__screenInteractionMocks.sport;',
        './manipulation': 'export const referentMover = {};',
        './selectionPanelUI': 'export function createAuthoringToolbar() { return { dispose() {} }; }',
    };
    const hooks = nodeModule.registerHooks({
        resolve(specifier, context, nextResolve) {
            if (context.parentURL?.endsWith('/table-tennis/editor.js') && mocks[specifier]) {
                return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
            }
            return nextResolve(specifier, context);
        },
    });

    try {
        const { ObjectSelector } = await import('./editor.js');
        const selector = new ObjectSelector();
        selector.updateObjectShaders();
        selector.requestSelection(() => true, () => {});
        listeners.mousemove({ clientX: 50, clientY: 50 });
        assert.equal(selector.preSelectedMesh, overlay);
        overlay.userData.display = false;
        listeners.mousemove({ clientX: 50, clientY: 50 });
        assert.equal(selector.preSelectedMesh, world);
        selector.dispose();
    } finally {
        hooks.deregister();
        delete globalThis.__screenInteractionMocks;
    }
});

test('transform controls use the camera and scene of the selected object', {
    skip: !nodeModule.registerHooks && 'Node module hooks are unavailable',
}, async () => {
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const screenSpace = new ScreenSpace();
    const world = new Mesh(new PlaneGeometry(), new MeshBasicMaterial());
    const overlay = new Mesh(new PlaneGeometry(), new MeshBasicMaterial());
    scene.add(world);
    screenSpace.add(overlay, 1);
    class TransformControls {
        constructor() { this.helper = new Scene(); }
        setSpace() {}
        addEventListener() {}
        getHelper() { return this.helper; }
        attach(object) { this.object = object; }
        detach() { this.object = null; }
        setMode(mode) { this.mode = mode; }
    }
    globalThis.__screenMoverMocks = {
        sport: { screenSpace }, config: { scene, camera, renderer: { domElement: {} } }, TransformControls,
    };
    const mocks = {
        './config': 'export const config = globalThis.__screenMoverMocks.config;',
        './sport': 'export const sport = globalThis.__screenMoverMocks.sport;',
        'three/examples/jsm/Addons.js': 'export const TransformControls = globalThis.__screenMoverMocks.TransformControls;',
    };
    const hooks = nodeModule.registerHooks({
        resolve(specifier, context, nextResolve) {
            if (context.parentURL?.endsWith('/table-tennis/manipulation.js') && mocks[specifier]) {
                return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
            }
            return nextResolve(specifier, context);
        },
    });
    try {
        const { ReferentMover } = await import('./manipulation.js');
        const mover = new ReferentMover();
        for (const mode of ['translate', 'rotate', 'scale']) {
            mover.setControl(overlay, mode);
            assert.equal(mover.transformControls.camera, screenSpace.camera);
            assert.equal(mover.transformControls.helper.parent, screenSpace.scene);
            assert.equal(mover.transformControls.object, overlay);
            assert.equal(mover.transformControls.mode, mode);
        }
        mover.setControl(world, 'translate');
        assert.equal(mover.transformControls.camera, camera);
        assert.equal(mover.transformControls.helper.parent, scene);
        mover.end();
    } finally {
        hooks.deregister();
        delete globalThis.__screenMoverMocks;
    }
});
