/**
 * UI Dictionary — Bilingual labels for the entire site.
 * Usage: import { t } from "@/i18n/utils"; t("nav.lab", lang)
 */

export const ui = {
	// Navigation
	"nav.home": { en: "Home", zh: "首页" },
	"nav.archive": { en: "Archive", zh: "文章" },
	"nav.lab": { en: "Lab", zh: "Lab" },
	"nav.os": { en: "OS", zh: "OS" },
	"nav.library": { en: "Library", zh: "书影音" },
	"nav.portfolio": { en: "Portfolio", zh: "持仓" },
	"nav.travel": { en: "Travel", zh: "旅途" },
	"nav.x_growth": { en: "X Growth", zh: "X 增长" },
	"nav.tags": { en: "Tags", zh: "标签" },
	"nav.rss": { en: "RSS", zh: "RSS" },

	// Homepage
	"home.tagline": {
		en: "A working record of how I think, what I build, and how I live — across macro investing, AI & vibe coding, and sovereign living between English and Chinese.",
		zh: "关于投资框架、AI 与 Vibe Coding、以及在双语世界里自由生活的工作记录——不吹不装，只写亲身踩过的坑与算过的账。",
	},
	"home.explore": { en: "Explore", zh: "导航" },
	"home.essays": { en: "Essays", zh: "文章" },
	"home.all_essays": { en: "Browse all essays", zh: "查看全部文章" },

	// Archive & Tags
	"archive.title": { en: "Archive", zh: "文章归档" },
	"archive.subtitle": {
		en: "Essays, research notes, and reflections organized by year.",
		zh: "按年份整理的随笔、研究与复盘。",
	},
	"archive.filter_all": { en: "All", zh: "全部" },
	"archive.filter_en": { en: "EN", zh: "EN" },
	"archive.filter_zh": { en: "中文", zh: "中文" },
	"archive.all_tags": { en: "All tags →", zh: "全部标签 →" },
	"tags.title": { en: "Tags", zh: "标签" },
	"tags.subtitle": {
		en: "Every topic indexed across the archive.",
		zh: "归档中收录的全部主题。",
	},

	// Search
	"search.label": { en: "Search", zh: "搜索" },
	"search.placeholder": {
		en: "Search essays, logs & pages…",
		zh: "搜索文章、日志与页面…",
	},
	"search.quick_jump": { en: "Quick Jump", zh: "快速跳转" },
	"search.close": { en: "Close", zh: "关闭" },
	"search.clear": { en: "Clear", zh: "清除" },
	"search.load_more": { en: "Load more", zh: "加载更多" },
	"search.zero_results": { en: "No results found", zh: "没有找到结果" },
	"search.many_results": { en: "[COUNT] results", zh: "[COUNT] 个结果" },
	"search.one_result": { en: "[COUNT] result", zh: "[COUNT] 个结果" },

	// Lab page
	"lab.title": { en: "Lab", zh: "Lab" },
	"lab.subtitle": {
		en: "Experiments, live tools, and daily build logs shipped with AI.",
		zh: "用 AI 折腾出来的小产品、实时工具与每日造物日志。",
	},

	// Builder's Log
	"builder.title": { en: "Builder's Log", zh: "Builder's Log" },
	"builder.view_all": { en: "View all logs →", zh: "查看全部日志 →" },

	// Projects
	"projects.title": { en: "Projects", zh: "项目" },
	"projects.status.running": { en: "running", zh: "运行中" },
	"projects.status.building": { en: "building", zh: "开发中" },
	"projects.status.planning": { en: "planning", zh: "规划中" },

	// Footer
	"footer.refresh_quote": { en: "Refresh quote", zh: "换一条" },

	// Language toggle
	"lang.switch": { en: "中", zh: "EN" },
	"lang.fallback": {
		en: "Translation coming soon",
		zh: "翻译即将上线",
	},

	// Common
	"common.back": { en: "← Back", zh: "← 返回" },
	"common.prev": { en: "← Previous", zh: "← 上一页" },
	"common.next": { en: "Next →", zh: "下一页 →" },
	"common.read_more": { en: "Read more", zh: "阅读更多" },
} as const;

export type UIKey = keyof typeof ui;
export type Lang = "en" | "zh";
