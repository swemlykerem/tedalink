"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function observeEntrances(main: HTMLElement) {
  if (!("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("landing-enter");
      observer.unobserve(entry.target);
    }
  });
  // Leave initially visible content alone, including direct visits to a section link.
  for (const section of main.querySelectorAll("[data-reveal]")) {
    if (section.getBoundingClientRect().top >= window.innerHeight) observer.observe(section);
  }
  return () => observer.disconnect();
}

export function Entrance({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    if (main.current) return observeEntrances(main.current);
  }, []);

  return <main ref={main} id="main">{children}</main>;
}
