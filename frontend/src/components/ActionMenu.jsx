import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { IoEllipsisHorizontal } from "react-icons/io5";

/**
 * Compact "More ⋯" dropdown for secondary actions, so a row only shows its
 * one or two primary buttons.
 *
 *   <ActionMenu items={[
 *     { label: "View CV", icon: IoDocumentTextOutline, onClick: ... },
 *     { label: "Message", icon: IoChatbubbleOutline, to: "/messages?app=1" },
 *     "separator",
 *     { label: "Reject", icon: IoCloseCircleOutline, onClick: ..., danger: true },
 *   ]} />
 *
 * Falsy items are skipped, so callers can write `cond && {...}`.
 */
const ActionMenu = ({ items, label = "More actions" }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const visible = items.filter(Boolean);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!visible.length) return null;

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className="btn btn-sm btn-outline menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
      >
        <IoEllipsisHorizontal size={16} />
      </button>

      {open && (
        <div className="menu-list" role="menu">
          {visible.map((item, i) => {
            if (item === "separator") return <div className="menu-sep" key={`sep-${i}`} role="separator" />;
            const { label: text, icon: Icon, onClick, to, danger, disabled } = item;
            const content = (
              <>
                {Icon && <Icon size={16} />}
                <span>{text}</span>
              </>
            );
            const className = `menu-item${danger ? " danger" : ""}`;
            return to ? (
              <Link key={text} to={to} className={className} role="menuitem" onClick={() => setOpen(false)}>
                {content}
              </Link>
            ) : (
              <button
                key={text}
                type="button"
                className={className}
                role="menuitem"
                disabled={disabled}
                onClick={() => {
                  setOpen(false);
                  onClick?.();
                }}
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ActionMenu;
