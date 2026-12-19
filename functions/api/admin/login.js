const encoder = new TextEncoder();

async function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b))
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

export async function onRequestPost(context) {
  try {
    const adminEmail = context.env && context.env.ADMIN_EMAIL;
    const adminPassword = context.env && context.env.ADMIN_PASSWORD;
    const adminToken = context.env && context.env.ADMIN_TOKEN;

    if (!adminEmail || !adminPassword || !adminToken) {
      return new Response(JSON.stringify({
        success: false,
        error: "Administrator authentication is not configured on the server."
      }), {
        status: 503,
        headers: BASE_HEADERS
      });
    }

    const body = await context.request.json().catch(() => ({}));
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const [emailMatch, passwordMatch] = await Promise.all([
      timingSafeEqual(email, adminEmail.trim().toLowerCase()),
      timingSafeEqual(password, adminPassword)
    ]);

    if (email && password && emailMatch && passwordMatch) {
      return new Response(JSON.stringify({
        success: true,
        token: adminToken,
        user: {
          name: "System Administrator",
          email: adminEmail,
          role: "System Administrator"
        }
      }), {
        headers: BASE_HEADERS
      });
    }

    return new Response(JSON.stringify({
      success: false,
      error: "Invalid administrator email or password."
    }), {
      status: 401,
      headers: BASE_HEADERS
    });
  } catch (err) {
    return new Response(JSON.stringify({
      success: false,
      error: "Authentication request failed."
    }), {
      status: 500,
      headers: BASE_HEADERS
    });
  }
}
