export async function onRequest(context) {
  const url = new URL(context.request.url);
  const category = url.searchParams.get('category');
  const search = url.searchParams.get('search')?.toLowerCase();

  try {
    let opportunities = [];

    // 1. Try querying Cloudflare D1 Serverless SQL Database if bound
    if (context.env && context.env.DB) {
      let query = "SELECT * FROM opportunities WHERE 1=1";
      const params = [];

      if (category && category !== 'all') {
        query += " AND category = ?";
        params.push(category);
      }

      if (search) {
        query += " AND (LOWER(title) LIKE ? OR LOWER(organization) LIKE ? OR LOWER(description) LIKE ?)";
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }

      query += " ORDER BY isFeatured DESC, createdAt DESC";

      const stmt = context.env.DB.prepare(query);
      const { results } = await stmt.bind(...params).all();
      
      opportunities = results.map(row => ({
        ...row,
        requirements: row.requirements ? JSON.parse(row.requirements) : [],
        tags: row.tags ? JSON.parse(row.tags) : [],
        isFeatured: Boolean(row.isFeatured)
      }));
    } else {
      // 2. Fallback to Cloudflare Pages static JSON endpoint
      const dataUrl = new URL('/data/opportunities.json', context.request.url);
      const res = await fetch(dataUrl);
      opportunities = await res.json();

      if (category && category !== 'all') {
        opportunities = opportunities.filter(item => item.category === category);
      }

      if (search) {
        opportunities = opportunities.filter(item => 
          (item.title && item.title.toLowerCase().includes(search)) ||
          (item.organization && item.organization.toLowerCase().includes(search)) ||
          (item.description && item.description.toLowerCase().includes(search)) ||
          (item.tags && item.tags.some(t => t.toLowerCase().includes(search)))
        );
      }
    }

    return new Response(JSON.stringify({ success: true, count: opportunities.length, opportunities }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message, opportunities: [] }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
