const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

const DEFAULT_CV = {
  fullName: 'Sipho Dlamini',
  email: 'sipho@spane.co.za',
  phone: '071 234 5678',
  location: 'Johannesburg, Gauteng',
  jobTitle: 'Junior Systems Developer',
  summary: 'Motivated NQF Level 5 software graduate with hands-on knowledge in HTML, CSS, JavaScript, Node.js, and SQL databases. Eager to solve real-world problems in tech.',
  experience: [
    {
      company: 'Tech Start SA',
      role: 'Web Development Intern',
      duration: 'Jan 2025 - Dec 2025',
      description: 'Assisted in building responsive landing pages, updating web content, and writing REST API endpoints using Node.js.'
    }
  ],
  education: [
    {
      institution: 'Tshwane University of Technology',
      degree: 'Diploma in Information Technology',
      year: '2022 - 2024'
    }
  ],
  skills: ['JavaScript', 'HTML5/CSS3', 'Node.js', 'Express', 'Git & GitHub', 'SQL', 'Problem Solving'],
  selectedTemplate: 'ats-modern'
};

export async function onRequestGet(context) {
  try {
    let cv = { ...DEFAULT_CV };
    if (context.env && context.env.USER_KV) {
      const stored = await context.env.USER_KV.get('default_cv', { type: 'json' });
      if (stored && typeof stored === 'object') {
        cv = { ...DEFAULT_CV, ...stored };
      }
    }
    return new Response(JSON.stringify(cv), { headers: BASE_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify(DEFAULT_CV), { headers: BASE_HEADERS });
  }
}

export async function onRequestPost(context) {
  try {
    const incoming = await context.request.json().catch(() => null);
    if (!incoming || typeof incoming !== 'object') {
      return new Response(JSON.stringify({ error: 'Invalid CV payload.' }), {
        status: 400,
        headers: BASE_HEADERS
      });
    }

    let existing = { ...DEFAULT_CV };
    if (context.env && context.env.USER_KV) {
      const stored = await context.env.USER_KV.get('default_cv', { type: 'json' });
      if (stored && typeof stored === 'object') {
        existing = { ...DEFAULT_CV, ...stored };
      }
    }

    const updated = { ...existing, ...incoming };
    if (context.env && context.env.USER_KV) {
      await context.env.USER_KV.put('default_cv', JSON.stringify(updated));
    }

    return new Response(JSON.stringify({
      message: 'CV saved successfully',
      cv: updated
    }), { headers: BASE_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to save CV.' }), {
      status: 500,
      headers: BASE_HEADERS
    });
  }
}
