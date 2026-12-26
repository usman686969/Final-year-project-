import { useEffect, useRef } from "react";

/**
 * Adds an `is-visible` class to any descendant carrying the `reveal`
 * class once it scrolls into view, which triggers the CSS transition
 * defined in index.css.
 *
 * Elements are revealed once and then unobserved, so scrolling back up
 * doesn't replay the animation. Elements added later (e.g. a section that
 * only renders after data loads or after signing out) are picked up too -
 * previously they stayed invisible forever because they were never observed.
 * If IntersectionObserver isn't available (or the user prefers reduced
 * motion), everything is shown immediately so content is never hidden by a
 * failed animation.
 *
 * Usage:
 *   const ref = useReveal();
 *   <div ref={ref}>
 *     <section className="reveal">…</section>
 *     <section className="reveal reveal-delay-1">…</section>
 *   </div>
 */
const useReveal = () => {
  const containerRef = useRef(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return undefined;

    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const canAnimate = !prefersReducedMotion && typeof IntersectionObserver !== "undefined";

    const intersection = canAnimate
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                intersection.unobserve(entry.target);
              }
            });
          },
          { threshold: 0.12, rootMargin: "0px 0px -60px 0px" }
        )
      : null;

    // Tracked per effect run (not with a DOM attribute): React StrictMode
    // runs this effect twice in development, and a marker left on the
    // elements by the first (cleaned-up) run made the second run skip them,
    // so the sections stayed invisible forever.
    const tracked = new WeakSet();
    const track = () => {
      root.querySelectorAll(".reveal:not(.is-visible)").forEach((el) => {
        if (tracked.has(el)) return;
        tracked.add(el);
        if (intersection) intersection.observe(el);
        else el.classList.add("is-visible");
      });
    };

    track();
    const mutations = typeof MutationObserver !== "undefined" ? new MutationObserver(track) : null;
    mutations?.observe(root, { childList: true, subtree: true });

    return () => {
      intersection?.disconnect();
      mutations?.disconnect();
    };
  }, []);

  return containerRef;
};

export default useReveal;
