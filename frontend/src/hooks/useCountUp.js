import { useEffect, useRef, useState } from "react";

/**
 * Counts a number up from 0 to `target` once the element scrolls into
 * view, using requestAnimationFrame with an ease-out curve so it slows
 * down as it lands rather than stopping abruptly.
 *
 * Returns [ref, value] — attach the ref to the element that should
 * trigger the count, and render the value.
 *
 * If `target` changes after the animation already ran (e.g. stats that
 * arrive from the API a moment after the page renders), the value jumps
 * straight to the new target instead of staying stuck on the old one.
 *
 * Falls back to the final value immediately when the user prefers
 * reduced motion or IntersectionObserver is unavailable.
 */
const useCountUp = (target, duration = 1200) => {
  const ref = useRef(null);
  const [value, setValue] = useState(0);
  const hasRun = useRef(false);

  useEffect(() => {
    const el = ref.current;
    const finalValue = Number(target) || 0;

    if (hasRun.current) {
      setValue(finalValue);
      return undefined;
    }
    if (!el) return undefined;

    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      setValue(finalValue);
      hasRun.current = true;
      return undefined;
    }

    // Don't "spend" the animation on a placeholder 0 while data is loading.
    if (finalValue === 0) return undefined;

    let frame = 0;
    const startCount = () => {
      hasRun.current = true;
      const start = performance.now();

      const tick = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        // easeOutCubic
        const eased = 1 - Math.pow(1 - progress, 3);
        setValue(Math.round(finalValue * eased));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };

      frame = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasRun.current) {
            startCount();
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [target, duration]);

  return [ref, value];
};

export default useCountUp;
