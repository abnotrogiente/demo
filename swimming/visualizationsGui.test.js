import test from "node:test";
import assert from "node:assert/strict";
import { createVisualizationsGUI } from "./visualizationsGui.js";

class Folder {
    constructor(name) {
        this.name = name;
        this.folders = [];
        this.controls = [];
        this.visible = true;
    }
    addFolder(name) {
        const folder = new Folder(name);
        this.folders.push(folder);
        return folder;
    }
    close() { return this; }
    show(visible) { this.visible = visible; return this; }
    add(object, property) {
        const controller = {
            object, property,
            name() { return this; },
            listen() { return this; },
            step() { return this; },
            setValue(value) { this.object[this.property] = value; }
        };
        this.controls.push(controller);
        return controller;
    }
    addColor(object, property) { return this.add(object, property); }
}

function fixture() {
    const visualizations = {
        showWR: false, worldRecord: {
            waveHeight: 1, waveWidth: 1, amplitude: .2, standardDeviation: .25,
            lineWidth: .1, lineColor: [1, 1, 1]
        },
        showFlags: false, showSwimmersLines: "none", swimmersLinesList: ["none", "all"],
        swimmersLinesMode: "neighbours", swimmersLinesModeList: ["neighbours"],
        medalsModeBeforeFinish: "none", medalsModeAfterFinish: "none",
        showSpeed: false, showDivingDistance: false, showFinishTimes: false, showStreaks: false,
        waterColorParameter: "none", customWaterPerturbation: "none", customParametersList: ["none", "speed"],
        shadow: { enabled: false }, sparks: { enabled: false }, areaConservation: { enabled: false }
    };
    const config = {
        transitions: {},
        params: {
            visualizations,
            simulation: { foam: { enabled: false }, splashes: { enabled: false } },
            flags: { flagSize: { x: 1, y: 1 } }
        }
    };
    const gui = new Folder("root");
    const update = createVisualizationsGUI(gui, config, 100);
    const active = gui.folders[0];
    return { visualizations, config, active, update };
}

test("active effects follow configuration changes and flag transitions", () => {
    const { visualizations: vis, config, active, update } = fixture();
    const visible = () => active.folders.filter(folder => folder.visible).map(folder => folder.name);
    update();
    assert.deepEqual(visible(), []);

    vis.showWR = true;
    vis.showSwimmersLines = "all";
    vis.medalsModeAfterFinish = "lanes";
    config.params.simulation.foam.enabled = true;
    config.transitions.showFlags = { opacity: .5 };
    update();
    assert.deepEqual(visible(), ["World record", "Flags", "Swimmer lines", "Medals after finish", "Foam"]);

    vis.showWR = false;
    config.transitions.showFlags.opacity = 0;
    update();
    assert.deepEqual(visible(), ["Swimmer lines", "Medals after finish", "Foam"]);
});

test("world record controls edit the shared wave and line settings", () => {
    const { visualizations: vis, active } = fixture();
    const record = active.folders.find(folder => folder.name === "World record");
    const wave = record.folders.find(folder => folder.name === "Wave");
    const line = record.folders.find(folder => folder.name === "Line");
    assert.deepEqual(wave.controls.map(control => control.property), [
        "waveHeight", "waveWidth", "amplitude", "standardDeviation"
    ]);
    assert.deepEqual(line.controls.map(control => control.property), ["lineWidth", "lineColor"]);
    assert.ok([...wave.controls, ...line.controls].every(control => control.object === vis.worldRecord));
    wave.controls[0].setValue(2);
    line.controls[1].setValue([1, 0, 0]);
    assert.equal(vis.worldRecord.waveHeight, 2);
    assert.deepEqual(vis.worldRecord.lineColor, [1, 0, 0]);
});
