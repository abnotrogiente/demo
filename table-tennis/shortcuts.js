import { Quaternion, Vector3 } from "three";
import { trackingCameras } from "./cameras";
import { config } from "./config";
import { BounceModes, MetaDataModes, ReferentsCharacteristics, score, SportActorInterationTypes } from "./constants";
import { addKeyPressCallback } from "./key-config";
import { sport, SportActorCharacteristic } from "./sport";
import { cameraCalibrationGenerator } from "./camera-pose-generation";
import { setPreset } from "./scenePreset";

export function setShortcuts() {
    const findActor = name => config.scene.getObjectByName(name) || sport.screenSpace.scene.getObjectByName(name);

    //SET PRESET
    addKeyPressCallback("p", () => {
        setPreset();
    })

    //SHOW TRACKING CAMERAS
    addKeyPressCallback("c", () => {
        trackingCameras.show(!trackingCameras.shown)
    });

    //Move debug camera
    addKeyPressCallback("C", () => {
        const cameraDebug = config.scene.getObjectByName("debug camera");
        cameraDebug.position.z *= -1;
        cameraDebug.lookAt(new Vector3());
        // trackingCameras.show(!trackingCameras.shown)
    });

    //TABLE SHOW PROXY
    addKeyPressCallback("P", () => {
        const tableProxy = findActor("Proxy Plane");
        sport.display(tableProxy, !sport.isDisplayed(tableProxy));
        if (!sport.hasCharacteristic(tableProxy, ReferentsCharacteristics.ALWAYS_VISIBLE)) sport.setCharacteristic(tableProxy, ReferentsCharacteristics.ALWAYS_VISIBLE, true);
        sport.setCharacteristic(tableProxy, ReferentsCharacteristics.SCREEN_SPACE, true);
    });

    //HUMAN SHOW PROXY
    addKeyPressCallback("h", () => {
        const humanProxy = findActor("Proxy player1skinned mesh");
        sport.display(humanProxy, !sport.isDisplayed(humanProxy));

        // sport.setCharacteristic(humanProxy, ReferentsCharacteristics.ALWAYS_VISIBLE, true);
        const wasScreenSpace = sport.hasCharacteristic(humanProxy, ReferentsCharacteristics.SCREEN_SPACE);
        sport.setCharacteristic(humanProxy, ReferentsCharacteristics.SCREEN_SPACE, true);
        if (!wasScreenSpace) {
            humanProxy.position.x *= -1;
            humanProxy.position.y *= -2;
        }
        if (humanProxy.userData.setForDemo) return;
        humanProxy.scale.multiplyScalar(0.4);
        humanProxy.userData.setForDemo = true;
        // humanProxy.position.z = -10
    });

    //TABLE BOUNCE COLOR
    addKeyPressCallback("b", () => {
        const table = config.scene.getObjectByName("Plane");
        const ball = config.scene.getObjectByName("Ball");
        const bounceRelationship = sport.relationshipsFromActor.get(table).get(ball).get(SportActorInterationTypes.CONTACT);
        if (bounceRelationship.params.bounce.value == BounceModes.COLOR) {
            bounceRelationship.params.bounce.value = BounceModes.NONE;
        }
        else bounceRelationship.params.bounce.value = BounceModes.COLOR;
    });

    //TABLE BOUNCE RIPPLES
    addKeyPressCallback("B", () => {
        const table = config.scene.getObjectByName("Plane");
        const ball = config.scene.getObjectByName("Ball");
        const bounceRelationship = sport.relationshipsFromActor.get(table).get(ball).get(SportActorInterationTypes.CONTACT);
        if (bounceRelationship.params.bounce.value == BounceModes.RIPPLE) {
            bounceRelationship.params.bounce.value = BounceModes.NONE;
        }
        else bounceRelationship.params.bounce.value = BounceModes.RIPPLE;
    });

    //TABLE TRACE
    addKeyPressCallback("t", () => {
        const table = config.scene.getObjectByName("Plane");
        const ball = config.scene.getObjectByName("Ball");
        const projectionRelationship = sport.relationshipsFromActor.get(table).get(ball).get(SportActorInterationTypes.PROJECTION);
        projectionRelationship.params.trace.value = !projectionRelationship.params.trace.value;
    });

    //BALL TRACE
    addKeyPressCallback("T", () => {
        const volume = config.scene.getObjectByName("Volume Extrusion Plane");
        const ball = config.scene.getObjectByName("Ball");
        const projectionRelationship = sport.relationshipsFromActor.get(ball).get(volume).get(SportActorInterationTypes.PROJECTION);
        projectionRelationship.params.trace.value = !projectionRelationship.params.trace.value;
    });

    //TABLE ENCLOSING
    addKeyPressCallback("E", () => {
        const enclosing = config.scene.getObjectByName("Enclosing Back Face Cull Plane");
        const ball = config.scene.getObjectByName("Ball");
        sport.display(enclosing, !sport.isDisplayed(enclosing));
        const projectionRelationship = sport.relationshipsFromActor.get(enclosing).get(ball).get(SportActorInterationTypes.PROJECTION);
        projectionRelationship.params.instantaneous.value = true;
        projectionRelationship.params.trace.value = true;
    });

    //TABLE ENCLOSING
    addKeyPressCallback("e", () => {
        const plane = config.scene.getObjectByName("Plane");
        const border1 = plane.getObjectByName("Border Extension 1");
        const border2 = plane.getObjectByName("Border Extension 2");
        const ball = config.scene.getObjectByName("Ball");

        for (let border of [border1, border2]) {
            sport.display(border, !sport.isDisplayed(border));
            const projectionRelationship = sport.relationshipsFromActor.get(border).get(ball).get(SportActorInterationTypes.PROJECTION);
            // projectionRelationship.params.instantaneous.value = true;
            projectionRelationship.params.trace.value = true;

        }
    });

    //TABLE HALF CONTACT
    addKeyPressCallback("x", () => {
        const half = config.scene.getObjectByName("Half X Plane");
        const ball = config.scene.getObjectByName("Ball");
        sport.display(half, !sport.isDisplayed(half));
        const contactRelationship = sport.relationshipsFromActor.get(half).get(ball).get(SportActorInterationTypes.CONTACT);
        contactRelationship.params.bounce.value = BounceModes.COLOR;
    });


    //TABLE PROXY PROJECTION
    addKeyPressCallback("o", () => {
        const tableProxy = config.scene.getObjectByName("Proxy Plane");
        const ball = config.scene.getObjectByName("Ball");
        const projectionRelationship = sport.relationshipsFromActor.get(tableProxy).get(ball).get(SportActorInterationTypes.PROJECTION);
        projectionRelationship.params.trace.value = !projectionRelationship.params.trace.value;
    });

    //TABLE PROXY BOUNCE
    addKeyPressCallback("i", () => {
        const tableProxy = config.scene.getObjectByName("Proxy Plane");
        const ball = config.scene.getObjectByName("Ball");
        const bounceRelationship = sport.relationshipsFromActor.get(tableProxy).get(ball).get(SportActorInterationTypes.CONTACT);
        if (bounceRelationship.params.bounce.value == BounceModes.COLOR_TEMP) {
            bounceRelationship.params.bounce.value = BounceModes.NONE
        }
        else bounceRelationship.params.bounce.value = BounceModes.COLOR_TEMP;
    });

    //TABLE MARKER
    addKeyPressCallback("m", () => {
        const table = config.scene.getObjectByName("Plane");
        const effectShader = sport.surfaceEffectsFromActor.get(table).shader;
        const prevNumMarkers = effectShader.uniforms.numMarkers.value;
        effectShader.uniforms.numMarkers.value = prevNumMarkers == 0 ? 2 : 0;
        const poses = effectShader.uniforms.markerPoses.value;
        poses[0].set(0., 0., 0.5);
        poses[1].set(0., 0., -0.5);


        const XPannel = config.scene.getObjectByName("Half X Plane");
        const effectShader2 = sport.surfaceEffectsFromActor.get(XPannel).shader;
        const prevNumMarkers2 = effectShader2.uniforms.numMarkers.value;
        effectShader2.uniforms.numMarkers.value = prevNumMarkers == 0 ? 1 : 0;
        const poses2 = effectShader2.uniforms.markerPoses.value;
        poses2[0].set(0, 0.4, 0.);

        const proxy = findActor("Proxy Plane");
        const effectShader3 = sport.surfaceEffectsFromActor.get(proxy).shader;
        effectShader3.uniforms.numMarkers.value = prevNumMarkers == 0 ? 2 : 0;
        const poses3 = effectShader3.uniforms.markerPoses.value;
        // poses3[0].set(6, 2.4, -6);
        poses3[0].set(6, 0.77, -3.38);
        poses3[1].set(0., 0., -0.5);

    });

    //SCORE
    addKeyPressCallback("s", () => {
        const pannel = findActor("Half X Ball");
        const ball = config.scene.getObjectByName("Ball");

        const metadataRelationship = sport.relationshipsFromActor.get(ball).get(pannel).get(SportActorInterationTypes.METADATA);
        metadataRelationship.params.metaData.value = MetaDataModes.SCORE;
        sport.display(pannel, !sport.isDisplayed(pannel));
        if (!sport.hasCharacteristic(pannel, ReferentsCharacteristics.ALWAYS_VISIBLE)) sport.setCharacteristic(pannel, ReferentsCharacteristics.ALWAYS_VISIBLE, true);
        const wasScreenSpace = sport.hasCharacteristic(pannel, ReferentsCharacteristics.SCREEN_SPACE);
        sport.setCharacteristic(pannel, ReferentsCharacteristics.SCREEN_SPACE, true);
        if (!wasScreenSpace) pannel.position.y *= -1.8;
        // score = 0;

    });

    //Player Label
    addKeyPressCallback("l", () => {
        const player = config.scene.getObjectByName("player1skinned mesh");
        const pannel = config.scene.getObjectByName("Half X player1skinned mesh");
        sport.display(pannel, !sport.isDisplayed(pannel));
        const informationRelationship = sport.relationshipsFromActor.get(player).get(pannel).get(SportActorInterationTypes.METADATA);
        informationRelationship.params.metaData.value = MetaDataModes.SPEED;

        if (!pannel.userData.set) {
            const worldRot = new Quaternion();
            pannel.getWorldQuaternion(worldRot);
            const up = pannel.worldToLocal(new Vector3(0, 0, -250)).sub(pannel.worldToLocal(new Vector3()));
            // const up = new Vector3(0, 1000, 0).applyQuaternion(worldRot);
            pannel.position.add(up);
            pannel.scale.y *= 0.2;

            sport.setCharacteristic(pannel, ReferentsCharacteristics.CAMERA_FACING, true);
            pannel.userData.set = true;
        }

        // pannel.position.y += 1.5;
    });

    // Wireframe
    addKeyPressCallback("w", () => {
        config.setWireframe(!config.wireframe);
        console.log('WIREFRAME');
    });

    // generate cam pose
    addKeyPressCallback("g", () => {
        for (let i = 0; i < 8; i++) {
            cameraCalibrationGenerator.generate(false);
        }
        console.log("num images : " + cameraCalibrationGenerator.indexCalib);
    });

    // download cam poses
    addKeyPressCallback("f", () => {
        cameraCalibrationGenerator.getCalibCsv();
        cameraCalibrationGenerator.downloadAllImages();
    });

    // change cam pose camera
    addKeyPressCallback("G", () => {
        const cameraDebug = config.scene.getObjectByName("debug camera");

        cameraCalibrationGenerator.init(cameraCalibrationGenerator.camera === config.camera ?
            cameraDebug :
            config.camera
        );
    });

}