import { Resvg } from "@resvg/resvg-js";
import type { APIContext, InferGetStaticPropsType } from "astro";
import satori, { type SatoriOptions } from "satori";
import { html } from "satori-html";
import RobotoMonoBold from "@/assets/roboto-mono-700.ttf";
import RobotoMonoRegular from "@/assets/roboto-mono-regular.ttf";
import { getAllPosts } from "@/data/post";
import { siteConfig } from "@/site.config";
import { hasCjkCharacters, resolvePostOgImageSource } from "@/utils/og-image";

const ogOptions: SatoriOptions = {
	fonts: [
		{
			data: Buffer.from(RobotoMonoRegular),
			name: "Roboto Mono",
			style: "normal",
			weight: 400,
		},
		{
			data: Buffer.from(RobotoMonoBold),
			name: "Roboto Mono",
			style: "normal",
			weight: 700,
		},
	],
	height: 630,
	width: 1200,
};

function escapeHtml(input: string): string {
	return input
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

function getTitleFontSize(title: string): string {
	if (title.length > 72) return "44px";
	if (title.length > 52) return "50px";
	if (title.length > 36) return "56px";
	return "62px";
}

function truncateText(text: string, maxChars: number): string {
	const clean = text.replace(/\s+/g, " ").trim();
	if (clean.length <= maxChars) return clean;
	return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

const markup = ({ title, dateLabel, tagLabel, readingMinutes }: Props) => {
	const safeTitle = escapeHtml(truncateText(title, 96));
	const titleSize = getTitleFontSize(safeTitle);
	const eyebrowParts = [tagLabel, dateLabel, readingMinutes ? `${readingMinutes} min read` : ""]
		.filter(Boolean)
		.map((part) => escapeHtml(part));
	const eyebrow = eyebrowParts.join("  ·  ");

	return html`<div
		tw="flex flex-col justify-between w-full h-full bg-[#FFF8EB] text-[#1A1A1A] p-16"
		style="font-family: 'Roboto Mono'; border: 1px solid #E8DFCE;"
	>
		<div tw="flex flex-col w-full">
			<div tw="flex items-center justify-between w-full mb-10">
				<div tw="flex items-center">
					<div tw="flex w-8 h-[4px] bg-[#8953D1] mr-4"></div>
					<span tw="text-xl uppercase text-[#8953D1] font-bold" style="letter-spacing: 0.14em;">
						REXLIU.IO
					</span>
				</div>
				<span tw="text-lg text-[#666057] font-normal">${eyebrow}</span>
			</div>

			<div
				tw="flex w-full font-bold text-[#141414]"
				style="font-size: ${titleSize}; line-height: 1.22; letter-spacing: -0.02em;"
			>
				${safeTitle}
			</div>
		</div>

		<div tw="flex flex-col w-full">
			<div tw="flex w-full h-[2px] bg-[#E5DCCB] mb-7"></div>
			<div tw="flex items-center justify-between w-full">
				<div tw="flex flex-col">
					<span tw="text-2xl font-bold text-[#141414]">${escapeHtml(siteConfig.author)}</span>
					<span tw="text-lg text-[#666057] mt-1 font-normal">
						Investing · Wealth · Life OS
					</span>
				</div>
				<div
					tw="flex items-center px-5 py-2.5 bg-[#8953D1] text-[#FFF8EB] text-xl font-bold rounded-full"
				>
					@rexliu
				</div>
			</div>
		</div>
	</div>`;
};

export async function GET(context: APIContext) {
	const props = context.props as Props;
	const svg = await satori(markup(props) as any, ogOptions);
	const pngBuffer = new Resvg(svg).render().asPng();
	const png = new Uint8Array(pngBuffer);

	return new Response(png, {
		headers: {
			"Cache-Control": "public, max-age=31536000, immutable",
			"Content-Type": "image/png",
		},
	});
}

export async function getStaticPaths() {
	const posts = await getAllPosts();
	return posts
		.filter(
			(post) =>
				!resolvePostOgImageSource(post.data) && !hasCjkCharacters(post.data.title),
		)
		.map((post) => {
			const words = (post.body ?? "")
				.replace(/```[\s\S]*?```/g, " ")
				.split(/\s+/)
				.filter(Boolean).length;
			const readingMinutes = Math.max(1, Math.round(words / 220));
			const dateLabel = post.data.publishDate.toLocaleDateString("en-US", {
				month: "short",
				year: "numeric",
			});
			const tagLabel = post.data.tags?.[0]?.toUpperCase() || "ESSAY";
			return {
				params: { slug: post.id },
				props: {
					title: post.data.title,
					dateLabel,
					tagLabel: hasCjkCharacters(tagLabel) ? "ESSAY" : tagLabel,
					readingMinutes,
				},
			};
		});
}
