"use client";

import { useEffect } from "react";

/**
 * The hub hides the system pointer and draws its own. That drawn cursor does not follow into
 * the bare routes, so while one is open the system pointer is given back.
 */
export function SystemCursor() {
  useEffect(() => {
    const root = document.documentElement;
    const clear = () => {
      if (root.hasAttribute("data-cursor-live")) root.removeAttribute("data-cursor-live");
    };
    clear();
    const watch = new MutationObserver(clear);
    watch.observe(root, { attributes: true, attributeFilter: ["data-cursor-live"] });
    return () => watch.disconnect();
  }, []);
  return null;
}
