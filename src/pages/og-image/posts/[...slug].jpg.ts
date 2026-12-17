import { getCollection } from "astro:content";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { APIContext, InferGetStaticPropsType } from "astro";
import {
	loadOgSourceBuffer,
	type OgImageFit,
	renderOgJpeg,
	resolvePostOgImageSource,
} from "@/utils/og-image";

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export async function GET(context: APIContext) {
	const { source, fit } = context.props as Props;

	let inputBuffer: Buffer;
	try {
		inputBuffer = await loadOgSourceBuffer(source);
	} catch (err) {
		console.warn(`[og-image/posts] Failed to load "${source}", falling back to default card:`, err);
		inputBuffer = readFileSync(path.resolve(process.cwd(), "public/social-card-v2.png"));
	}

	const jpegBuffer = await renderOgJpeg(inputBuffer, { fit });
	const body = new Uint8Array(jpegBuffer);

	return new Response(body, {
		headers: {
			"Cache-Control": "public, max-age=31536000, immutable",
			"Content-Type": "image/jpeg",
		},
	});
}

export async function getStaticPaths() {
	const posts = await getCollection("post");
	return posts.flatMap((post) => {
		const source = resolvePostOgImageSource(post.data);
		if (!source) return [];
		return [
			{
				params: { slug: post.id },
				props: {
					source,
					fit: (post.data.ogImageFit ?? "auto") as OgImageFit,
				},
			},
		];
	});
}
