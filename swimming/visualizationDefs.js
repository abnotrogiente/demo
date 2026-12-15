// Declarative description of every visualization: how it is toggled and which parameters the panel exposes.
// A control is { type, label, get, set, ...options } and a section is { title, controls }.
// Definitions without `isActive` are plain settings pages (no enable checkbox).

const NONE = "none";

const number = (label, target, key, min, max, step = .01) =>
    ({ type: "number", label, min, max, step, get: () => target[key], set: v => { target[key] = v; } });
const checkbox = (label, target, key) =>
    ({ type: "checkbox", label, get: () => target[key], set: v => { target[key] = v; } });
const transparency = (label, target, key) => ({
    ...number(label, target, key, 0, 1),
    set: value => { target[key] = Math.max(0, Math.min(1, value)); }
});
const color = (label, target, key) => [
    { type: "color", label, get: () => target[key], set: v => { target[key] = v; } },
    transparency(`${label} transparency`, target, `${key}Transparency`)
];
const select = (label, options, get, set) => ({ type: "select", label, options, get, set });
const rangeControls = (ranges, getMode) => ["min", "max"].map(key => ({
    type: "number", label: key === "min" ? "Min value" : "Max value", step: .1,
    visible: () => !!ranges[getMode()],
    get: () => ranges[getMode()] ? ranges[getMode()][key] : 0,
    set: value => { if (ranges[getMode()]) ranges[getMode()][key] = value; }
}));

const flag = (target, key) => ({
    isActive: () => target[key],
    setActive: on => { target[key] = on; }
});

/**
 * A visualization stored as a string mode, where "none" means disabled.
 * The last non-"none" mode is remembered so that it can be restored when re-enabled.
 */
function modeToggle(target, key, options, initialMode = options[0]) {
    let lastMode = options.includes(target[key]) ? target[key] : initialMode;
    const getMode = () => target[key] !== NONE ? target[key] : lastMode;
    return {
        getMode,
        isActive: () => target[key] !== NONE,
        setActive: on => {
            if (target[key] !== NONE) lastMode = target[key];
            target[key] = on ? lastMode : NONE;
        },
        modeControl: label => select(label, options, getMode, mode => {
            lastMode = mode;
            if (target[key] !== NONE) target[key] = mode;
        })
    };
}

export function createVisualizationDefs(params) {
    const vis = params.visualizations;
    const settings = params.visualizationSettings;
    const foam = params.simulation.foam;
    const splashes = params.simulation.splashes;
    const dataOptions = vis.customParametersList.filter(name => name !== NONE);
    const medalModes = ["stars", "bright", "lanes"];

    const foamSection = {
        title: "Foam",
        controls: [
            checkbox("Enabled", foam, "enabled"),
            number("Velocity threshold", foam, "velThreshold", 0, 15),
            number("Max velocity", foam, "velMax", 0, 20),
            number("Dispersion", foam, "dispersion", 0, .1, .001),
            number("Time variation", foam, "timeVariation", 0, 10),
            number("Space variation", foam, "spaceVariation", 0, 100, .1),
            number("Attenuation", foam, "attenuation", 0, .2, .001)
        ]
    };

    // Shared by the visualizations that encode a swimmer data (speed, cycle frequency, acceleration)
    const dataDef = (id, label, key, ranges) => {
        const toggle = modeToggle(vis, key, dataOptions, vis.PARAMETER_CYCLES);
        const currentRange = () => ranges[toggle.getMode()];
        return {
            id, label, isActive: toggle.isActive, setActive: toggle.setActive,
            sections: [
                {
                    title: "Encoded data",
                    controls: [
                        toggle.modeControl("Data"),
                        { type: "number", label: "Min value", step: .1, get: () => currentRange().min, set: v => { currentRange().min = v; } },
                        { type: "number", label: "Max value", step: .1, get: () => currentRange().max, set: v => { currentRange().max = v; } }
                    ]
                },
                foamSection
            ]
        };
    };

    const medalsDef = (id, label, key) => {
        const toggle = modeToggle(vis, key, medalModes);
        return {
            id, label, isActive: toggle.isActive, setActive: toggle.setActive,
            sections: [{ controls: [toggle.modeControl("Mode")] }]
        };
    };

    const linesToggle = modeToggle(vis, "showSwimmersLines", vis.swimmersLinesList.filter(name => name !== NONE), "all");
    const numbers = settings.numbers;
    const numbersSection = { controls: [number("Text scale", numbers, "scale", .2, 3), ...color("Text color", numbers, "color")] };
    const wr = settings.worldRecord;
    const diving = settings.divingDistance;
    const shadow = vis.shadow;
    const streaks = settings.streaks;
    const bubbles = settings.bubbles;

    return [
        {
            id: "flags", label: "Flags", ...flag(vis, "showFlags"),
            sections: [{
                controls: [
                    number("Width", params.flags.flagSize, "x", .1, 10),
                    number("Height", params.flags.flagSize, "y", .1, 10),
                    number("Distance to swimmer", params.flags, "distance", 0, 10),
                    transparency("Transparency", params.flags, "transparency")
                ]
            }]
        },
        {
            id: "streaks", label: "Streaks", ...flag(vis, "showStreaks"),
            sections: [{
                controls: [
                    number("Min speed", streaks, "minSpeed", 0, 10),
                    number("Max speed", streaks, "maxSpeed", 0, 10),
                    ...color("Min speed color", streaks, "minColor"),
                    ...color("Max speed color", streaks, "maxColor"),
                    number("Attenuation (fade speed)", streaks, "attenuation", .01, 2)
                ]
            }]
        },
        {
            id: "bubbles", label: "Bubbles", ...flag(vis, "showBubbles"),
            sections: [{
                controls: [
                    select("Data", ["depth", ...dataOptions], () => bubbles.data, value => { bubbles.data = value; }),
                    ...rangeControls(bubbles.ranges, () => bubbles.data),
                    number("Rate at maximum (/s)", bubbles, "rate", 0, 200, 1),
                    number("Minimum size", bubbles, "sizeMin", .005, .2, .001),
                    number("Maximum size", bubbles, "sizeMax", .005, .2, .001),
                    number("Rise speed", bubbles, "riseSpeed", .05, 2),
                    number("Max surface lifetime (s)", bubbles, "lifetime", .5, 20, .1),
                    { ...number("Min swimmer depth", bubbles, "minDepth", 0, 2), visible: () => bubbles.data === "depth" }
                ]
            }]
        },
        {
            id: "worldRecord", label: "World record", ...flag(vis, "showWR"),
            sections: [
                { title: "Wave", controls: [number("Height", wr, "waveHeight", 0, 1), number("Width", wr, "waveWidth", .05, 2)] },
                { title: "Line", controls: [number("Width", wr, "lineWidth", .01, 1), ...color("Color", wr, "lineColor")] }
            ]
        },
        {
            id: "lines", label: "Neighbour lines", isActive: linesToggle.isActive, setActive: linesToggle.setActive,
            sections: [{
                controls: [
                    linesToggle.modeControl("Swimmers"),
                    select("Line mode", vis.swimmersLinesModeList, () => vis.swimmersLinesMode, mode => { vis.swimmersLinesMode = mode; })
                ]
            }]
        },
        dataDef("customWater", "Water perturbation", "customWaterPerturbation", settings.customWater.ranges),
        dataDef("waterColor", "Water color", "waterColorParameter", settings.waterColor.ranges),
        {
            id: "splashes", label: "Splashes", ...flag(splashes, "enabled"),
            sections: [{ controls: [
                select("Data", vis.customParametersList, () => splashes.data, value => { splashes.data = value; }),
                ...rangeControls(splashes.ranges, () => splashes.data),
                number("Strength threshold", splashes, "strengthThreshold", .1, 10)
            ] }]
        },
        medalsDef("medalsBefore", "Potential medals", "medalsModeBeforeFinish"),
        medalsDef("medalsAfter", "Medals after finish", "medalsModeAfterFinish"),
        { id: "text", label: "Text", ...flag(vis, "showSpeed"), sections: [
            { controls: [select("Data", ["speed"], () => numbers.data, value => { numbers.data = value; })] },
            numbersSection
        ] },
        { id: "finishTimes", label: "Finish times", ...flag(vis, "showFinishTimes"), sections: [numbersSection] },
        {
            id: "divingDistance", label: "Diving distance", ...flag(vis, "showDivingDistance"),
            sections: [
                {
                    title: "Water ripples",
                    controls: [
                        number("Amplitude", diving, "amplitude", 0, .3, .001),
                        number("Speed", diving, "speed", .1, 4),
                        number("Spatial attenuation", diving, "spatialAttenuation", .1, 3),
                        number("Temporal attenuation", diving, "temporalAttenuation", .5, 20, .1)
                    ]
                },
                {
                    title: "Drawn ripples",
                    controls: [
                        number("Line width", diving, "lineWidth", .02, 1),
                        number("Diving min distance", diving, "divingMin", 0, 25, .1),
                        number("Diving max distance", diving, "divingMax", 0, 25, .1),
                        number("Breakout min distance", diving, "breakoutMin", 0, 25, .1),
                        number("Breakout max distance", diving, "breakoutMax", 0, 25, .1),
                        ...color("Min color", diving, "minColor"),
                        ...color("Max color", diving, "maxColor")
                    ]
                }
            ]
        },
        {
            id: "shadow", label: "Shadows", ...flag(shadow, "enabled"),
            sections: [
                { title: "Shadow", controls: [number("Size", shadow, "shadowRadius", 0, 2), number("Power", shadow, "shadowPower", .1, 2)] },
                {
                    title: "Circle",
                    controls: [
                        checkbox("Show circle", shadow, "showCircle"),
                        number("Radius", shadow, "circleRadius", .5, 2),
                        number("Stroke", shadow, "circleStroke", .1, .5),
                        ...color("Color", shadow, "circleColor")
                    ]
                }
            ]
        },
        {
            id: "medalColors", label: "Medal colors",
            sections: [{
                controls: [
                    ...color("Gold", settings.medalColors, "gold"),
                    ...color("Silver", settings.medalColors, "silver"),
                    ...color("Bronze", settings.medalColors, "bronze")
                ]
            }]
        }
    ];
}
