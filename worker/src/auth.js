// Verifies a Firebase Auth ID token (RS256) inside a Cloudflare Worker.
// Spec: https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library

const JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let jwksCache = { keys: null, expires: 0 };

async function getKeys() {
  const now = Date.now();
  if (jwksCache.keys && now < jwksCache.expires) return jwksCache.keys;
  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new Error("jwks_fetch_failed");
  const body = await res.json();
  const maxAge = /max-age=(\d+)/.exec(res.headers.get("cache-control") || "");
  jwksCache = {
    keys: body.keys,
    expires: now + (maxAge ? Number(maxAge[1]) * 1000 : 3600 * 1000),
  };
  return jwksCache.keys;
}

function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlToJson(s) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));
}

/** Returns { uid, email, emailVerified } or throws Error("unauthorized"). */
export async function verifyIdToken(token, projectId) {
  const fail = () => { throw new Error("unauthorized"); };
  if (!token || typeof token !== "string") fail();
  const parts = token.split(".");
  if (parts.length !== 3) fail();

  let header, payload;
  try {
    header = b64urlToJson(parts[0]);
    payload = b64urlToJson(parts[1]);
  } catch {
    fail();
  }
  if (header.alg !== "RS256" || !header.kid) fail();

  const nowSec = Math.floor(Date.now() / 1000);
  const skew = 60;
  if (payload.aud !== projectId) fail();
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) fail();
  if (!payload.sub || typeof payload.sub !== "string") fail();
  if (!(payload.exp > nowSec - skew)) fail();
  if (!(payload.iat <= nowSec + skew)) fail();
  if (!(payload.auth_time <= nowSec + skew)) fail();

  const jwk = (await getKeys()).find((k) => k.kid === header.kid);
  if (!jwk) fail();
  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    b64urlToBytes(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!ok) fail();

  return {
    uid: payload.sub,
    email: (payload.email || "").toLowerCase(),
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === "string" ? payload.name : "",
  };
}
