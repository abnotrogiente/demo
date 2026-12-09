import { BackSide } from "three";
import { config } from "./config";
import { BounceModes, GlyphModes, MetaDataModes, ReferentsCharacteristics, SportActorInterationTypes, SportName } from "./constants";
import { sport } from "./sport";

const scenePresets = new Map(
    [
        [SportName.TABLE_TENNIS2, () => {
            const ball = config.scene.getObjectByName("Ball");
            const plane = config.scene.getObjectByName("Plane");
            const player1 = config.scene.getObjectByName("Player1");
            const player2 = config.scene.getObjectByName("Player2");
            const ground = config.scene.getObjectByName("ground");

            const proxy = sport.createExtension(plane, 'Proxy');
            sport.setCharacteristic(proxy, ReferentsCharacteristics.SCREEN_SPACE, true);
            sport.relationshipsFromActor.get(proxy).get(ball).get(SportActorInterationTypes.PROJECTION).params.trace.value = true;
            sport.relationshipsFromActor.get(proxy).get(ball).get(SportActorInterationTypes.CONTACT).params.bounce.value = BounceModes.COLOR_TEMP;

            const inflated = sport.createExtension(plane, 'Enclosing');
            sport.setCharacteristic(inflated, ReferentsCharacteristics.FACE_CULLING, BackSide);
            sport.relationshipsFromActor.get(inflated).get(ball).get(SportActorInterationTypes.PROJECTION).params.trace.value = true;
            sport.relationshipsFromActor.get(inflated).get(ball).get(SportActorInterationTypes.PROJECTION).params.instantaneous.value = true;

            const labelPlane1 = sport.createExtension(player1, 'Plane Extrusion');
            sport.applyExtensionPosePreset(labelPlane1, 'Label pose');
            const metadataRelationship1 = sport.relationshipsFromActor.get(labelPlane1).get(player1).get(SportActorInterationTypes.METADATA);
            metadataRelationship1.params.metaData.value = MetaDataModes.NAME;
            metadataRelationship1.params.glyph.value = GlyphModes.TEXT;

            const labelPlane2 = sport.createExtension(player2, 'Plane Extrusion');
            sport.applyExtensionPosePreset(labelPlane2, 'Label pose');
            const metadataRelationship2 = sport.relationshipsFromActor.get(labelPlane2).get(player2).get(SportActorInterationTypes.METADATA);
            metadataRelationship2.params.metaData.value = MetaDataModes.SPEED;
            metadataRelationship2.params.glyph.value = GlyphModes.TEXT;

            const tableVolume = sport.createExtension(plane, 'Volume Extrusion');
            sport.relationshipsFromActor.get(tableVolume).get(ball).get(SportActorInterationTypes.PROJECTION).params.trace.value = true;

            sport.relationshipsFromActor.get(plane).get(ball).get(SportActorInterationTypes.CONTACT).params.bounce.value = BounceModes.RIPPLE;

            sport.relationshipsFromActor.get(ground).get(player1).get(SportActorInterationTypes.PROJECTION).params.trace.value = true;
            sport.relationshipsFromActor.get(ground).get(player2).get(SportActorInterationTypes.PROJECTION).params.trace.value = true;



        }]
    ]
);

export const setPreset = () => {
    scenePresets.get(config.params.sport)();
}