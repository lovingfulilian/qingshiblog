import { getBookShape, paintBinding } from "./book-binding";
import { turnPaper } from "./paper-turn";

// 组件模板与脚本一一对应，缺失节点时给出具体位置。
function shelfPart<T extends Element = HTMLElement>(
	parent: ParentNode,
	selector: string,
): T {
	const node = parent.querySelector<T>(selector);
	if (!node) throw new Error(`魔法书架缺少元素 ${selector}`);
	return node;
}

// 通过真实书脊的位置计算起点，避免在小屏上从屏幕中央直接弹出。
function flightFrames(
	spine: DOMRect,
	cover: DOMRect,
	desk: DOMRect,
): Keyframe[] {
	const x = spine.right - cover.left;
	const y = spine.top + spine.height / 2 - cover.top - cover.height / 2;
	const sx = spine.width / (cover.width * 0.135);
	const sy = spine.height / cover.height;
	const center = (cover.width - desk.width) / 2;
	const pose = (dx: number, dy: number, w: number, h: number, angle: number) =>
		`translate(${dx}px, ${dy}px) scale(${w},${h}) perspective(1600px) rotateY(${angle}deg)`;

	return [
		{ transform: pose(x, y, sx, sy, 90), offset: 0 },
		{
			transform: pose(x + 4, y - 12, sx * 1.22, sy * 1.22, 87),
			offset: 0.19,
			easing: "cubic-bezier(.36,0,.24,1)",
		},
		{ transform: pose(center, -4, 0.95, 0.95, 0), offset: 0.56 },
		{ transform: pose(center, 0, 1, 1, 0), offset: 0.67, easing: "ease-in" },
		{ transform: pose(0, 0, 1, 1, -90), offset: 0.84, easing: "ease-out" },
		{ transform: pose(0, 0, 1, 1, -180), offset: 1 },
	];
}

class MagicShelf extends HTMLElement {
	private events?: AbortController;

	connectedCallback(): void {
		this.events?.abort();
		this.events = new AbortController();
		const { signal } = this.events;
		const dialog = shelfPart<HTMLDialogElement>(this, "dialog");
		const folio = shelfPart(dialog, ".ms-folio");
		const flight = shelfPart(dialog, ".ms-flight");
		const sheets = shelfPart(dialog, ".ms-sheets");
		const entry = shelfPart(dialog, ".ms-entry");
		const binding = shelfPart<HTMLCanvasElement>(dialog, ".ms-binding");
		const pager = shelfPart(dialog, ".ms-pager");
		const close = shelfPart<HTMLButtonElement>(dialog, ".ms-close");
		const label = shelfPart(dialog, "#ms-name");
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const turns = pager.querySelectorAll("button");
		let book: HTMLButtonElement;
		let pages: NodeListOf<HTMLTemplateElement>;
		let current = 0;
		let busy = false;
		let cancelPaper: (() => void) | undefined;

		const position = (index: number) =>
			pages.length === 1 ? 0.5 : index / (pages.length - 1);
		const redraw = () => {
			if (dialog.open && folio.clientWidth && folio.clientHeight) {
				paintBinding(binding, getBookShape(folio, position(current)));
			}
		};
		const observer = new ResizeObserver(redraw);
		observer.observe(folio);
		signal.addEventListener("abort", () => observer.disconnect());

		const showPage = (index: number) => {
			current = index;
			entry.replaceChildren(pages[current].content.cloneNode(true));
			shelfPart(entry, ".ms-heading-art").append(
				shelfPart<SVGSVGElement>(book, "svg").cloneNode(true),
			);
			entry.scrollTop = 0;
			shelfPart<HTMLOutputElement>(pager, "output").value =
				`${label.textContent} · ${current + 1} / ${pages.length}`;
			const focus = document.activeElement;
			turns[0].disabled = current === 0;
			turns[1].disabled = current === pages.length - 1;
			pager.hidden = pages.length === 1;
			redraw();
			if (turns[0] === focus && turns[0].disabled) turns[1].focus();
			if (turns[1] === focus && turns[1].disabled) turns[0].focus();
		};

		const reveal = (opening: boolean) => {
			const controls = opening ? [entry, pager, close] : [entry];
			for (const el of controls) {
				el.animate(
					[
						{ opacity: 0, transform: "translateY(5px)" },
						{ opacity: 1, transform: "none" },
					],
					{ duration: 300, easing: "ease-out" },
				);
				el.style.removeProperty("opacity");
			}
			entry.inert = false;
			pager.inert = false;
			busy = false;
		};

		const reset = () => {
			for (const animation of dialog.getAnimations({ subtree: true }))
				animation.cancel();
			delete flight.dataset.moving;
			book?.removeAttribute("data-out");
			cancelPaper?.();
			cancelPaper = undefined;
			for (const el of [entry, pager, close])
				el.style.removeProperty("opacity");
			entry.inert = false;
			pager.inert = false;
			busy = false;
		};

		// 取书和归架复用同一条轨迹。翻开时，纸张始终跟在封面后方。
		const fly = (returning: boolean) => {
			if (reduced.matches) {
				if (returning) dialog.close();
				return;
			}
			const origin = shelfPart(book, ".ms-spine").getBoundingClientRect();
			const rect = flight.getBoundingClientRect();
			const desk = folio.getBoundingClientRect();
			const single = rect.width > desk.width * 0.8;
			const timing: KeyframeAnimationOptions = {
				duration: returning ? 740 : 1360,
				direction: returning ? "reverse" : "normal",
			};
			busy = true;
			entry.inert = true;
			// 抵消书脊厚度方向的缩放，抽书时保持书名字形。
			const aspect =
				(origin.width * rect.height) / (rect.width * 0.135 * origin.height);
			for (const title of flight.querySelectorAll(".ms-edge .ms-spine span"))
				title.animate(
					[
						{ transform: `scaleX(${1 / aspect})`, offset: 0 },
						{ transform: `scaleX(${1 / aspect})`, offset: 0.19 },
						{ transform: "none", offset: 0.56 },
					],
					timing,
				);
			shelfPart(flight, ".ms-lining").animate(
				[
					{ opacity: 1, offset: 0.89 },
					{ opacity: 0, offset: 1 },
				],
				timing,
			);
			const flightAnimation = flight.animate(
				flightFrames(origin, rect, desk),
				timing,
			);
			// 封面开始转动时，底下的纸叠与封面共用同一条移动中的装订线。
			const closed = {
				clipPath: `inset(-12% -12% -12% ${single ? -12 : 50}%)`,
				transform: single ? "none" : "translateX(-25%)",
			};
			sheets.animate(
				[
					{ ...closed, opacity: 0, offset: 0 },
					{ ...closed, opacity: 0, offset: 0.62 },
					{ ...closed, opacity: 1, offset: 0.67, easing: "ease-in" },
					{ ...closed, transform: "none", offset: 0.84, easing: "ease-out" },
					{ clipPath: "inset(-12%)", transform: "none", offset: 1 },
				],
				timing,
			);
			pager.inert = true;
			for (const el of [entry, pager, close]) {
				el.style.opacity = "0";
				if (returning)
					el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140 });
			}
			flight.dataset.moving = "";
			flightAnimation.onfinish = () => {
				delete flight.dataset.moving;
				if (returning) {
					dialog.close();
					return;
				}
				cancelPaper = turnPaper(
					folio,
					binding,
					position(current),
					position(current),
					() => reveal(true),
				);
			};
		};

		this.querySelectorAll<HTMLButtonElement>(".ms-volume").forEach((button) => {
			button.addEventListener(
				"click",
				() => {
					book = button;
					pages = book.querySelectorAll("template");
					label.textContent = book.dataset.title ?? "";
					dialog.dataset.kind = book.dataset.kind;
					shelfPart(dialog, ".ms-edge").replaceChildren(
						shelfPart(book, ".ms-spine").cloneNode(true),
					);
					shelfPart(dialog, ".ms-emblem").replaceChildren(
						shelfPart<SVGSVGElement>(book, "svg").cloneNode(true),
					);
					showPage(0);
					dialog.showModal();
					redraw();
					close.focus({ preventScroll: true });
					book.dataset.out = "";
					fly(false);
				},
				{ signal },
			);
		});

		const turn = (delta: number) => {
			const next = current + delta;
			if (busy || !pages[next]) return;
			if (reduced.matches) {
				showPage(next);
				return;
			}
			busy = true;
			entry.inert = true;
			entry.style.opacity = "0";
			entry.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 });
			cancelPaper = turnPaper(
				folio,
				binding,
				position(current),
				position(next),
				() => {
					showPage(next);
					reveal(false);
				},
			);
		};

		turns.forEach((button) => {
			button.addEventListener(
				"click",
				() => turn(Number(button.dataset.turn)),
				{ signal },
			);
		});
		dialog.addEventListener(
			"keydown",
			(event) => {
				if (event.altKey || event.ctrlKey || event.metaKey) return;
				if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
					event.preventDefault();
					turn(event.key === "ArrowRight" ? 1 : -1);
				}
			},
			{ signal },
		);
		let start: Touch | undefined;
		entry.addEventListener(
			"touchstart",
			(event) => {
				start = event.touches.length === 1 ? event.touches[0] : undefined;
			},
			{ signal, passive: true },
		);
		entry.addEventListener(
			"touchend",
			(event) => {
				if (!start || event.touches.length) return;
				const dx = start.clientX - event.changedTouches[0].clientX;
				const dy = start.clientY - event.changedTouches[0].clientY;
				if (Math.abs(dx) > Math.max(44, Math.abs(dy) * 1.5))
					turn(Math.sign(dx));
				start = undefined;
			},
			{ signal, passive: true },
		);
		dialog.addEventListener(
			"click",
			(event) => {
				const target = event.target as Element;
				if (target === dialog || target.closest(".ms-close")) {
					if (busy) dialog.close();
					else fly(true);
				} else if (target.closest("a:not([target])")) dialog.close();
			},
			{ signal },
		);
		dialog.addEventListener("close", reset, { signal });
		signal.addEventListener("abort", () => {
			dialog.close();
			reset();
		});
	}

	disconnectedCallback(): void {
		this.events?.abort();
	}
}

if (!customElements.get("magic-shelf"))
	customElements.define("magic-shelf", MagicShelf);
