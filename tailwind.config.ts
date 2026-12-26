import type { Config } from "tailwindcss";

export default {
	// 确保 Tailwind 能扫描到所有文件
	content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],

	plugins: [require("@tailwindcss/typography")],

	theme: {
		extend: {
			// 1. 字体配置区域
			fontFamily: {
				// 无衬线字体 (Sans)：用于正文、菜单，优化中文显示
				sans: [
					"Inter",
					"-apple-system",
					"BlinkMacSystemFont",
					"PingFang SC",
					"Hiragino Sans GB",
					"Microsoft YaHei",
					"sans-serif",
				],
			// 衬线字体 (Serif)：与 global.css @theme 保持一致，Newsreader 优先
			serif: [
				"Newsreader",
				"Newsreader Fallback",
				"Songti SC",
				"Noto Serif CJK SC",
				"STSong",
				"Georgia",
				"Cambria",
				"Times New Roman",
				"Times",
				"SimSun",
				"serif",
			],
			},

			// 2. 排版插件配置 (保持原样，控制 Markdown 文章内的样式)
			typography: () => ({
				DEFAULT: {
					css: {
						a: {
							textUnderlineOffset: "2px",
							"&:hover": {
								"@media (hover: hover)": {
									textDecorationColor: "var(--color-link)",
									textDecorationThickness: "2px",
								},
							},
						},
						blockquote: {
							borderLeftWidth: "0",
						},
						":not(pre) > code": {
							fontSize: "0.84em",
							fontWeight: "450",
							padding: "0.14em 0.38em",
							borderRadius: "4px",
							backgroundColor: "color-mix(in srgb, var(--color-global-text) 6%, transparent)",
							border: "1px solid var(--color-border-subtle)",
						},
						":not(pre) > code::before": {
							content: "none",
						},
						":not(pre) > code::after": {
							content: "none",
						},
						kbd: {
							"&:where([data-theme='dark'], [data-theme='dark'] *)": {
								background: "var(--color-global-text)",
							},
						},
						hr: {
							borderTopWidth: "1px",
							borderTopStyle: "solid",
							borderColor: "var(--color-border-subtle)",
							marginTop: "2.75em",
							marginBottom: "2.75em",
						},
						strong: {
							fontWeight: "700",
						},
						sup: {
							marginInlineStart: "calc(var(--spacing) * 0.5)",
							a: {
								"&:after": {
									content: "']'",
								},
								"&:before": {
									content: "'['",
								},
								"&:hover": {
									"@media (hover: hover)": {
										color: "var(--color-link)",
									},
								},
							},
						},
						/* Table */
						"tbody tr": {
							borderBottom: "1px solid var(--color-border-subtle)",
						},
						tfoot: {
							borderTop: "1px solid var(--color-border-subtle)",
						},
						thead: {
							borderBottomWidth: "none",
						},
						"thead th": {
							borderBottom: "1px solid color-mix(in srgb, var(--color-global-text) 20%, transparent)",
							fontWeight: "700",
						},
						'th[align="center"], td[align="center"]': {
							"text-align": "center",
						},
						'th[align="right"], td[align="right"]': {
							"text-align": "right",
						},
						'th[align="left"], td[align="left"]': {
							"text-align": "left",
						},
						".expressive-code, .admonition, .github-card": {
							marginTop: "calc(var(--spacing)*4)",
							marginBottom: "calc(var(--spacing)*4)",
						},
					},
				},
				sm: {
					css: {
						code: {
							fontSize: "var(--text-sm)",
							fontWeight: "400",
						},
					},
				},
			}),
		},
	},
} satisfies Config;
