import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Renders a modal straight into <body> (a React portal) instead of inside
 * the page. Pages fade in with an opacity animation, which turns them into
 * their own stacking context - a modal rendered inside one sat *underneath*
 * the sticky navbar, hiding its title and Close button. Rendering at body
 * level puts the backdrop above everything.
 *
 * Also closes on Escape and stops the page behind it from scrolling.
 *
 * Props: onClose, label (accessible name), maxWidth, as ("div" | "form"),
 * plus any props for the box element (e.g. onSubmit when as="form").
 */
const Modal = ({ onClose, label, maxWidth, as: Box = "div", children, style, ...boxProps }) => {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <Box
        className="modal-box"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={{ ...(maxWidth ? { maxWidth } : {}), ...style }}
        {...boxProps}
      >
        {children}
      </Box>
    </div>,
    document.body
  );
};

export default Modal;
