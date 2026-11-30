import test from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { PerspectiveCamera } from "three";
import { renderParameters } from "./parameterControls.js";

class Element {
    constructor(tag) {
        this.tagName = tag;
        this.children = [];
        this.listeners = {};
    }
    appendChild(child) { this.children.push(child); }
    append(...children) { this.children.push(...children); }
    setAttribute() {}
    addEventListener(type, listener) { this.listeners[type] = listener; }
    reportValidity() {
        const value = Number(this.value);
        return this.value !== "" && Number.isFinite(value) && value >= Number(this.min) && value <= Number(this.max);
    }
}

function findControl(element, name) {
    if (element.tagName === "label" && element.children[0].textContent === name) return element.children[1];
    for (const child of element.children) {
        const found = findControl(child, name);
        if (found) return found;
    }
}

test("video and camera parameters update and retain their values", {
    skip: !nodeModule.registerHooks && "Node module hooks are unavailable",
}, async () => {
    const config = {
        params: { showVideo: true, videoInteractive: true, videoOpacity: 1 },
        camera: new PerspectiveCamera(75, 1, 0.1, 1000),
    };
    globalThis.__videoParameterConfig = config;
    globalThis.document = { createElement: tag => new Element(tag) };
    const mocks = {
        "./config": "export const config = globalThis.__videoParameterConfig;",
        "./constants": "export const sportTrees = {};",
        "./cv2": "export const TRACKING_DISABLED = 0, TRACKING_ORANGE = 1, TRACKING_FROM_FILE = 2;",
    };
    const hooks = nodeModule.registerHooks({
        resolve(specifier, context, nextResolve) {
            if (context.parentURL?.endsWith("/table-tennis/uiWindow.js") && mocks[specifier]) {
                return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
            }
            return nextResolve(specifier, context);
        },
    });
    try {
        const { initUI } = await import("./uiWindow.js");
        const calls = [];
        const cvHelper = {
            setVideoInteractive: value => calls.push(["interactive", value]),
            setVideoOpacity: value => calls.push(["opacity", value]),
        };
        initUI({}, { numPose: 0 }, cvHelper);
        const panel = new Element("section");
        renderParameters(panel);
        const interactive = findControl(panel, "Video Interactive");
        const opacity = findControl(panel, "Video Opacity");
        const fov = findControl(panel, "Camera FOV (degrees)");
        assert.equal(interactive.checked, true);
        assert.equal(opacity.value, "1");
        assert.equal(opacity.min, "0");
        assert.equal(opacity.max, "1");
        assert.equal(opacity.step, "any");
        assert.equal(fov.value, "75");
        assert.equal(fov.min, "0");
        assert.equal(fov.max, "180");
        assert.equal(fov.step, "any");
        interactive.checked = false;
        await interactive.listeners.change();
        opacity.value = "0.37";
        await opacity.listeners.change();
        assert.deepEqual(calls, [["interactive", false], ["opacity", 0.37]]);
        assert.equal(config.params.videoInteractive, false);
        assert.equal(config.params.videoOpacity, 0.37);
        const previousProjection = config.camera.projectionMatrix.elements.slice();
        fov.value = "42.5";
        await fov.listeners.change();
        assert.equal(config.camera.fov, 42.5);
        assert.notDeepEqual(config.camera.projectionMatrix.elements, previousProjection);
        fov.value = "181";
        await fov.listeners.change();
        assert.equal(config.camera.fov, 42.5);
        opacity.value = "1.5";
        await opacity.listeners.change();
        assert.equal(config.params.videoOpacity, 0.37);
        assert.equal(calls.length, 2);

        const reopened = new Element("section");
        renderParameters(reopened);
        assert.equal(findControl(reopened, "Video Interactive").checked, false);
        assert.equal(findControl(reopened, "Video Opacity").value, "0.37");
        assert.equal(findControl(reopened, "Camera FOV (degrees)").value, "42.5");
    } finally {
        hooks.deregister();
        delete globalThis.__videoParameterConfig;
    }
});
