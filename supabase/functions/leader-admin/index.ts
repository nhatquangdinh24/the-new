import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://the-new-brown.vercel.app",
  "https://the-new-nhatquangdinh24-7109.vercel.app",
]);

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin)
      ? origin
      : "https://the-new-brown.vercel.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST") return json(405, { error: "Method not allowed." }, origin);
  if (origin && !allowedOrigins.has(origin)) return json(403, { error: "Origin not allowed." }, origin);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return json(401, { error: "Bạn cần đăng nhập lại." }, origin);
  }

  let body: { action?: "delete-user" | "approve-user"; userId?: string };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "Dữ liệu yêu cầu không hợp lệ." }, origin);
  }

  if ((body.action !== "delete-user" && body.action !== "approve-user") || typeof body.userId !== "string") {
    return json(400, { error: "Thao tác không được hỗ trợ." }, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(500, { error: "Server configuration is incomplete." }, origin);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: authResult, error: authError } = await userClient.auth.getUser();
  if (authError || !authResult.user) return json(401, { error: "Phiên đăng nhập không hợp lệ." }, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: actorRole, error: actorError } = await admin
    .from("profile_roles")
    .select("role_id")
    .eq("profile_id", authResult.user.id)
    .eq("role_id", "leader")
    .maybeSingle();

  if (actorError || !actorRole) return json(403, { error: "Chỉ Leader mới có quyền quản lý trạng thái tài khoản." }, origin);

  if (body.action === "approve-user") {
    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id,username")
      .eq("id", body.userId)
      .maybeSingle();
    if (targetError) return json(500, { error: "Không thể kiểm tra tài khoản cần phê duyệt." }, origin);
    if (!target) return json(404, { error: "Không tìm thấy tài khoản cần phê duyệt." }, origin);

    const { error: roleError } = await admin
      .from("profile_roles")
      .delete()
      .eq("profile_id", body.userId)
      .eq("role_id", "unclassified");
    if (roleError) return json(500, { error: "Không thể cập nhật thẻ phân loại của tài khoản." }, origin);

    const { error: approveError } = await admin
      .from("profiles")
      .update({ status: "approved", updated_at: new Date().toISOString() })
      .eq("id", body.userId);
    if (approveError) return json(500, { error: "Không thể cập nhật trạng thái phê duyệt." }, origin);

    return json(200, { success: true }, origin);
  }

  if (body.userId === authResult.user.id) return json(400, { error: "Không thể tự xóa tài khoản Leader đang đăng nhập." }, origin);

  const { data: targetRole } = await admin
    .from("profile_roles")
    .select("role_id")
    .eq("profile_id", body.userId)
    .eq("role_id", "leader")
    .maybeSingle();

  if (targetRole) return json(403, { error: "Không thể xóa tài khoản Leader. Hãy sử dụng quy trình nhượng quyền." }, origin);

  const { data: prepared, error: prepareError } = await admin.rpc("prepare_member_account_deletion", {
    p_user_id: body.userId,
    p_actor_id: authResult.user.id,
  });
  if (prepareError || prepared !== true) {
    console.error("Leader account deletion preparation failed:", prepareError?.message ?? "Target profile not found");
    return json(500, { error: "Không thể chuẩn bị xóa tài khoản. Tài khoản và các tệp liên quan vẫn được giữ nguyên." }, origin);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(body.userId);
  if (deleteError) {
    console.error("Leader account deletion failed:", deleteError.message);
    return json(500, { error: "Không thể xóa tài khoản này. File đính kèm vẫn được giữ, hãy kiểm tra lại và thử lại." }, origin);
  }

  await admin.from("activity_logs").insert({
    actor_id: authResult.user.id,
    action: "member_account_deleted",
    target_type: "profile",
    target_id: body.userId,
    details: {},
  });

  return json(200, { success: true });
});
