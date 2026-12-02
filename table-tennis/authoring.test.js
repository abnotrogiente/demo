import test from 'node:test';
import assert from 'node:assert/strict';
import { BackSide, Mesh, Object3D, PlaneGeometry, Vector3 } from 'three';
import { findIntersectedActor } from './actorSelection.js';
import { CanvasTextTexture, projectVectorOnSurface } from './canvasTextTexture.js';
import { BounceModes, EnableModes, GlyphModes, MetaDataModes, SportActorInterationTypes } from './constants.js';
import { createAuthoringToolbar } from './selectionPanelUI.js';
import { registerParameter } from './parameterControls.js';
import { VisualizationRegistry } from './visualizationRegistry.js';

class Element {
    constructor(tagName) {
        this.tagName = tagName.toUpperCase();
        this.children = [];
        this.style = {};
        this.attributes = {};
        this.hidden = false;
        this.textContent = '';
        this.listeners = {};
    }

    appendChild(child) {
        this.children.push(child);
        child.parentElement = this;
        return child;
    }

    append(...children) {
        children.forEach(child => this.appendChild(child));
    }

    replaceChildren(...children) {
        this.children = [];
        this.append(...children);
    }

    setAttribute(name, value) {
        this.attributes[name] = value;
    }

    addEventListener(type, listener) {
        this.listeners[type] = listener;
    }

    reportValidity() { return true; }

    remove() {
        this.parentElement.children = this.parentElement.children.filter(child => child !== this);
    }
}

function findButton(element, text) {
    if (element.tagName === 'BUTTON' && element.textContent === text) return element;
    for (const child of element.children) {
        const found = findButton(child, text);
        if (found) return found;
    }
}

function click(element, text) {
    const target = findButton(element, text);
    assert.ok(target, `Button not found: ${text}`);
    target.onclick();
}

function fixture(duplicateExtensions = false) {
    const body = new Element('body');
    globalThis.document = { body, createElement: tag => new Element(tag) };
    const actor = { name: 'Table', userData: {}, material: { uniforms: { isHighLighted: { value: false } } } };
    const other = { name: 'Ball', userData: {}, material: { uniforms: { isHighLighted: { value: false } } } };
    const extension = {
        name: 'Proxy',
        userData: { display: duplicateExtensions, isExtension: true },
        layers: { mask: 2 },
        material: { side: BackSide, uniforms: { isHighLighted: { value: false } } },
        traverse(callback) { callback(this); },
    };
    const relationship = {
        actor1: actor,
        actor2: other,
        name: 'Projection',
        type: SportActorInterationTypes.PROJECTION,
        params: {
            instantaneous: { value: false, default: false, enum: EnableModes },
            trace: { value: false, default: false, enum: { ENABLED: true, DISABLED: false } },
        },
    };
    const types = new Map([[1, relationship]]);
    const relationshipsFromActor = new Map([
        [actor, new Map([[other, types]])],
        [other, new Map([[actor, types]])],
        [extension, new Map()],
    ]);
    const characteristic = {
        name: 'Camera Facing',
        params: { facing: { value: false, default: false, enum: { ENABLED: true, DISABLED: false } } },
    };
    const sport = {
        actors: [actor, other, extension],
        directReferentSelection: true,
        extensionSupportsVisible: true,
        relationshipsFromActor,
        extensionsFromActor: new Map([[actor, [extension]]]),
        extensionPreviews: new Map(),
        characteristicsFromActor: new Map([[extension, new Map([[0, characteristic]])]]),
        visualizations: new VisualizationRegistry(relationshipsFromActor),
        isExtension: item => !!item.userData.isExtension,
        setExtensionSupportsVisible: visible => { sport.extensionSupportsVisible = visible; },
        setExtensionSupportHighlight() {},
        isDisplayed: item => !!item.userData.display,
        display: (item, value) => {
            item.userData.display = value;
            item.traverse?.(child => { child.layers.mask = value ? 1 : 2; });
        },
        createExtensionPreview: (owner, shape) => {
            const preview = { owner, shape };
            sport.extensionPreviews.set(preview, { owner, shape });
            sport.lastPreview = preview;
            return preview;
        },
        removeExtensionPreview: preview => {
            sport.extensionPreviews.delete(preview);
            sport.lastRemovedPreview = preview;
        },
        createExtension: (owner, shape, options = {}) => {
            const created = options.preview || {};
            if (options.preview) sport.extensionPreviews.delete(options.preview);
            created.name = `${shape} - ${owner.name} - 1`;
            created.userData = { display: true, isExtension: true };
            created.material = { uniforms: { isHighLighted: { value: false } } };
            sport.actors.push(created);
            sport.extensionsFromActor.get(owner).push(created);
            sport.characteristicsFromActor.set(created, new Map([[0, {
                name: 'Camera Facing',
                params: { facing: { value: false, default: false, enum: { ENABLED: true, DISABLED: false } } },
            }]]));
            sport.lastCreated = created;
            return created;
        },
        captureExtensionState: item => ({
            display: item.userData.display,
            values: [...sport.characteristicsFromActor.get(item)].map(([type, characteristic]) =>
                [type, Object.fromEntries(Object.entries(characteristic.params).map(([name, param]) => [name, param.value]))]),
            pose: item.pose,
        }),
        restoreExtensionState: (item, state) => {
            sport.display(item, state.display);
            for (const [type, values] of state.values) {
                for (const [name, value] of Object.entries(values)) {
                    sport.characteristicsFromActor.get(item).get(type).params[name].value = value;
                }
            }
            item.pose = state.pose;
        },
        discardExtensionState() {},
        getExtensionPosePresets: () => ['Half X', 'Border +X', 'Label pose'],
        applyExtensionPosePreset: (item, pose) => { item.pose = pose; },
        removeExtension: item => {
            sport.actors.splice(sport.actors.indexOf(item), 1);
            sport.extensionsFromActor.get(actor).splice(sport.extensionsFromActor.get(actor).indexOf(item), 1);
            sport.characteristicsFromActor.delete(item);
            sport.lastRemoved = item;
        },
        setCharacteristic: (item, type, value, name) => {
            sport.characteristicsFromActor.get(item).get(type).params[name].value = value;
            sport.lastCharacteristic = [item, type, value, name];
        },
    };
    if (duplicateExtensions) {
        const secondExtension = { name: 'Proxy', userData: { display: true, isExtension: true } };
        sport.actors.push(secondExtension);
        sport.extensionsFromActor.set(other, [secondExtension]);
    }
    const selector = {
        cancelSelection() { this.request = null; },
        requestSelection(eligible, onSelect) { this.request = { eligible, onSelect }; },
        select(item) {
            assert.ok(this.request.eligible(item));
            const callback = this.request.onSelect;
            this.request = null;
            callback(item);
        },
    };
    const mover = {
        toolNames: ['rotate', 'translate', 'scale'],
        isMeshAndTool: (item, tool) => mover.mesh === item && mover.tool === tool,
        setControl(item, tool) { this.mesh = item; this.tool = tool; },
        end() { this.mesh = undefined; this.tool = undefined; },
    };
    const toolbar = createAuthoringToolbar({ sport, selector, referentMover: mover });
    return { body, actor, other, extension, relationship, sport, selector, mover, toolbar };
}

test('parameters open in the toolbar and reflect changes when reopened', async () => {
    const state = { visible: true, mode: 1 };
    registerParameter({
        category: 'Video', label: 'Show Video', type: 'checkbox',
        getValue: () => state.visible, setValue: value => { state.visible = value; }
    });
    registerParameter({
        category: 'Tracking', label: 'Mode', type: 'select',
        options: [['First', 1], ['Second', 2]],
        getValue: () => state.mode, setValue: value => { state.mode = value; }
    });
    const f = fixture();
    click(f.body, 'Parameters');
    const panel = f.body.children[0].children[1];
    const groups = panel.children.filter(child => child.tagName === 'FIELDSET');
    assert.deepEqual(groups.map(group => group.children[0].textContent), ['Video', 'Tracking']);
    const checkbox = groups[0].children[1].children[1];
    assert.equal(checkbox.checked, true);
    checkbox.checked = false;
    await checkbox.listeners.change();
    assert.equal(state.visible, false);
    const select = groups[1].children[1].children[1];
    select.value = '2';
    await select.listeners.change();
    assert.equal(state.mode, 2);

    click(f.body, 'Close');
    state.visible = true;
    click(f.body, 'Parameters');
    const reopened = panel.children.filter(child => child.tagName === 'FIELDSET');
    assert.equal(reopened[0].children[1].children[1].checked, true);
    assert.equal(reopened[1].children[1].children[1].value, '2');
    click(f.body, 'Parameters');
    assert.equal(panel.hidden, true);
    f.toolbar.dispose();
});

test('parameter failures are shown and the control reflects the unchanged value', async () => {
    registerParameter({
        category: 'Video', label: 'Failing input', type: 'select',
        options: [['Available', 1], ['Unavailable', 2]],
        getValue: () => 1,
        setValue: async () => { throw new Error('source unavailable'); }
    });
    const f = fixture();
    click(f.body, 'Parameters');
    const panel = f.body.children[0].children[1];
    const group = panel.children.find(child => child.tagName === 'FIELDSET');
    const control = group.children.find(child => child.children[0]?.textContent === 'Failing input').children[1];
    const originalError = console.error;
    const errors = [];
    console.error = (...args) => errors.push(args);
    try {
        control.value = '2';
        await control.listeners.change();
    } finally {
        console.error = originalError;
    }
    const message = panel.children.find(child => child.attributes.role === 'alert');
    assert.equal(message.hidden, false);
    assert.match(message.textContent, /source unavailable/);
    assert.equal(control.value, '1');
    assert.equal(errors.length, 1);
    f.toolbar.dispose();
});

test('registry deduplicates relationships, tracks external changes and suppresses removed preferences', () => {
    const f = fixture();
    assert.deepEqual(f.sport.visualizations.list(), []);
    f.relationship.params.trace.value = true;
    assert.deepEqual(f.sport.visualizations.list(), [f.relationship]);
    f.sport.visualizations.remove(f.relationship);
    assert.equal(f.relationship.params.trace.value, false);
    assert.equal(f.sport.visualizations.isSuppressed(f.relationship), true);
    f.relationship.params.trace.value = true;
    assert.equal(f.sport.visualizations.isSuppressed(f.relationship), false);
    f.sport.visualizations.remove(f.relationship);
    f.sport.visualizations.add(f.relationship);
    assert.deepEqual(f.sport.visualizations.list(), [f.relationship]);
    assert.equal(f.sport.visualizations.isSuppressed(f.relationship), false);
    assert.equal(f.sport.visualizations.isManuallyControlled(f.relationship), true);
    f.toolbar.dispose();
});

test('toolbar creates an extension and offers its characteristics', () => {
    const f = fixture();
    click(f.body, 'Extensions');
    assert.equal(findButton(f.body, 'Manipulation'), undefined);
    assert.equal(findButton(f.body, 'Characteristics'), undefined);
    click(f.body, 'Create extension');
    assert.ok(f.selector.request);
    assert.equal(f.selector.request.eligible(f.actor), true);
    assert.equal(f.selector.request.eligible(f.extension), false);
    click(f.body, 'Selection: Direct');
    assert.equal(f.selector.request, null);
    click(f.body, 'Table');
    for (const shape of ['Plane Extrusion', 'Volume Extrusion', 'Enclosing', 'Inflated', 'Proxy']) {
        assert.ok(findButton(f.body, shape));
    }
    const shapeButton = findButton(f.body, 'Plane Extrusion');
    shapeButton.onmouseenter();
    const discardedPreview = f.sport.lastPreview;
    shapeButton.onmouseleave();
    assert.equal(f.sport.lastRemovedPreview, discardedPreview);
    shapeButton.onmouseenter();
    const selectedPreview = f.sport.lastPreview;
    click(f.body, 'Plane Extrusion');
    assert.equal(f.sport.lastCreated, selectedPreview);
    assert.equal(f.sport.extensionPreviews.size, 0);
    assert.equal(f.sport.lastCreated.name, 'Plane Extrusion - Table - 1');
    assert.ok(findButton(f.body, 'OK'));
    assert.ok(findButton(f.body, 'Cancel'));
    const panel = f.body.children[0].children[1];
    const footer = panel.children[panel.children.length - 1];
    assert.equal(footer.className, 'authoring-confirm-actions');
    assert.deepEqual(footer.children.map(control => control.textContent), ['Cancel', 'OK']);
    assert.equal(footer.children[0].className, 'authoring-confirm authoring-confirm-cancel');
    assert.equal(footer.children[1].className, 'authoring-confirm authoring-confirm-ok');
    click(f.body, 'Camera Facing');
    assert.ok(findButton(f.body, 'OK'));
    assert.ok(findButton(f.body, 'Cancel'));
    assert.equal(panel.children[panel.children.length - 1].className, 'authoring-confirm-actions');
    click(f.body, 'ENABLED');
    assert.deepEqual(f.sport.lastCharacteristic, [f.sport.lastCreated, 0, true, 'facing']);
    click(f.body, 'OK');
    assert.equal(f.body.children[0].children[1].hidden, true);
    assert.equal(findButton(f.body, 'Extensions').attributes['aria-pressed'], 'false');
    assert.ok(f.sport.actors.includes(f.sport.lastCreated));
    f.toolbar.dispose();
    assert.equal(f.body.children.length, 0);
    assert.equal(f.selector.request, null);
});

test('extensions panel toggles global support visibility', () => {
    const f = fixture();
    click(f.body, 'Extensions');
    assert.ok(findButton(f.body, 'Hide Supports'));
    click(f.body, 'Hide Supports');
    assert.equal(f.sport.extensionSupportsVisible, false);
    assert.ok(findButton(f.body, 'Show Supports'));
    click(f.body, 'Show Supports');
    assert.equal(f.sport.extensionSupportsVisible, true);
    assert.ok(findButton(f.body, 'Hide Supports'));
    f.toolbar.dispose();
});

test('abandoning previews and unconfirmed creations removes them', () => {
    const f = fixture();
    click(f.body, 'Extensions');
    click(f.body, 'Create extension');
    f.selector.select(f.actor);
    findButton(f.body, 'Proxy').onmouseenter();
    const preview = f.sport.lastPreview;
    click(f.body, 'Back');
    assert.equal(f.sport.lastRemovedPreview, preview);
    f.selector.select(f.actor);
    click(f.body, 'Proxy');
    const created = f.sport.lastCreated;
    click(f.body, 'Cancel');
    assert.equal(f.sport.lastRemoved, created);
    assert.equal(f.body.children[0].children[1].hidden, true);
    click(f.body, 'Extensions');
    click(f.body, 'Create extension');
    f.selector.select(f.actor);
    click(f.body, 'Enclosing');
    const second = f.sport.lastCreated;
    click(f.body, 'Visualizations');
    assert.equal(f.sport.lastRemoved, second);
    f.toolbar.dispose();
});

test('toolbar adds, edits and removes the same relationship from either actor', () => {
    const f = fixture();
    click(f.body, 'Visualizations');
    click(f.body, 'Add visualization');
    f.selector.select(f.other);
    click(f.body, 'Table');
    click(f.body, 'Projection');
    assert.deepEqual(f.sport.visualizations.list(), []);
    click(f.body, 'Decal');
    click(f.body, 'Trace projection');
    assert.deepEqual(f.sport.visualizations.list(), [f.relationship]);
    assert.equal(f.relationship.params.trace.value, true);
    click(f.body, 'Visualizations');
    click(f.body, 'Visualizations');
    click(f.body, 'Edit visualization');
    click(f.body, 'Table / Ball - Projection - Trace projection');
    assert.equal(findButton(f.body, 'Trace projection').attributes['aria-pressed'], 'true');
    click(f.body, 'Back');
    click(f.body, 'Glyph');
    click(f.body, 'Instantaneous projection');
    assert.equal(f.relationship.params.trace.value, false);
    assert.equal(f.relationship.params.instantaneous.value, true);
    click(f.body, 'Back');
    click(f.body, 'Back');
    click(f.body, 'Back');
    click(f.body, 'Remove visualization');
    click(f.body, 'Table / Ball - Projection');
    assert.deepEqual(f.sport.visualizations.list(), []);
    assert.equal(f.sport.visualizations.isSuppressed(f.relationship), true);
    f.toolbar.dispose();
});

test('visualization choices are filtered by relationship and pattern and set their modes', () => {
    const cases = [
        ['Glyph', 'Color', 'bounce', BounceModes.COLOR],
        ['Glyph', 'Color Temp', 'bounce', BounceModes.COLOR_TEMP],
        ['Decal', 'Heatmap', 'bounce', BounceModes.HEATMAP],
        ['Physics', 'Ripples', 'bounce', BounceModes.RIPPLE],
        ['Physics', 'Explosion', 'bounce', BounceModes.EXPLOSION],
        ['Glyph', 'Instantaneous projection', 'instantaneous', true],
        ['Decal', 'Trace projection', 'trace', true],
    ];
    for (const [pattern, name, parameter, value] of cases) {
        const f = fixture();
        const contact = parameter === 'bounce';
        const relationship = contact ? {
            actor1: f.actor, actor2: f.other, name: 'Contact', type: SportActorInterationTypes.CONTACT,
            params: { bounce: { value: BounceModes.NONE, default: BounceModes.NONE, enum: BounceModes } },
        } : f.relationship;
        const types = f.sport.relationshipsFromActor.get(f.actor).get(f.other);
        types.set(relationship.type, relationship);
        click(f.body, 'Visualizations');
        click(f.body, 'Add visualization');
        f.selector.select(f.actor);
        click(f.body, 'Ball');
        click(f.body, relationship.name);
        for (const choice of ['Glyph', 'Decal', 'Physics']) assert.ok(findButton(f.body, choice));
        click(f.body, pattern);
        assert.ok(findButton(f.body, name));
        assert.equal(findButton(f.body, contact ? 'Trace projection' : 'Heatmap'), undefined);
        assert.deepEqual(f.sport.visualizations.list(), []);
        click(f.body, name);
        assert.equal(relationship.params[parameter].value, value);
        assert.deepEqual(f.sport.visualizations.list(), [relationship]);
        const panel = f.body.children[0].children[1];
        assert.equal(panel.children[0].children[0].textContent, `Choose a ${pattern} visualization`);
        assert.equal(findButton(f.body, name).attributes['aria-pressed'], 'true');
        assert.equal(findButton(f.body, name).style.background, 'rgba(56, 161, 105, 0.4)');
        assert.equal(panel.children.some(child => child.textContent === 'No parameters available.'), false);
        for (const option of ['NONE', 'COLOR', 'COLOR_TEMP', 'RIPPLE', 'EXPLOSION', 'HEATMAP', 'ENABLED', 'DISABLED']) {
            assert.equal(findButton(f.body, option), undefined);
        }
        f.toolbar.dispose();
    }

    const f = fixture();
    click(f.body, 'Visualizations');
    click(f.body, 'Add visualization');
    f.selector.select(f.actor);
    click(f.body, 'Ball');
    click(f.body, 'Projection');
    click(f.body, 'Physics');
    assert.ok(f.body.children[0].children[1].children.some(child =>
        child.textContent === 'No visualizations available for this pattern.'));
    click(f.body, 'Back');
    assert.deepEqual(f.sport.visualizations.list(), []);
    click(f.body, 'Glyph');
    click(f.body, 'Instantaneous projection');
    click(f.body, 'Back');
    click(f.body, 'Decal');
    click(f.body, 'Trace projection');
    assert.equal(f.relationship.params.instantaneous.value, true);
    assert.equal(f.relationship.params.trace.value, true);
    assert.deepEqual(f.sport.visualizations.list(), [f.relationship]);
    f.toolbar.dispose();
});

test('editing lists active visualizations separately and replaces only the selected one', () => {
    const f = fixture();
    f.relationship.params.instantaneous.value = true;
    f.relationship.params.trace.value = true;
    const contact = {
        actor1: f.actor, actor2: f.other, name: 'Contact', type: SportActorInterationTypes.CONTACT,
        params: { bounce: { value: BounceModes.RIPPLE, default: BounceModes.NONE, enum: BounceModes } },
    };
    f.sport.relationshipsFromActor.get(f.actor).get(f.other).set(contact.type, contact);
    click(f.body, 'Visualizations');
    click(f.body, 'Edit visualization');
    assert.ok(findButton(f.body, 'Table / Ball - Projection - Instantaneous projection'));
    assert.ok(findButton(f.body, 'Table / Ball - Projection - Trace projection'));
    click(f.body, 'Table / Ball - Projection - Instantaneous projection');
    assert.equal(findButton(f.body, 'Instantaneous projection').attributes['aria-pressed'], 'true');
    assert.equal(findButton(f.body, 'Trace projection'), undefined);
    click(f.body, 'Back');
    assert.ok(findButton(f.body, 'Glyph'));
    assert.ok(findButton(f.body, 'Decal'));
    click(f.body, 'Decal');
    assert.equal(findButton(f.body, 'Trace projection').attributes['aria-pressed'], 'false');
    click(f.body, 'Trace projection');
    assert.equal(f.relationship.params.instantaneous.value, false);
    assert.equal(f.relationship.params.trace.value, true);
    assert.equal(contact.params.bounce.value, BounceModes.RIPPLE);
    assert.equal(findButton(f.body, 'Trace projection').attributes['aria-pressed'], 'true');
    click(f.body, 'Back');
    click(f.body, 'Back');
    assert.equal(findButton(f.body, 'Table / Ball - Projection - Instantaneous projection'), undefined);
    assert.ok(findButton(f.body, 'Table / Ball - Projection - Trace projection'));
    click(f.body, 'Table / Ball - Contact - Ripples');
    assert.equal(findButton(f.body, 'Ripples').attributes['aria-pressed'], 'true');
    assert.equal(findButton(f.body, 'Color'), undefined);
    assert.equal(findButton(f.body, 'Heatmap'), undefined);
    click(f.body, 'Explosion');
    assert.equal(contact.params.bounce.value, BounceModes.EXPLOSION);
    assert.equal(findButton(f.body, 'Explosion').attributes['aria-pressed'], 'true');
    assert.equal(findButton(f.body, 'Ripples').attributes['aria-pressed'], 'false');
    click(f.body, 'Back');
    click(f.body, 'Glyph');
    click(f.body, 'Color');
    assert.equal(contact.params.bounce.value, BounceModes.COLOR);
    assert.equal(f.relationship.params.trace.value, true);
    f.toolbar.dispose();
});

test('edit and remove visualization entries highlight both actors and restore their previous state', () => {
    const f = fixture();
    f.relationship.params.instantaneous.value = true;
    f.relationship.params.trace.value = true;
    f.other.material.uniforms.isHighLighted.value = true;
    const supportUpdates = [];
    f.sport.setExtensionSupportHighlight = actor => {
        supportUpdates.push([actor, actor.material.uniforms.isHighLighted.value]);
    };

    click(f.body, 'Visualizations');
    click(f.body, 'Edit visualization');
    const first = findButton(f.body, 'Table / Ball - Projection - Instantaneous projection');
    const second = findButton(f.body, 'Table / Ball - Projection - Trace projection');
    first.onmouseenter();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, true);
    assert.equal(f.other.material.uniforms.isHighLighted.value, true);
    assert.deepEqual(supportUpdates.slice(-2), [[f.actor, true], [f.other, true]]);
    first.onmouseleave();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, false);
    assert.equal(f.other.material.uniforms.isHighLighted.value, true);
    assert.deepEqual(supportUpdates.slice(-2), [[f.actor, false], [f.other, true]]);

    second.onmouseenter();
    second.onclick();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, false);
    assert.equal(f.other.material.uniforms.isHighLighted.value, true);
    click(f.body, 'Visualizations');
    click(f.body, 'Visualizations');
    click(f.body, 'Remove visualization');
    const remove = findButton(f.body, 'Table / Ball - Projection');
    remove.onmouseenter();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, true);
    remove.onclick();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, false);
    assert.equal(f.other.material.uniforms.isHighLighted.value, true);
    assert.deepEqual(f.sport.visualizations.list(), []);
    f.toolbar.dispose();
});

test('all edit entry variants highlight available actors and clear on close', () => {
    for (const type of [SportActorInterationTypes.PROJECTION, SportActorInterationTypes.RULE]) {
        const f = fixture();
        f.relationship.type = type;
        f.relationship.actor2 = f.extension;
        f.sport.visualizations.add(f.relationship);
        delete f.actor.material.uniforms.isHighLighted;
        const supportUpdates = [];
        f.sport.setExtensionSupportHighlight = actor => {
            supportUpdates.push([actor, actor.material.uniforms.isHighLighted.value]);
        };
        click(f.body, 'Visualizations');
        click(f.body, 'Edit visualization');
        const entry = findButton(f.body, 'Table / Proxy - Projection');
        entry.onmouseenter();
        assert.equal(f.extension.material.uniforms.isHighLighted.value, true);
        assert.deepEqual(supportUpdates, [[f.extension, true]]);
        click(f.body, 'Close');
        assert.equal(f.extension.material.uniforms.isHighLighted.value, false);
        assert.deepEqual(supportUpdates, [[f.extension, true], [f.extension, false]]);
        f.toolbar.dispose();
    }
});

test('visualization hover restores a shared highlight uniform once', () => {
    const f = fixture();
    f.other.material.uniforms.isHighLighted = f.actor.material.uniforms.isHighLighted;
    f.sport.visualizations.add(f.relationship);
    click(f.body, 'Visualizations');
    click(f.body, 'Remove visualization');
    const entry = findButton(f.body, 'Table / Ball - Projection');
    entry.onmouseenter();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, true);
    f.toolbar.dispose();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, false);
});

test('metadata glyph selection restricts arrows to vector metadata', () => {
    const f = fixture();
    const metadata = {
        actor1: f.actor, actor2: f.other, name: 'Meta-data', type: SportActorInterationTypes.METADATA,
        params: {
            metaData: { value: MetaDataModes.NAME, default: MetaDataModes.NONE, enum: MetaDataModes },
            glyph: { value: GlyphModes.TEXT, default: GlyphModes.TEXT, enum: GlyphModes },
        },
    };
    f.sport.relationshipsFromActor.get(f.actor).get(f.other).set(metadata.type, metadata);
    click(f.body, 'Visualizations');
    click(f.body, 'Add visualization');
    f.selector.select(f.actor);
    click(f.body, 'Ball');
    click(f.body, 'Meta-data');
    click(f.body, 'Glyph');
    assert.ok(findButton(f.body, 'Text'));
    click(f.body, 'Arrow');
    assert.equal(metadata.params.glyph.value, GlyphModes.ARROW);
    assert.equal(metadata.params.metaData.value, MetaDataModes.NONE);
    assert.equal(findButton(f.body, 'NAME'), undefined);
    assert.equal(findButton(f.body, 'SCORE'), undefined);
    assert.equal(findButton(f.body, 'TEXT'), undefined);
    assert.equal(findButton(f.body, 'ARROW'), undefined);
    click(f.body, 'SPEED');
    assert.equal(metadata.params.metaData.value, MetaDataModes.SPEED);
    click(f.body, 'Back');
    click(f.body, 'Text');
    assert.ok(findButton(f.body, 'NAME'));
    click(f.body, 'NAME');
    click(f.body, 'Back');
    click(f.body, 'Arrow');
    assert.equal(metadata.params.metaData.value, MetaDataModes.NONE);
    click(f.body, 'Visualizations');
    click(f.body, 'Visualizations');
    click(f.body, 'Edit visualization');
    click(f.body, 'Table / Ball - Meta-data - Arrow');
    assert.equal(findButton(f.body, 'Arrow').attributes['aria-pressed'], 'true');
    assert.equal(findButton(f.body, 'NAME'), undefined);
    click(f.body, 'Text');
    click(f.body, 'NAME');
    click(f.body, 'Back');
    click(f.body, 'Arrow');
    assert.equal(metadata.params.metaData.value, MetaDataModes.NONE);
    f.toolbar.dispose();
});

test('metadata arrows draw projected direction and magnitude and clear when changed to text', () => {
    const calls = [];
    const ctx = {};
    for (const method of ['clearRect', 'fillText', 'beginPath', 'arc', 'fill', 'moveTo', 'lineTo', 'stroke']) {
        ctx[method] = (...args) => calls.push([method, ...args]);
    }
    const previousDocument = globalThis.document;
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    try {
        const canvas = new CanvasTextTexture({ width: 512, height: 512 });
        canvas.setArrow(new Vector3(3, 4, 0), 5, 'm');
        assert.deepEqual(calls.find(call => call[0] === 'fillText'), ['fillText', '5 m', 20, 20]);
        assert.deepEqual(calls.find(call => call[0] === 'moveTo'), ['moveTo', 256, 256]);
        assert.deepEqual(calls.find(call => call[0] === 'lineTo'), ['lineTo', 316, 176]);
        calls.length = 0;
        canvas.setArrow(new Vector3(0, 0, 2), 2, 'm');
        assert.ok(calls.some(call => call[0] === 'arc'));
        calls.length = 0;
        canvas.setText('');
        assert.ok(calls.some(call => call[0] === 'clearRect'));
        assert.equal(canvas.text, '');
        canvas.texture.dispose();
    } finally {
        globalThis.document = previousDocument;
    }
});

test('metadata arrow projection follows rotated plane geometry and mesh transforms', () => {
    const geometry = new PlaneGeometry(1, 1).rotateY(-Math.PI / 2);
    const surface = new Mesh(geometry);
    let projected = projectVectorOnSurface(new Vector3(0, 0, 2), surface);
    assert.ok(Math.abs(projected.x - 2) < 1e-10);
    assert.ok(Math.abs(projected.y) < 1e-10);
    surface.rotateZ(Math.PI / 2);
    projected = projectVectorOnSurface(new Vector3(-3, 0, 0), surface);
    assert.ok(Math.abs(projected.x) < 1e-10);
    assert.ok(Math.abs(projected.y - 3) < 1e-10);
    geometry.dispose();
});

test('editing an extension supports characteristics, manipulation, visibility and removal', () => {
    const f = fixture();
    f.sport.display(f.extension, true);
    click(f.body, 'Extensions');
    click(f.body, 'Edit extension');
    assert.equal(f.selector.request.eligible(f.actor), false);
    assert.equal(f.selector.request.eligible(f.extension), true);
    f.selector.select(f.extension);
    click(f.body, 'Manipulate');
    click(f.body, 'translate');
    assert.equal(f.mover.mesh, f.extension);
    click(f.body, 'Border +X');
    assert.equal(f.extension.pose, 'Border +X');
    assert.ok(findButton(f.body, 'OK'));
    assert.ok(findButton(f.body, 'Cancel'));
    const panel = f.body.children[0].children[1];
    assert.equal(panel.children[panel.children.length - 1].className, 'authoring-confirm-actions');
    click(f.body, 'Back');
    assert.equal(f.mover.mesh, undefined);
    click(f.body, 'Characteristics');
    click(f.body, 'Camera Facing');
    click(f.body, 'ENABLED');
    assert.deepEqual(f.sport.lastCharacteristic, [f.extension, 0, true, 'facing']);
    click(f.body, 'Back');
    click(f.body, 'Back');
    click(f.body, 'Hide extension');
    assert.equal(f.extension.userData.display, false);
    click(f.body, 'Show extension');
    assert.equal(f.extension.userData.display, true);
    click(f.body, 'Remove extension');
    assert.equal(f.sport.lastRemoved, undefined);
    assert.equal(panel.children[panel.children.length - 1].className, 'authoring-confirm-actions');
    click(f.body, 'Cancel');
    assert.equal(f.extension.pose, undefined);
    assert.equal(f.extension.userData.display, true);
    assert.equal(f.sport.characteristicsFromActor.get(f.extension).get(0).params.facing.value, false);
    assert.equal(f.body.children[0].children[1].hidden, true);
    click(f.body, 'Extensions');
    click(f.body, 'Edit extension');
    f.selector.select(f.extension);
    click(f.body, 'Remove extension');
    click(f.body, 'OK');
    assert.equal(f.sport.lastRemoved, f.extension);
    assert.equal(f.body.children[0].children[1].hidden, true);
    f.toolbar.dispose();
});

test('confirmed edits persist while closing an edit reverts later changes', () => {
    const f = fixture();
    f.sport.display(f.extension, true);
    click(f.body, 'Extensions');
    click(f.body, 'Edit extension');
    f.selector.select(f.extension);
    click(f.body, 'Manipulate');
    click(f.body, 'Border +X');
    click(f.body, 'OK');
    assert.equal(f.extension.pose, 'Border +X');
    assert.equal(f.body.children[0].children[1].hidden, true);
    click(f.body, 'Extensions');
    click(f.body, 'Edit extension');
    f.selector.select(f.extension);
    click(f.body, 'Manipulate');
    click(f.body, 'Label pose');
    assert.equal(f.extension.pose, 'Label pose');
    click(f.body, 'Close');
    assert.equal(f.extension.pose, 'Border +X');
    f.toolbar.dispose();
});

test('direct selection applies tool eligibility across mode switches', () => {
    const f = fixture();
    f.sport.display(f.extension, true);
    click(f.body, 'Extensions');
    click(f.body, 'Create extension');
    assert.equal(f.selector.request.eligible(f.actor), true);
    assert.equal(f.selector.request.eligible(f.extension), false);
    click(f.body, 'Selection: Direct');
    assert.ok(findButton(f.body, 'Table'));
    assert.equal(findButton(f.body, 'Proxy'), undefined);
    click(f.body, 'Selection: List');
    assert.equal(f.selector.request.eligible(f.extension), false);

    click(f.body, 'Back');
    click(f.body, 'Edit extension');
    assert.equal(f.selector.request.eligible(f.actor), false);
    assert.equal(f.selector.request.eligible(f.extension), true);
    click(f.body, 'Selection: Direct');
    assert.equal(findButton(f.body, 'Table'), undefined);
    assert.ok(findButton(f.body, 'Proxy'));
    click(f.body, 'Selection: List');
    assert.equal(f.selector.request.eligible(f.actor), false);
    assert.equal(f.selector.request.eligible(f.extension), true);

    f.toolbar.dispose();
});

test('raycast hits belong to the nearest actor, not an eligible ancestor', () => {
    const actor = new Object3D();
    const extension = new Object3D();
    const child = new Object3D();
    actor.add(extension);
    extension.add(child);
    const actors = [actor, extension];
    const hits = [{ object: child, distance: 1 }, { object: actor, distance: 2 }];

    assert.equal(findIntersectedActor(hits, actors, [actor], Infinity), actor);
    assert.equal(findIntersectedActor(hits.slice(0, 1), actors, [actor], Infinity), null);
    assert.equal(findIntersectedActor(hits, actors, [extension], Infinity), extension);
    assert.equal(findIntersectedActor(hits, actors, [extension], 1), null);
});

test('actor lists distinguish extensions with identical names', () => {
    const f = fixture(true);
    click(f.body, 'Selection: Direct');
    click(f.body, 'Extensions');
    click(f.body, 'Edit extension');
    assert.ok(findButton(f.body, 'Proxy (Table)'));
    assert.ok(findButton(f.body, 'Proxy (Ball)'));
    f.toolbar.dispose();
});

test('list selection highlights actors and applies the tool-specific filters', () => {
    const f = fixture();
    click(f.body, 'Selection: Direct');
    click(f.body, 'Extensions');
    click(f.body, 'Create extension');
    assert.ok(findButton(f.body, 'Table'));
    assert.equal(findButton(f.body, 'Proxy'), undefined);
    const tableButton = findButton(f.body, 'Table');
    tableButton.onmouseenter();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, true);
    tableButton.onmouseleave();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, false);
    tableButton.onmouseenter();
    tableButton.onclick();
    assert.equal(f.actor.material.uniforms.isHighLighted.value, false);
    assert.equal(findButton(f.body, 'Back').className, 'authoring-back');

    click(f.body, 'Back');
    click(f.body, 'Back');
    click(f.body, 'Edit extension');
    assert.equal(findButton(f.body, 'Table'), undefined);
    assert.ok(findButton(f.body, 'Proxy'));
    f.sport.display(f.extension, true);
    const proxyButton = findButton(f.body, 'Proxy');
    assert.ok(proxyButton);
    proxyButton.onmouseenter();
    assert.equal(f.extension.material.uniforms.isHighLighted.value, true);
    click(f.body, 'Visualizations');
    assert.equal(f.extension.material.uniforms.isHighLighted.value, false);
    click(f.body, 'Add visualization');
    assert.ok(findButton(f.body, 'Table'));
    assert.ok(findButton(f.body, 'Proxy'));
    f.toolbar.dispose();
});

test('visualization actor lists exclude hidden extensions and refresh when the mode changes', () => {
    const f = fixture();
    f.sport.relationshipsFromActor.get(f.actor).set(f.extension, new Map([[1, f.relationship]]));
    click(f.body, 'Visualizations');
    click(f.body, 'Add visualization');
    assert.ok(f.selector.request.eligible(f.extension));
    click(f.body, 'Selection: Direct');
    assert.ok(findButton(f.body, 'Table'));
    assert.ok(findButton(f.body, 'Ball'));
    assert.equal(findButton(f.body, 'Proxy'), undefined);
    click(f.body, 'Table');
    assert.ok(findButton(f.body, 'Ball'));
    assert.equal(findButton(f.body, 'Proxy'), undefined);
    click(f.body, 'Selection: List');
    assert.ok(findButton(f.body, 'Proxy'));
    click(f.body, 'Selection: Direct');
    assert.equal(findButton(f.body, 'Proxy'), undefined);
    click(f.body, 'Back');
    f.sport.display(f.extension, true);
    click(f.body, 'Table');
    assert.ok(findButton(f.body, 'Proxy'));
    f.toolbar.dispose();
});
