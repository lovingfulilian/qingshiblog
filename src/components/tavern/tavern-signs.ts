export {};

interface Forecast {
	city: string;
	mode: "auto" | "manual" | "preview";
	temp: number;
	code: number;
	day: boolean;
	days: { date: string; code: number; min: number; max: number }[];
}

// Open-Meteo 使用世界气象组织的天气代码。
function sky(code: number): [string, string] {
	if (code === 0) return ["clear", "晴"];
	if (code <= 3) return ["cloud", code === 3 ? "阴" : "多云"];
	if (code <= 48) return ["cloud", "雾"];
	if (code <= 57) return ["rain", "毛毛雨"];
	if ([66, 67].includes(code)) return ["rain", "冻雨"];
	if (code <= 65)
		return ["rain", code === 61 ? "小雨" : code === 63 ? "中雨" : "大雨"];
	if (code <= 77 || code === 85 || code === 86) return ["snow", "雪"];
	if (code <= 82) return ["rain", "阵雨"];
	return ["storm", "雷雨"];
}

const preference = "qingshi.weather.city";

class TavernSigns extends HTMLElement {
	private session?: AbortController;
	connectedCallback(): void {
		this.session?.abort();
		this.session = new AbortController();
		const { signal } = this.session;
		const find = <T extends HTMLElement = HTMLElement>(selector: string): T => {
			const item = this.querySelector<T>(selector);
			if (!item) throw new Error(`旅店挂牌缺少元素 ${selector}`);
			return item;
		};
		for (const button of this.querySelectorAll<HTMLButtonElement>(".board")) {
			const dialog = find<HTMLDialogElement>(
				`#${button.getAttribute("aria-controls")}`,
			);
			button.addEventListener("click", () => dialog.showModal(), { signal });
			dialog.addEventListener(
				"click",
				(event) => {
					const target = event.target as Element;
					if (target.closest("nav a")) dialog.close();
					if (target === dialog) {
						const box = dialog.getBoundingClientRect();
						if (
							event.clientX < box.left ||
							event.clientX > box.right ||
							event.clientY < box.top ||
							event.clientY > box.bottom
						)
							dialog.close();
					}
				},
				{ signal },
			);
		}

		// 同一份正文只上报一次，切换弹窗、锚点以及屏幕大小不会增加浏览量。
		let content: Element | null = null;
		const count = async () => {
			const page = document.querySelector("#content-wrapper");
			if (
				!page ||
				page === content ||
				("prerendering" in document && document.prerendering)
			)
				return;
			content = page;
			try {
				const response = await fetch("/api/views", {
					method: "POST",
					signal,
					cache: "no-store",
				});
				if (!response.ok) throw new Error();
				const { total, today } = await response.json();
				if (![total, today].every(Number.isSafeInteger)) throw new Error();
				if (page !== content) return;
				const format = new Intl.NumberFormat("zh-CN", {
					notation: "compact",
					maximumFractionDigits: 1,
				});
				find("[data-today]").textContent = format.format(today);
				find("[data-total]").textContent = format.format(total);
				find("[data-views-summary]").textContent =
					`今日 ${today.toLocaleString()} 次 · 累计 ${total.toLocaleString()} 次`;
			} catch {
				if (page !== content || signal.aborted) return;
				find("[data-today]").textContent = "—";
				find("[data-total]").textContent = "—";
				find("[data-views-summary]").textContent = "浏览量暂不可用";
			}
		};
		count();
		document.addEventListener("swup:page:view", count, { signal });
		document.addEventListener("prerenderingchange", count, { signal });

		let city = "";
		try {
			city = localStorage.getItem(preference) ?? "";
		} catch {
			/* 仅保留本次选择 */
		}
		const form = find<HTMLFormElement>(".lookup");
		const input = find<HTMLInputElement>(".lookup input");
		const status = find("[data-status]");
		const forecast = find(".forecast");
		const show = (data: Forecast) => {
			const [kind, desc] = sky(data.code);
			forecast.dataset.sky = kind;
			forecast.toggleAttribute("data-night", !data.day);
			find("[data-weather-label]").textContent = "天气预报";
			find("[data-city]").textContent = data.city;
			find("[data-temp]").textContent = `${data.temp}°`;
			const range = ({ min, max }: Forecast["days"][number]) =>
				`${min}° ~ ${max}°`;
			find("[data-now]").textContent = `${desc} · ${range(data.days[0])}`;
			const source = {
				auto: "IP 估算",
				manual: "已选城市",
				preview: "本地预览",
			}[data.mode];
			find("[data-summary]").textContent =
				`${data.city} · ${desc} ${data.temp}°C（${source}）`;
			find("[data-days]").replaceChildren(
				...data.days.map((day, i) => {
					const row = document.createElement("li");
					for (const value of [
						["今天", "明天", "后天"][i],
						sky(day.code)[1],
						range(day),
					]) {
						const cell = document.createElement("span");
						cell.textContent = value;
						row.append(cell);
					}
					return row;
				}),
			);
		};
		let request: AbortController | undefined;
		let updated = 0;
		const reload = async (name: string, remember = false) => {
			request?.abort();
			const active = new AbortController();
			request = active;
			status.textContent = "正在查询…";
			try {
				const target = new URL("/api/weather", location.origin);
				if (name) target.searchParams.set("city", name);
				const res = await fetch(target, { signal: active.signal });
				const data = await res.json();
				if (active.signal.aborted) return;
				if (!res.ok) {
					status.textContent = data.error || "天气暂不可用";
					return;
				}
				show(data);
				updated = Date.now();
				status.textContent = "";
				if (remember) {
					city = name;
					input.value = "";
					try {
						if (city) localStorage.setItem(preference, city);
						else localStorage.removeItem(preference);
					} catch {
						/* 私密窗口仍可切换城市 */
					}
				}
			} catch {
				if (!active.signal.aborted)
					status.textContent = "天气暂不可用，请稍后重试";
			} finally {
				if (request === active) request = undefined;
				if (!active.signal.aborted && !updated) {
					find("[data-now]").textContent = "点此选择城市";
				}
			}
		};
		form.addEventListener(
			"submit",
			(event) => {
				event.preventDefault();
				const value = input.value.trim();
				if (value) reload(value, true);
			},
			{ signal },
		);
		find("[data-auto]").addEventListener("click", () => reload("", true), {
			signal,
		});
		let visible = false;
		const refresh = () => {
			if (
				!request &&
				visible &&
				!document.hidden &&
				Date.now() - updated >= 900000
			)
				reload(city);
		};
		const observer = new IntersectionObserver(
			([entry]) => {
				visible = entry.isIntersecting;
				refresh();
			},
			{ rootMargin: "220px" },
		);
		// 桌面宽度下两块牌子直接参与首页网格，外层自身没有可观察的尺寸。
		observer.observe(forecast);
		const timer = window.setInterval(refresh, 900000);
		document.addEventListener("visibilitychange", refresh, { signal });
		signal.addEventListener("abort", () => {
			observer.disconnect();
			request?.abort();
			clearInterval(timer);
		});
	}
	disconnectedCallback(): void {
		this.session?.abort();
	}
}

if (!customElements.get("tavern-signs"))
	customElements.define("tavern-signs", TavernSigns);
