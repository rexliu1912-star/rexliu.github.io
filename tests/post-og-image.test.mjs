import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
	getPostOgImageUrl,
	OG_HEIGHT,
	OG_MAX_BYTES,
	OG_WIDTH,
	renderOgJpeg,
	resolvePostOgImageSource,
	resolvePublicFilePath,
} from "../src/utils/og-image.ts";

const PUBLIC_DIR = path.resolve(fileURLToPath(new URL("../public", import.meta.url)));

test("resolvePostOgImageSource prefers explicit ogImage over coverImage and falls back to undefined", () => {
	assert.equal(
		resolvePostOgImageSource({
			ogImage: "https://cdn.rexliu.io/images/posts/custom-og.png",
			coverImage: { src: "/images/posts/cover.png" },
		}),
		"https://cdn.rexliu.io/images/posts/custom-og.png",
	);

	assert.equal(
		resolvePostOgImageSource({
			ogImage: "   ",
			coverImage: { src: "/images/posts/cover.png" },
		}),
		"/images/posts/cover.png",
	);

	assert.equal(
		resolvePostOgImageSource({
			coverImage: { src: "/images/posts/cover.png" },
		}),
		"/images/posts/cover.png",
	);

	assert.equal(resolvePostOgImageSource({}), undefined);
	assert.equal(resolvePostOgImageSource({ ogImage: "", coverImage: { src: "  " } }), undefined);
});

test("resolvePublicFilePath rejects remote URLs and path traversal", () => {
	assert.equal(resolvePublicFilePath("https://cdn.rexliu.io/a.png", PUBLIC_DIR), null);
	assert.equal(resolvePublicFilePath("//cdn.rexliu.io/a.png", PUBLIC_DIR), null);
	assert.equal(resolvePublicFilePath("/../package.json", PUBLIC_DIR), null);
	assert.equal(
		resolvePublicFilePath("/images/posts/foo.png?v=1", PUBLIC_DIR),
		path.join(PUBLIC_DIR, "images/posts/foo.png"),
	);
});

test("getPostOgImageUrl returns undefined when post has no image and deterministic versioned URL otherwise", () => {
	assert.equal(getPostOgImageUrl("plain-post", {}, PUBLIC_DIR), undefined);

	const urlA = getPostOgImageUrl(
		"btc-trap",
		{ coverImage: { src: "/images/posts/bitcoin-dip-trap-2014-2026-cover.jpg" } },
		PUBLIC_DIR,
	);
	assert.match(urlA, /^\/og-image\/posts\/btc-trap\.jpg\?v=[0-9a-f]{8}$/);

	const urlOverride = getPostOgImageUrl(
		"btc-trap",
		{
			ogImage: "https://cdn.rexliu.io/images/posts/custom.jpg",
			coverImage: { src: "/images/posts/bitcoin-dip-trap-2014-2026-cover.jpg" },
		},
		PUBLIC_DIR,
	);
	assert.match(urlOverride, /^\/og-image\/posts\/btc-trap\.jpg\?v=[0-9a-f]{8}$/);
	assert.notEqual(urlA, urlOverride);
});

test("renderOgJpeg produces 1200x630 <500KB JPEG for wide 5:2 covers, >5MB PNGs, and 4:3 charts", async () => {
	const cases = [
		"images/posts/bitcoin-dip-trap-2014-2026-cover.jpg",
		"images/posts/2026-04-07-losing-claude-on-openclaw-cover.webp",
		"images/posts/cross-asset-drawdown-2017-2026.webp",
	];

	for (const rel of cases) {
		const raw = readFileSync(path.join(PUBLIC_DIR, rel));
		const out = await renderOgJpeg(raw);
		assert.ok(out.length > 10_000, `${rel} output unexpectedly tiny (${out.length}B)`);
		assert.ok(
			out.length <= OG_MAX_BYTES,
			`${rel} output exceeded 500KB (${out.length}B > ${OG_MAX_BYTES}B)`,
		);
		const meta = await sharp(out).metadata();
		assert.equal(meta.format, "jpeg");
		assert.equal(meta.width, OG_WIDTH);
		assert.equal(meta.height, OG_HEIGHT);
	}
});

test("BlogPost layout wires resolved ogImage into BaseLayout", () => {
	const source = readFileSync(new URL("../src/layouts/BlogPost.astro", import.meta.url), "utf8");
	assert.ok(source.includes("getPostOgImageUrl"));
	assert.ok(source.includes("ogImage, ogImageAlt"));
});
