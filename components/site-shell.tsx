import Link from "next/link";
import { ReactNode } from "react";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/ppt-margin", label: "PPT Margin" },
  { href: "/ppt-spellcheck", label: "PPT Spellcheck" },
  { href: "/dart-report", label: "DART Report" }
];

export function SiteShell({
  title,
  description,
  children
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-ink/10 bg-paper/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6 md:flex-row md:items-center md:justify-between">
          <div>
            <Link href="/" className="text-2xl font-semibold tracking-tight">
              ReportKit
            </Link>
            <p className="mt-1 text-sm text-ink/65">
              PPT 정리와 DART 조회를 한 화면에서 처리하는 업무용 MVP
            </p>
          </div>
          <nav className="flex flex-wrap gap-2 text-sm">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-full border border-ink/10 bg-white/70 px-4 py-2 transition hover:border-ember hover:text-ember"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <section className="mb-8">
          <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-ink/70">
            {description}
          </p>
        </section>
        {children}
      </main>
    </div>
  );
}
