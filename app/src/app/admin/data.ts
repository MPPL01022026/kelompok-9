import { redirect } from "next/navigation";
import { createClient, isProductionDeployment } from "@/lib/supabase/server";
import { isLocalAdmin } from "@/lib/local-store";

export type AdminClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export async function requireAdminContext() {
  const supabase = await createClient();
  if (!supabase) {
    if (isProductionDeployment()) redirect("/admin/login?error=setup");
    if (!(await isLocalAdmin())) redirect("/admin/login");
    return { supabase: null, userEmail: process.env.LOCAL_ADMIN_EMAIL ?? "admin@localhost" };
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");
  const { data: admin, error } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !admin) redirect("/admin/login?error=unauthorized");
  return { supabase, userEmail: user.email ?? "admin" };
}
