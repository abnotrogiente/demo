export function normalizeVisualizationValue(value, range) {
    return Math.max(0, Math.min(1, (value - range.min) / Math.max(range.max - range.min, 1e-6)));
}
