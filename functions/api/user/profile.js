const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

const DEFAULT_USER = {
  id: 'usr-001',
  name: 'Sipho Dlamini',
  email: 'sipho@spane.co.za',
  phone: '0712345678',
  savedOpportunities: [],
  applications: []
};

export async function onRequestGet(context) {
  try {
    let user = { ...DEFAULT_USER };

    if (context.env && context.env.USER_KV) {
      const stored = await context.env.USER_KV.get('default_user', { type: 'json' });
      if (stored && typeof stored === 'object') {
        user = { ...DEFAULT_USER, ...stored };
      }
    }

    if (context.env && context.env.TALENT_POOL_KV) {
      const candidates = await context.env.TALENT_POOL_KV.get('candidates', { type: 'json' }) || [];
      if (Array.isArray(candidates)) {
        const mySubmission = candidates.find(
          c => c && c.email && c.email.toLowerCase() === (user.email || '').toLowerCase()
        );
        if (mySubmission) user.talentPoolSubmission = mySubmission;
      }
    }

    let savedDetails = [];
    if (Array.isArray(user.savedOpportunities) && user.savedOpportunities.length > 0) {
      try {
        const dataUrl = new URL('/data/opportunities.json', context.request.url);
        const res = await fetch(dataUrl);
        if (res.ok) {
          const allOpps = await res.json();
          if (Array.isArray(allOpps)) {
            savedDetails = allOpps.filter(o => user.savedOpportunities.includes(o.id));
          }
        }
      } catch (_) {}
    }

    return new Response(JSON.stringify({ user, savedDetails }), {
      headers: BASE_HEADERS
    });
  } catch (err) {
    return new Response(JSON.stringify({
      user: DEFAULT_USER,
      savedDetails: []
    }), {
      status: 200,
      headers: BASE_HEADERS
    });
  }
}
