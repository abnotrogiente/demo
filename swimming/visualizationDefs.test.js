import test from "node:test";
import assert from "node:assert/strict";
import { createVisualizationDefs } from "./visualizationDefs.js";
import { normalizeVisualizationValue } from "./visualizationData.js";

function fixture() {
    const ranges = () => ({
        "cycle frequency": { min: 50, max: 80 },
        speed: { min: 1, max: 3 },
        acceleration: { min: 0, max: 2 }
    });
    const params = {
        visualizations: {
            customParametersList: ["none", "cycle frequency", "speed", "acceleration"],
            PARAMETER_CYCLES: "cycle frequency",
            swimmersLinesList: ["none", "all"], swimmersLinesModeList: ["neighbours"],
            showSwimmersLines: "none", customWaterPerturbation: "none", waterColorParameter: "none",
            medalsModeBeforeFinish: "none", medalsModeAfterFinish: "none",
            shadow: {}
        },
        visualizationSettings: {
            numbers: { data: "speed" }, bubbles: { data: "depth", ranges: ranges() },
            streaks: {}, worldRecord: {}, customWater: { ranges: ranges() },
            waterColor: { ranges: ranges() }, divingDistance: {}, medalColors: {}
        },
        simulation: { foam: {}, splashes: { enabled: true, data: "none", ranges: ranges() } },
        flags: { flagSize: {}, transparency: 0 }
    };
    return { params, defs: createVisualizationDefs(params) };
}

const controls = def => def.sections.flatMap(section => section.controls);
const control = (def, label) => controls(def).find(item => item.label === label);

test("each panel color has an independently adjustable transparency", () => {
    const { defs } = fixture();
    for (const def of defs) {
        const items = controls(def);
        for (const item of items.filter(item => item.type === "color")) {
            const alpha = items.find(spec => spec.label === `${item.label} transparency`);
            assert.ok(alpha, `${def.label}: ${item.label}`);
            alpha.set(.4);
            assert.equal(alpha.get(), .4);
            alpha.set(2);
            assert.equal(alpha.get(), 1);
        }
    }
});

test("flag transparency is adjustable and clamped", () => {
    const { defs, params } = fixture();
    const alpha = control(defs.find(def => def.id === "flags"), "Transparency");
    alpha.set(.6);
    assert.equal(params.flags.transparency, .6);
    alpha.set(-1);
    assert.equal(alpha.get(), 0);
    alpha.set(2);
    assert.equal(alpha.get(), 1);
});

test("text, splashes and bubbles expose their modes and per-data ranges", () => {
    const { defs, params } = fixture();
    const text = defs.find(def => def.id === "text");
    assert.deepEqual(control(text, "Data").options, ["speed"]);

    const splashes = defs.find(def => def.id === "splashes");
    const bubbles = defs.find(def => def.id === "bubbles");
    assert.deepEqual(control(splashes, "Data").options, ["none", "cycle frequency", "speed", "acceleration"]);
    assert.deepEqual(control(bubbles, "Data").options, ["depth", "cycle frequency", "speed", "acceleration"]);
    assert.equal(control(splashes, "Min value").visible(), false);
    assert.equal(control(bubbles, "Min value").visible(), false);
    assert.equal(control(bubbles, "Min swimmer depth").visible(), true);
    control(splashes, "Data").set("speed");
    control(bubbles, "Data").set("acceleration");
    assert.equal(control(bubbles, "Min swimmer depth").visible(), false);
    control(splashes, "Min value").set(2);
    control(bubbles, "Max value").set(4);
    assert.equal(params.simulation.splashes.ranges.speed.min, 2);
    assert.equal(params.visualizationSettings.bubbles.ranges.acceleration.max, 4);
    assert.equal(control(splashes, "Min value").visible(), true);
    splashes.setActive(false);
    assert.equal(params.simulation.splashes.enabled, false);
});

test("data intensity clamps at both limits, including a zero-width range", () => {
    const range = { min: 1, max: 3 };
    assert.equal(normalizeVisualizationValue(0, range), 0);
    assert.equal(normalizeVisualizationValue(2, range), .5);
    assert.equal(normalizeVisualizationValue(4, range), 1);
    assert.equal(normalizeVisualizationValue(1, { min: 1, max: 1 }), 0);
});
