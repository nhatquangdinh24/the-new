import { createClient } from "@supabase/supabase-js";
import "dotenv/config";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.ADMIN_PASSWORD;
const email = process.env.ADMIN_EMAIL || "admin@thescrambled.local";
if (!url || !serviceKey || !password) throw new Error("Missing Supabase URL, service role key, or ADMIN_PASSWORD.");
const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken:false, persistSession:false } });

async function main() {
  const { data: existing } = await supabase.auth.admin.listUsers({ page:1, perPage:1000 });
  let user = existing.users.find(u => u.email === email);
  if (!user) {
    const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm:true, user_metadata:{ username:"admin", display_name:"The Scrambled Leader" } });
    if (error) throw error;
    user = data.user;
  }
  const { error: profileError } = await supabase.from("profiles").upsert({
    id:user.id, username:"admin", display_name:"The Scrambled Leader", status:"approved"
  }, { onConflict:"id" });
  if (profileError) throw profileError;
  const { error: roleError } = await supabase.from("profile_roles").upsert({
    profile_id:user.id, role_id:"leader", assigned_by:user.id
  }, { onConflict:"profile_id,role_id" });
  if (roleError) throw roleError;
  console.log("Leader account seeded. Username: admin. Sign in using the configured ADMIN_EMAIL.");
}
main().catch(e=>{ console.error(e); process.exit(1); });
