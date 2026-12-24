import {
	type BookShape,
	getBookShape,
	pageRise,
	paintBinding,
} from "./book-binding";

// 以装订线为原点。沿纸宽逐段积分切线，页根先转，页梢随后弯曲。
// 上下两条边稍有相位差，产生从页角掀起、弯曲再回落的动作。
const segments = 32;
const { PI, sin, cos } = Math;

function edge(progress: number, side: number, shape: BookShape, twist: number) {
	const { width, top, bottom } = shape;
	const height = bottom - top;
	const points = [];
	const lift = sin(PI * progress);
	const lens = Math.max(width * 4.8, height * 3);
	let x = 0;
	let z = 0;
	for (let i = 0; i <= segments; i++) {
		const u = (i - 0.5) / segments;
		const curl = (0.5 - u) * 1.46 - 0.38 * cos(PI * progress);
		const angle = Math.max(
			0,
			Math.min(PI, PI * progress + lift * (curl + side * twist * (0.5 + u))),
		);
		if (i) {
			x += (cos(angle) * width) / segments;
			z += (sin(angle) * width) / segments;
		}
		const scale = lens / (lens - z);
		points.push({
			x: x * scale,
			y:
				((side * height) / 2 -
					pageRise(shape, i / segments, cos(PI * progress)) * (1 - lift) -
					z * 0.14) *
				scale,
			angle,
		});
	}
	return points;
}

type Point = ReturnType<typeof edge>[number];

function sheet(
	ctx: CanvasRenderingContext2D,
	shape: BookShape,
	p: number,
	index: number,
) {
	const { width } = shape;
	const twist = 0.13 + 0.06 * sin(index * 2.6);
	const top = edge(p, -1, shape, twist);
	const bottom = edge(p, 1, shape, twist);
	const lift = sin(PI * p);
	const path = new Path2D();
	path.moveTo(0, top[0].y);
	for (const pt of top) path.lineTo(pt.x, pt.y);
	for (let i = segments; i >= 0; i--) path.lineTo(bottom[i].x, bottom[i].y);
	path.closePath();

	// 每张纸会在先翻过去的纸上留下投影。翻到一半时侧光最明显。
	ctx.save();
	ctx.shadowColor = "rgba(63, 24, 10, .34)";
	ctx.shadowOffsetX = (0.5 - p) * width * lift * 0.16;
	ctx.shadowOffsetY = 3 + 10 * lift;
	ctx.shadowBlur = 4 + 18 * lift;
	ctx.fillStyle = "#f9e2b7";
	ctx.fill(path);
	ctx.restore();

	// 每一段的亮度取决于朝向。靠近书沟处加深，边缘保留一点透光。
	const tone = (pt: Point, i: number) => {
		const shade =
			(1 - Math.abs(cos(pt.angle))) * 0.24 + Math.exp(-i * 0.42) * 0.2;
		const light = 1 - shade + sin(i * 0.19 + p * 5) * lift * 0.036;
		return `rgb(${Math.round(255 * light)},${Math.round(239 * light)},${Math.round(202 * light)})`;
	};
	ctx.lineWidth = 1;
	for (let i = 0; i < segments; i++) {
		const a = top[i];
		const b = top[i + 1];
		const c = bottom[i + 1];
		const d = bottom[i];
		const light = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
		light.addColorStop(0, tone(a, i));
		light.addColorStop(1, tone(b, i + 1));
		ctx.fillStyle = light;
		ctx.strokeStyle = light;
		ctx.beginPath();
		ctx.moveTo(a.x, a.y);
		ctx.lineTo(b.x, b.y);
		ctx.lineTo(c.x, c.y);
		ctx.lineTo(d.x, d.y);
		ctx.closePath();
		ctx.fill();
		ctx.stroke();
	}

	// 纸边与两条细金线随纸张曲面投影，提供观察弯曲程度的参照。
	ctx.strokeStyle = "#ba824d";
	ctx.lineWidth = 1;
	ctx.stroke(path);
	ctx.strokeStyle = "rgba(157, 97, 46, .36)";
	ctx.beginPath();
	for (const v of [0.045, 0.955]) {
		for (let i = 1; i < segments; i++) {
			const x = top[i].x * (1 - v) + bottom[i].x * v;
			const y = top[i].y * (1 - v) + bottom[i].y * v;
			if (i === 1) ctx.moveTo(x, y);
			else ctx.lineTo(x, y);
		}
	}
	ctx.stroke();
}

// 只在翻页期间分配画布。正文始终由原生 DOM 渲染，保留选择、阅读和链接操作。
export function turnPaper(
	folio: HTMLElement,
	binding: HTMLCanvasElement,
	from: number,
	to: number,
	done: () => void,
): () => void {
	const canvas = document.createElement("canvas");
	canvas.className = "ms-paper-motion";
	canvas.setAttribute("aria-hidden", "true");
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		done();
		return () => {};
	}
	const w = folio.clientWidth;
	const h = folio.clientHeight;
	const shape = getBookShape(folio, from);
	const { width } = shape;
	const opening = from === to;
	const reverse = to < from;
	const ratio = Math.min(devicePixelRatio, 1.6);
	canvas.width = w * 1.3 * ratio;
	canvas.height = (h + width * 0.95) * ratio;
	canvas.style.width = `${canvas.width / ratio}px`;
	canvas.style.height = `${canvas.height / ratio}px`;
	folio.append(canvas);
	ctx.translate(
		canvas.width / 2 + (shape.hinge - w / 2) * ratio,
		canvas.height / 2 + ((shape.top + shape.bottom - h) / 2) * ratio,
	);
	ctx.scale(ratio, ratio);

	const duration = opening ? 820 : 570;
	const offsets = opening
		? [0, 108, 196, 272, 340, 415, 494, 588, 718]
		: [0, 92, 198];
	const count = offsets.length;
	let frame = 0;
	let start: number | undefined;
	const draw = (time: number) => {
		start ??= time;
		const elapsed = time - start;
		ctx.clearRect(-w, -h - width, 2.5 * w, 2 * (h + width));
		if (!opening) {
			const fraction = Math.min(1, elapsed / (offsets[count - 1] + duration));
			const progress = from + ((to - from) * Math.round(16 * fraction)) / 16;
			if (progress !== shape.progress) {
				shape.progress = progress;
				paintBinding(binding, shape);
			}
		}
		const leaves = [];
		for (let i = 0; i < count; i++) {
			const t = (elapsed - offsets[i]) / duration;
			if (t < 0 || t >= 1) continue;
			const p = t * t * (3 - 2 * t);
			leaves.push({ index: i, p: reverse ? 1 - p : p, depth: sin(PI * p), t });
		}
		// 远处先画，直立在读者眼前的纸最后画。
		leaves.sort((a, b) => a.depth - b.depth);
		for (const page of leaves) {
			ctx.globalAlpha = Math.min(1, page.t * 9, (1 - page.t) * 8);
			sheet(ctx, shape, page.p, page.index);
		}
		if (elapsed < offsets[count - 1] + duration) {
			frame = requestAnimationFrame(draw);
		} else {
			canvas.remove();
			done();
		}
	};
	frame = requestAnimationFrame(draw);
	return () => {
		cancelAnimationFrame(frame);
		canvas.remove();
	};
}
