export default function Loading() {
  return (
    <div className="animate-pulse space-y-4 pt-2" aria-label="Loading">
      <div className="h-8 w-64 rounded bg-paper-2" />
      <div className="h-4 w-96 max-w-full rounded bg-paper-2" />
      <div className="mt-10 h-24 rounded bg-paper-2/70" />
      <div className="h-24 rounded bg-paper-2/70" />
    </div>
  );
}
