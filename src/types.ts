export interface SiteConfig {
	author: string;
	date: {
		locale: string | string[] | undefined;
		options: Intl.DateTimeFormatOptions;
	};
	description: string;
	lang: string;
	ogLocale: string;
	title: string;
	url: string;
	twitterHandle?: string; // 添加这一行，允许配置推特账号
	/** Public profile URLs for Person / WebSite JSON-LD sameAs. */
	sameAs: string[];
}

export interface PaginationLink {
	srLabel?: string;
	text?: string;
	url: string;
}

export interface FaqItem {
	question: string;
	answer: string;
}

export interface BreadcrumbItem {
	name: string;
	url: string;
}

export interface SiteMeta {
	articleDate?: string | undefined;
	updatedDate?: string | undefined;
	description?: string;
	ogImage?: string | undefined;
	ogImageAlt?: string | undefined;
	title: string;
	/** When set, BaseHead emits FAQPage JSON-LD for this page only. */
	faq?: FaqItem[] | undefined;
	/** Optional language tag for BlogPosting/og:locale (e.g. "en" | "zh-CN"). */
	inLanguage?: string | undefined;
	/** Optional article word count for BlogPosting JSON-LD. */
	wordCount?: number | undefined;
	/** Optional ISO 8601 duration (e.g. "PT5M") for BlogPosting JSON-LD. */
	timeRequired?: string | undefined;
	/** Optional article tags for keywords / article:tag. */
	keywords?: string[] | undefined;
	/** Optional primary article section (e.g. first tag or "Essays"). */
	articleSection?: string | undefined;
	/** Optional breadcrumb trail for BreadcrumbList JSON-LD. */
	breadcrumbs?: BreadcrumbItem[] | undefined;
	/** Emit noindex, nofollow when explicitly true. */
	noindex?: boolean | undefined;
}

/** Webmentions */
export interface WebmentionsFeed {
	children: WebmentionsChildren[];
	name: string;
	type: string;
}

export interface WebmentionsCache {
	children: WebmentionsChildren[];
	lastFetched: null | string;
}

export interface WebmentionsChildren {
	author: Author | null;
	content?: Content | null;
	"mention-of": string;
	name?: null | string;
	photo?: null | string[];
	published?: null | string;
	rels?: Rels | null;
	summary?: Summary | null;
	syndication?: null | string[];
	type: string;
	url: string;
	"wm-id": number;
	"wm-private": boolean;
	"wm-property": string;
	"wm-protocol": string;
	"wm-received": string;
	"wm-source": string;
	"wm-target": string;
}

export interface Author {
	name: string;
	photo: string;
	type: string;
	url: string;
}

export interface Content {
	"content-type": string;
	html: string;
	text: string;
	value: string;
}

export interface Rels {
	canonical: string;
}

export interface Summary {
	"content-type": string;
	value: string;
}

export type AdmonitionType = "tip" | "note" | "important" | "caution" | "warning";
