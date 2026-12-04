import { createActionButton, createLabel, getModeName } from "./selectionPanelDom.js";
import { renderParameters } from "./parameterControls.js";
import { extensionShapes } from "./extendedReferents.js";
import { BounceModes, EnableModes, GlyphModes, MetaDataModes, SportActorInterationTypes } from "./constants.js";

const activeColor = 'rgba(56, 161, 105, 0.4)';
const defaultColor = 'rgba(255,255,255,0.06)';
const visualizationPatterns = ['Glyph', 'Decal', 'Physics'];
const visualizationChoices = new Map([
    [SportActorInterationTypes.CONTACT, [
        { pattern: 'Glyph', name: 'Color', parameter: 'bounce', value: BounceModes.COLOR },
        { pattern: 'Glyph', name: 'Color Temp', parameter: 'bounce', value: BounceModes.COLOR_TEMP },
        { pattern: 'Decal', name: 'Heatmap', parameter: 'bounce', value: BounceModes.HEATMAP },
        { pattern: 'Physics', name: 'Ripples', parameter: 'bounce', value: BounceModes.RIPPLE },
        { pattern: 'Physics', name: 'Explosion', parameter: 'bounce', value: BounceModes.EXPLOSION },
    ]],
    [SportActorInterationTypes.PROJECTION, [
        { pattern: 'Glyph', name: 'Instantaneous projection', parameter: 'instantaneous', value: EnableModes.ENABLED },
        { pattern: 'Decal', name: 'Trace projection', parameter: 'trace', value: EnableModes.ENABLED },
    ]],
    [SportActorInterationTypes.METADATA, [
        { pattern: 'Glyph', name: 'Text', parameter: 'glyph', value: GlyphModes.TEXT },
        { pattern: 'Glyph', name: 'Arrow', parameter: 'glyph', value: GlyphModes.ARROW },
    ]],
]);
const arrowMetadataModes = [MetaDataModes.NONE, MetaDataModes.POSITION, MetaDataModes.SPEED];

export function createAuthoringToolbar({ sport, selector, referentMover }) {
    const baseName = actor => actor.userData.label || actor.name || 'Object';
    const actorName = actor => {
        const name = baseName(actor);
        if (sport.actors.filter(item => baseName(item) === name).length < 2) return name;
        const owner = [...sport.extensionsFromActor].find(([, extensions]) => extensions.includes(actor))?.[0];
        const ownerName = owner && baseName(owner);
        const detail = ownerName && ownerName !== name ? ownerName : actor.name;
        return detail && detail !== name ? `${name} (${detail})` : `${name} (${actor.uuid || sport.actors.indexOf(actor) + 1})`;
    };
    const root = document.createElement('div');
    root.className = 'authoring-ui';
    const toolbar = document.createElement('nav');
    toolbar.className = 'authoring-toolbar';
    toolbar.setAttribute('aria-label', 'Authoring tools');
    const panel = document.createElement('section');
    panel.className = 'authoring-panel';
    panel.hidden = true;
    root.append(toolbar, panel);
    document.body.appendChild(root);

    let activeTool = null;
    let pendingSelection = null;
    let relatedActor = null;
    let endHover = null;
    let editedExtension = null;
    let editSession = null;
    const toolButtons = new Map();
    const isAvailableVisualizationActor = actor => !sport.isExtension(actor) || sport.isDisplayed(actor);

    function clearHover() {
        if (!endHover) return;
        const cleanup = endHover;
        endHover = null;
        cleanup();
    }

    function button(container, label, action, selected = false) {
        const element = createActionButton(label);
        element.className = 'authoring-action';
        element.style.background = selected ? activeColor : defaultColor;
        element.onclick = action;
        container.appendChild(element);
        return element;
    }

    function view(title, back) {
        clearHover();
        selector.cancelSelection();
        if (referentMover.mesh !== undefined) referentMover.end();
        pendingSelection = null;
        relatedActor = null;
        editedExtension = null;
        panel.hidden = false;
        panel.replaceChildren();
        const header = document.createElement('div');
        header.className = 'authoring-panel-header';
        header.appendChild(createLabel(title));
        const close = createActionButton('Close');
        close.onclick = closePanel;
        header.appendChild(close);
        panel.appendChild(header);
        if (back) {
            const backButton = button(panel, 'Back', back);
            backButton.className = 'authoring-back';
            backButton.style.background = 'transparent';
        }
        return panel;
    }

    function addEditActions() {
        if (!editSession) return;
        const footer = document.createElement('div');
        footer.className = 'authoring-confirm-actions';
        const cancel = button(footer, 'Cancel', () => finishEdit(false));
        cancel.className = 'authoring-confirm authoring-confirm-cancel';
        cancel.style.background = '';
        const ok = button(footer, 'OK', () => finishEdit(true));
        ok.className = 'authoring-confirm authoring-confirm-ok';
        ok.style.background = '';
        panel.appendChild(footer);
    }

    function closePanel() {
        clearHover();
        cancelEdit();
        selector.cancelSelection();
        if (referentMover.mesh !== undefined) referentMover.end();
        pendingSelection = null;
        relatedActor = null;
        editedExtension = null;
        panel.hidden = true;
        panel.replaceChildren();
        activeTool = null;
        toolButtons.forEach(element => element.setAttribute('aria-pressed', 'false'));
    }

    function cancelEdit() {
        if (!editSession) return;
        const session = editSession;
        editSession = null;
        editedExtension = null;
        if (referentMover.mesh !== undefined) referentMover.end();
        if (session.created) sport.removeExtension(session.actor);
        else sport.restoreExtensionState(session.actor, session.state);
        sport.discardExtensionState(session.state);
    }

    function finishEdit(accept) {
        if (!accept) cancelEdit();
        else {
            const session = editSession;
            editSession = null;
            editedExtension = null;
            if (referentMover.mesh !== undefined) referentMover.end();
            if (session.pendingRemoval) sport.removeExtension(session.actor);
            sport.discardExtensionState(session.state);
        }
        closePanel();
    }

    function beginEdit(actor, created = false) {
        editSession = { actor, created, state: created ? null : sport.captureExtensionState(actor), pendingRemoval: false };
    }

    function highlightActorsOnHover(element, actors) {
        element.onmouseenter = () => {
            clearHover();
            const highlightedActors = [...new Set(actors)].filter(actor => actor.material?.uniforms?.isHighLighted);
            const previousValues = new Map(highlightedActors.map(actor => {
                const uniform = actor.material.uniforms.isHighLighted;
                return [uniform, uniform.value];
            }));
            previousValues.forEach((previous, uniform) => { uniform.value = true; });
            highlightedActors.forEach(actor => sport.setExtensionSupportHighlight(actor));
            endHover = () => {
                previousValues.forEach((previous, uniform) => { uniform.value = previous; });
                highlightedActors.forEach(actor => sport.setExtensionSupportHighlight(actor));
            };
        };
        element.onmouseleave = clearHover;
    }

    function actorButton(container, actor, onSelect) {
        const element = button(container, actorName(actor), onSelect);
        highlightActorsOnHover(element, [actor]);
    }

    function selectActor(title, eligible, onSelect, back, listEligible = eligible) {
        view(title, back);
        if (referentMover.mesh !== undefined) referentMover.end();
        const selection = { title, eligible, onSelect, back, listEligible };
        pendingSelection = selection;
        if (sport.directReferentSelection) {
            panel.appendChild(createLabel('Click an actor in the scene, or switch to List mode.'));
            selector.requestSelection(eligible, actor => {
                if (pendingSelection !== selection) return;
                pendingSelection = null;
                onSelect(actor);
            });
        } else {
            const actors = sport.actors.filter(listEligible);
            if (!actors.length) panel.appendChild(createLabel('No eligible actors available.'));
            actors.forEach(actor => actorButton(panel, actor, () => onSelect(actor)));
        }
    }

    function extensions() {
        view('Extensions');
        button(panel, 'Create extension', createExtension);
        button(panel, 'Edit extension', editExtension);
        button(panel, sport.extensionSupportsVisible ? 'Hide Supports' : 'Show Supports', () => {
            sport.setExtensionSupportsVisible(!sport.extensionSupportsVisible);
            extensions();
        });
    }

    function createExtension() {
        selectActor('Select an actor to extend', actor => !sport.isExtension(actor), chooseExtensionShape, extensions);
    }

    function chooseExtensionShape(actor) {
        view(`Choose a shape for ${actorName(actor)}`, createExtension);
        const error = createLabel('');
        error.setAttribute('role', 'alert');
        error.hidden = true;
        panel.appendChild(error);
        extensionShapes.forEach(shape => {
            let preview = null;
            const shapeButton = button(panel, shape, () => {
                const selected = preview;
                preview = null;
                if (selected) endHover = null;
                try {
                    const extension = sport.createExtension(actor, shape, selected ? { preview: selected } : {});
                    beginEdit(extension, true);
                    showCharacteristics(extension, () => showExtensionEditor(extension));
                } catch (cause) {
                    if (selected && sport.extensionPreviews.has(selected)) sport.removeExtensionPreview(selected);
                    console.error('Unable to create extension:', cause);
                    error.textContent = `Unable to create extension: ${cause.message}`;
                    error.hidden = false;
                }
            });
            shapeButton.onmouseenter = () => {
                clearHover();
                try {
                    preview = sport.createExtensionPreview(actor, shape);
                    const current = preview;
                    endHover = () => {
                        preview = null;
                        sport.removeExtensionPreview(current);
                    };
                    error.hidden = true;
                } catch (cause) {
                    console.error('Unable to preview extension:', cause);
                    error.textContent = `Unable to preview extension: ${cause.message}`;
                    error.hidden = false;
                }
            };
            shapeButton.onmouseleave = clearHover;
        });
    }

    function editExtension() {
        selectActor('Select an extension to edit', actor => sport.isExtension(actor), actor => {
            beginEdit(actor);
            showExtensionEditor(actor);
        }, extensions);
    }

    function showExtensionEditor(actor) {
        view(`Edit: ${actorName(actor)}`, () => { cancelEdit(); editExtension(); });
        editedExtension = actor;
        if (editSession.pendingRemoval) {
            panel.appendChild(createLabel('This extension will be removed when confirmed.'));
            button(panel, 'Undo removal', () => {
                sport.display(actor, editSession.displayBeforeRemoval);
                editSession.pendingRemoval = false;
                showExtensionEditor(actor);
            });
            addEditActions();
            return;
        }
        button(panel, sport.isDisplayed(actor) ? 'Hide extension' : 'Show extension', () => {
            sport.display(actor, !sport.isDisplayed(actor));
            showExtensionEditor(actor);
        });
        button(panel, 'Characteristics', () => showCharacteristics(actor, () => showExtensionEditor(actor)));
        button(panel, 'Manipulate', () => manipulateExtension(actor));
        button(panel, 'Remove extension', () => {
            editSession.displayBeforeRemoval = sport.isDisplayed(actor);
            editSession.pendingRemoval = true;
            sport.display(actor, false);
            showExtensionEditor(actor);
        });
        addEditActions();
    }

    function editParameters(item, back, onChange = (name, value) => { item.params[name].value = value; }, actor = null, settings = {}) {
        view(settings.title || item.name, back);
        editedExtension = actor;
        const isMetadata = item.type === SportActorInterationTypes.METADATA && !actor;
        if (isMetadata && item.params.glyph.value === GlyphModes.ARROW) {
            panel.appendChild(createLabel('Arrow supports position and speed metadata. Select one to display it.'));
        } else if (isMetadata && item.params.metaData.value === MetaDataModes.NONE) {
            panel.appendChild(createLabel('Select metadata to display.'));
        }
        const entries = Object.entries(item.params || {})
            .filter(([name]) => !settings.hiddenParameters?.has(name));
        if (!entries.length) panel.appendChild(createLabel('No parameters available.'));
        entries.forEach(([name, param]) => {
            const group = document.createElement('div');
            group.className = 'authoring-parameter';
            const label = createLabel(`${name}: ${getModeName(param.enum, param.value)}`);
            group.appendChild(label);
            const options = document.createElement('div');
            options.className = 'authoring-options';
            Object.entries(param.enum || {}).forEach(([key, value]) => {
                if (isMetadata && name === 'metaData' && item.params.glyph.value === GlyphModes.ARROW &&
                    !arrowMetadataModes.includes(value)) return;
                const option = button(options, key, () => {
                    if (param.value === value) return;
                    onChange(name, value);
                    if (isMetadata && name === 'glyph') {
                        if (value === GlyphModes.ARROW && !arrowMetadataModes.includes(item.params.metaData.value)) {
                            item.params.metaData.value = MetaDataModes.NONE;
                        }
                        editParameters(item, back, onChange, actor, settings);
                        return;
                    }
                    label.textContent = `${name}: ${key}`;
                    Array.from(options.children).forEach(child => {
                        const selected = child === option;
                        child.style.background = selected ? activeColor : defaultColor;
                        child.setAttribute('aria-pressed', String(selected));
                    });
                }, param.value === value);
                option.setAttribute('aria-pressed', String(param.value === value));
            });
            group.appendChild(options);
            panel.appendChild(group);
        });
        addEditActions();
    }

    function visualizations() {
        view('Visualizations');
        button(panel, 'Add visualization', addVisualization);
        button(panel, 'Edit visualization', () => listVisualizations('Edit'));
        button(panel, 'Remove visualization', () => listVisualizations('Remove'));
    }

    function listVisualizations(action) {
        view(`${action} visualization`, visualizations);
        const relationships = sport.visualizations.list();
        if (!relationships.length) panel.appendChild(createLabel('No visualizations created.'));
        relationships.forEach(relationship => {
            const label = `${actorName(relationship.actor1)} / ${actorName(relationship.actor2)} - ${relationship.name}`;
            const relationshipButton = (text, onSelect) => {
                const element = button(panel, text, onSelect);
                highlightActorsOnHover(element, [relationship.actor1, relationship.actor2]);
            };
            if (action === 'Remove') {
                relationshipButton(label, () => {
                    sport.visualizations.remove(relationship);
                    listVisualizations(action);
                });
                return;
            }
            const choices = visualizationChoices.get(relationship.type);
            if (!choices) {
                relationshipButton(label, () => {
                    sport.visualizations.add(relationship);
                    editParameters(relationship, () => listVisualizations(action));
                });
                return;
            }
            const active = choices.filter(choice => relationship.params[choice.parameter].value === choice.value);
            if (!active.length) {
                relationshipButton(label, () => chooseVisualizationPattern(
                    relationship, () => listVisualizations(action), { editing: true, choice: null }));
            }
            active.forEach(choice => relationshipButton(`${label} - ${choice.name}`, () => {
                const back = () => listVisualizations(action);
                const flow = { editing: true, choice };
                chooseVisualization(relationship, choice.pattern, back, flow);
            }));
        });
    }

    function addVisualization() {
        selectActor('Select the first actor', () => true, showRelatedActors, visualizations,
            isAvailableVisualizationActor);
    }

    function showRelatedActors(actor) {
        view(`Related to ${actorName(actor)}`, addVisualization);
        relatedActor = actor;
        const related = sport.relationshipsFromActor.get(actor) || new Map();
        const available = [...related].filter(([other]) =>
            sport.directReferentSelection || isAvailableVisualizationActor(other));
        if (!available.length) panel.appendChild(createLabel('No eligible relationships available for this actor.'));
        available.forEach(([other, types]) => {
            actorButton(panel, other, () => showRelationships(actor, other, types));
        });
    }

    function showRelationships(actor, other, types) {
        const back = () => showRelatedActors(actor);
        view(`Relationships with ${actorName(other)}`, back);
        if (!types.size) panel.appendChild(createLabel('No relationship types available.'));
        types.forEach(relationship => {
            button(panel, relationship.name, () =>
                chooseVisualizationPattern(relationship, () => showRelationships(actor, other, types)));
        });
    }

    function chooseVisualizationPattern(relationship, back, flow = { editing: false, choice: null }) {
        view(`Choose a pattern: ${relationship.name}`, back);
        const choices = visualizationChoices.get(relationship.type);
        if (!choices) {
            panel.appendChild(createLabel('No visualization patterns are defined for this relationship.'));
            button(panel, 'Configure relationship parameters', () => {
                sport.visualizations.add(relationship);
                editParameters(relationship, () => chooseVisualizationPattern(relationship, back, flow));
            });
            return;
        }
        visualizationPatterns.forEach(pattern => button(panel, pattern, () =>
            chooseVisualization(relationship, pattern, back, flow)));
    }

    function chooseVisualization(relationship, pattern, back, flow) {
        view(`Choose a ${pattern} visualization`, () => chooseVisualizationPattern(relationship, back, flow));
        const choices = visualizationChoices.get(relationship.type).filter(choice => choice.pattern === pattern);
        const registered = sport.visualizations.list().includes(relationship);
        if (!choices.length) panel.appendChild(createLabel('No visualizations available for this pattern.'));
        choices.forEach(choice => {
            const selected = flow.editing ? flow.choice === choice :
                registered && relationship.params[choice.parameter].value === choice.value;
            const control = button(panel, choice.name, () => {
                if (flow.editing && flow.choice && flow.choice.parameter !== choice.parameter) {
                    const previous = relationship.params[flow.choice.parameter];
                    if (previous.value === flow.choice.value) previous.value = previous.default;
                }
                relationship.params[choice.parameter].value = choice.value;
                flow.choice = choice;
                if (relationship.type === SportActorInterationTypes.METADATA && choice.value === GlyphModes.ARROW &&
                    !arrowMetadataModes.includes(relationship.params.metaData.value)) {
                    relationship.params.metaData.value = MetaDataModes.NONE;
                }
                sport.visualizations.add(relationship);
                const hiddenParameters = new Set(visualizationChoices.get(relationship.type)
                    .map(visualization => visualization.parameter));
                if (Object.keys(relationship.params).some(name => !hiddenParameters.has(name))) {
                    editParameters(relationship, () => chooseVisualization(relationship, pattern, back, flow),
                        undefined, null, { title: `${relationship.name}: ${choice.name}`, hiddenParameters });
                } else {
                    chooseVisualization(relationship, pattern, back, flow);
                }
            }, selected);
            control.setAttribute('aria-pressed', String(selected));
        });
    }

    function manipulateExtension(actor) {
        view(`Manipulate: ${actorName(actor)}`, () => showExtensionEditor(actor));
        editedExtension = actor;
        const buttons = [];
        referentMover.toolNames.forEach(tool => {
            const control = button(panel, tool, () => {
                if (referentMover.isMeshAndTool(actor, tool)) referentMover.end();
                else referentMover.setControl(actor, tool);
                buttons.forEach(({ element, name }) => {
                    const selected = referentMover.isMeshAndTool(actor, name);
                    element.style.background = selected ? activeColor : defaultColor;
                    element.setAttribute('aria-pressed', String(selected));
                });
            }, referentMover.isMeshAndTool(actor, tool));
            control.setAttribute('aria-pressed', String(referentMover.isMeshAndTool(actor, tool)));
            buttons.push({ element: control, name: tool });
        });
        const presets = sport.getExtensionPosePresets(actor);
        if (presets.length) panel.appendChild(createLabel('Pose presets'));
        presets.forEach(preset => button(panel, preset, () => sport.applyExtensionPosePreset(actor, preset)));
        addEditActions();
    }

    function showCharacteristics(actor, back) {
        view(`Characteristics: ${actorName(actor)}`, back);
        editedExtension = actor;
        const items = sport.characteristicsFromActor.get(actor);
        if (!items || !items.size) {
            panel.appendChild(createLabel('No characteristics available.'));
            addEditActions();
            return;
        }
        items.forEach((characteristic, type) => {
            button(panel, characteristic.name, () => editParameters(
                characteristic,
                () => showCharacteristics(actor, back),
                (name, value) => sport.setCharacteristic(actor, type, value, name),
                actor,
            ));
        });
        addEditActions();
    }

    [
        ['Parameters', () => renderParameters(view('Parameters'))],
        ['Extensions', extensions],
        ['Visualizations', visualizations],
    ].forEach(([name, open]) => {
        const element = button(toolbar, name, () => {
            if (activeTool === name && !panel.hidden) {
                closePanel();
                return;
            }
            cancelEdit();
            if (referentMover.mesh !== undefined) referentMover.end();
            activeTool = name;
            toolButtons.forEach((other, key) => other.setAttribute('aria-pressed', String(key === name)));
            open();
        });
        element.setAttribute('aria-pressed', 'false');
        toolButtons.set(name, element);
    });

    const selectionMode = button(toolbar, '', () => {
        sport.directReferentSelection = !sport.directReferentSelection;
        updateSelectionMode();
        if (pendingSelection) {
            const { title, eligible, onSelect, back, listEligible } = pendingSelection;
            selectActor(title, eligible, onSelect, back, listEligible);
        } else if (relatedActor) {
            showRelatedActors(relatedActor);
        }
    });
    function updateSelectionMode() {
        selectionMode.textContent = `Selection: ${sport.directReferentSelection ? 'Direct' : 'List'}`;
        selectionMode.title = 'Switch between clicking an actor and choosing from a list';
    }
    updateSelectionMode();

    return {
        forgetActor(actor) {
            if (editSession?.actor === actor) {
                sport.discardExtensionState(editSession.state);
                editSession = null;
                editedExtension = null;
                closePanel();
            } else if (editedExtension === actor) closePanel();
        },
        dispose() {
            closePanel();
            root.remove();
        },
    };
}
