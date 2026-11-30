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
