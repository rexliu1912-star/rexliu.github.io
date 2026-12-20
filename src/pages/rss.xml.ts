import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { getAllPosts } from "@/data/post";
import { siteConfig } from "@/site.config";

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

function buildCleanFeedContent(
	postUrl: string,
	description: string,
	citableSummary?: string,
	body?: string,
): string {
	const parts: string[] = [];
	if (citableSummary?.trim()) {
		parts.push(`<blockquote>${escapeHtml(citableSummary.trim())}</blockquote>`);
	} else if (description?.trim()) {
		parts.push(`<p>${escapeHtml(description.trim())}</p>`);
	}

	if (body) {
		const cleaned = body
			.replace(/```[\s\S]*?```/g, "")
			.replace(/:::[a-z-]+[\s\S]*?:::/gi, "")
			.replace(/<[^>]+>/g, " ")
			.replace(/!\[[^\]]*\]\([^)]+\)/g, "")
			.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
			.replace(/\*\*([^*]+)\*\*/g, "$1")
			.replace(/__([^_]+)__/g, "$1")
			.replace(/`([^`]+)`/g, "$1")
			.replace(/\*{2,}|_{2,}/g, "")
			.replace(/^[#>*\-\s]+/gm, "")
			.replace(/\s+/g, " ")
			.trim();
		if (cleaned.length > 0 && cleaned !== description?.trim()) {
			const excerpt =
				cleaned.length > 420 ? `${cleaned.slice(0, 420).trimEnd()}…` : cleaned;
			parts.push(`<p>${escapeHtml(excerpt)}</p>`);
		}
	}

	parts.push(
		`<p><a href="${escapeHtml(postUrl)}">Read the full essay on rexliu.io →</a></p>`,
	);
	return parts.join("\n");
}

export const GET = async (context: APIContext) => {
	const site = context.site ?? new URL(siteConfig.url);
	const siteOrigin = site.toString().replace(/\/$/, "");
	const posts = (await getAllPosts()).sort(
		(a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime(),
	);

	return rss({
		title: `${siteConfig.title} — Essays & Notes`,
		description: `${siteConfig.description} Investing · Wealth · Life OS (EN/ZH).`,
		site,
		xmlns: {
			atom: "http://www.w3.org/2005/Atom",
		},
		items: posts.map((post) => {
			const link = `/posts/${post.id}/`;
			const absoluteUrl = `${siteOrigin}${link}`;
			return {
				title: post.data.title,
				description: post.data.description,
				pubDate: post.data.publishDate,
				link,
				author: siteConfig.author,
				categories: post.data.tags,
				content: buildCleanFeedContent(
					absoluteUrl,
					post.data.description,
					post.data.citableSummary,
					post.body,
				),
			};
		}),
		customData: [
			"<language>en</language>",
			`<atom:link href="${siteOrigin}/rss.xml" rel="self" type="application/rss+xml" />`,
			"<docs>https://www.rssboard.org/rss-specification</docs>",
		].join(""),
	});
};
