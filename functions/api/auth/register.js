const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => ({}));
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'New Member';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

    if (!email) {
      return new Response(JSON.stringify({ error: 'Email address is required.' }), {
        status: 400,
        headers: BASE_HEADERS
      });
    }

    const newUser = {
      id: `usr-${Date.now()}`,
      name,
      email,
      phone,
      savedOpportunities: [],
      applications: []
    };

    if (context.env && context.env.USER_KV) {
      await context.env.USER_KV.put('default_user', JSON.stringify(newUser));
    }

    return new Response(JSON.stringify({
      user: newUser
    }), { headers: BASE_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to register account.' }), {
      status: 500,
      headers: BASE_HEADERS
    });
  }
}
