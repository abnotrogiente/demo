const parameters = [];
const categoryOrder = ["Video", "Camera", "Pose detection", "Tracking", "Calibration", "Sport", "Referent scoring", "Visualizations"];

export function registerParameter(parameter) {
    parameters.push(parameter);
}

export function renderParameters(panel) {
    const categories = new Map();
    for (const parameter of parameters) {
        if (!categories.has(parameter.category)) categories.set(parameter.category, []);
        categories.get(parameter.category).push(parameter);
    }

    const refreshers = [];
    const error = document.createElement("div");
    error.className = "parameter-error";
    error.setAttribute("role", "alert");
    error.hidden = true;
    panel.appendChild(error);

    const refresh = () => refreshers.forEach(update => update());
    const run = async (label, action) => {
        error.hidden = true;
        try {
            await action();
        } catch (reason) {
            console.error(`Failed to update ${label}:`, reason);
            error.textContent = `Could not update ${label}: ${reason instanceof Error ? reason.message : String(reason)}`;
            error.hidden = false;
        } finally {
            refresh();
        }
    };

    const orderedCategories = [...categories.keys()].sort((a, b) => {
        const indexA = categoryOrder.indexOf(a);
        const indexB = categoryOrder.indexOf(b);
        return (indexA < 0 ? categoryOrder.length : indexA) - (indexB < 0 ? categoryOrder.length : indexB);
    });

    for (const category of orderedCategories) {
        const group = document.createElement("fieldset");
        group.className = "parameter-category";
        const legend = document.createElement("legend");
        legend.textContent = category;
        group.appendChild(legend);

        for (const parameter of categories.get(category)) {
            if (parameter.type === "button") {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = parameter.label;
                button.addEventListener("click", () => run(parameter.label, parameter.action));
                if (parameter.isVisible) refreshers.push(() => { button.hidden = !parameter.isVisible(); });
                group.appendChild(button);
                continue;
            }

            const label = document.createElement("label");
            label.className = parameter.type === "checkbox" ? "parameter-checkbox" : "parameter-control";
            const text = document.createElement("span");
            text.textContent = parameter.label;
            const input = document.createElement(parameter.type === "select" ? "select" : "input");
            if (parameter.type === "select") {
                for (const [name, value] of parameter.options) {
                    const option = document.createElement("option");
                    option.textContent = name;
                    option.value = String(value);
                    input.appendChild(option);
                }
            } else {
                input.type = parameter.type;
                if (parameter.type === "number") {
                    input.required = true;
                    if (parameter.min !== undefined) input.min = String(parameter.min);
                    if (parameter.max !== undefined) input.max = String(parameter.max);
                    if (parameter.step !== undefined) input.step = String(parameter.step);
                }
            }
            label.append(text, input);
            group.appendChild(label);

            refreshers.push(() => {
                if (parameter.type === "checkbox") input.checked = parameter.getValue();
                else input.value = String(parameter.getValue());
            });
            input.addEventListener("change", () => {
                if (parameter.type === "number" && !input.reportValidity()) return;
                let value;
                if (parameter.type === "checkbox") value = input.checked;
                else if (parameter.type === "number") value = Number(input.value);
                else {
                    const option = parameter.options.find(([, optionValue]) => String(optionValue) === input.value);
                    if (!option) {
                        error.textContent = `Invalid value for ${parameter.label}.`;
                        error.hidden = false;
                        refresh();
                        return;
                    }
                    value = option[1];
                }
                input.disabled = true;
                return run(parameter.label, () => parameter.setValue(value)).finally(() => { input.disabled = false; });
            });
        }
        panel.appendChild(group);
    }
    refresh();
}
