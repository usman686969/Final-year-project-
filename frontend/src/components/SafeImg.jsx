import React, { useEffect, useState } from "react";

// <img> that renders `fallback` instead of the browser's broken-image icon
// when the file is missing (e.g. an upload lost after a redeploy).
const SafeImg = ({ src, alt = "", fallback = null, ...rest }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return fallback;
  return <img src={src} alt={alt} onError={() => setFailed(true)} {...rest} />;
};

export default SafeImg;
