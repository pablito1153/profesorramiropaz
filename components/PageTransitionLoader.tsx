"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/* Piso de tiempo visible: si no lo forzamos, en una navegación rápida
   el loader aparece y desaparece en el mismo frame y no se llega a ver.
   700ms coincide con el loop de rebote de la pelotita (0.35s sube + 0.35s
   baja, ver globals.css) para que alcance a pisar el piso al menos una vez. */
const MIN_VISIBLE_MS = 700;

export function PageTransitionLoader() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | null>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const anchor = (event.target as HTMLElement)?.closest("a");
      if (!anchor || !(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      shownAtRef.current = Date.now();
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
      setVisible(true);
    }

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  useEffect(() => {
    if (shownAtRef.current === null) return;

    const elapsed = Date.now() - shownAtRef.current;
    const remaining = Math.max(MIN_VISIBLE_MS - elapsed, 0);

    hideTimeoutRef.current = setTimeout(() => {
      setVisible(false);
      shownAtRef.current = null;
    }, remaining);

    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <div
      aria-hidden={!visible}
      className={`page-loader-overlay ${visible ? "is-visible" : ""}`}
    >
      <span className="loader" />
    </div>
  );
}
