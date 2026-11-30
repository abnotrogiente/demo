import test from 'node:test';
import assert from 'node:assert/strict';
import { BackSide, Bone, BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Skeleton, SkinnedMesh, Texture } from 'three';
import { createExtendedReferent, extensionShapes, scoringExtensionVariants } from './extendedReferents.js';

const dimensions = { width: 4, height: 6, depth: 2 };

test('scoring variants create all six legacy planes and both enclosing sides', () => {
    const actor = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    const planes = scoringExtensionVariants.filter(item => item.shape === 'Plane Extrusion')
        .map(options => createExtendedReferent(actor, options.shape, dimensions, dimensions, options));
    assert.equal(planes.length, 6);
    assert.deepEqual(planes.map(plane => plane.position.toArray()), [
        [2, 0, 0], [-2, 0, 0], [0, 0, 1], [0, 0, -1], [0, 0, 0], [0, 0, 0],
    ]);
    assert.equal(planes[4].material.side, DoubleSide);
    assert.equal(planes[5].material.side, DoubleSide);
    const enclosing = scoringExtensionVariants.filter(item => item.shape === 'Enclosing')
        .map(options => createExtendedReferent(actor, options.shape, dimensions, dimensions, options));
    assert.equal(enclosing.length, 2);
    assert.equal(enclosing[1].material.side, BackSide);
    for (const shape of extensionShapes) {
        assert.ok(createExtendedReferent(actor, shape, dimensions, dimensions));
    }
});

test('skinned proxies copy the skeleton without copying existing extensions or shared resources', () => {
    const parent = new Group();
    const texture = new Texture();
    const actor = new SkinnedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ map: texture }));
    actor.name = 'Player';
    const bone = new Bone();
    actor.add(bone);
    actor.bind(new Skeleton([bone]));
    parent.add(actor);
    const existing = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    existing.userData.isExtension = true;
    existing.userData.extensionOwner = actor;
    actor.add(existing);
    actor.userData.circular = actor;

    const proxy = createExtendedReferent(actor, 'Proxy', dimensions, dimensions);
    const clone = proxy.getObjectByName('Playerclone');
    assert.ok(clone.isSkinnedMesh);
    assert.equal(clone.userData.sourceSkinnedMesh, actor);
    assert.notEqual(clone.geometry, actor.geometry);
    assert.notEqual(clone.material, actor.material);
    assert.notEqual(clone.material.map, texture);
    assert.equal(clone.children.some(child => child.isMesh), false);
    assert.equal(existing.parent, actor);
    assert.equal(actor.userData.circular, actor);
});
