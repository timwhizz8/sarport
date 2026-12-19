export async function onRequestPost(context) {
  try {
    const clientIp = context.request.headers.get('cf-connecting-ip') || 
                     context.request.headers.get('x-forwarded-for') || 
                     '127.0.0.1';
    
    // Cloudflare Edge provides geolocation headers natively!
    const country = context.request.cf?.country || 'South Africa';
    const city = context.request.cf?.city || 'Johannesburg';
    const region = context.request.cf?.region || 'Gauteng';
    const isp = context.request.cf?.asOrganization || 'Internet Service Provider';

    const body = await context.request.json().catch(() => ({}));
    const page = body.page || 'home';
    const userAgent = body.userAgent || context.request.headers.get('user-agent') || '';

    let device = 'Desktop';
    const ua = userAgent.toLowerCase();
    if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
      device = 'Mobile';
    } else if (ua.includes('ipad') || ua.includes('tablet')) {
      device = 'Tablet';
    }

    const logEntry = {
      id: "vis-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
      ip: clientIp,
      city: city || 'Johannesburg',
      region: region || 'Gauteng',
      country: country || 'South Africa',
      countryCode: context.request.cf?.country || 'ZA',
      isp: isp || 'Cloudflare Network',
      page: page,
      device: device,
      timestamp: new Date().toISOString()
    };

    if (context.env && context.env.ANALYTICS_KV) {
      const existing = await context.env.ANALYTICS_KV.get('visitor_logs', { type: 'json' }) || [];
      existing.unshift(logEntry);
      await context.env.ANALYTICS_KV.put('visitor_logs', JSON.stringify(existing.slice(0, 500)));
    }

    return new Response(JSON.stringify({ success: true, log: logEntry }), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
