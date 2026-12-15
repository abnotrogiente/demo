function createVisualizationsGUI(gui, config, maxSparks) {
    const active = gui.addFolder("Active visualizations");
    const vis = config.params.visualizations;
    const simulation = config.params.simulation;
    const effects = [];

    function effect(name, isActive, controls) {
        const folder = active.addFolder(name);
        folder.close();
        controls(folder);
        effects.push({ folder, isActive, visible: null });
    }

    function control(folder, object, property, name, ...options) {
        return folder.add(object, property, ...options).name(name).listen();
    }

    effect("World record", () => vis.showWR, folder => {
        control(folder, vis, "showWR", "enabled");
        const wave = folder.addFolder("Wave");
        control(wave, vis.worldRecord, "waveHeight", "height", 0, 3);
        control(wave, vis.worldRecord, "waveWidth", "width", .05, 5);
        control(wave, vis.worldRecord, "amplitude", "amplitude", 0, .5);
        control(wave, vis.worldRecord, "standardDeviation", "standard deviation", .1, 2);
        const line = folder.addFolder("Line");
        control(line, vis.worldRecord, "lineWidth", "width", 0, 2);
        line.addColor(vis.worldRecord, "lineColor", 1).name("color").listen();
    });

    effect("Flags", () => vis.showFlags || (config.transitions.showFlags && config.transitions.showFlags.opacity > 0), folder => {
        control(folder, vis, "showFlags", "enabled");
        control(folder, config.params.flags.flagSize, "x", "width", .01, 10);
        control(folder, config.params.flags.flagSize, "y", "height", .01, 10);
    });
    effect("Swimmer lines", () => vis.showSwimmersLines !== "none", folder => {
        control(folder, vis, "showSwimmersLines", "show", vis.swimmersLinesList);
        control(folder, vis, "swimmersLinesMode", "mode", vis.swimmersLinesModeList);
    });
    for (const [name, property] of [["Medals before finish", "medalsModeBeforeFinish"], ["Medals after finish", "medalsModeAfterFinish"]]) {
        effect(name, () => vis[property] !== "none", folder => {
            control(folder, vis, property, "mode", ["none", "stars", "bright", "lanes"]);
        });
    }
    for (const [name, property] of [
        ["Speed", "showSpeed"], ["Diving distance", "showDivingDistance"],
        ["Finish times", "showFinishTimes"], ["Streaks", "showStreaks"]
    ]) {
        effect(name, () => vis[property], folder => {
            control(folder, vis, property, "enabled");
            if (property === "showSpeed" || property === "showFinishTimes") {
                control(folder, config.params.flags.flagSize, "x", "text size (shared with flags)", .01, 10);
            }
        });
    }
    effect("Water color", () => vis.waterColorParameter !== "none", folder => {
        control(folder, vis, "waterColorParameter", "parameter", vis.customParametersList);
    });
    effect("Water perturbation", () => vis.customWaterPerturbation !== "none", folder => {
        control(folder, vis, "customWaterPerturbation", "parameter", vis.customParametersList);
    });
    effect("Swimmer shadows", () => vis.shadow.enabled, folder => {
        control(folder, vis.shadow, "enabled", "enabled");
        control(folder, vis.shadow, "shadowRadius", "radius", 0, 2);
        control(folder, vis.shadow, "shadowPower", "power", .1, 2);
        control(folder, vis.shadow, "showCircle", "circle");
        control(folder, vis.shadow, "circleRadius", "circle radius", .5, 2);
        control(folder, vis.shadow, "circleStroke", "circle stroke", .1, .5);
    });
    effect("Sparks", () => vis.sparks.enabled, folder => {
        control(folder, vis.sparks, "enabled", "enabled");
        control(folder, vis.sparks, "glow", "glow", 1, 30);
        control(folder, vis.sparks, "lengthFactor", "length factor", .1, 10);
        control(folder, vis.sparks, "glowOffset", "glow offset", .1, 3);
        control(folder, vis.sparks, "stroke", "stroke", .001, .05);
        control(folder, vis.sparks, "num", "number", 10, maxSparks).step(1);
        control(folder, vis.sparks, "sizeFactor", "size factor", 10, 100);
    });
    effect("Area conservation", () => vis.areaConservation.enabled, folder => {
        control(folder, vis.areaConservation, "enabled", "enabled");
        control(folder, vis.areaConservation, "optimized", "optimized");
        control(folder, vis.areaConservation, "legibility", "legibility", 0, 1);
    });
    effect("Foam", () => simulation.foam.enabled, folder => {
        control(folder, simulation.foam, "enabled", "enabled");
        control(folder, simulation.foam, "velThreshold", "velocity threshold", 0, 15);
        control(folder, simulation.foam, "velMax", "max velocity", 0, 20);
        control(folder, simulation.foam, "dispersion", "dispersion", 0, .1);
        control(folder, simulation.foam, "timeVariation", "time variation", 0, 10);
        control(folder, simulation.foam, "spaceVariation", "space variation", 0, 100);
        control(folder, simulation.foam, "attenuation", "attenuation", 0, .2);
    });
    effect("Splashes", () => simulation.splashes.enabled, folder => {
        control(folder, simulation.splashes, "enabled", "enabled");
        control(folder, simulation.splashes, "strengthThreshold", "strength threshold", .1, 10);
    });

    return () => {
        for (const item of effects) {
            const visible = Boolean(item.isActive());
            if (visible !== item.visible) {
                item.folder.show(visible);
                item.visible = visible;
            }
        }
    };
}

export { createVisualizationsGUI };
