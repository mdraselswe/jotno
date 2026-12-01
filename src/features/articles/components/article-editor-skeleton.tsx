/** The editor's loading twin: toolbar and writing area. */
export function EditorSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-(--control-radius) border-(length:--border-w) border-(--field-line) bg-(--field-bg) shadow-(--shadow-field)"
    >
      <div className="flex gap-1 border-b border-border p-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="size-9 animate-pulse rounded-(--radius-md) bg-muted" />
        ))}
      </div>
      <div className="min-h-80" />
    </div>
  );
}
