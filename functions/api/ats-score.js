export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const { cvText, jobDescription } = body;

    if (!cvText || !jobDescription) {
      return new Response(JSON.stringify({ error: "cvText and jobDescription are required" }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const cvLower = cvText.toLowerCase();
    const jobLower = jobDescription.toLowerCase();

    // Extract keywords
    const keywords = Array.from(new Set(
      jobLower
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(word => word.length > 3 && !['with', 'from', 'that', 'this', 'have', 'your', 'will', 'about', 'team', 'work', 'role', 'requirements'].includes(word))
    ));

    const matchedKeywords = [];
    const missingKeywords = [];

    keywords.forEach(kw => {
      if (cvLower.includes(kw)) {
        matchedKeywords.push(kw);
      } else {
        missingKeywords.push(kw);
      }
    });

    const matchPercentage = keywords.length > 0
      ? Math.round((matchedKeywords.length / keywords.length) * 100)
      : 70;

    let rating = 'Poor';
    if (matchPercentage >= 80) rating = 'Excellent';
    else if (matchPercentage >= 60) rating = 'Good';
    else if (matchPercentage >= 40) rating = 'Fair';

    const suggestions = [];
    if (missingKeywords.length > 0) {
      suggestions.push(`Consider adding relevant keywords: ${missingKeywords.slice(0, 6).join(', ')}.`);
    }
    if (!cvLower.includes('experience') && !cvLower.includes('work')) {
      suggestions.push("Ensure your Work Experience section clearly lists job responsibilities.");
    }
    if (!cvLower.includes('education') && !cvLower.includes('matric') && !cvLower.includes('degree')) {
      suggestions.push("Include an explicit Education or Qualification section.");
    }

    return new Response(JSON.stringify({
      score: matchPercentage,
      rating,
      matchedKeywords,
      missingKeywords,
      suggestions
    }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
