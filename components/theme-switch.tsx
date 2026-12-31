"use client";

import { site } from "@/content/copy";

export function ThemeSwitch() {
  const flip = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    localStorage.setItem("theme", next);
  };
  return (
    <button type="button" onClick={flip} className="py-2 underline underline-offset-4">
      {site.theme}
    </button>
  );
}
