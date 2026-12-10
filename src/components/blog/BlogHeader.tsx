import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";

export function BlogHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-[#FAFAFA]/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#0B0F19]/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F172A] text-xs font-bold text-white dark:bg-[#F8FAFC] dark:text-[#0B0F19]">
              PB
            </span>
            <span>PromptBill</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex dark:text-slate-300"
          >
            <Link
              href="/calculator"
              className="transition hover:text-[#0F172A] dark:hover:text-white"
            >
              Calculator
            </Link>
            <Link
              href="/compare"
              className="transition hover:text-[#0F172A] dark:hover:text-white"
            >
              Compare
            </Link>
            <Link
              href="/leaderboard"
              className="transition hover:text-[#0F172A] dark:hover:text-white"
            >
              Leaderboard
            </Link>
            <Link
              href="/blog"
              aria-current="page"
              className="font-semibold text-blue-600 dark:text-blue-400"
            >
              Blog
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            href="/calculator"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Cost Calculator
          </Link>
        </div>
      </div>
    </header>
  );
}
