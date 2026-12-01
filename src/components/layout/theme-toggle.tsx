"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem("xiorizos-admin-theme");
    const currentlyDark = saved === "dark";
    setIsDark(currentlyDark);
    document.documentElement.classList.toggle("dark", currentlyDark);
  }, []);

  function toggleTheme() {
    const nextIsDark = !isDark;

    const applyTheme = () => {
      document.documentElement.classList.toggle("dark", nextIsDark);
      localStorage.setItem("xiorizos-admin-theme", nextIsDark ? "dark" : "light");
      setIsDark(nextIsDark);
    };

    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => {
        ready: Promise<void>;
      };
    };

    if (
      typeof doc.startViewTransition === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const transition = doc.startViewTransition(() => {
        applyTheme();
      });

      transition.ready.then(() => {
        document.documentElement.animate(
          { clipPath: ["inset(0 0 100% 0)", "inset(0)"] },
          {
            duration: 600,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      });
    } else {
      applyTheme();
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Activar modo claro" : "Activar modo oscuro"}
      title={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8DCD1] dark:border-[#3D2B22] bg-white dark:bg-[#231914] hover:bg-[#F6EEE7] dark:hover:bg-[#2E211B] text-[#5C4536] dark:text-[#F4EEE8] transition-colors cursor-pointer shadow-xs"
    >
      {mounted && isDark ? (
        <Sun className="h-4 w-4 text-amber-400" />
      ) : (
        <Moon className="h-4 w-4" />
      )}
    </button>
  );
}
