export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-16">
      <div className="w-full max-w-[360px]">
        <p className="mb-10 font-serif text-[22px] tracking-tight">Jobhunter</p>
        {children}
      </div>
    </main>
  );
}
