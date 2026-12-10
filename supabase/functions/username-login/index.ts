import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://the-new-brown.vercel.app",
  "https://the-new-nhatquangdinh24-7109.vercel.app",
  "https://the-new-git-main-nhatquangdinh24-7109.vercel.app",
  "https://the-edyklck0r-nhatquangdinh24-7109.vercel.app",
]);

function isAllowedOrigin(origin: string | null) {
  if (!origin || allowedOrigins.has(origin)) return true;
  try {
    const url = new URL(origin);
    return url.protocol === "https:"
      && url.hostname.startsWith("the-")
      && url.hostname.endsWith("-nhatquangdinh24-7109.vercel.app");
  } catch {
    return false;
  }
}

function corsHeaders(origin: string | null) {
  const allowed = origin && isAllowedOrigin(origin) ? origin : "https://the-new-brown.vercel.app";
  return {
    "Access-Control-Allow-Origin": allowed,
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
  if (request.method === "OPTIONS") {
    if (!isAllowedOrigin(origin)) {
      return new Response("Origin not allowed", { status: 403 });
    }
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") return json(405, { error: "Phương thức không được hỗ trợ." }, origin);
  if (!isAllowedOrigin(origin)) return json(403, { error: "Nguồn truy cập không hợp lệ." }, origin);

  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "Dữ liệu đăng nhập không hợp lệ." }, origin);
  }

  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!/^[a-z0-9_]{3,24}$/.test(username) || password.length < 8 || password.length > 256) {
    return json(400, { error: "Tên tài khoản hoặc mật khẩu không chính xác." }, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Username login function is missing Supabase environment variables.");
    return json(500, { error: "Máy chủ đăng nhập chưa được cấu hình đầy đủ." }, origin);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Resolve the public username only on the server. Never return the email address.
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();

  if (profileError || !profile) {
    return json(400, { error: "Tên tài khoản hoặc mật khẩu không chính xác." }, origin);
  }

  const { data: authUser, error: authUserError } = await admin.auth.admin.getUserById(profile.id);
  const email = authUser.user?.email;
  if (authUserError || !email || !authUser.user?.email_confirmed_at) {
    return json(400, { error: "Tài khoản chưa thể đăng nhập. Hãy kiểm tra email xác minh hoặc liên hệ Leader." }, origin);
  }

  // Preserve the real browser/device metadata when the Auth session is created
  // through this Edge Function, instead of recording only the Deno runtime.
  const sessionHeaders: Record<string, string> = {};
  const browserUserAgent = request.headers.get("user-agent");
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (browserUserAgent) sessionHeaders["User-Agent"] = browserUserAgent;
  if (forwardedFor) sessionHeaders["X-Forwarded-For"] = forwardedFor;

  const publicClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: sessionHeaders },
  });
  const { data, error } = await publicClient.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return json(400, { error: "Tên tài khoản hoặc mật khẩu không chính xác." }, origin);
  }

  return json(200, {
    success: true,
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    },
    username,
  }, origin);
});
