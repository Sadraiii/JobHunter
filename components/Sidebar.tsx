"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/search", label: "Find jobs" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/applications", label: "Applications" },
  { href: "/assistant", label: "Assistant" },
  { href: "/profile", label: "My profile" },
  { href: "/settings", label: "Settings" },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

export function Sidebar({ name, unread, logoutAction }: { name: string; unread: number; logoutAction: () => Promise<void> }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const nav = (
    <nav className="flex flex-col gap-px">
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(path, item.href) ? "page" : undefined}
          className={clsx(
            "flex items-center justify-between rounded-[var(--radius-md)] px-2.5 py-[7px] text-[14px] transition-colors",
            isActive(path, item.href) ? "bg-paper-2 font-medium text-ink" : "text-ink-2 hover:bg-paper-2/60 hover:text-ink",
          )}
        >
          {item.label}
          {item.href === "/" && unread > 0 && (
            <span className="num rounded-full bg-accent px-1.5 text-[11px] font-semibold leading-[18px] text-white" aria-label={`${unread} unread updates`}>
              {unread}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );

  const footer = (
    <div className="border-t border-line pt-4 text-[13px]">
      <p className="truncate font-medium text-ink">{name}</p>
      <form action={logoutAction}>
        <button className="mt-0.5 text-ink-3 hover:text-ink">Sign out</button>
      </form>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col justify-between border-r border-line px-4 py-6 lg:flex">
        <div>
          <Link href="/" className="mb-8 block px-2.5 font-serif text-[21px] tracking-tight">
            Jobhunter
          </Link>
          {nav}
        </div>
        {footer}
      </aside>

      {/* Mobile & tablet */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper/95 px-5 backdrop-blur lg:hidden">
        <Link href="/" className="font-serif text-[19px] tracking-tight">
          Jobhunter
        </Link>
        <button onClick={() => setOpen((o) => !o)} className="-mr-2 p-2 text-ink-2" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
          {open ? <X size={20} strokeWidth={1.6} /> : <Menu size={20} strokeWidth={1.6} />}
          {!open && unread > 0 && <span className="absolute mt-[-22px] ml-3 size-2 rounded-full bg-accent" />}
        </button>
      </div>
      {open && (
        <div className="fixed inset-x-0 top-14 z-20 border-b border-line bg-paper px-4 pt-3 pb-5 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.15)] lg:hidden">
          {nav}
          <div className="mt-4">{footer}</div>
        </div>
      )}
    </>
  );
}
