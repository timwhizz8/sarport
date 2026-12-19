export async function onRequestPost(context) {
  try {
    let total = 0;
    try {
      const dataUrl = new URL('/data/opportunities.json', context.request.url);
      const res = await fetch(dataUrl);
      if (res.ok) {
        const list = await res.json();
        total = Array.isArray(list) ? list.length : 0;
      }
    } catch (_) {}

    const added = 0;
    return new Response(JSON.stringify({
      added,
      message: `${added} new opportunities added`,
      total
    }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({
      added: 0,
      message: '0 new opportunities added',
      error: err.message
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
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
