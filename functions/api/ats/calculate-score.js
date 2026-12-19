const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

function calculateAtsScore(cvData = {}, targetKeywords = []) {
  let score = 0;
  const breakdown = [];
  const suggestions = [];

  // Section 1: Contact Information (Max 20)
  let contactPoints = 0;
  if (cvData.fullName && cvData.fullName.trim().length > 2) contactPoints += 5;
  if (cvData.email && cvData.email.includes('@')) contactPoints += 5;
  if (cvData.phone && cvData.phone.length >= 10) contactPoints += 5;
  if (cvData.location && cvData.location.trim().length > 2) contactPoints += 5;
  score += contactPoints;
  breakdown.push({ section: 'Contact Details', score: contactPoints, max: 20 });
  if (contactPoints < 20) {
    suggestions.push('Ensure full name, valid email, phone number, and location are provided.');
  }

  // Section 2: Professional Summary (Max 20)
  let summaryPoints = 0;
  if (cvData.summary) {
    const wordCount = cvData.summary.trim().split(/\s+/).length;
    if (wordCount >= 20 && wordCount <= 120) {
      summaryPoints = 20;
    } else if (wordCount > 5) {
      summaryPoints = 10;
      suggestions.push('Professional summary should be concise (between 20 and 120 words).');
    }
  } else {
    suggestions.push('Add a compelling 2-4 sentence Professional Summary.');
  }
  score += summaryPoints;
  breakdown.push({ section: 'Professional Summary', score: summaryPoints, max: 20 });

  // Section 3: Work Experience (Max 25)
  let expPoints = 0;
  if (Array.isArray(cvData.experience) && cvData.experience.length > 0) {
    expPoints += 15;
    if (cvData.experience.some(e => e && e.description && e.description.length > 15)) {
      expPoints += 10;
    }
  } else {
    suggestions.push('Include work history, internships, or volunteer project roles.');
  }
  score += expPoints;
  breakdown.push({ section: 'Work Experience', score: expPoints, max: 25 });

  // Section 4: Education (Max 15)
  let eduPoints = 0;
  if (Array.isArray(cvData.education) && cvData.education.length > 0) {
    eduPoints = 15;
  } else {
    suggestions.push('Add matric qualification, diploma, degree, or accredited certificates.');
  }
  score += eduPoints;
  breakdown.push({ section: 'Education & Qualifications', score: eduPoints, max: 15 });

  // Section 5: Skills & Keywords (Max 20)
  let skillPoints = 0;
  const userSkills = Array.isArray(cvData.skills) ? cvData.skills : [];
  if (userSkills.length >= 3) skillPoints += 10;
  if (userSkills.length >= 6) skillPoints += 5;

  let matchedKeywords = [];
  if (Array.isArray(targetKeywords) && targetKeywords.length > 0) {
    const cvText = JSON.stringify(cvData).toLowerCase();
    matchedKeywords = targetKeywords.filter(kw => cvText.includes(String(kw).toLowerCase()));
    const matchRatio = matchedKeywords.length / targetKeywords.length;
    skillPoints += Math.round(matchRatio * 5);
  } else {
    skillPoints += 5;
  }

  const finalSkillPoints = Math.min(skillPoints, 20);
  score += finalSkillPoints;
  breakdown.push({ section: 'Skills & Keywords', score: finalSkillPoints, max: 20 });

  if (userSkills.length < 5) {
    suggestions.push('Add at least 5 relevant technical or soft skills to improve ATS keyword indexing.');
  }

  let grade = 'Low ATS Compatibility';
  if (score >= 85) grade = 'ATS Gold Certified (High Match)';
  else if (score >= 70) grade = 'ATS Silver Compatible';
  else if (score >= 50) grade = 'Needs Keyword Optimization';

  return {
    totalScore: score,
    maxScore: 100,
    grade,
    breakdown,
    suggestions,
    matchedKeywords
  };
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => ({}));
    const cvData = body.cvData && typeof body.cvData === 'object' ? body.cvData : {};
    const targetKeywords = Array.isArray(body.targetKeywords)
      ? body.targetKeywords
      : ['javascript', 'developer', 'node.js', 'html', 'css'];

    const evaluation = calculateAtsScore(cvData, targetKeywords);
    return new Response(JSON.stringify(evaluation), { headers: BASE_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Failed to calculate ATS score.' }), {
      status: 500,
      headers: BASE_HEADERS
    });
  }
}
