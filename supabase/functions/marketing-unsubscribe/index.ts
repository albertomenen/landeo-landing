import { createClient } from "npm:@supabase/supabase-js@2";

const encoder = new TextEncoder();
const html = (content: string, status = 200) => new Response(
  `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Landeo · Email preferences</title><main><h1>Landeo</h1>${content}</main></html>`,
  { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } },
);

Deno.serve(async (request) => {
  if (!["GET", "POST"].includes(request.method)) return html("<p>Method not allowed.</p>", 405);
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)) return html("<p>Enlace no válido. Invalid link.</p>", 400);
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const secret = Deno.env.get("MARKETING_UNSUBSCRIBE_SECRET");
  if (!serviceRole || !secret) return html("<p>Inténtalo más tarde. Please try again later.</p>", 503);
  const [hash, signature] = token.split(".");
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["verify"]);
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  if (!await crypto.subtle.verify("HMAC", key, bytes, encoder.encode(hash))) {
    return html("<p>Enlace no válido. Invalid link.</p>", 400);
  }
  if (request.method === "GET") return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  let form: FormData;
  try { form = await request.formData(); } catch { return html("<p>Solicitud no válida. Invalid request.</p>", 400); }
  if (form.get("List-Unsubscribe") !== "One-Click") return html("<p>Solicitud no válida. Invalid request.</p>", 400);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceRole);
  const {error} = await admin.from("marketing_opt_outs").upsert({recipient_hash:hash}, {onConflict:"recipient_hash",ignoreDuplicates:true});
  if (error) return html("<p>Inténtalo más tarde. Please try again later.</p>", 503);
  return html("<p>Ya no recibirás promociones de Landeo. You have unsubscribed from Landeo marketing emails.</p>");
});
