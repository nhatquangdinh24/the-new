import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://the-new-brown.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const EXPECTED_USER_ID = "354f9507-cce1-49b1-9809-e380a05832ee";
const EXPECTED_EMAIL = "nhatquangdinh24@gmail.com";

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return json(401, { error: "A valid signed-in session is required." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Missing Supabase function environment configuration.");
    return json(500, { error: "Server configuration is incomplete." });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();

  if (userError || !userData.user) {
    return json(401, { error: "The login session is invalid or expired." });
  }

  const user = userData.user;
  if (user.id !== EXPECTED_USER_ID || user.email?.toLowerCase() !== EXPECTED_EMAIL) {
    return json(403, { error: "This account is not eligible for initial Leader activation." });
  }
  if (!user.email_confirmed_at) {
    return json(403, { error: "The email address must be confirmed before Leader activation." });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: profile, error: profileReadError } = await admin
    .from("profiles")
    .select("id,status")
    .eq("id", user.id)
    .maybeSingle();

  if (profileReadError || !profile) {
    console.error("Unable to load initial Leader profile:", profileReadError?.message);
    return json(500, { error: "The profile could not be found." });
  }
  if (profile.status === "suspended") {
    return json(403, { error: "This profile is suspended and cannot be activated." });
  }

  const { error: activateError } = await admin
    .from("profiles")
    .update({ status: "approved", updated_at: new Date().toISOString() })
    .eq("id", user.id);
  if (activateError) {
    console.error("Unable to approve initial Leader profile:", activateError.message);
    return json(500, { error: "Could not activate the Leader profile." });
  }

  const { error: roleError } = await admin
    .from("profile_roles")
    .upsert(
      { profile_id: user.id, role_id: "leader", assigned_by: user.id },
      { onConflict: "profile_id,role_id" },
    );
  if (roleError) {
    console.error("Unable to assign initial Leader role:", roleError.message);
    return json(500, { error: "The profile is approved, but Leader role assignment failed. Contact the administrator." });
  }

  const { error: cleanupError } = await admin
    .from("profile_roles")
    .delete()
    .eq("profile_id", user.id)
    .eq("role_id", "unclassified");
  if (cleanupError) {
    console.error("Unable to remove initial unclassified role:", cleanupError.message);
    return json(500, { error: "Leader access was assigned, but the temporary unclassified role could not be removed." });
  }

  const { error: auditError } = await admin.from("activity_logs").insert({
    actor_id: user.id,
    action: "initial_leader_activated",
    target_type: "profile",
    target_id: user.id,
    details: { email: EXPECTED_EMAIL, activation: "confirmed_invitation" },
  });
  if (auditError) {
    console.warn("Could not write the initial Leader audit event:", auditError.message);
  }

  return json(200, {
    success: true,
    status: "approved",
    role: "leader",
    message: "Initial Leader account activated.",
  });
});
