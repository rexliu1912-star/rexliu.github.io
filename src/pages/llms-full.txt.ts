import type { APIContext } from "astro";
import { getAllPosts } from "@/data/post";
import { siteConfig } from "@/site.config";
import { detectPostLanguage } from "@/utils/post";

export async function GET(context: APIContext) {
	const siteOrigin = (context.site ?? new URL(siteConfig.url)).toString().replace(/\/$/, "");
	const posts = (await getAllPosts()).sort(
		(a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime(),
	);

	const lines: string[] = [
		`# ${siteConfig.title} — Full Essay Index`,
		"",
		`> Auto-generated at build time from ${posts.length} published essays on ${siteOrigin}/.`,
		"> Bilingual (English & Chinese) writing on macro investing, AI workflows, vibe coding, crypto cycles, and sovereign living.",
		"",
		`- Site: ${siteOrigin}/`,
		`- Author: ${siteConfig.author} (@rexliu)`,
		`- Summary file: ${siteOrigin}/llms.txt`,
		`- RSS: ${siteOrigin}/rss.xml`,
		"",
		"## Published Essays (newest first)",
		"",
	];

	for (const post of posts) {
		const date = post.data.publishDate.toISOString().slice(0, 10);
		const lang = detectPostLanguage(post.data.title, post.body ?? "");
		const url = `${siteOrigin}/posts/${post.id}/`;
		const tags = post.data.tags?.length ? ` | Tags: ${post.data.tags.join(", ")}` : "";
		lines.push(`### ${post.data.title}`);
		lines.push(`- URL: ${url}`);
		lines.push(`- Published: ${date} | Language: ${lang}${tags}`);
		if (post.data.updatedDate) {
			lines.push(`- Updated: ${post.data.updatedDate.toISOString().slice(0, 10)}`);
		}
		if (post.data.description?.trim()) {
			lines.push(`- Description: ${post.data.description.replace(/\s+/g, " ").trim()}`);
		}
		if (post.data.citableSummary?.trim()) {
			lines.push(`- Summary: ${post.data.citableSummary.replace(/\s+/g, " ").trim()}`);
		}
		lines.push("");
	}

	return new Response(lines.join("\n"), {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "public, max-age=3600",
		},
	});
}
