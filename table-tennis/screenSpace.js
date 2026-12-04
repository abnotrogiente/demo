import { AmbientLight, Box3, DirectionalLight, OrthographicCamera, Scene, Vector3 } from "three";

export class ScreenSpace {
    constructor() {
        this.scene = new Scene();
        this.camera = new OrthographicCamera(-1, 1, 1, -1, 0.001, 1000);
        this.scene.add(new AmbientLight(0xffffff, 1));
        const light = new DirectionalLight(0xffffff, 1);
        light.position.set(1, 3, 2);
        this.scene.add(light);
        this.actors = new Map();
        this.aspect = 1;
    }

    add(actor, length) {
        this.actors.set(actor, length);
        this.scene.add(actor);
        this.updateCamera();
    }

    remove(actor) {
        this.actors.delete(actor);
        this.updateCamera();
    }

    contains(actor) {
        while (actor) {
            if (actor === this.scene) return true;
            actor = actor.parent;
        }
        return false;
    }

    updateActorSize(actor) {
        const bounds = new Box3().setFromObject(actor);
        const size = bounds.isEmpty() ? new Vector3() : bounds.getSize(new Vector3());
        const length = Math.max(size.x, size.y, size.z);
        if (length > 0) this.actors.set(actor, length);
        this.updateCamera();
    }

    resize(width, height) {
        if (width <= 0 || height <= 0) return;
        this.aspect = width / height;
        this.updateCamera();
    }

    updateCamera() {
        const length = Math.max(1e-3, ...this.actors.values());
        const height = 5 * length * Math.max(1, 1 / this.aspect);
        this.camera.left = -height * this.aspect / 2;
        this.camera.right = height * this.aspect / 2;
        this.camera.top = height / 2;
        this.camera.bottom = -height / 2;
        this.camera.near = Math.min(0.001, length / 100);
        this.camera.far = Math.max(1000, length * 1000);
        this.camera.updateProjectionMatrix();
    }

    render(renderer) {
        if (!this.actors.size) return;
        const autoClear = renderer.autoClear;
        renderer.autoClear = false;
        try {
            renderer.clearDepth();
            renderer.render(this.scene, this.camera);
        } finally {
            renderer.autoClear = autoClear;
        }
    }
}
