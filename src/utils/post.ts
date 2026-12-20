import type { CollectionEntry } from "astro:content";

const SEMANTIC_TAG_MAP: Record<string, string[]> = {
	"s&p 500": ["investment", "macro", "asset allocation"],
	investing: ["investment", "wealth", "macro"],
	"risk management": ["investment", "asset allocation", "trading"],
	"research monograph": ["investment", "macro", "evergreen"],
	"asset allocation": ["investment", "wealth", "macro", "trading"],
	trading: ["investment", "macro", "asset allocation"],
	bitcoin: ["crypto", "macro"],
	btc: ["crypto", "macro"],
	stablecoin: ["crypto", "wealth"],
	defi: ["crypto"],
	onchain: ["crypto", "investment"],
	"market-structure": ["crypto", "investment"],
	snek: ["crypto"],
	"stay human": ["ai", "life"],
	"build in public": ["ai", "product", "tools"],
	productivity: ["ai", "tools"],
	tools: ["ai", "productivity"],
	reflection: ["life", "evergreen"],
	philosophy: ["life", "evergreen"],
};

/**
 * Generate a valid CSS custom-ident view-transition name for a post title.
 * Prefixed so it never starts with a digit.
 */
export function postTransitionName(id: string): string {
	return `post-title-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

/**
 * Detect primary language ("zh-CN" or "en") for a post using CJK density.
 */
export function detectPostLanguage(title: string, body = ""): "zh-CN" | "en" {
	const titleCjk = (title.match(/[\u4e00-\u9fff]/g) || []).length;
	if (titleCjk >= 2) return "zh-CN";
	const bodyCjk = (body.match(/[\u4e00-\u9fff]/g) || []).length;
	const bodyLatin = (body.match(/[a-zA-Z]{2,}/g) || []).length;
	if (bodyCjk > 50 && bodyCjk >= bodyLatin) return "zh-CN";
	return "en";
}

function expandNormalizedTags(tags: string[]): Set<string> {
	const expanded = new Set<string>();
	for (const raw of tags) {
		const norm = raw.trim().toLowerCase();
		if (!norm) continue;
		expanded.add(norm);
		const mapped = SEMANTIC_TAG_MAP[norm];
		if (mapped) {
			for (const t of mapped) expanded.add(t);
		}
	}
	return expanded;
}

/**
 * Get related posts based on exact + semantic tag similarity, language affinity,
 * and recency fallback (always sorted newest-first).
 */
export function getRelatedPosts(
	currentPost: CollectionEntry<"post">,
	allPosts: CollectionEntry<"post">[],
	limit = 3,
): CollectionEntry<"post">[] {
	const candidates = allPosts
		.filter((post) => post.id !== currentPost.id && !post.data.draft)
		.sort((a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime());

	const currentTags = (currentPost.data.tags || []).map((t) => t.trim().toLowerCase());
	const currentExpanded = expandNormalizedTags(currentTags);
	const currentLang = detectPostLanguage(currentPost.data.title, currentPost.body ?? "");

	if (currentTags.length === 0) {
		return candidates.slice(0, limit);
	}

	const scored = candidates
		.map((post) => {
			const postTags = (post.data.tags || []).map((t) => t.trim().toLowerCase());
			const postExpanded = expandNormalizedTags(postTags);
			let score = 0;

			for (const tag of currentTags) {
				if (postTags.includes(tag)) score += 2;
			}
			for (const tag of currentExpanded) {
				if (postExpanded.has(tag)) score += 0.5;
			}

			const postLang = detectPostLanguage(post.data.title, post.body ?? "");
			if (postLang === currentLang) score += 0.75;

			return { post, score };
		})
		.filter((item) => item.score > 0.75)
		.sort((a, b) => {
			if (b.score !== a.score) return b.score - a.score;
			return b.post.data.publishDate.getTime() - a.post.data.publishDate.getTime();
		});

	const relatedPosts = scored.slice(0, limit).map((item) => item.post);

	if (relatedPosts.length < limit) {
		const remaining = candidates.filter(
			(post) => !relatedPosts.some((rp) => rp.id === post.id),
		);
		const sameLang = remaining.filter(
			(post) => detectPostLanguage(post.data.title, post.body ?? "") === currentLang,
		);
		const fillPool = [...sameLang, ...remaining.filter((p) => !sameLang.includes(p))];
		relatedPosts.push(...fillPool.slice(0, limit - relatedPosts.length));
	}

	return relatedPosts;
}
