"use client";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="py-16">
      <p className="h-page">Something went wrong</p>
      <p className="mt-2 max-w-xl text-ink-2">{error.message && !error.message.includes("digest") ? error.message : "An unexpected error happened on the server. It has been logged."}</p>
      <button onClick={reset} className="link mt-6 text-ink">
        Try again
      </button>
    </div>
  );
}
