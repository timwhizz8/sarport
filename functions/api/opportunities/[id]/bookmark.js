const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

export async function onRequestPost(context) {
  try {
    const id = context.params && context.params.id ? String(context.params.id) : '';
    if (!id) {
      return new Response(JSON.stringify({ error: 'Opportunity ID is required.' }), {
        status: 400,
        headers: BASE_HEADERS
      });
    }

    let user = {
      id: 'usr-001',
      name: 'Sipho Dlamini',
      email: 'sipho@spane.co.za',
      phone: '0712345678',
      savedOpportunities: [],
      applications: []
    };

    if (context.env && context.env.USER_KV) {
      const stored = await context.env.USER_KV.get('default_user', { type: 'json' });
      if (stored && typeof stored === 'object') {
        user = { ...user, ...stored };
      }
    }

    if (!Array.isArray(user.savedOpportunities)) user.savedOpportunities = [];
    const idx = user.savedOpportunities.indexOf(id);
    let bookmarked = false;
    if (idx >= 0) {
      user.savedOpportunities.splice(idx, 1);
    } else {
      user.savedOpportunities.push(id);
      bookmarked = true;
    }

    if (context.env && context.env.USER_KV) {
      await context.env.USER_KV.put('default_user', JSON.stringify(user));
    }

    return new Response(JSON.stringify({
      opportunityId: id,
      isBookmarked: bookmarked,
      savedOpportunities: user.savedOpportunities
    }), { headers: BASE_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to update bookmark.' }), {
      status: 500,
      headers: BASE_HEADERS
    });
  }
}
