const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

function sanitizeInput(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
}

function getFileExtension(fileName) {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function decodeBase64ToBytes(dataUrlOrBase64) {
  const base64 = dataUrlOrBase64.includes(',')
    ? dataUrlOrBase64.split(',')[1]
    : dataUrlOrBase64;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return new Response(JSON.stringify({
        error: 'Invalid request payload.'
      }), { status: 400, headers: BASE_HEADERS });
    }

    const fullName = sanitizeInput(body.fullName);
    const email = sanitizeInput(body.email);
    const phone = sanitizeInput(body.phone);
    const location = sanitizeInput(body.location);
    const industry = sanitizeInput(body.industry);
    const qualification = sanitizeInput(body.qualification);
    const experience = sanitizeInput(body.experience);
    const availability = sanitizeInput(body.availability);
    const notes = sanitizeInput(body.notes);
    const fileName = sanitizeInput(body.fileName);
    const fileType = sanitizeInput(body.fileType);
    const popiaConsent = Boolean(body.popiaConsent);
    const fileData = typeof body.fileData === 'string' ? body.fileData : '';

    if (!fullName || !email || !phone) {
      return new Response(JSON.stringify({
        error: 'Full Name, Email, and Phone number are required.'
      }), { status: 400, headers: BASE_HEADERS });
    }

    if (!popiaConsent) {
      return new Response(JSON.stringify({
        error: 'POPIA consent is required to store your CV in the talent pool.'
      }), { status: 400, headers: BASE_HEADERS });
    }

    let fileBytes = null;
    let storedFileKey = null;

    if (fileName && fileData) {
      const allowedExtensions = ['.pdf', '.doc', '.docx'];
      const ext = getFileExtension(fileName);
      if (!allowedExtensions.includes(ext)) {
        return new Response(JSON.stringify({
          error: `Security Violation: File extension '${ext || 'unknown'}' is not allowed. Only .pdf, .doc, and .docx files are accepted.`
        }), { status: 400, headers: BASE_HEADERS });
      }

      try {
        fileBytes = decodeBase64ToBytes(fileData);
      } catch {
        return new Response(JSON.stringify({
          error: 'Invalid file encoding. Please re-select your CV and try again.'
        }), { status: 400, headers: BASE_HEADERS });
      }

      const MAX_SIZE_BYTES = 4 * 1024 * 1024;
      if (fileBytes.byteLength > MAX_SIZE_BYTES) {
        const sizeMb = (fileBytes.byteLength / (1024 * 1024)).toFixed(2);
        return new Response(JSON.stringify({
          error: `File Size Error: The uploaded document is ${sizeMb}MB. Maximum permitted size is 4MB.`
        }), { status: 400, headers: BASE_HEADERS });
      }

      const safeBase = fileName.slice(0, fileName.length - ext.length).replace(/[^a-zA-Z0-9.\-_]/g, '_');
      storedFileKey = `talent-pool/${Date.now()}_${safeBase}${ext}`;
    }

    const hasKv = Boolean(context.env && context.env.TALENT_POOL_KV);
    const hasR2 = Boolean(context.env && context.env.CV_BUCKET);

    if (!hasKv && !hasR2) {
      return new Response(JSON.stringify({
        error: 'CV storage is not configured on Cloudflare Pages yet. Please bind a KV namespace named TALENT_POOL_KV and/or an R2 bucket named CV_BUCKET in Cloudflare Pages settings.'
      }), { status: 503, headers: BASE_HEADERS });
    }

    if (hasR2 && fileBytes && storedFileKey) {
      await context.env.CV_BUCKET.put(storedFileKey, fileBytes, {
        httpMetadata: {
          contentType: fileType || 'application/octet-stream'
        }
      });
    }

    const candidateRecord = {
      id: `tp-${Date.now()}`,
      fullName,
      email,
      phone,
      location: location || 'Gauteng, South Africa',
      industry: industry || 'General Youth Opportunities',
      qualification: qualification || 'Matric / Grade 12',
      experience: experience || 'Entry-Level / No Experience',
      availability: availability || 'Immediately',
      notes,
      popiaConsent: true,
      fileName: fileName || 'Curriculum_Vitae_Document',
      fileType: fileType || 'application/pdf',
      storedFileKey: hasR2 ? storedFileKey : null,
      submittedAt: new Date().toISOString(),
      status: 'Active Candidate (Sarport Talent Pool)'
    };

    if (hasKv) {
      const existing = await context.env.TALENT_POOL_KV.get('candidates', { type: 'json' }) || [];
      const filtered = Array.isArray(existing)
        ? existing.filter(c => (c.email || '').toLowerCase() !== email.toLowerCase())
        : [];
      filtered.unshift(candidateRecord);
      await context.env.TALENT_POOL_KV.put('candidates', JSON.stringify(filtered.slice(0, 1000)));
    }

    return new Response(JSON.stringify({
      success: true,
      message: 'Your CV and candidate profile have been successfully submitted to the Sarport Talent Pool!',
      candidate: candidateRecord
    }), { status: 200, headers: BASE_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({
      error: 'Failed to process CV upload. Please try again later.'
    }), { status: 500, headers: BASE_HEADERS });
  }
}
