import { AlbumTrack, wrap } from "./album-track";

class TavernAlbum extends HTMLElement {
	private events?: AbortController;

	connectedCallback(): void {
		this.events?.abort();
		this.events = new AbortController();
		const { signal } = this.events;
		const dialog = this.closest("dialog");
		if (!dialog) return;
		const photos = [...this.querySelectorAll("figure")];
		const count = photos.length;
		const status = this.querySelector('[role="status"]');
		const motion = matchMedia("(prefers-reduced-motion: no-preference)");
		let current = Math.max(
			0,
			photos.findIndex((photo) => photo.dataset.slot === "0"),
		);
		const track = new AlbumTrack(current);
		let frame = 0;
		let last = 0;
		let idle = 0;
		let drag:
			| { start: PointerEvent; origin: number; pitch: number; side: number }
			| undefined;

		const select = (index: number) => {
			const refocus =
				current !== index && photos[current]?.contains(document.activeElement);
			current = index;
			photos.forEach((photo, i) => {
				photo.setAttribute("aria-hidden", String(i !== index));
				const link = photo.querySelector("a");
				if (link) link.tabIndex = i === index ? 0 : -1;
			});
			if (status && count)
				status.textContent = `第 ${index + 1} 张，共 ${count} 张，${photos[index].querySelector("a span")?.textContent ?? ""}`;
			if (refocus)
				photos[index].querySelector("a")?.focus({ preventScroll: true });
		};

		// 每帧只写变换属性。靠近相簿两端时在屏幕外换边，不让最后一张横穿正片。
		const paint = () => {
			if (!count) return;
			const position = track.position;
			const active = wrap(Math.round(position), count);
			if (current !== active) select(active);
			this.style.setProperty(
				"--travel",
				motion.matches ? position.toFixed(5) : "0",
			);
			const swing = Math.max(-1, Math.min(1, track.target - position));
			photos.forEach((photo, i) => {
				const slot = wrap(i - position + count / 2, count) - count / 2;
				const distance = Math.abs(slot);
				const side = Math.sign(slot);
				const depth = Math.min(distance, 1);
				if (distance >= 1.88) {
					if (photo.dataset.slot !== "off") photo.dataset.slot = "off";
					return;
				}
				photo.dataset.slot = String(Math.round(slot));
				photo.style.setProperty("--slot", slot.toFixed(5));
				photo.style.setProperty("--depth", depth.toFixed(4));
				photo.style.setProperty(
					"--lean",
					`${(side * depth * 4 - swing * 2.6).toFixed(3)}deg`,
				);
				photo.style.zIndex = String(Math.round(100 - distance * 40));
				photo.style.opacity = String(Math.min(1, (1.88 - distance) * 2));
			});
		};

		const tick = (time: number) => {
			frame = 0;
			const more = track.advance(time - last);
			last = time;
			paint();
			if (more) frame = requestAnimationFrame(tick);
		};
		const finish = () => {
			cancelAnimationFrame(frame);
			frame = 0;
			track.position = track.target = Math.round(track.target);
			paint();
		};
		const animate = () => {
			if (!motion.matches) return finish();
			if (frame) return;
			last = performance.now();
			frame = requestAnimationFrame(tick);
		};
		const turn = (step: number) => {
			if (count < 2 || drag) return;
			clearTimeout(idle);
			track.step(step);
			animate();
		};
		select(current);
		paint();

		// 只接管打开的相簿；浏览器缩放及矮窗口内必要的纵向滚动优先。
		dialog.addEventListener(
			"wheel",
			(event) => {
				if (
					!dialog.open ||
					count < 2 ||
					event.ctrlKey ||
					event.metaKey ||
					!event.cancelable
				)
					return;
				const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
				const delta = horizontal ? event.deltaX : event.deltaY;
				if (
					!delta ||
					(!horizontal && dialog.scrollHeight > dialog.clientHeight + 1)
				)
					return;
				event.preventDefault();
				if (drag) return;
				const unit =
					event.deltaMode === WheelEvent.DOM_DELTA_LINE
						? 18
						: event.deltaMode === WheelEvent.DOM_DELTA_PAGE
							? dialog.clientWidth
							: 1;
				track.wheel(delta * unit, event.timeStamp);
				if (motion.matches) animate();
				clearTimeout(idle);
				idle = window.setTimeout(() => {
					track.snap();
					animate();
				}, 140);
			},
			{ passive: false, signal },
		);

		this.addEventListener(
			"click",
			(event) => {
				const target = event.target as Element;
				if (target === this || target.closest("a")) dialog.close();
			},
			{ signal },
		);
		dialog.addEventListener(
			"keydown",
			(event) => {
				if (event.altKey || event.ctrlKey || event.metaKey) return;
				if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
				event.preventDefault();
				turn(event.key === "ArrowLeft" ? -1 : 1);
			},
			{ signal },
		);

		const release = () => {
			drag = undefined;
			this.removeAttribute("data-drag");
		};
		this.addEventListener(
			"pointerdown",
			(event) => {
				const target = event.target as Element;
				const photo = target.closest("figure");
				if (
					!photo ||
					target.closest("a") ||
					!event.isPrimary ||
					event.button !== 0 ||
					count < 2
				)
					return;
				clearTimeout(idle);
				cancelAnimationFrame(frame);
				frame = 0;
				drag = {
					start: event,
					origin: track.position,
					pitch: Math.max(
						photo.offsetWidth * 0.89 + innerWidth * 0.055,
						innerWidth * 0.4,
					),
					side: Math.sign(Number(photo.dataset.slot)),
				};
				photo.setPointerCapture(event.pointerId);
			},
			{ signal },
		);
		this.addEventListener(
			"pointermove",
			(event) => {
				if (
					!drag ||
					drag.start.pointerId !== event.pointerId ||
					!motion.matches
				)
					return;
				const dx = event.clientX - drag.start.clientX;
				if (Math.abs(dx) < 4 && !this.hasAttribute("data-drag")) return;
				this.setAttribute("data-drag", "");
				track.position = track.target = drag.origin - dx / drag.pitch;
				paint();
			},
			{ signal },
		);
		this.addEventListener(
			"pointerup",
			(event) => {
				if (!drag || drag.start.pointerId !== event.pointerId) return;
				const { start, origin, side } = drag;
				const dx = event.clientX - start.clientX;
				const dy = event.clientY - start.clientY;
				const moved = Math.abs(dx) > Math.max(34, Math.abs(dy) * 1.5);
				release();
				track.target = Math.round(origin);
				if (moved) turn(-Math.sign(dx));
				else if (side && Math.hypot(dx, dy) < 9) turn(side);
				else animate();
			},
			{ signal },
		);
		this.addEventListener(
			"pointercancel",
			() => {
				if (!drag) return;
				release();
				turn(0);
			},
			{ signal },
		);

		const stop = () => {
			clearTimeout(idle);
			release();
			finish();
		};
		motion.addEventListener("change", stop, { signal });
		dialog.addEventListener("close", stop, { signal });
		signal.addEventListener("abort", () => {
			clearTimeout(idle);
			cancelAnimationFrame(frame);
		});
	}

	disconnectedCallback(): void {
		this.events?.abort();
	}
}

if (!customElements.get("tavern-album"))
	customElements.define("tavern-album", TavernAlbum);
