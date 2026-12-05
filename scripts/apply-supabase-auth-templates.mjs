import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_REF = process.env.SUPABASE_PROJECT_REF || "wcpkzfiyobpbgabmjuvb";
const EXPECTED_SITE_URL = "https://the-new-brown.vercel.app";
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const API_URL = `https://api.supabase.com/v1/projects/${encodeURIComponent(PROJECT_REF)}/config/auth`;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function normalizeUrl(value) {
  return String(value || "").trim().replace(/\/$/, "");
}

async function readTemplate(relativePath) {
  return readFile(resolve(ROOT, relativePath), "utf8");
}

async function requestAuthConfig(method, body) {
  const response = await fetch(API_URL, {
    method,
    headers: {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
      Accept: "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase Management API ${method} failed (${response.status}): ${raw.slice(0, 1200)}`);
  }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`Supabase returned a non-JSON response for ${method}.`);
  }
}

async function main() {
  if (!ACCESS_TOKEN) {
    throw new Error("Missing SUPABASE_ACCESS_TOKEN. Use a scoped Supabase PAT with Project Settings → Read-write access for this project.");
  }

  console.log(`Checking Supabase Auth configuration for project ${PROJECT_REF}...`);
  const current = await requestAuthConfig("GET");
  const siteUrl = normalizeUrl(current.site_url);
  if (siteUrl !== EXPECTED_SITE_URL) {
    throw new Error(`Supabase Site URL is currently "${siteUrl || "(empty)"}". Expected "${EXPECTED_SITE_URL}". Nothing was changed; fix Site URL and rerun.`);
  }

  const inviteContent = await readTemplate("supabase/templates/invite.html");
  const confirmationContent = await readTemplate("supabase/templates/confirmation.html");
  const patch = {
    mailer_subjects_invite: "Lời mời tham gia THE SCRAMBLE",
    mailer_templates_invite_content: inviteContent,
    mailer_subjects_confirmation: "Xác nhận email THE SCRAMBLE",
    mailer_templates_confirmation_content: confirmationContent,
  };

  console.log("Updating only Invite user and Confirm signup email templates...");
  await requestAuthConfig("PATCH", patch);

  console.log("Verifying the saved templates...");
  const saved = await requestAuthConfig("GET");
  const checks = [
    ["Invite user subject", saved.mailer_subjects_invite, patch.mailer_subjects_invite],
    ["Invite user content", saved.mailer_templates_invite_content, patch.mailer_templates_invite_content],
    ["Confirm signup subject", saved.mailer_subjects_confirmation, patch.mailer_subjects_confirmation],
    ["Confirm signup content", saved.mailer_templates_confirmation_content, patch.mailer_templates_confirmation_content],
  ];

  const failed = checks.filter(([, actual, expected]) => actual !== expected).map(([label]) => label);
  if (failed.length) {
    throw new Error(`Supabase accepted the update but verification did not match: ${failed.join(", ")}.`);
  }

  console.log("SUCCESS: both Supabase email templates were updated and verified.");
  console.log("No other Supabase Auth configuration fields were changed.");
}

main().catch((error) => {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
});
