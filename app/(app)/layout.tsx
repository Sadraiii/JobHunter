import { Sidebar } from "@/components/Sidebar";
import { logout } from "@/app/actions/auth";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });
  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar name={user.name} unread={unread} logoutAction={logout} />
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1080px] px-5 py-8 sm:px-8 lg:px-12 lg:py-12">{children}</div>
      </main>
    </div>
  );
}
