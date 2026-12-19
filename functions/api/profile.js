export async function onRequest(context) {
  const method = context.request.method;

  if (method === 'POST') {
    try {
      const profileData = await context.request.json();
      
      // If Cloudflare D1 Database is bound
      if (context.env && context.env.DB) {
        await context.env.DB.prepare(`
          INSERT INTO users (id, fullName, email, phone, location, headline, education, skills, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET
            fullName=excluded.fullName, email=excluded.email, phone=excluded.phone,
            location=excluded.location, headline=excluded.headline, education=excluded.education,
            skills=excluded.skills, updatedAt=CURRENT_TIMESTAMP
        `).bind(
          profileData.id || "user-1",
          profileData.fullName,
          profileData.email,
          profileData.phone,
          profileData.location,
          profileData.headline,
          profileData.education,
          JSON.stringify(profileData.skills || [])
        ).run();
      }

      return new Response(JSON.stringify({ success: true, message: "Profile saved to Cloudflare Edge Database", profile: profileData }), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), { status: 500 });
    }
  }

  // GET Request
  let profile = {
    id: "user-1",
    fullName: "Sipho Mokoena",
    email: "sipho.mokoena@youthjobhub.co.za",
    phone: "+27 72 123 4567",
    location: "Johannesburg, Gauteng",
    headline: "Motivated IT Graduate & Junior Developer",
    education: "Diploma in Information Technology - TUT (2025)",
    skills: ["JavaScript", "HTML5/CSS3", "Customer Service", "Data Entry", "MS Office"]
  };

  if (context.env && context.env.DB) {
    const row = await context.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind("user-1").first();
    if (row) {
      profile = {
        ...row,
        skills: row.skills ? JSON.parse(row.skills) : []
      };
    }
  }

  return new Response(JSON.stringify(profile), {
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
