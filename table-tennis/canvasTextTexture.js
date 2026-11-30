import { CanvasTexture, LinearFilter, Vector3 } from "three";

export function projectVectorOnSurface(vector, surface) {
    const positions = surface.geometry.getAttribute("position");
    const uvs = surface.geometry.getAttribute("uv");
    if (!positions || !uvs) throw new Error("Metadata arrows require surface positions and UVs.");
    const index = surface.geometry.getIndex();
    const vertex = i => index ? index.getX(i) : i;
    const a = vertex(0), b = vertex(1), c = vertex(2);
    const edge1 = new Vector3().fromBufferAttribute(positions, b).sub(new Vector3().fromBufferAttribute(positions, a));
    const edge2 = new Vector3().fromBufferAttribute(positions, c).sub(new Vector3().fromBufferAttribute(positions, a));
    const du1 = uvs.getX(b) - uvs.getX(a), dv1 = uvs.getY(b) - uvs.getY(a);
    const du2 = uvs.getX(c) - uvs.getX(a), dv2 = uvs.getY(c) - uvs.getY(a);
    const determinant = du1 * dv2 - du2 * dv1;
    if (Math.abs(determinant) < 1e-8) throw new Error("Metadata arrows require non-degenerate surface UVs.");
    surface.updateWorldMatrix(true, false);
    const tangent = edge1.clone().multiplyScalar(dv2).addScaledVector(edge2, -dv1)
        .multiplyScalar(1 / determinant).transformDirection(surface.matrixWorld);
    const bitangent = edge2.multiplyScalar(du1).addScaledVector(edge1, -du2)
        .multiplyScalar(1 / determinant).transformDirection(surface.matrixWorld);
    return { x: vector.dot(tangent), y: vector.dot(bitangent) };
}

export class CanvasTextTexture {
    constructor({
        width = 512,
        height = 256,
        background = "transparent",
        color = "white",
        font = "bold 48px Inter, sans-serif",
        padding = 20,
    } = {}) {

        this.canvas = document.createElement("canvas");
        this.canvas.width = width;
        this.canvas.height = height;

        this.ctx = this.canvas.getContext("2d");

        this.texture = new CanvasTexture(this.canvas);
        this.texture.minFilter = LinearFilter;
        this.texture.magFilter = LinearFilter;
        this.texture.generateMipmaps = false;

        this.background = background;
        this.color = color;
        this.font = font;
        this.padding = padding;

        this.text = "";
    }

    setText(text) {
        this.text = text;
        this.redraw();
    }

    setArrow(vector, magnitude, unit) {
        this.text = `${Number(magnitude.toPrecision(3))} ${unit}`;
        this.clear();
        this.drawBackground();
        this.drawText();

        const ctx = this.ctx;
        const x = this.canvas.width / 2;
        const y = this.canvas.height / 2;
        const projectedLength = Math.hypot(vector.x, vector.y);
        ctx.strokeStyle = this.color;
        ctx.fillStyle = this.color;
        ctx.lineWidth = 6;
        if (projectedLength < 1e-8) {
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fill();
        } else {
            const length = Math.min(magnitude * 20, Math.min(this.canvas.width, this.canvas.height) / 2 - this.padding);
            const dx = vector.x / projectedLength;
            const dy = -vector.y / projectedLength;
            const endX = x + dx * length;
            const endY = y + dy * length;
            const head = Math.min(20, length / 2);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(endX, endY);
            ctx.lineTo(endX - dx * head - dy * head / 2, endY - dy * head + dx * head / 2);
            ctx.moveTo(endX, endY);
            ctx.lineTo(endX - dx * head + dy * head / 2, endY - dy * head - dx * head / 2);
            ctx.stroke();
        }
        this.texture.needsUpdate = true;
    }

    clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    drawBackground() {
        if (this.background !== "transparent") {
            this.ctx.fillStyle = this.background;
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }

    }

    drawText() {
        this.ctx.font = this.font;
        this.ctx.fillStyle = this.color;
        this.ctx.textBaseline = "top";

        this.ctx.fillText(
            this.text,
            this.padding,
            this.padding
        );
    }

    redraw() {
        this.clear();
        this.drawBackground();
        this.drawText();



        this.texture.needsUpdate = true;
    }
}