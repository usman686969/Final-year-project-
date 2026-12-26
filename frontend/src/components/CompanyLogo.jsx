import React from "react";
import SafeImg from "./SafeImg.jsx";
import { resolveUploadUrl } from "../utils/uploads.js";
import { avatarColorFor } from "../utils/avatarColor.js";

/**
 * A company's logo, or a coloured initial when it has none.
 *
 * Every call site used to inline this `logo ? <img> : <div>` pair, which meant
 * a logo whose file is missing on the server (common after a redeploy, since
 * uploads aren't part of the build) rendered the browser's broken-image icon
 * instead of the initial. Going through SafeImg means a missing file falls
 * back to exactly the same badge as "no logo at all".
 *
 * size: "xs" 32px · "sm" 38px · "md" 46px · "lg" 64px
 */
const CompanyLogo = ({ name, logo, size = "sm", className = "" }) => {
  const src = resolveUploadUrl(logo);
  const color = avatarColorFor(name || "");
  const base = `co-logo co-logo-${size}${className ? ` ${className}` : ""}`;

  return (
    <SafeImg
      src={src}
      alt=""
      className={base}
      fallback={
        <div className={`${base} co-logo-fallback`} style={{ background: color.bg, color: color.fg }}>
          {(name || "?").charAt(0).toUpperCase()}
        </div>
      }
    />
  );
};

export default CompanyLogo;
