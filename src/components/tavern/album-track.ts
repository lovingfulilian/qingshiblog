// 照片、织带和动物共用以「一张照片」为单位的连续位置。仅在取图时折回首尾。
export function wrap(position: number, count: number): number {
	return ((position % count) + count) % count;
}

export class AlbumTrack {
	position = 0;
	target = 0;
	private wheelStart = 0;
	private lastWheel = Number.NEGATIVE_INFINITY;
	private fine = false;

	constructor(initial: number) {
		this.position = this.target = initial;
	}

	// 一格鼠标滚轮通常是 100 或 120 像素；触控板的小增量要累加，不能每次都切一张。
	wheel(pixels: number, now: number): void {
		const gap = now - this.lastWheel;
		if (gap > 140) {
			this.wheelStart = Math.round(this.target);
			this.fine = Math.abs(pixels) < 72;
		} else if (gap < 30 && Math.abs(pixels) < 72) {
			this.fine = true;
		}
		this.lastWheel = now;
		const amount = this.fine
			? Math.sign(pixels) * Math.min(Math.abs(pixels) / 240, 0.28)
			: Math.sign(pixels);
		// 快速连滚时，避免手松开后还排队翻过一长串照片。
		this.target = Math.min(
			this.position + 2,
			Math.max(this.position - 2, this.target + amount),
		);
	}

	snap(): void {
		const distance = this.target - this.wheelStart;
		this.target =
			Math.abs(distance) >= 0.15 && Math.abs(distance) < 0.5
				? this.wheelStart + Math.sign(distance)
				: Math.round(this.target);
		this.lastWheel = Number.NEGATIVE_INFINITY;
	}

	step(direction: number): void {
		this.lastWheel = Number.NEGATIVE_INFINITY;
		this.target = Math.round(this.target) + direction;
	}

	// 按时间而非帧数缓动，触控板松手后减速到位，不越过目标再回弹。
	advance(elapsed: number): boolean {
		const amount = 1 - Math.exp(-Math.max(0, Math.min(elapsed, 48)) / 94);
		this.position += (this.target - this.position) * amount;
		if (Math.abs(this.target - this.position) > 0.0008) return true;
		this.position = this.target;
		return false;
	}
}
