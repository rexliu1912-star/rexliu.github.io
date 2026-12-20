/**
 * Editorial animation utilities for rexliu.io
 * Idempotent across Astro View Transitions, GPU-composited, reduced-motion safe.
 */

let scrollObserver: IntersectionObserver | null = null;
let themeObserver: MutationObserver | null = null;
let themeTimer: number | null = null;

function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function containsCJK(text: string): boolean {
	return /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(text);
}

function wrapCharsSafely(container: HTMLElement, startIndex: number): number {
	const text = container.textContent ?? "";
	const frag = document.createDocumentFragment();
	let idx = startIndex;

	for (const char of Array.from(text)) {
		if (char === " " || char === "\n" || char === "\t") {
			frag.appendChild(document.createTextNode(char));
			continue;
		}
		const span = document.createElement("span");
		span.className = "char-reveal";
		span.style.setProperty("--char-index", String(idx++));
		span.textContent = char;
		frag.appendChild(span);
	}

	container.replaceChildren(frag);
	return idx;
}

function wrapWordsSafely(container: HTMLElement, startIndex: number): number {
	const text = container.textContent ?? "";
	if (!text.trim()) return startIndex;

	// For CJK-heavy lines without spaces, reveal the line smoothly as one unit
	if (containsCJK(text) && !text.includes(" ")) {
		const span = document.createElement("span");
		span.className = "word-reveal";
		span.style.setProperty("--word-index", (startIndex * 0.03).toFixed(3));
		span.textContent = text;
		container.replaceChildren(span);
		return startIndex + 1;
	}

	const frag = document.createDocumentFragment();
	let idx = startIndex;
	const parts = text.split(/(\s+)/);

	for (const part of parts) {
		if (!part) continue;
		if (part.trim() === "") {
			frag.appendChild(document.createTextNode(part));
			continue;
		}
		const span = document.createElement("span");
		span.className = "word-reveal";
		span.style.setProperty("--word-index", (idx++ * 0.03).toFixed(3));
		span.textContent = part;
		frag.appendChild(span);
	}

	container.replaceChildren(frag);
	return idx;
}

/**
 * 1. Hero text reveal animation (idempotent + bilingual safe + zero innerHTML injection)
 */
export function initTextReveal() {
	const reduced = prefersReducedMotion();
	const heroTitles = document.querySelectorAll<HTMLElement>(".hero-reveal-text");
	const heroSubtitles = document.querySelectorAll<HTMLElement>(".hero-reveal-subtitle");

	for (const heroTitle of heroTitles) {
		if (heroTitle.dataset.revealBound === "true") continue;
		heroTitle.dataset.revealBound = "true";

		if (reduced) {
			heroTitle.classList.add("revealed");
			continue;
		}

		const langSpans = heroTitle.querySelectorAll<HTMLElement>(".lang-en, .lang-zh");
		if (langSpans.length > 0) {
			for (const span of langSpans) {
				wrapCharsSafely(span, 0);
			}
		} else {
			wrapCharsSafely(heroTitle, 0);
		}

		requestAnimationFrame(() => {
			heroTitle.classList.add("revealed");
		});
	}

	for (const heroSubtitle of heroSubtitles) {
		if (heroSubtitle.dataset.revealBound === "true") continue;
		heroSubtitle.dataset.revealBound = "true";

		if (reduced) {
			heroSubtitle.classList.add("revealed");
			continue;
		}

		const langSpans = heroSubtitle.querySelectorAll<HTMLElement>(".lang-en, .lang-zh");
		if (langSpans.length > 0) {
			for (const span of langSpans) {
				wrapWordsSafely(span, 0);
			}
		} else {
			wrapWordsSafely(heroSubtitle, 0);
		}

		requestAnimationFrame(() => {
			heroSubtitle.classList.add("revealed");
		});
	}
}

/**
 * 2. Scroll-triggered fade-in animations (single observer, disconnects prior)
 */
export function initScrollAnimations() {
	const targets = document.querySelectorAll<HTMLElement>(".fade-in-up, .fade-in, .stagger-fade");
	if (targets.length === 0) return;

	if (scrollObserver) {
		scrollObserver.disconnect();
		scrollObserver = null;
	}

	if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
		for (const el of targets) {
			el.classList.add("visible");
		}
		return;
	}

	scrollObserver = new IntersectionObserver(
		(entries, observer) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				const el = entry.target as HTMLElement;
				el.classList.add("visible");
				observer.unobserve(el);
			}
		},
		{
			threshold: 0.1,
			rootMargin: "0px 0px -24px 0px",
		},
	);

	for (const el of targets) {
		if (!el.classList.contains("visible")) {
			scrollObserver.observe(el);
		}
	}
}

/**
 * 3. Smooth transitions during explicit theme/mood changes (singleton observer)
 */
export function initThemeTransitions() {
	if (themeObserver) return;
	const html = document.documentElement;

	themeObserver = new MutationObserver((mutations) => {
		const changed = mutations.some(
			(m) => m.attributeName === "data-theme" || m.attributeName === "data-mood",
		);
		if (!changed || prefersReducedMotion()) return;

		html.classList.add("theme-transitioning");
		if (themeTimer !== null) window.clearTimeout(themeTimer);
		themeTimer = window.setTimeout(() => {
			html.classList.remove("theme-transitioning");
			themeTimer = null;
		}, 380);
	});

	themeObserver.observe(html, {
		attributes: true,
		attributeFilter: ["data-theme", "data-mood"],
	});
}

/**
 * 4. Subtle mouse spotlight for .glow-card (desktop pointer only, rAF-throttled)
 */
export function initMouseGlow() {
	if (prefersReducedMotion()) return;
	if (!window.matchMedia("(pointer: fine)").matches) return;

	const cards = document.querySelectorAll<HTMLElement>(".glow-card");
	for (const card of cards) {
		if (card.dataset.glowBound === "true") continue;
		card.dataset.glowBound = "true";

		let rafId = 0;
		let pendingX = -999;
		let pendingY = -999;

		card.addEventListener("mousemove", (e: MouseEvent) => {
			pendingX = e.clientX;
			pendingY = e.clientY;
			if (rafId) return;
			rafId = requestAnimationFrame(() => {
				const rect = card.getBoundingClientRect();
				card.style.setProperty("--mouse-x", `${pendingX - rect.left}px`);
				card.style.setProperty("--mouse-y", `${pendingY - rect.top}px`);
				rafId = 0;
			});
		});

		card.addEventListener("mouseleave", () => {
			if (rafId) {
				cancelAnimationFrame(rafId);
				rafId = 0;
			}
			card.style.setProperty("--mouse-x", "-999px");
			card.style.setProperty("--mouse-y", "-999px");
		});
	}
}

/**
 * Initialize all animations (safe to call on initial load & astro:page-load)
 */
export function initAllAnimations() {
	initTextReveal();
	initScrollAnimations();
	initThemeTransitions();
	initMouseGlow();
}
