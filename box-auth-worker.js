/**
 * AGWASH Reconciliation Console — Box authentication and proxy.
 *
 * Deploy to Cloudflare Workers. The console is a static page and cannot hold a client secret;
 * this holds it instead, signs people in with their own Box account, and passes their calls
 * through. Three problems go away at once:
 *
 *   1. The console has no login at all today. It is a public URL serving UDLs with UICs and
 *      serial numbers to anyone who finds it. After this, no Box session means no data.
 *   2. Access tokens expire after an hour. A refresh token lasts sixty days and is used here,
 *      server side, so nobody pastes anything.
 *   3. A Box app's own service account cannot see your folders until it is invited to each
 *      one. Signing in as yourself means the app sees exactly what you see — the 403 on
 *      folder 401866407936 disappears without anybody collaborating anything.
 *
 * SETUP
 *   wrangler secret put BOX_CLIENT_ID
 *   wrangler secret put BOX_CLIENT_SECRET
 *   wrangler secret put SESSION_SECRET        # any long random string
 *   wrangler deploy
 *
 *   In the Box developer console, for this app:
 *     · OAuth 2.0 (User Authentication)
 *     · Redirect URI:  https://<worker>.workers.dev/auth/callback
 *     · Scopes: read and write all files and folders
 *     · CORS allowed origins: the console's address (needed for the browser's own calls)
 *
 *   In the console's app.js, set BOX_API_BASE to the worker's address.
 *
 * The client secret lives in Cloudflare's secret store. It is never sent to the browser, and
 * it is not in this file.
 */

const SESSION_COOKIE = "agwash_box_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

/* ---------- tiny signed-cookie session ----------
   A cookie the browser cannot read (httpOnly) and cannot forge (HMAC). It holds the Box
   tokens and their expiry; nothing else is stored, and there is no database to keep. */
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (text) => {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
};

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function sealSession(payload, secret) {
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = b64url(await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(body)));
  return `${body}.${signature}`;
}
async function openSession(cookie, secret) {
  if (!cookie || !cookie.includes(".")) return null;
  const [body, signature] = cookie.split(".");
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret),
    unb64url(signature), new TextEncoder().encode(body));
  if (!valid) return null;
  try { return JSON.parse(new TextDecoder().decode(unb64url(body))); } catch { return null; }
}
const readCookie = (request, name) => {
  const header = request.headers.get("Cookie") || "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? match[1] : "";
};

/* ---------- CORS ----------
   The console is on a different origin from the worker, and the session cookie has to ride
   along, so the origin is echoed exactly rather than answered with a wildcard: credentialed
   requests and "*" are not allowed together. */
const corsHeaders = (request, env) => {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((entry) => entry.trim()).filter(Boolean);
  const permit = allowed.length === 0 || allowed.includes(origin);
  return {
    "Access-Control-Allow-Origin": permit ? origin || "*" : "null",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    Vary: "Origin",
  };
};
const json = (request, env, body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", ...corsHeaders(request, env), ...extra },
});

/* ---------- Box tokens ---------- */
async function exchangeCode(code, env, redirectUri) {
  const response = await fetch("https://api.box.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: env.BOX_CLIENT_ID,
      client_secret: env.BOX_CLIENT_SECRET,
      redirect_uri: redirectUri,
    }),
  });
  if (!response.ok) throw new Error(`Box token exchange failed (${response.status}): ${await response.text()}`);
  return response.json();
}
async function refresh(session, env) {
  const response = await fetch("https://api.box.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: session.refresh_token,
      client_id: env.BOX_CLIENT_ID,
      client_secret: env.BOX_CLIENT_SECRET,
    }),
  });
  if (!response.ok) throw new Error(`Box refresh failed (${response.status})`);
  return response.json();
}
/* Refreshed a minute early rather than on failure: a token that dies mid-upload costs the
   whole workbook, and a minute of margin costs nothing. */
async function currentToken(session, env) {
  if (session.expires_at - 60000 > Date.now()) return { token: session.access_token, session };
  const fresh = await refresh(session, env);
  const updated = {
    access_token: fresh.access_token,
    refresh_token: fresh.refresh_token || session.refresh_token,
    expires_at: Date.now() + (fresh.expires_in || 3600) * 1000,
    user: session.user,
  };
  return { token: updated.access_token, session: updated, rotated: true };
}
const setCookie = async (session, env) =>
  `${SESSION_COOKIE}=${await sealSession(session, env.SESSION_SECRET)}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${SESSION_TTL_SECONDS}`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });

    const redirectUri = `${url.origin}/auth/callback`;

    // ---- start a sign-in ----
    if (path === "/auth/login") {
      const back = url.searchParams.get("return") || env.CONSOLE_URL || "/";
      const state = b64url(new TextEncoder().encode(JSON.stringify({ back, nonce: crypto.randomUUID() })));
      const authorise = new URL("https://account.box.com/api/oauth2/authorize");
      authorise.searchParams.set("response_type", "code");
      authorise.searchParams.set("client_id", env.BOX_CLIENT_ID);
      authorise.searchParams.set("redirect_uri", redirectUri);
      authorise.searchParams.set("state", state);
      return Response.redirect(authorise.toString(), 302);
    }

    // ---- Box sends the person back here ----
    if (path === "/auth/callback") {
      const code = url.searchParams.get("code");
      if (!code) return new Response("No code returned by Box.", { status: 400 });
      let back = env.CONSOLE_URL || "/";
      try { back = JSON.parse(new TextDecoder().decode(unb64url(url.searchParams.get("state") || ""))).back || back; } catch {}
      try {
        const tokens = await exchangeCode(code, env, redirectUri);
        const who = await fetch("https://api.box.com/2.0/users/me", {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        }).then((response) => (response.ok ? response.json() : {}));
        const session = {
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          expires_at: Date.now() + (tokens.expires_in || 3600) * 1000,
          user: { id: who.id, name: who.name, login: who.login },
        };
        return new Response(null, {
          status: 302,
          headers: { Location: back, "Set-Cookie": await setCookie(session, env) },
        });
      } catch (error) {
        return new Response(`Sign-in failed: ${error.message}`, { status: 502 });
      }
    }

    if (path === "/auth/logout") {
      return json(request, env, { ok: true }, 200,
        { "Set-Cookie": `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0` });
    }

    // ---- everything below needs a session ----
    const session = await openSession(readCookie(request, SESSION_COOKIE), env.SESSION_SECRET);
    if (!session) {
      return json(request, env, { error: "not_signed_in", loginUrl: `${url.origin}/auth/login` }, 401);
    }

    let token; let rotated = null;
    try {
      const current = await currentToken(session, env);
      token = current.token;
      if (current.rotated) rotated = current.session;
    } catch (error) {
      return json(request, env, { error: "session_expired", loginUrl: `${url.origin}/auth/login` }, 401);
    }
    const withCookie = async (response) => {
      if (!rotated) return response;
      const headers = new Headers(response.headers);
      headers.append("Set-Cookie", await setCookie(rotated, env));
      return new Response(response.body, { status: response.status, headers });
    };

    if (path === "/auth/me") {
      return withCookie(json(request, env, { user: session.user }));
    }

    // ---- Box, proxied ----
    if (path === "/box/list") {
      const folderId = url.searchParams.get("folderId") || "0";
      const response = await fetch(
        `https://api.box.com/2.0/folders/${folderId}/items?limit=1000&fields=id,name,size,modified_at,type`,
        { headers: { Authorization: `Bearer ${token}` } });
      const body = await response.text();
      return withCookie(new Response(body, { status: response.status, headers: { "Content-Type": "application/json", ...corsHeaders(request, env) } }));
    }

    if (path === "/box/download") {
      const fileId = url.searchParams.get("fileId");
      const response = await fetch(`https://api.box.com/2.0/files/${fileId}/content`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return withCookie(json(request, env, { error: await response.text() }, response.status));
      return withCookie(new Response(response.body, {
        status: 200,
        headers: {
          "Content-Type": response.headers.get("Content-Type") || "application/octet-stream",
          ...corsHeaders(request, env),
        },
      }));
    }

    if (path === "/box/upload" && request.method === "POST") {
      /* Straight through, including the name clash: Box answers 409 with the id of the file
         already there, and that becomes a new version rather than a second copy. */
      const incoming = await request.formData();
      const file = incoming.get("file");
      const attributes = incoming.get("attributes");
      const send = async (endpoint, attrs) => {
        const form = new FormData();
        form.append("attributes", attrs);
        form.append("file", file, JSON.parse(attrs).name || "upload.bin");
        return fetch(endpoint, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      };
      let response = await send("https://upload.box.com/api/2.0/files/content", attributes);
      if (response.status === 409) {
        const conflict = await response.json();
        const existing = conflict?.context_info?.conflicts?.id;
        if (existing) {
          response = await send(`https://upload.box.com/api/2.0/files/${existing}/content`,
            JSON.stringify({ name: JSON.parse(attributes).name }));
        }
      }
      const body = await response.text();
      return withCookie(new Response(body, { status: response.status, headers: { "Content-Type": "application/json", ...corsHeaders(request, env) } }));
    }

    return json(request, env, { error: "unknown_route", path }, 404);
  },
};
