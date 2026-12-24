import { DurableObject } from "cloudflare:workers";
import { weather } from "./weather.js";

// 每个域名只保留一份汇总，在北京时间零点换日。
export class VisitCounter extends DurableObject {
	async views(increment) {
		const saved = await this.ctx.storage.get("views");
		const day = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
		const total = (saved?.total ?? 0) + increment;
		const today = (saved?.day === day ? saved.today : 0) + increment;
		if (increment) {
			await this.ctx.storage.put("views", { day, total, today });
		}
		return { total, today };
	}
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		if (url.pathname === "/api/weather") return weather(request);
		if (url.pathname !== "/api/views") return env.ASSETS.fetch(request);

		const headers = { "Cache-Control": "no-store" };
		const write = request.method === "POST";
		if (!write && request.method !== "GET") {
			return new Response(null, {
				status: 405,
				headers: { ...headers, Allow: "GET, POST" },
			});
		}
		if (write && request.headers.get("Origin") !== url.origin) {
			return new Response(null, { status: 403, headers });
		}

		try {
			const counter = env.VIEWS.getByName(url.hostname);
			return Response.json(await counter.views(write ? 1 : 0), { headers });
		} catch {
			return new Response(null, { status: 503, headers });
		}
	},
};
