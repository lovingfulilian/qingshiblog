// 最终响应因访客而异。仅按公开城市名或粗略坐标缓存上游数据。
function reply(body, status = 200) {
	return Response.json(body, {
		status,
		headers: {
			"Cache-Control": "private, no-store",
			...(status === 405 && { Allow: "GET" }),
		},
	});
}

async function lookup(endpoint, params, ttl, signal) {
	const url = new URL(endpoint);
	url.search = new URLSearchParams(params).toString();
	const response = await fetch(url, {
		signal,
		redirect: "manual",
		// 新建请求，不透传访客请求头。非 Cloudflare 上游也不需要访客地址。
		headers: { "CF-Connecting-IP": "0.0.0.0" },
		cf: {
			cacheEverything: true,
			cacheTtlByStatus: { 200: ttl, "400-599": -1 },
		},
	});
	if (!response.ok) throw new Error("天气服务返回异常");
	return response.json();
}

function validPoint(lat, lon) {
	return (
		Number.isFinite(lat) &&
		Number.isFinite(lon) &&
		Math.abs(lat) <= 90 &&
		Math.abs(lon) <= 180
	);
}

async function search(name, signal) {
	const data = await lookup(
		"https://geocoding-api.open-meteo.com/v1/search",
		{ name, count: "5", language: "zh" },
		86400,
		signal,
	);
	return (data.results ?? []).filter(
		(place) => place?.name && validPoint(place.latitude, place.longitude),
	);
}

// 同名城市相距可能很远，只在附近约 50 公里内匹配中文名。
async function localName(city, lat, lon) {
	if (/\p{Script=Han}/u.test(city)) return city;
	const matches = await search(city, AbortSignal.timeout(2500));
	let best = city;
	let distance = 0.45;
	for (const place of matches) {
		const dx = (place.longitude - lon) * Math.cos((lat * Math.PI) / 180);
		const d = Math.hypot(dx, place.latitude - lat);
		if (d < distance && /\p{Script=Han}/u.test(place.name)) {
			distance = d;
			best = place.name;
		}
	}
	return best;
}

async function forecast(lat, lon, signal) {
	const { current, daily } = await lookup(
		"https://api.open-meteo.com/v1/forecast",
		{
			latitude: lat.toFixed(1),
			longitude: lon.toFixed(1),
			current: "temperature_2m,weather_code,is_day",
			daily: "weather_code,temperature_2m_min,temperature_2m_max",
			timezone: "auto",
			forecast_days: "3",
		},
		600,
		signal,
	);
	// 缺测时拒绝整个结果，避免把 null 显示成 0 度或晴天。
	if (
		![0, 1].includes(current.is_day) ||
		!Number.isInteger(current.weather_code) ||
		!Number.isFinite(current.temperature_2m) ||
		daily.time.length !== 3
	) {
		throw new Error("实况数据不完整");
	}
	const days = daily.time.map((date, i) => {
		const code = daily.weather_code[i];
		const min = daily.temperature_2m_min[i];
		const max = daily.temperature_2m_max[i];
		if (
			!/^\d{4}-\d\d-\d\d$/.test(date) ||
			!Number.isInteger(code) ||
			!Number.isFinite(min) ||
			!Number.isFinite(max) ||
			min > max
		) {
			throw new Error("预报数据不完整");
		}
		return { date, code, min: Math.round(min), max: Math.round(max) };
	});
	return {
		temp: Math.round(current.temperature_2m),
		code: current.weather_code,
		day: current.is_day === 1,
		days,
	};
}

export async function weather(request) {
	if (request.method !== "GET") return reply({ error: "只支持 GET 请求" }, 405);
	const { hostname, searchParams } = new URL(request.url);
	const signal = AbortSignal.timeout(7000);
	try {
		if (searchParams.has("city")) {
			const city = searchParams.get("city").trim().normalize("NFC");
			if (
				searchParams.getAll("city").length !== 1 ||
				!/^\p{L}[\p{L}\p{M} ·.'’-]{0,30}\p{L}$/u.test(city)
			) {
				return reply({ error: "请输入 2 至 32 个字符的城市名" }, 400);
			}
			// 中文地名库通常只收录“杭州”等简称。
			const name = city.length > 2 ? city.replace(/市$/, "") : city;
			const [place] = await search(name, signal);
			if (!place) return reply({ error: "没找到这个城市，请换个名称" }, 404);
			const data = await forecast(place.latitude, place.longitude, signal);
			return reply({ city: place.name, mode: "manual", ...data });
		}
		if (["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
			const data = await forecast(31.2, 121.5, signal);
			return reply({ city: "上海", mode: "preview", ...data });
		}

		const { city, latitude, longitude } = request.cf ?? {};
		const lat = Number.parseFloat(latitude);
		const lon = Number.parseFloat(longitude);
		if (!city || !validPoint(lat, lon)) {
			return reply({ error: "未识别到所在城市，请手动选择" }, 422);
		}
		// 城市名翻译失败仍可使用原名和粗略坐标预报。
		const [name, data] = await Promise.all([
			localName(city, lat, lon).catch(() => city),
			forecast(lat, lon, signal),
		]);
		return reply({ city: name, mode: "auto", ...data });
	} catch {
		if (signal.aborted) return reply({ error: "天气请求超时，请重试" }, 504);
		return reply({ error: "天气服务暂时不可用，请稍后再试" }, 502);
	}
}
