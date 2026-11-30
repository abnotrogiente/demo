import { sportTrees } from "./constants";
import { TRACKING_DISABLED, TRACKING_FROM_FILE, TRACKING_ORANGE } from "./cv2";
import { config } from "./config";
import { registerParameter } from "./parameterControls.js";

export function initUI(video, players, cvHelper) {
    registerParameter({
        category: "Video",
        label: "Video Input",
        type: "select",
        options: [["WebCam", false], ["Video", true]],
        getValue: () => video.useMock,
        setValue: async useMock => {
            const source = sportTrees[config.params.sport]?.video;
            if (useMock && !source) throw new Error("No video is available for this sport.");
            await video.init({ useMock, source });
            players.setVideo(video);
            await cvHelper.init(video);
        }
    });
    registerParameter({
        category: "Video",
        label: "Show Video",
        type: "checkbox",
        getValue: () => config.params.showVideo,
        setValue: visible => {
            config.params.showVideo = visible;
            cvHelper.setVideoVisible(visible);
            players.setVideoVisible(visible);
        }
    });
    registerParameter({
        category: "Video",
        label: "Video Interactive",
        type: "checkbox",
        getValue: () => config.params.videoInteractive,
        setValue: interactive => {
            cvHelper.setVideoInteractive(interactive);
            config.params.videoInteractive = interactive;
        }
    });
    registerParameter({
        category: "Video",
        label: "Video Opacity",
        type: "number",
        min: 0,
        max: 1,
        step: "any",
        getValue: () => config.params.videoOpacity,
        setValue: opacity => {
            cvHelper.setVideoOpacity(opacity);
            config.params.videoOpacity = opacity;
        }
    });
    registerParameter({
        category: "Camera",
        label: "Camera FOV (degrees)",
        type: "number",
        min: 0,
        max: 180,
        step: "any",
        getValue: () => config.camera.fov,
        setValue: fov => {
            if (!Number.isFinite(fov) || fov <= 0 || fov >= 180) {
                throw new Error("Camera FOV must be greater than 0 and less than 180 degrees.");
            }
            config.camera.fov = fov;
            config.camera.updateProjectionMatrix();
        }
    });
    registerParameter({
        category: "Pose detection",
        label: "Pose Detection",
        type: "select",
        options: [["None", 0], ["Single", 1], ["Multi", 2]],
        getValue: () => players.numPose === 0 ? 0 : players.numPose === 1 ? 1 : 2,
        setValue: async num => {
            await players.setNumPoseDetected(num);
            config.numPoseEstimation = num;
        }
    });
    registerParameter({
        category: "Tracking",
        label: "Tracking",
        type: "select",
        options: [["Disabled", TRACKING_DISABLED], ["Simple Orange", TRACKING_ORANGE], ["Tracking File (if available)", TRACKING_FROM_FILE]],
        getValue: () => cvHelper.trackingMode,
        setValue: mode => {
            cvHelper.trackingMode = mode;
            if (mode !== TRACKING_ORANGE && cvHelper.cvCanvas) cvHelper.clearCanvas();
        }
    });
    registerParameter({
        category: "Calibration",
        label: "Calibration",
        type: "select",
        options: [["On repeat", true], ["On demand", false]],
        getValue: () => !!cvHelper.calibrationOnRepeat,
        setValue: onRepeat => { cvHelper.calibrationOnRepeat = onRepeat; }
    });
    registerParameter({
        category: "Calibration",
        label: "Calibrate",
        type: "button",
        isVisible: () => !cvHelper.calibrationOnRepeat,
        action: () => cvHelper.calibrate()
    });
}
