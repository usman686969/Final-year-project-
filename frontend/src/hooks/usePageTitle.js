import { useEffect } from "react";

export const SITE_NAME = "Aurelius AI";
export const DEFAULT_TITLE = "Aurelius AI — Job search, matched by what you can actually do";

/**
 * Sets the browser tab title for the page that calls it.
 *
 * Without this every tab, bookmark and history entry read the same generic
 * site title, which makes several open tabs impossible to tell apart. Pass a
 * falsy value (e.g. while data is still loading) to leave the current title
 * alone rather than flashing a placeholder.
 */
const usePageTitle = (title) => {
  useEffect(() => {
    if (title === undefined) return;
    document.title = title ? `${title} · ${SITE_NAME}` : DEFAULT_TITLE;
  }, [title]);
};

export default usePageTitle;
