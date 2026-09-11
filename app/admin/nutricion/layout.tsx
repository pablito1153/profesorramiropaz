import { getAdminActual } from "@/lib/admin-auth";
import { BackButton } from "@/components/BackButton";
import { NavegacionAdmin } from "@/components/admin/NavegacionAdmin";

export default async function LayoutNutricionAdmin({ children }: { children: React.ReactNode }) {
  const admin = await getAdminActual();
  if (!admin) return <>{children}<BackButton conNavLateral /></>;

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      <NavegacionAdmin admin={admin} />
      <div className="flex min-w-0 flex-1 flex-col">
        {children}
        <BackButton conNavLateral />
      </div>
    </div>
  );
}
