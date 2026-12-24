// 静止的纸叠与翻动中的纸共用书沟坐标和截面曲线。
export interface BookShape {
	single: boolean;
	hinge: number;
	width: number;
	top: number;
	bottom: number;
	depth: number;
	height: number;
	progress: number;
}

export function getBookShape(folio: HTMLElement, progress: number): BookShape {
	const single = matchMedia("(max-width: 680px)").matches;
	const w = folio.clientWidth;
	const height = folio.clientHeight;
	const depth = Math.min(single ? 23 : 27, height * 0.058);
	const hinge = single ? 9 : w / 2;
	return {
		single,
		hinge,
		height,
		depth,
		progress,
		width: w - hinge - (single ? 16 : 23),
		top: depth * 1.12,
		bottom: height - depth * 1.48,
	};
}

// u 从书沟到外沿。翻过去的纸会增加左边的厚度，合计厚度保持不变。
export function pageRise(shape: BookShape, u: number, side: number): number {
	const arch = 3 * u * (1 - u) * (1.25 - 0.34 * u) + 0.33 * u ** 3;
	return shape.depth * (arch + side * (shape.progress - 0.5) * -0.53 * u);
}

type Color = string | CanvasGradient;
function gradient(
	ctx: CanvasRenderingContext2D,
	width: number,
	stops: [number, string][],
): CanvasGradient {
	const paint = ctx.createLinearGradient(0, 0, width, 0);
	for (const [offset, color] of stops) paint.addColorStop(offset, color);
	return paint;
}

// 每一摞都从书沟向外画，左半本镜像，纸面受光方向另算。
function drawStack(
	ctx: CanvasRenderingContext2D,
	shape: BookShape,
	side: number,
	cover: string[],
) {
	const { width, top, bottom, depth, height, single } = shape;
	const [hide, shine, seam] = cover;
	const edge = width + (single ? 14 : 20);
	const splay = single ? 8 : 12;
	const balance = side * (0.5 - shape.progress);
	const rim = height - depth * 0.55;
	const line = (path: Path2D, stroke: Color, weight = 1) => {
		ctx.strokeStyle = stroke;
		ctx.lineWidth = weight;
		ctx.stroke(path);
	};
	const fill = (path: Path2D, paint: Color) => {
		ctx.fillStyle = paint;
		ctx.fill(path);
	};

	// 硬封皮。沿底边露出一段倒角，黄铜包角压在封皮上。
	const board = new Path2D();
	board.moveTo(-0.5, top);
	board.lineTo(edge - 4, top - 6);
	board.lineTo(edge, top - 2);
	board.lineTo(edge, rim - 3);
	board.lineTo(edge - 3, rim + 1);
	board.quadraticCurveTo(edge / 2, rim - 6, 0, rim + 4);
	board.closePath();
	ctx.save();
	ctx.translate(0, 6);
	fill(board, seam);
	line(board, "#190b12", 2.5);
	ctx.restore();
	fill(board, hide);
	line(board, shine, 2);
	const corner = new Path2D();
	corner.moveTo(edge - 26, rim - 5);
	corner.lineTo(edge - 5, rim - 5);
	corner.lineTo(edge - 5, rim - 28);
	corner.lineTo(edge + 1, rim - 28);
	corner.lineTo(edge + 1, rim - 3);
	corner.lineTo(edge - 3, rim + 2);
	corner.lineTo(edge - 26, rim + 2);
	corner.closePath();
	fill(corner, "#d79548");
	line(corner, "#693221");
	ctx.fillStyle = "#ffe195";
	ctx.fillRect(edge - 23, rim - 4, 14, 2);
	ctx.fillRect(edge - 4, rim - 25, 2, 16);

	// 书口以逐层收窄的弧线绘制。靠封皮的纸略暗，靠顶页的纸偏亮。
	const layers = Math.round(12 + balance * 7);
	const paper = gradient(ctx, width + splay, [
		[0, "#714128"],
		[0.035, "#b17947"],
		[0.14, "#e5b477"],
		[0.54, "#f4d69e"],
		[0.9, "#deb177"],
		[0.97, "#fcd496"],
		[1, "#ae693c"],
	]);
	const surface = gradient(ctx, width, [
		[0, "#75412b"],
		[0.009, "#a66742"],
		[0.035, "#daac77"],
		[0.09, "#ebc997"],
		[0.2, "#fbe6b9"],
		[0.45, side < 0 ? "#fff6dc" : "#fff0d0"],
		[0.72, side < 0 ? "#fff1cd" : "#fff6dc"],
		[0.96, "#ffebc3"],
		[1, "#efcd94"],
	]);

	// 靠下的纸页被摊得更平，靠上的纸页自然拱起。
	function trace(
		path: Path2D,
		layer: number,
		y: number,
		outward: boolean,
		inset = 0,
	) {
		for (let i = 0; i <= 32; i++) {
			const u = (outward ? i : 32 - i) / 32;
			const lift =
				pageRise(shape, u, side) * (1 - layer) + depth * 0.27 * u * layer;
			const x = (width + layer * splay - inset) * u;
			path.lineTo(x, y + layer * depth - lift);
		}
	}

	for (let i = layers; i >= 0; i--) {
		const layer = i / layers;
		const leaf = new Path2D();
		trace(leaf, layer, top, true);
		trace(leaf, layer, bottom, false);
		leaf.closePath();
		fill(leaf, i === 0 ? surface : paper);
		line(leaf, i % 3 === 0 ? "#8a512f" : "#ab7146", i === 0 ? 1.2 : 0.75);
		if (i) {
			const glint = new Path2D();
			trace(glint, layer, bottom - 1, true);
			line(glint, "#ffedc392", 0.85);
		}
	}

	const ruling = new Path2D();
	const inset = Math.min(depth * 0.58, single ? 11 : 16);
	trace(ruling, 0, top + inset, true, inset);
	trace(ruling, 0, bottom - inset, false, inset);
	line(ruling, "#a66d365e");
	for (const [y, dir] of [
		[top + inset, 1],
		[bottom - inset, -1],
	]) {
		const tip = new Path2D();
		const h = y - pageRise(shape, 1, side);
		tip.moveTo(width - inset, h);
		tip.lineTo(width - inset, h + 9 * dir);
		tip.lineTo(width - inset - 9, h);
		fill(tip, "#af733f");
	}
}

export function paintBinding(
	canvas: HTMLCanvasElement,
	shape: BookShape,
): void {
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		canvas.dataset.fallback = "";
		return;
	}
	const { hinge, height, single, depth } = shape;
	const ratio = Math.min(devicePixelRatio, 2);
	const width = canvas.clientWidth;
	const style = getComputedStyle(canvas);
	const cover = ["--hide", "--shine", "--seam"].map((name) =>
		style.getPropertyValue(name).trim(),
	);
	canvas.width = Math.round(width * ratio);
	canvas.height = Math.round(height * ratio);
	ctx.scale(canvas.width / width, canvas.height / height);
	ctx.translate(hinge, 0);
	ctx.lineJoin = "round";
	if (single) {
		ctx.fillStyle = cover[2];
		ctx.fillRect(-8, shape.top - 1, 9, shape.bottom - shape.top + depth + 6);
		ctx.fillStyle = cover[1];
		ctx.fillRect(-5, shape.top, 2, shape.bottom - shape.top + depth);
	} else {
		ctx.save();
		ctx.scale(-1, 1);
		drawStack(ctx, shape, -1, cover);
		ctx.restore();
	}
	drawStack(ctx, shape, 1, cover);
	if (!single) {
		// 两块封板在书脊底部由一段弧形皮革连接。
		const y = shape.bottom + depth;
		ctx.translate(0, y);
		const spine = new Path2D("M-27 -7Q0 6 27 -7L24 3Q0 17 -24 3Z");
		ctx.fillStyle = cover[2];
		ctx.fill(spine);
		ctx.strokeStyle = "#260f15";
		ctx.stroke(spine);
		ctx.strokeStyle = cover[1];
		ctx.lineWidth = 2;
		ctx.stroke(new Path2D("M-24 -3Q0 9 24 -3"));
	}
}
