import React from "react";
import Icon from "./Icon.jsx";
import useCountUp from "../hooks/useCountUp.js";

/**
 * One tile in a dashboard's stat grid. The number counts up from zero when
 * the tile scrolls into view (useCountUp falls back to the final value when
 * the user prefers reduced motion), so the three dashboards animate
 * identically instead of each hard-coding its own markup.
 *
 * Pass `value = null` for "not available yet" and it renders `empty` without
 * animating.
 */
const StatCard = ({ accent = "blue", icon, value, label, suffix = "", empty = "—" }) => {
  const hasValue = typeof value === "number" && Number.isFinite(value);
  const [ref, shown] = useCountUp(hasValue ? value : 0);

  return (
    <div className={`stat-card accent-${accent}`} ref={ref}>
      <div className="icon-badge"><Icon name={icon} /></div>
      <div>
        <div className="value">{hasValue ? `${shown}${suffix}` : empty}</div>
        <div className="label">{label}</div>
      </div>
    </div>
  );
};

export default StatCard;
