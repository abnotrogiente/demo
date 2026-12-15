import { config } from "./params";

/** @returns {number[]} the [r, g, b] components, in [0, 1], of a "#rrggbb" string */
export function hexToRgb(hex) {
    const value = parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(c => c / 255);
}

/**
 * Uniforms of the parameters that deform the water geometry.
 * They are declared in swimmersHelperFunctions, so every shader including it must receive them.
 */
export function getWaveUniforms() {
    const { worldRecord, divingDistance } = config.params.visualizationSettings;
    return {
        wrWaveHeight: worldRecord.waveHeight,
        wrWaveWidth: worldRecord.waveWidth,
        rippleAmplitude: divingDistance.amplitude,
        rippleSpeed: divingDistance.speed,
        rippleSpatialAttenuation: divingDistance.spatialAttenuation,
        rippleTemporalAttenuation: divingDistance.temporalAttenuation,
        rippleLineWidth: divingDistance.lineWidth,
        divingDistMin: divingDistance.divingMin,
        divingDistRange: Math.max(1e-3, divingDistance.divingMax - divingDistance.divingMin),
        breakoutDistMin: divingDistance.breakoutMin,
        breakoutDistRange: Math.max(1e-3, divingDistance.breakoutMax - divingDistance.breakoutMin)
    };
}

/** Uniforms of the visualizations drawn on the water surface by the renderer. */
export function getOverlayUniforms() {
    const settings = config.params.visualizationSettings;
    const vis = config.params.visualizations;
    const waterColorRange = settings.waterColor.ranges[vis.waterColorParameter] || { min: 0, max: 1 };
    return {
        goldColor: hexToRgb(settings.medalColors.gold),
        silverColor: hexToRgb(settings.medalColors.silver),
        bronzeColor: hexToRgb(settings.medalColors.bronze),
        medalOpacity: [1 - settings.medalColors.goldTransparency, 1 - settings.medalColors.silverTransparency, 1 - settings.medalColors.bronzeTransparency],
        flagDeltaZ: config.params.flags.distance,
        flagOpacity: 1 - config.params.flags.transparency,
        wrLineWidth: settings.worldRecord.lineWidth,
        wrLineColor: hexToRgb(settings.worldRecord.lineColor),
        wrLineOpacity: 1 - settings.worldRecord.lineColorTransparency,
        numbersScale: settings.numbers.scale,
        numbersColor: hexToRgb(settings.numbers.color),
        numbersOpacity: 1 - settings.numbers.colorTransparency,
        rippleMinColor: hexToRgb(settings.divingDistance.minColor),
        rippleMaxColor: hexToRgb(settings.divingDistance.maxColor),
        rippleOpacity: [1 - settings.divingDistance.minColorTransparency, 1 - settings.divingDistance.maxColorTransparency],
        shadowCircleColor: hexToRgb(vis.shadow.circleColor),
        shadowCircleOpacity: 1 - vis.shadow.circleColorTransparency,
        waterColorMin: waterColorRange.min,
        waterColorMax: waterColorRange.max
    };
}
