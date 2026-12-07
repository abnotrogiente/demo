
// async function getOpenCv() {
//     /**@type {CV} */
//     let cv;
//     CV
//     if (cvModule instanceof Promise) {
//         cv = await cvModule;
//     } else {
//         if (cvModule.Mat) {
//             cv = cvModule;
//         } else {
//             await new Promise((resolve) => {
//                 cvModule.onRuntimeInitialized = () => resolve();
//             });
//             cv = cvModule;
//         }
//     }
//     return { cv };
// }

const DEFAULT_USE_MOCK = true;

import { Camera, Vector3 } from "three";
import { config } from "./config";
// import { config } from "./config";

const POINTS = ["0", "1", "2", "3", "10", "12", "13", "14", "15", "16", "17", "18", "19"]

export class Video {
    /**
     * 
     * @param {Player} player 
     */
    constructor() {

        this.duration = Infinity;

        this.cameraPosition = new Vector3();
        this.cameraLookatPoint = new Vector3();
        this.cameraDirection = new Vector3();
        this.camera = new Camera();
    }

    async init({ useMock = DEFAULT_USE_MOCK, source = undefined, noVideo = false }) {
        if (this.webcamVideo) {
            this.webcamVideo.pause();
            this.webcamVideo.removeAttribute("src");
        }
        config.setVideoVisible(!noVideo);
        if (noVideo) {
            this.webcamVideo = undefined;
            return;
        }
        this.useMock = useMock;
        this.#setCameraParameters();
        const stream = await this.getCameraStream(useMock, source);
        this.webcamVideo = document.createElement('video');
        this.webcamVideo.srcObject = stream;
        this.webcamVideo.playsInline = true;
        this.webcamVideo.muted = true;

        await this.webcamVideo.play();

    }

    #setCameraParameters() {
        if (this.useMock) {
            this.cameraPosition.set(
                4,
                3.,
                0
            );
            this.cameraLookatPoint.set(0, 0, 0);
        }
        else {
            this.cameraPosition.set(
                2.40,
                1.60,
                -0.3
            );
            this.cameraLookatPoint.set(-0.26, 0.2, -0.56
            );
        }
        this.camera.position.copy(this.cameraPosition);
        this.camera.lookAt(this.cameraLookatPoint);
    }


    async getCameraStream(useMock = false, source) {
        if (useMock) {
            const video = document.createElement('video');
            video.src = source;
            this.mock = video;
            // video.src = '../swimming/swimming-race.mp4';
            video.loop = true;
            video.muted = true;
            await video.play();
            this.duration = video.duration;
            return video.captureStream();
        }

        return navigator.mediaDevices.getUserMedia({ video: true });
    }



}