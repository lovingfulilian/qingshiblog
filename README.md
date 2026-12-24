# 此去晴时

[博客首页](https://ciquqingshi.cn/) · [文章归档](https://ciquqingshi.cn/archive/) · [动态](https://ciquqingshi.cn/dynamic/) · [RSS 订阅](https://ciquqingshi.cn/rss.xml)

[![此去晴时的首页，柜台后的小晴正在等客人](docs/home.jpg)](https://ciquqingshi.cn/)

我是晴时。这里放着我的博客源码，也存着我写的文章和日常。

想看技术文章，可以从[做了一年的 Agent 开发，聊聊我现在的真实想法](https://ciquqingshi.cn/posts/one-year-agent-development-reflections/)读起。想随便逛逛，推一下首页右边的木门，会随机打开一篇文章。

## 本地运行

博客用 Astro 7 和 Svelte 5 搭建。需要 Node.js 22.23.0 或更高版本，以及 pnpm 11.22.0。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## 写作

```sh
pnpm new-post "一次检索结果排查"
pnpm new-dynamic "今天给旅店加了一只小狐狸。"
```

文章在 [src/content/posts](src/content/posts)，动态在 [src/content/dynamic](src/content/dynamic)。文章开头的 `image` 指定封面。加上 `showListCover: false` 可以隐藏列表里的封面，正文仍然可以插图。

首页对白、弹幕和相簿选图都在 [tavernConfig.ts](src/config/tavernConfig.ts)。站名和域名在 [siteConfig.ts](src/config/siteConfig.ts)，头像和联系方式在 [profileConfig.ts](src/config/profileConfig.ts)。

## 发布

在 `master` 上提交后运行 `git push`，Cloudflare Workers 会自动构建并发布到 [ciquqingshi.cn](https://ciquqingshi.cn/)。`writing` 留作备用分支。

改动页面或配置后，可以先在本地检查并预览。

```sh
pnpm check
pnpm type-check
pnpm build
pnpm preview
```

## 许可

代码采用 [MIT 许可证](LICENSE)。博客文章按站内标注的 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 许可分享。第三方素材遵循各自的授权条款。
