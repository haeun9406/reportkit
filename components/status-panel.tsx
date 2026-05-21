export function StatusPanel({
  title,
  message,
  tone = "default"
}: {
  title: string;
  message: string;
  tone?: "default" | "error" | "success";
}) {
  const toneClass =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-900"
      : tone === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
        : "border-ink/10 bg-white/75 text-ink";

  return (
    <div className={`rounded-3xl border p-5 shadow-card ${toneClass}`}>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-2 text-sm leading-6 opacity-80">{message}</p>
    </div>
  );
}
