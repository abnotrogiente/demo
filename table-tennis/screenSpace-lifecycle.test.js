import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';

class Element {
    constructor() {
        this.children = [];
        this.style = {};
        this.attributes = {};
    }
    appendChild(child) { this.children.push(child); child.parentElement = this; return child; }
    append(...children) { children.forEach(child => this.appendChild(child)); }
    replaceChildren() { this.children = []; }
    setAttribute(name, value) { this.attributes[name] = value; }
    remove() { this.parentElement.children = this.parentElement.children.filter(child => child !== this); }
}

function click(element, label) {
    if (element.textContent === label && element.onclick) {
        element.onclick();
        return true;
    }
    return element.children.some(child => click(child, label));
}

test('screen-space extensions restore their original pose and survive edits and cleanup', {
    skip: !nodeModule.registerHooks && 'Node module hooks are unavailable',
}, async () => {
    const scene = new Scene();
    const owner = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    owner.name = 'Ball';
    scene.add(owner);
    const config = {
        scene, camera: new PerspectiveCamera(),
        videoObject: { init: async () => {}, webcamVideo: {}, duration: 1 },
        players: { setVideo() {} }, cvHelper: { init: async () => {} },
        physics: { deleteBody() {} }, params: {}, paused: true,
    };
    class SurfaceEffects {
        constructor(actor) { this.surface = actor; }
        addRelationship() {}
        removeRelationship() {}
        setGeometry() {}
        setSupportVisible() {}
        update() {}
        dispose() {}
    }
    class ObjectSelector {
        updateObjectShaders() {}
        forgetActor() {}
        dispose() {}
    }
    globalThis.__screenSpaceMocks = { config, SurfaceEffects, ObjectSelector };
    const mocks = {
        './config': 'export const config = globalThis.__screenSpaceMocks.config; export function configureSelector() {}',
        './surfaceEffects': 'export const SurfaceEffects = globalThis.__screenSpaceMocks.SurfaceEffects;',
        './volumeEffects': 'export class VolumeEffects {}',
        './editor': 'export const ObjectSelector = globalThis.__screenSpaceMocks.ObjectSelector;',
        './tableEffects': 'export class TableEffects {}',
        './utils': 'export async function parseCsv() { return []; }',
        './video': 'export class Video {}',
        './physics': 'export class Physics {}',
        './asset-loader': 'export async function loadAsset() {}',
    };
    const hooks = nodeModule.registerHooks({
        resolve(specifier, context, nextResolve) {
            if (context.parentURL?.endsWith('/table-tennis/sport.js') && mocks[specifier]) {
                return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
            }
            if (context.parentURL?.includes('/table-tennis/') && /^\.\/[^.]+$/.test(specifier)) {
                return nextResolve(`${specifier}.js`, context);
            }
            return nextResolve(specifier, context);
        },
    });
    try {
        const { sport } = await import('./sport.js');
        const { ReferentsCharacteristics: C } = await import('./constants.js');
        await sport.set({ children: { Ball: { mesh: 'Ball', dimensions: { radius: 0.5 } } }, relationships: [] });
        const extension = sport.createExtension(owner, 'Inflated');
        extension.position.set(2, 3, 4);
        extension.rotation.set(0.1, 0.2, 0.3);
        extension.scale.set(1, 2, 1);
        extension.updateMatrix();
        extension.matrixAutoUpdate = false;
        const original = {
            parent: extension.parent, position: extension.position.clone(), rotation: extension.rotation.clone(),
            scale: extension.scale.clone(), matrix: extension.matrix.clone(),
        };
        sport.setCharacteristic(extension, C.SCREEN_SPACE, true);
        assert.equal(extension.parent, sport.screenSpace.scene);
        // Inflated geometry is 3 units across and is scaled twice in Y.
        assert.equal(sport.screenSpace.actors.get(extension), 6);
        assert.ok(extension.position.distanceTo(new Vector3(9, 3.6, -9)) < 1e-10);
        const screenPosition = extension.position.clone();
        sport.setCharacteristic(extension, C.SCREEN_SPACE, true);
        assert.ok(extension.position.equals(screenPosition));
        sport.setCharacteristic(extension, C.CAMERA_FACING, true);
        sport.update(0, 0);
        assert.ok(extension.position.equals(screenPosition));
        const snapshot = sport.captureExtensionState(extension);
        sport.setCharacteristic(extension, C.SCREEN_SPACE, false);
        assert.equal(extension.parent, original.parent);
        assert.ok(extension.position.equals(original.position));
        assert.ok(extension.rotation.equals(original.rotation));
        assert.ok(extension.scale.equals(original.scale));
        assert.ok(extension.matrix.equals(original.matrix));
        assert.equal(extension.matrixAutoUpdate, false);
        sport.restoreExtensionState(extension, snapshot);
        assert.equal(extension.parent, sport.screenSpace.scene);
        assert.ok(extension.position.equals(screenPosition));
        sport.discardExtensionState(snapshot);
        sport.removeExtension(extension);
        assert.equal(sport.screenSpace.actors.size, 0);

        const plane = sport.createExtension(owner, 'Plane Extrusion');
        sport.setCharacteristic(plane, C.SCREEN_SPACE, true);
        const planePosition = plane.position.clone();
        sport.applyExtensionPosePreset(plane, 'Label pose');
        assert.ok(plane.position.equals(planePosition));

        const previousDocument = globalThis.document;
        const body = new Element();
        globalThis.document = { body, createElement: () => new Element() };
        try {
            const { createAuthoringToolbar } = await import('./selectionPanelUI.js');
            const selector = {
                cancelSelection() { this.request = null; },
                requestSelection(eligible, onSelect) { this.request = { eligible, onSelect }; },
                select(actor) {
                    assert.ok(this.request.eligible(actor));
                    this.request.onSelect(actor);
                },
            };
            const toolbar = createAuthoringToolbar({ sport, selector, referentMover: {} });
            assert.ok(click(body, 'Extensions'));
            assert.ok(click(body, 'Create extension'));
            selector.select(owner);
            assert.ok(click(body, 'Inflated'));
            const created = sport.extensionsFromActor.get(owner).at(-1);
            const originalParent = created.parent;
            const originalPosition = created.position.clone();
            assert.equal(sport.hasCharacteristic(created, C.SCREEN_SPACE), false);
            assert.ok(click(body, 'Screen Space'));
            assert.ok(click(body, 'ENABLED'));
            assert.equal(sport.hasCharacteristic(created, C.SCREEN_SPACE), true);
            assert.equal(created.parent, sport.screenSpace.scene);
            assert.ok(click(body, 'DISABLED'));
            assert.equal(sport.hasCharacteristic(created, C.SCREEN_SPACE), false);
            assert.equal(created.parent, originalParent);
            assert.ok(created.position.equals(originalPosition));
            assert.ok(click(body, 'ENABLED'));
            assert.ok(click(body, 'OK'));

            assert.ok(click(body, 'Extensions'));
            assert.ok(click(body, 'Edit extension'));
            selector.select(created);
            assert.ok(click(body, 'Characteristics'));
            assert.ok(click(body, 'Screen Space'));
            assert.ok(click(body, 'DISABLED'));
            assert.equal(created.parent, originalParent);
            assert.ok(click(body, 'Cancel'));
            assert.equal(created.parent, sport.screenSpace.scene);
            assert.equal(sport.hasCharacteristic(created, C.SCREEN_SPACE), true);
            toolbar.dispose();
            sport.removeExtension(created);
        } finally {
            globalThis.document = previousDocument;
        }

        sport.setCharacteristic(owner, C.SCREEN_SPACE, true);
        sport.cleanMess();
        assert.equal(owner.parent, scene);
        assert.equal(sport.screenSpace.actors.size, 0);
    } finally {
        hooks.deregister();
        delete globalThis.__screenSpaceMocks;
    }
});
