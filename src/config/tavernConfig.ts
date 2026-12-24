// 旅店首页可编辑文案。短句既适合像素字体，也能给小屏幕留出空间。
export const greetings: { text: string; needsDoor?: boolean }[] = [
	{ text: "欢迎光临，旅人！" },
	{ text: "摸一下，收一条小鱼干！" },
	{ text: "墙上的照片能翻哦。" },
	{ text: "门后藏着一篇随机手记！", needsDoor: true },
	{ text: "店长又趴在键盘上睡着了。" },
	{ text: "嘘，锅里炖的是昨天的 bug。" },
	{ text: "旅人，留碗热汤给你。" },
];

// 两行旅店对白，每句尽量不超过 12 字。手机上两行会依次经过同一条轨道。
export const asides: [string[], string[]] = [
	[
		"老板，老样子！",
		"小晴今天也在值班",
		"再坐五分钟就去写代码",
		"今晚的火好暖啊",
	],
	[
		"前面有猫，试试摸头",
		"勇者也要早点睡",
		"放弃也是一种另类的勇气",
		"这碗汤，续一下！",
	],
];

// 选用文章原有的插画，标题、日期和链接始终取自公开文章。
export const selections: [string, string][] = [
	["agent-harness-rem-cover.png", "窗边的书桌上，笔记本和蓝色的光环交相辉映"],
	["multi-agent-rimuru-cover.png", "雪山前的蓝发少年与一只蓝色的小团子"],
	[
		"rag-context-optimization-yanami.png",
		"阳光洒进教室，纸页在发光的屏幕间翻飞",
	],
	["single-agent-architecture-misa-cover.png", "金发少女与身后的黑猫"],
	["rag-document-chunking-roxy.png", "戴尖帽的魔法师在星空下整理发光的书页"],
	["rag-retrieval-optimization-yanami.png", "蓝发少女在一排排光幕中寻找资料"],
];
