export default function EspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50">
      <div className="mx-auto w-full max-w-xl px-4 py-6 pb-safe">{children}</div>
    </div>
  );
}
