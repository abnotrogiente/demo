import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { ScreenSpace } from './screenSpace.js';

test('screen-space camera frames extensions at different sizes and viewport aspects', () => {
    const overlay = new ScreenSpace();
    const small = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const large = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    overlay.add(small, 1);
    overlay.add(large, 4);
    large.position.set(6, 2.4, -6);
    for (const [width, height] of [[1600, 900], [400, 900]]) {
        overlay.resize(width, height);
        const projected = large.position.clone().project(overlay.camera);
        assert.ok(Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && Math.abs(projected.z) < 1);
        assert.ok(Math.abs((overlay.camera.right - overlay.camera.left) / (overlay.camera.top - overlay.camera.bottom) - width / height) < 1e-10);
    }
    const previousWidth = overlay.camera.right - overlay.camera.left;
    overlay.remove(large);
    assert.ok(overlay.camera.right - overlay.camera.left < previousWidth);
    assert.equal(overlay.scene.background, null);
    assert.ok(overlay.camera.isOrthographicCamera);
    assert.ok(overlay.scene.children.includes(small));
    assert.ok(overlay.camera.getWorldDirection(new Vector3()).equals(new Vector3(0, 0, -1)));
});

test('overlay preserves the main color buffer and restores renderer state', () => {
    const overlay = new ScreenSpace();
    const calls = [];
    const renderer = {
        autoClear: true,
        clearDepth() { calls.push('clearDepth'); },
        render(scene, camera) {
            calls.push([scene, camera, this.autoClear]);
        },
    };
    overlay.render(renderer);
    assert.deepEqual(calls, []);
    const actor = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    overlay.add(actor, 1);
    overlay.render(renderer);
    assert.deepEqual(calls, ['clearDepth', [overlay.scene, overlay.camera, false]]);
    assert.equal(renderer.autoClear, true);
    renderer.autoClear = false;
    renderer.render = () => { throw new Error('render failed'); };
    assert.throws(() => overlay.render(renderer), /render failed/);
    assert.equal(renderer.autoClear, false);
    overlay.remove(actor);
    calls.length = 0;
    overlay.render(renderer);
    assert.deepEqual(calls, []);
});
