/**
 * ATS Curriculum Vitae Evaluation Engine
 * Evaluates curriculum vitae content against target keywords, formatting structure, and key section rules.
 */

function calculateAtsScore(cvData, targetKeywords = []) {
  let score = 0;
  const breakdown = [];
  const suggestions = [];

  // Section 1: Contact Information (Max 20 Points)
  let contactPoints = 0;
  if (cvData.fullName && cvData.fullName.trim().length > 2) contactPoints += 5;
  if (cvData.email && cvData.email.includes("@")) contactPoints += 5;
  if (cvData.phone && cvData.phone.length >= 10) contactPoints += 5;
  if (cvData.location && cvData.location.trim().length > 2) contactPoints += 5;
  
  score += contactPoints;
  breakdown.push({ section: "Contact Details", score: contactPoints, max: 20 });
  if (contactPoints < 20) {
    suggestions.push("Ensure full name, valid email, phone number, and location are provided.");
  }

  // Section 2: Professional Summary (Max 20 Points)
  let summaryPoints = 0;
  if (cvData.summary) {
    const wordCount = cvData.summary.trim().split(/\s+/).length;
    if (wordCount >= 20 && wordCount <= 120) {
      summaryPoints = 20;
    } else if (wordCount > 5) {
      summaryPoints = 10;
      suggestions.push("Professional summary should be concise (between 20 and 120 words).");
    }
  } else {
    suggestions.push("Add a compelling 2-4 sentence Professional Summary.");
  }
  score += summaryPoints;
  breakdown.push({ section: "Professional Summary", score: summaryPoints, max: 20 });

  // Section 3: Work & Practical Experience (Max 25 Points)
  let expPoints = 0;
  if (Array.isArray(cvData.experience) && cvData.experience.length > 0) {
    expPoints += 15;
    const hasDetailedRoles = cvData.experience.some(e => e.description && e.description.length > 15);
    if (hasDetailedRoles) expPoints += 10;
  } else {
    suggestions.push("Include work history, internships, or volunteer project roles.");
  }
  score += expPoints;
  breakdown.push({ section: "Work Experience", score: expPoints, max: 25 });

  // Section 4: Education & Qualifications (Max 15 Points)
  let eduPoints = 0;
  if (Array.isArray(cvData.education) && cvData.education.length > 0) {
    eduPoints = 15;
  } else {
    suggestions.push("Add matric qualification, diploma, degree, or accredited certificates.");
  }
  score += eduPoints;
  breakdown.push({ section: "Education & Qualifications", score: eduPoints, max: 15 });

  // Section 5: Skills & Keyword Optimization (Max 20 Points)
  let skillPoints = 0;
  const userSkills = Array.isArray(cvData.skills) ? cvData.skills.map(s => s.toLowerCase()) : [];
  
  if (userSkills.length >= 3) skillPoints += 10;
  if (userSkills.length >= 6) skillPoints += 5;

  // Keyword match check
  let matchedKeywords = [];
  if (targetKeywords && targetKeywords.length > 0) {
    const cvText = JSON.stringify(cvData).toLowerCase();
    matchedKeywords = targetKeywords.filter(kw => cvText.includes(kw.toLowerCase()));
    const matchRatio = matchedKeywords.length / targetKeywords.length;
    skillPoints += Math.ro
    und(matchRatio * 5);
  } else {
    skillPoints += 5;
  }
  
  score += Math.min(skillPoints, 20);
  breakdown.push({ section: "Skills & Keywords", score: Math.min(skillPoints, 20), max: 20 });

  if (userSkills.length < 5) {
    suggestions.push("Add at least 5 relevant technical or soft skills to improve ATS keyword indexing.");
  }

  // Final Grade
  let grade = "Standard";
  if (score >= 85) grade = "ATS Gold Certified (High Match)";
  else if (score >= 70) grade = "ATS Silver Compatible";
  else if (score >= 50) grade = "Needs Keyword Optimization";
  else grade = "Low ATS Compatibility";

  return {
    totalScore: score,
    maxScore: 100,
    grade,
    breakdown,
    suggestions,
    matchedKeywords
  };
}

module.exports = { calculateAtsScore };
