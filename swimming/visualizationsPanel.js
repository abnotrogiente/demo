import "./visualizationsPanel.css";
import { config } from "./params";

function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

const displayValue = value => Number(value.toFixed(4));

/** Builds the DOM of a control. `refresh` pulls the current value from the parameters. */
function createControl(spec) {
    const row = el("label", "vis-row");
    row.append(el("span", "vis-label", spec.label));
    let refresh;

    if (spec.type === "number") {
        const field = el("input", "vis-number");
        field.type = "number";
        field.step = spec.step;
        const hasRange = spec.min !== undefined && spec.max !== undefined;
        const slider = hasRange ? el("input", "vis-slider") : null;
        if (slider) {
            Object.assign(slider, { type: "range", min: spec.min, max: spec.max, step: spec.step });
            slider.addEventListener("input", () => {
                spec.set(parseFloat(slider.value));
                field.value = displayValue(spec.get());
            });
            row.append(slider);
        }
        field.addEventListener("input", () => {
            const value = parseFloat(field.value);
            if (isNaN(value)) return;
            spec.set(value);
            if (slider) slider.value = value;
        });
        row.append(field);
        refresh = () => {
            if (document.activeElement !== field) field.value = displayValue(spec.get());
            if (slider) slider.value = spec.get();
        };
    }
    else if (spec.type === "select") {
        const select = el("select", "vis-select");
        spec.options.forEach(option => select.append(new Option(option, option)));
        select.addEventListener("change", () => spec.set(select.value));
        row.append(select);
        refresh = () => { select.value = spec.get(); };
    }
    else {
        const input = el("input", spec.type === "color" ? "vis-color" : "vis-checkbox");
        input.type = spec.type;
        const isCheckbox = spec.type === "checkbox";
        input.addEventListener(isCheckbox ? "change" : "input", () => spec.set(isCheckbox ? input.checked : input.value));
        row.append(input);
        refresh = () => { if (isCheckbox) input.checked = !!spec.get(); else input.value = spec.get(); };
    }

    refresh();
    return { element: row, refresh };
}

/** A toolbar button opening a panel that lists the visualizations, their activation and their parameters. */
function createVisualizationsPanel() {
    const root = el("div", "vis-toolbar");
    root.id = "vis-toolbar";
    const openButton = el("button", "vis-open-button", "Visualizations ▾");
    const dropdown = el("div", "vis-dropdown");
    const list = el("div", "vis-list");
    const details = el("div", "vis-details");
    dropdown.hidden = true;
    dropdown.append(list, details);
    root.append(openButton, dropdown);
    document.body.appendChild(root);

    // Keep the UI from also driving the camera and the water
    root.addEventListener("mousedown", e => e.stopPropagation());
    root.addEventListener("touchstart", e => e.stopPropagation());
    document.addEventListener("mousedown", e => {
        if (!root.contains(e.target)) close();
    }, true);

    const buttons = new Map();
    let selected = null;
    let refreshDetails = () => { };

    config.visualizationDefs.forEach(def => {
        const button = el("button", "vis-item", def.label);
        button.addEventListener("click", () => select(def));
        buttons.set(def, button);
        list.append(button);
    });

    function select(def) {
        selected = def;
        details.replaceChildren();
        const refreshers = [];

        const header = el("div", "vis-details-header");
        header.append(el("span", "vis-details-title", def.label));
        if (def.isActive) {
            const enable = el("label", "vis-enable");
            const checkbox = el("input");
            checkbox.type = "checkbox";
            checkbox.addEventListener("change", () => {
                def.setActive(checkbox.checked);
                refreshAll();
            });
            enable.append(checkbox, " Enabled");
            header.append(enable);
            refreshers.push(() => { checkbox.checked = def.isActive(); });
        }
        details.append(header);

        def.sections.forEach(section => {
            const sectionElement = el("div", "vis-section");
            if (section.title) sectionElement.append(el("div", "vis-section-title", section.title));
            section.controls.forEach(spec => {
                const control = createControl(spec);
                sectionElement.append(control.element);
                refreshers.push(control.refresh);
            });
            details.append(sectionElement);
        });

        refreshDetails = () => refreshers.forEach(refresh => refresh());
        refreshAll();
    }

    // Events and shortcuts can change the parameters at any time, so the open panel follows them
    function refreshAll() {
        buttons.forEach((button, def) => {
            button.classList.toggle("active", !!(def.isActive && def.isActive()));
            button.classList.toggle("selected", def === selected);
        });
        refreshDetails();
    }

    let ticking = false;
    function tick() {
        ticking = !dropdown.hidden;
        if (!ticking) return;
        refreshAll();
        requestAnimationFrame(tick);
    }

    function close() {
        dropdown.hidden = true;
    }

    openButton.addEventListener("click", () => {
        dropdown.hidden = !dropdown.hidden;
        if (dropdown.hidden) return;
        if (!selected) select(config.visualizationDefs[0]);
        if (!ticking) tick();
    });

    return root;
}

export { createVisualizationsPanel };
