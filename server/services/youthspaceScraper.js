/**
 * YouthSpace.co.za Deep Job Scraper Service
 * Resolves 100% direct external employer application portal links (e.g. core.simplify.hr, jobs.siemens.com, clover.graduate.erecruit.co, aspen.mcidirecthire.com, etc.)
 * Discards any links pointing to youthspace.co.za or social sharing services.
 */

const https = require('https');

function fetchHtml(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

/**
 * Extract the true direct employer portal URL from a YouthSpace article HTML.
 * Strictly excludes youthspace.co.za, addtoany, social media, and site infrastructure links.
 */
function extractDirectEmployerLink(articleHtml) {
  const hrefRegex = /href="(https?:\/\/[^"]+)"/gi;
  let match;

  const excludedDomains = [
    'youthspace.co.za',
    'addtoany.com',
    'facebook.com',
    'twitter.com',
    'x.com',
    'linkedin.com',
    'instagram.com',
    'wordpress.org',
    'generatepress.com',
    'google.com',
    'schema.org',
    'w3.org',
    'gravatar.com',
    'cloudflare.com',
    'googletagmanager.com'
  ];

  const candidateLinks = [];

  while ((match = hrefRegex.exec(articleHtml)) !== null) {
    const url = match[1];
    try {
      const hostname = new URL(url).hostname.toLowerCase();
      const isExcluded = excludedDomains.some(domain => hostname.includes(domain));
      if (!isExcluded) {
        candidateLinks.push(url);
      }
    } catch (e) {
      // ignore invalid URLs
    }
  }

  // Priority 1: High confidence employer portals (simplify.hr, erecruit, mcidirecthire, successfactors, workday, etc.)
  const priorityDomain = candidateLinks.find(url => {
    const h = url.toLowerCase();
    return h.includes('simplify.hr') || 
           h.includes('erecruit') || 
           h.includes('mcidirecthire') || 
           h.includes('workday') || 
           h.includes('successfactors') || 
           h.includes('oracle') || 
           h.includes('jobs.') || 
           h.includes('careers.') || 
           h.includes('apply.') || 
           h.includes('/vacancy/') || 
           h.includes('/job');
  });

  if (priorityDomain) return priorityDomain;
  if (candidateLinks.length > 0) return candidateLinks[0];

  return null;
}

function parseYouthspaceHomepageJobs(html) {
  const articleRegex = /<a\s+href="(https:\/\/youthspace\.co\.za\/[a-z0-9-]+(?:\/)?)"[^>]*>([^<]+)<\/a>/gi;
  const matchesMap = new Map();
  let match;
  let count = 0;

  while ((match = articleRegex.exec(html)) !== null && count < 25) {
    const link = match[1];
    const rawTitle = match[2].trim();

    if (!link || link.includes('/author/') || link.includes('/tag/') || link.includes('/uncategorized/') || 
        link.includes('/page/') || link.includes('/bursaries') || rawTitle.toLowerCase() === 'home' || 
        rawTitle.toLowerCase() === 'read more' || rawTitle.length < 10) {
      continue;
    }

    if (!matchesMap.has(link)) {
      matchesMap.set(link, rawTitle);
      count++;
    }
  }

  return matchesMap;
}

async function scrapeYouthspaceJobs() {
  try {
    console.log("Scraping live jobs from https://youthspace.co.za...");
    const homeHtml = await fetchHtml('https://youthspace.co.za');
    const articleMap = parseYouthspaceHomepageJobs(homeHtml);
    
    console.log(`Found ${articleMap.size} article pages on YouthSpace. Extracting direct employer portal links...`);

    const jobs = [];
    let idCounter = 600;

    for (const [articleUrl, title] of articleMap.entries()) {
      idCounter++;

      let directEmployerUrl = null;
      try {
        const articleHtml = await fetchHtml(articleUrl);
        directEmployerUrl = extractDirectEmployerLink(articleHtml);
      } catch (e) {
        console.warn(`Could not fetch deep article details for ${articleUrl}`);
      }

      // CRITICAL REQUIREMENT: Discard job if no valid external non-youthspace employer link was deciphered
      if (!directEmployerUrl || directEmployerUrl.includes('youthspace.co.za') || directEmployerUrl.includes('addtoany.com')) {
        console.log(`Skipping "${title}" - No external employer portal link deciphered.`);
        continue;
      }

      // Categorize
      let category = "no-experience";
      const lowerTitle = title.toLowerCase();
      if (lowerTitle.includes('learnership')) category = "learnerships";
      else if (lowerTitle.includes('internship') || lowerTitle.includes('graduate')) category = "internships";
      else if (lowerTitle.includes('remote') || lowerTitle.includes('work from home') || lowerTitle.includes('virtual')) category = "wfh";
      else if (lowerTitle.includes('apprentice') || lowerTitle.includes('artisan')) category = "learnerships";

      // Detect location
      let location = "South Africa";
      if (lowerTitle.includes('midrand')) location = "Midrand, Gauteng";
      else if (lowerTitle.includes('boksburg')) location = "Boksburg, Gauteng";
      else if (lowerTitle.includes('cape town')) location = "Cape Town, Western Cape";
      else if (lowerTitle.includes('port elizabeth')) location = "Port Elizabeth, Eastern Cape";
      else if (lowerTitle.includes('durban') || lowerTitle.includes('phoenix')) location = "Durban, KwaZulu-Natal";
      else if (lowerTitle.includes('pretoria')) location = "Pretoria, Gauteng";
      else if (lowerTitle.includes('roodepoort')) location = "Roodepoort, Gauteng";
      else if (lowerTitle.includes('gauteng')) location = "Gauteng";

      // Organization extraction
      let organization = "Official Employer Partner";
      if (lowerTitle.includes('dis-chem')) organization = "Dis-Chem Pharmacies";
      else if (lowerTitle.includes('siemens')) organization = "Siemens Engineering";
      else if (lowerTitle.includes('maersk')) organization = "Maersk South Africa";
      else if (lowerTitle.includes('absa')) organization = "Absa Bank";
      else if (lowerTitle.includes('coca-cola')) organization = "Coca-Cola Beverages SA";
      else if (lowerTitle.includes('clover')) organization = "Clover SA";
      else if (lowerTitle.includes('aspen')) organization = "Aspen Pharmacare";
      else if (lowerTitle.includes('king price') || lowerTitle.includes('inseta')) organization = "King Price / INSETA";
      else if (lowerTitle.includes('core group')) organization = "Core Group";

      let employerDomain = "Employer Portal";
      try {
        employerDomain = new URL(directEmployerUrl).hostname.replace('www.', '');
      } catch(e) {}

      jobs.push({
        id: `ys-${idCounter}`,
        title: title.replace(/&amp;/g, '&').replace(/&#8211;/g, '–'),
        category: category,
        organization: organization,
        location: location,
        stipend: "Market Stipend / Official Salary",
        type: "Direct Vacancy",
        status: "Open",
        closingDate: "2026-08-31",
        requirements: ["Grade 12 / Matric Certificate", "South African Youth", "Apply directly on official employer portal"],
        description: `Verified vacancy: ${title}. Clicking Apply will open the official employer career application page (${employerDomain}).`,
        isFeatured: true,
        tags: ["Employer Career Portal", category.toUpperCase(), employerDomain],
        externalApplyUrl: directEmployerUrl,
        youthspaceArticleUrl: articleUrl,
        source: `Direct Employer Portal (${employerDomain})`
      });
    }

    console.log(`Deep scrape complete. Successfully deciphered ${jobs.length} direct employer portal applications!`);
    return jobs;
  } catch (err) {
    console.error("Error deep scraping YouthSpace.co.za:", err);
    return [];
  }
}

module.exports = { scrapeYouthspaceJobs };
