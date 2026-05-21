import { ReactNode } from "react";

export function SectionCard({
  title,
  description,
  children
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[2rem] border border-ink/10 bg-paper/90 p-6 shadow-card">
      <div className="mb-5">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {description ? (
          <p className="mt-2 text-sm leading-6 text-ink/65">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
