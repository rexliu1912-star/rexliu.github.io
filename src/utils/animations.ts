/**
 * Editorial animation utilities for rexliu.io
 * Ink-settle intro (once per session), idempotent across Astro View Transitions,
 * GPU-composited, reduced-motion safe.
 */

let scrollObserver: IntersectionObserver | null = null;
let themeObserver: MutationObserver | null = null;
let themeTimer: number | null = null;

const INTRO_KEY = "rex-intro-played";

function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

function hasPlayedIntro(): boolean {
	try {
		return sessionStorage.getItem(INTRO_KEY) === "1";
	} catch {
		return false;
	}
}

function markIntroPlayed(): void {
	try {
		sessionStorage.setItem(INTRO_KEY, "1");
	} catch {
		// Ignore storage restrictions
	}
}

/**
 * 1. Hero ink-settle entrance (first visit only; instant on repeat visits)
 */
export function initTextReveal() {
	const heroTitles = document.querySelectorAll<HTMLElement>(".hero-reveal-text");
	const heroSubtitles = document.querySelectorAll<HTMLElement>(".hero-reveal-subtitle");
	if (heroTitles.length === 0 && heroSubtitles.length === 0) return;

	const reduced = prefersReducedMotion();
	const repeatVisit = hasPlayedIntro();

	if (reduced || repeatVisit) {
		document.documentElement.classList.add("intro-done");
		for (const el of heroTitles) el.classList.add("revealed");
		for (const el of heroSubtitles) el.classList.add("revealed");
		return;
	}

	requestAnimationFrame(() => {
		for (const el of heroTitles) el.classList.add("revealed");
		for (const el of heroSubtitles) el.classList.add("revealed");
		markIntroPlayed();
	});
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
