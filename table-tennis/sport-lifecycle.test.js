import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { BackSide, BoxGeometry, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';

test('extensions are created on demand and scoring cleanup preserves manual extensions', {
    skip: !nodeModule.registerHooks && 'Node module hooks are unavailable',
}, async () => {
    const scene = new Scene();
    const ball = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    ball.name = 'Ball';
    const target = new Mesh(new BoxGeometry(2, 1, 3), new MeshBasicMaterial());
    target.name = 'Target';
    scene.add(ball, target);
    const disposable = () => ({ dispose() {} });
    class SurfaceEffects {
        constructor(actor) {
            this.surface = actor.userData.proxyForSurfaceEffects || actor;
            this.currentRenderingTarget = disposable();
            this.previousRenderingTarget = disposable();
            this.texturePassQuad = { geometry: disposable() };
            this.texturePassMaterial = disposable();
            this.canvasTextTexture = { texture: disposable() };
            this.supportVisible = true;
        }
        addRelationship() {}
        removeRelationship() {}
        setGeometry(geometry) {
            this.texturePassQuad.geometry.dispose();
            this.texturePassQuad.geometry = geometry.clone();
        }
        dispose() {
            this.texturePassQuad.geometry.dispose();
        }
        setSupportVisible(visible) { this.supportVisible = visible; }
    }
    class VolumeEffects {
        constructor() { this.line = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()); scene.add(this.line); }
        addRelationship() {}
        setOtherActor() {}
    }
    class ObjectSelector {
        updateObjectShaders() {}
        forgetActor() {}
        dispose() {}
    }
    const config = {
        scene,
        camera: new PerspectiveCamera(),
        videoObject: { init: async () => {}, webcamVideo: {}, duration: 1 },
        players: { setVideo() {} },
        cvHelper: { init: async () => {} },
        physics: { deleteBody() {} },
        params: {},
    };
    globalThis.__sportLifecycleMocks = { config, SurfaceEffects, VolumeEffects, ObjectSelector };
    const mocks = {
        './config': 'export const config = globalThis.__sportLifecycleMocks.config; export function configureSelector() {}',
        './surfaceEffects': 'export const SurfaceEffects = globalThis.__sportLifecycleMocks.SurfaceEffects;',
        './volumeEffects': 'export const VolumeEffects = globalThis.__sportLifecycleMocks.VolumeEffects;',
        './editor': 'export const ObjectSelector = globalThis.__sportLifecycleMocks.ObjectSelector;',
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
        const { ReferentsCharacteristics, SportActorInterationTypes, sportSpecificAssets } = await import('./constants.js');
        const { createExtendedReferent, planePosePresets } = await import('./extendedReferents.js');
        const description = {
            children: {
                Ball: { mesh: 'Ball', dimensions: { radius: 0.5 }, surfaceForEffects: true },
                Target: { mesh: 'Target' },
            },
            relationships: [{
                extensions: true,
                actors: ['Ball', 'Target'],
                types: [SportActorInterationTypes.PROJECTION],
            }],
        };
        await sport.set(description);
        assert.deepEqual(sport.actors, [ball, target]);
        assert.equal(sport.extensionsFromActor.size, 0);

        const unusedHelper = ball.userData.proxyForSurfaceEffects;
        sport.setExtensionSupportsVisible(false);
        assert.equal(unusedHelper.material.visible, false);
        assert.equal(ball.material.visible, true);
        sport.setExtensionSupportsVisible(true);
        assert.equal(unusedHelper.material.visible, true);
        sport.setExtensionSupportsVisible(false);
        await sport.set({
            ...description,
            relationships: [
                ...description.relationships,
                { actors: ['Ball', 'Target'], types: [SportActorInterationTypes.PROJECTION] },
                { actors: ['Target', 'Ball'], types: [SportActorInterationTypes.PROJECTION] },
            ],
        });
        const ballHelper = ball.userData.proxyForSurfaceEffects;
        assert.notEqual(ballHelper, unusedHelper);
        assert.equal(ballHelper.material.visible, true);
        assert.equal(sport.surfaceEffectsFromActor.get(ball).supportVisible, false);
        assert.equal(ball.material.visible, true);
        assert.equal(sport.surfaceEffectsFromActor.get(target).supportVisible, true);
        sport.setExtensionSupportsVisible(true);
        assert.equal(sport.surfaceEffectsFromActor.get(ball).supportVisible, true);
        assert.equal(ball.material.visible, true);

        const discarded = sport.createExtensionPreview(ball, 'Plane Extrusion');
        assert.equal(sport.actors.includes(discarded), false);
        assert.equal(discarded.material.side, DoubleSide);
        assert.equal(sport.extensionCounters.has(ball), false);
        sport.removeExtensionPreview(discarded);
        assert.equal(discarded.parent, null);
        const preview = sport.createExtensionPreview(ball, 'Plane Extrusion');
        const first = sport.createExtension(ball, 'Plane Extrusion', { preview });
        assert.equal(first, preview);
        assert.equal(sport.extensionPreviews.size, 0);
        assert.equal(first.material.side, DoubleSide);
        const enclosingPreview = sport.createExtensionPreview(ball, 'Enclosing');
        assert.equal(enclosingPreview.material.side, DoubleSide);
        const enclosing = sport.createExtension(ball, 'Enclosing', { preview: enclosingPreview });
        assert.equal(enclosing.material.side, FrontSide);
        sport.removeExtension(enclosing);
        const second = sport.createExtension(ball, 'Plane Extrusion');
        assert.equal(first.name, 'Plane Extrusion - Ball - 1');
        assert.equal(second.name, 'Plane Extrusion - Ball - 2');
        assert.equal(sport.isDisplayed(first), true);
        assert.ok(sport.relationshipsFromActor.get(target).has(first));
        const volume = sport.createExtension(ball, 'Volume Extrusion');
        const volumeEffects = sport.volumeEffectsFromActor.get(volume);
        volumeEffects.line.visible = true;
        const volumeLayer = volume.layers.mask;
        sport.setExtensionSupportsVisible(false);
        assert.equal(sport.surfaceEffectsFromActor.get(first).supportVisible, false);
        assert.equal(first.material.visible, true);
        assert.equal(volume.material.visible, false);
        assert.equal(volumeEffects.line.visible, true);
        assert.equal(volume.layers.mask, volumeLayer);
        const hiddenPreview = sport.createExtensionPreview(target, 'Enclosing');
        assert.equal(hiddenPreview.material.visible, true);
        const hidden = sport.createExtension(target, 'Enclosing', { preview: hiddenPreview });
        assert.equal(hidden.material.visible, false);
        hidden.material.uniforms = { isHighLighted: { value: true } };
        sport.setExtensionSupportHighlight(hidden);
        assert.equal(hidden.material.visible, true);
        hidden.material.uniforms.isHighLighted.value = false;
        sport.setExtensionSupportHighlight(hidden);
        assert.equal(hidden.material.visible, false);
        sport.display(hidden, false);
        sport.setExtensionSupportsVisible(true);
        assert.equal(sport.surfaceEffectsFromActor.get(first).supportVisible, true);
        assert.equal(volume.material.visible, true);
        assert.equal(hidden.material.visible, true);
        assert.equal(sport.isDisplayed(hidden), false);
        assert.equal(volumeEffects.line.visible, true);
        sport.removeExtension(hidden);
        sport.removeExtension(volume);
        const opaqueSurface = sport.createExtension(target, 'Plane Extrusion');
        opaqueSurface.material.transparent = false;
        sport.setExtensionSupportsVisible(false);
        assert.equal(opaqueSurface.material.transparent, true);
        const hiddenState = sport.captureExtensionState(opaqueSurface);
        sport.setCharacteristic(opaqueSurface, ReferentsCharacteristics.ALWAYS_VISIBLE, true);
        sport.restoreExtensionState(opaqueSurface, hiddenState);
        sport.discardExtensionState(hiddenState);
        assert.equal(opaqueSurface.material.transparent, true);
        sport.setExtensionSupportsVisible(true);
        assert.equal(opaqueSurface.material.transparent, false);
        sport.setExtensionSupportsVisible(false);
        sport.setCharacteristic(opaqueSurface, ReferentsCharacteristics.ALWAYS_VISIBLE, true);
        sport.setExtensionSupportsVisible(true);
        assert.equal(opaqueSurface.material.transparent, true);
        sport.setCharacteristic(opaqueSurface, ReferentsCharacteristics.ALWAYS_VISIBLE, false);
        assert.equal(opaqueSurface.material.transparent, false);
        sport.removeExtension(opaqueSurface);
        const alreadyInvisible = sport.createExtension(target, 'Inflated');
        alreadyInvisible.material.visible = false;
        sport.setExtensionSupportsVisible(false);
        sport.setExtensionSupportsVisible(true);
        assert.equal(alreadyInvisible.material.visible, false);
        sport.removeExtension(alreadyInvisible);
        sport.visualizations.add(sport.relationshipsFromActor.get(first).get(target).get(SportActorInterationTypes.PROJECTION));
        sport.removeExtension(first);
        assert.equal(sport.relationshipsFromActor.get(target).has(first), false);
        assert.equal(sport.visualizations.list().length, 0);
        assert.equal(sport.actors.includes(first), false);
        assert.equal(sportSpecificAssets.nonPhysics.includes(first), false);

        const targetPlane = sport.createExtension(target, 'Plane Extrusion');
        const snapshot = sport.captureExtensionState(targetPlane);
        const originalGeometry = [...targetPlane.geometry.attributes.position.array];
        const originalPosition = targetPlane.position.clone();
        const originalParent = targetPlane.parent;
        const originalSide = targetPlane.material.side;
        target.position.set(3, 0, 1);
        target.rotation.y = Math.PI / 3;
        const targetPosition = target.getWorldPosition(new Vector3());
        for (const preset of planePosePresets.filter(preset => preset.name !== 'Label pose')) {
            sport.applyExtensionPosePreset(targetPlane, preset.name);
            const expected = createExtendedReferent(target, 'Plane Extrusion', target.userData.extensionDimensions, target.userData.extensionDimensions, preset);
            const worldPosition = targetPlane.getWorldPosition(new Vector3());
            assert.ok(worldPosition.distanceTo(targetPosition.clone().add(expected.position)) < 1e-6, preset.name);
            assert.deepEqual([...targetPlane.geometry.attributes.position.array], [...expected.geometry.attributes.position.array], preset.name);
            assert.equal(targetPlane.material.side, expected.material.side, preset.name);
            assert.deepEqual(
                [...sport.surfaceEffectsFromActor.get(targetPlane).texturePassQuad.geometry.attributes.position.array],
                [...expected.geometry.attributes.position.array], preset.name,
            );
            expected.geometry.dispose();
            expected.material.dispose();
        }
        assert.ok(sport.getExtensionPosePresets(targetPlane).includes('Label pose'));
        const targetVolume = sport.createExtension(target, 'Volume Extrusion');
        assert.ok(!sport.getExtensionPosePresets(targetVolume).includes('Label pose'));
        sport.setCharacteristic(targetVolume, ReferentsCharacteristics.CAMERA_FACING, true);
        sport.applyExtensionPosePreset(targetVolume, 'Center on actor');
        assert.equal(sport.hasCharacteristic(targetVolume, ReferentsCharacteristics.CAMERA_FACING), false);
        sport.removeExtension(targetVolume);
        target.userData.params.dimensionsForExtensions = { width: 4, height: 6, depth: 3 };
        sport.applyExtensionPosePreset(targetPlane, 'Half X');
        const halfPosition = targetPlane.getWorldPosition(new Vector3());
        const halfScale = targetPlane.getWorldScale(new Vector3());
        const halfGeometry = [...targetPlane.geometry.attributes.position.array];
        const halfSide = targetPlane.material.side;
        sport.applyExtensionPosePreset(targetPlane, 'Label pose');
        assert.ok(targetPlane.getWorldPosition(new Vector3()).distanceTo(halfPosition.clone().add(new Vector3(0, 4.5, 0))) < 1e-6);
        assert.ok(targetPlane.getWorldScale(new Vector3()).distanceTo(new Vector3(halfScale.x, halfScale.y / 4, halfScale.z)) < 1e-6);
        assert.deepEqual([...targetPlane.geometry.attributes.position.array], halfGeometry);
        assert.deepEqual([...sport.surfaceEffectsFromActor.get(targetPlane).texturePassQuad.geometry.attributes.position.array], halfGeometry);
        assert.equal(targetPlane.material.side, halfSide);
        assert.equal(sport.hasCharacteristic(targetPlane, ReferentsCharacteristics.CAMERA_FACING), true);
        sport.applyExtensionPosePreset(targetPlane, 'Label pose');
        assert.ok(targetPlane.getWorldPosition(new Vector3()).distanceTo(halfPosition.clone().add(new Vector3(0, 4.5, 0))) < 1e-6);
        assert.ok(targetPlane.getWorldScale(new Vector3()).distanceTo(new Vector3(halfScale.x, halfScale.y / 4, halfScale.z)) < 1e-6);
        for (const preset of planePosePresets.filter(preset => preset.name !== 'Label pose')) {
            sport.applyExtensionPosePreset(targetPlane, preset.name);
            assert.equal(sport.hasCharacteristic(targetPlane, ReferentsCharacteristics.CAMERA_FACING), false, preset.name);
            sport.applyExtensionPosePreset(targetPlane, 'Label pose');
        }
        sport.applyExtensionPosePreset(targetPlane, 'Half X');
        assert.ok(targetPlane.getWorldScale(new Vector3()).distanceTo(halfScale) < 1e-6);
        sport.applyExtensionPosePreset(targetPlane, 'Label pose');
        delete target.userData.params.dimensionsForExtensions;
        sport.setCharacteristic(targetPlane, ReferentsCharacteristics.SCREEN_SPACE, true);
        sport.setCharacteristic(targetPlane, ReferentsCharacteristics.ALWAYS_VISIBLE, true);
        sport.setCharacteristic(targetPlane, ReferentsCharacteristics.FACE_CULLING, BackSide);
        targetPlane.position.set(8, 9, 10);
        sport.restoreExtensionState(targetPlane, snapshot);
        sport.discardExtensionState(snapshot);
        assert.equal(targetPlane.parent, originalParent);
        assert.ok(targetPlane.position.equals(originalPosition));
        assert.equal(targetPlane.material.side, originalSide);
        assert.equal(targetPlane.material.depthTest, true);
        assert.equal(sport.hasCharacteristic(targetPlane, ReferentsCharacteristics.SCREEN_SPACE), false);
        assert.equal(sport.hasCharacteristic(targetPlane, ReferentsCharacteristics.ALWAYS_VISIBLE), false);
        assert.equal(sport.hasCharacteristic(targetPlane, ReferentsCharacteristics.CAMERA_FACING), false);
        assert.deepEqual([...targetPlane.geometry.attributes.position.array], originalGeometry);
        sport.removeExtension(targetPlane);

        sport.setCharacteristic(second, ReferentsCharacteristics.SCREEN_SPACE, true);
        assert.equal(second.parent, sport.screenSpace.scene);
        assert.ok(second.position.distanceTo(new Vector3(1.5, 0.6, -1.5)) < 1e-10);
        second.position.set(1, 2, -3);
        const screenPosition = second.position.clone();
        const savedParent = second.userData.parentBeforeScreenSpace;
        const savedPosition = second.userData.positionBeforeScreenSpace.clone();
        const screenState = sport.captureExtensionState(second);
        sport.setCharacteristic(second, ReferentsCharacteristics.SCREEN_SPACE, true);
        assert.ok(second.position.equals(screenPosition));
        sport.setCharacteristic(second, ReferentsCharacteristics.SCREEN_SPACE, false);
        second.position.set(4, 5, 6);
        sport.restoreExtensionState(second, screenState);
        sport.discardExtensionState(screenState);
        assert.equal(second.parent, sport.screenSpace.scene);
        assert.ok(second.position.equals(screenPosition));
        assert.equal(second.userData.parentBeforeScreenSpace, savedParent);
        assert.ok(second.userData.positionBeforeScreenSpace.equals(savedPosition));
        sport.setCharacteristic(second, ReferentsCharacteristics.SCREEN_SPACE, false);
        assert.equal(second.parent, savedParent);
        assert.ok(second.position.equals(savedPosition));
        sport.setCharacteristic(second, ReferentsCharacteristics.SCREEN_SPACE, false);
        assert.equal(second.parent, savedParent);

        const third = sport.createExtension(ball, 'Plane Extrusion');
        assert.equal(third.name, 'Plane Extrusion - Ball - 3');
        sport.setCharacteristic(third, ReferentsCharacteristics.SCREEN_SPACE, true);
        assert.equal(third.parent, sport.screenSpace.scene);
        sport.removeExtension(third);
        assert.equal(third.parent, null);
        assert.equal(sport.screenSpace.actors.has(third), false);

        const proxy = sport.createExtension(ball, 'Proxy');
        const helper = proxy.userData.proxyForSurfaceEffects;
        assert.ok(helper);
        sport.setExtensionSupportsVisible(false);
        assert.equal(proxy.material.visible, true);
        assert.equal(helper.material.visible, true);
        assert.equal(sport.surfaceEffectsFromActor.get(proxy).supportVisible, false);
        const hiddenProxy = sport.createExtension(ball, 'Proxy');
        assert.equal(hiddenProxy.material.visible, true);
        assert.equal(hiddenProxy.userData.proxyForSurfaceEffects.material.visible, true);
        assert.equal(sport.surfaceEffectsFromActor.get(hiddenProxy).supportVisible, false);
        sport.removeExtension(hiddenProxy);
        sport.setExtensionSupportsVisible(true);
        assert.equal(sport.surfaceEffectsFromActor.get(proxy).supportVisible, true);
        sport.removeExtension(proxy);
        assert.equal(sportSpecificAssets.nonPhysics.includes(helper), false);
        assert.equal(ball.userData.proxy, undefined);

        sport.setExtensionSupportsVisible(false);
        sport.setScoringExtensionsEnabled(true);
        assert.equal(sport.scoringExtensions.size, 22);
        for (const actor of [ball, target]) {
            const generated = sport.extensionsFromActor.get(actor).filter(item => sport.scoringExtensions.has(item));
            assert.equal(generated.length, 11);
            assert.equal(generated.filter(item => item.name.startsWith('Plane Extrusion')).length, 6);
            assert.ok(generated.every(item => !sport.isDisplayed(item)));
            const surface = generated.find(item => sport.surfaceEffectsFromActor.has(item));
            assert.equal(sport.surfaceEffectsFromActor.get(surface).supportVisible, false);
            const wireframe = generated.find(item => item.userData.extensionShape === 'Volume Extrusion');
            assert.equal(wireframe.material.visible, false);
        }
        sport.setScoringExtensionsEnabled(true);
        assert.equal(sport.scoringExtensions.size, 22);
        const duringScoring = sport.createExtension(ball, 'Inflated');
        sport.setScoringExtensionsEnabled(false);
        assert.equal(sport.scoringExtensions.size, 0);
        sport.setExtensionSupportsVisible(true);
        assert.deepEqual(sport.extensionsFromActor.get(ball), [second, duringScoring]);
        assert.equal(sport.extensionsFromActor.has(target), false);
        assert.equal(sport.actors.includes(second), true);

        sport.setScoringExtensionsEnabled(true);
        await sport.set(description);
        assert.equal(sport.scoringExtensions.size, 22);
        sport.setScoringExtensionsEnabled(false);
        assert.equal(sport.scoringExtensions.size, 0);

        const empty = new Group();
        empty.name = 'Empty';
        scene.add(empty);
        await sport.set({ ...description, children: { ...description.children, Empty: { mesh: 'Empty' } } });
        const retained = sport.createExtension(ball, 'Inflated');
        assert.throws(() => sport.setScoringExtensionsEnabled(true), /Cannot determine extension dimensions/);
        assert.equal(sport.scoringExtensions.size, 0);
        assert.equal(sport.scoringExtensionsEnabled, false);
        assert.equal(sport.actors.includes(retained), true);
        const ballParent = ball.parent;
        const ballPosition = ball.position.clone();
        sport.setCharacteristic(ball, ReferentsCharacteristics.SCREEN_SPACE, true);
        sport.cleanMess();
        assert.equal(ball.parent, ballParent);
        assert.ok(ball.position.equals(ballPosition));
        assert.equal(sport.screenSpace.actors.size, 0);
    } finally {
        hooks.deregister();
        delete globalThis.__sportLifecycleMocks;
    }
});
