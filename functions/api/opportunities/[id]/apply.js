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

    let opp = null;
    try {
      const dataUrl = new URL('/data/opportunities.json', context.request.url);
      const res = await fetch(dataUrl);
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          opp = list.find(o => o && o.id === id) || null;
        }
      }
    } catch (_) {}

    const body = await context.request.json().catch(() => ({}));
    const newApp = {
      opportunityId: id,
      opportunityTitle: opp ? opp.title : id,
      externalApplyUrl: opp && opp.externalApplyUrl ? opp.externalApplyUrl : null,
      applicantName: typeof body.applicantName === 'string' && body.applicantName.trim() ? body.applicantName.trim() : 'Portal Visitor',
      email: typeof body.email === 'string' ? body.email.trim() : '',
      phone: typeof body.phone === 'string' ? body.phone.trim() : '',
      notes: typeof body.notes === 'string' ? body.notes.trim() : '',
      appliedAt: new Date().toISOString(),
      status: opp && opp.externalApplyUrl
        ? 'Redirected to External Application Portal'
        : 'Submitted & Under Review'
    };

    if (context.env && context.env.USER_KV) {
      const user = (await context.env.USER_KV.get('default_user', { type: 'json' })) || {
        id: 'usr-001',
        name: 'Sipho Dlamini',
        email: 'sipho@spane.co.za',
        phone: '0712345678',
        savedOpportunities: [],
        applications: []
      };
      if (!Array.isArray(user.applications)) user.applications = [];
      user.applications.push(newApp);
      await context.env.USER_KV.put('default_user', JSON.stringify(user));
    }

    return new Response(JSON.stringify({
      message: `Application recorded for ${newApp.opportunityTitle}`,
      application: newApp
    }), { headers: BASE_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to submit application.' }), {
      status: 500,
      headers: BASE_HEADERS
    });
  }
}
