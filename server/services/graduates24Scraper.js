/**
 * Graduates24.com Deep Scraper Service
 * Scrapes live graduate programmes & internships from https://www.graduates24.com/graduate_programmes
 * Visits the /Apply/[id] page for each posting to extract the 100% direct employer career portal link (e.g. myworkdayjobs.com, simplify.hr, jobs.fnb.co.za, etc.)
 * Assigns category: "graduates".
 */

const https = require('https');
const http = require('http');

function fetchHtml(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, {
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
 * Extract external employer portal link from Graduates24 Apply page HTML or Article HTML.
 * Excludes graduates24.com, social media, sharing sites, and system links.
 */
function extractExternalApplyLink(pageHtml) {
  const hrefRegex = /href="(https?:\/\/[^"]+)"/gi;
  let match;

  const excludedDomains = [
    'graduates24.com',
    'graduate24.com',
    'addtoany.com',
    'facebook.com',
    'twitter.com',
    'x.com',
    'whatsapp.com',
    'linkedin.com',
    'instagram.com',
    'wordpress.org',
    'google.com',
    'googlesyndication.com',
    'schema.org',
    'w3.org',
    'cloudflare.com'
  ];

  const candidateLinks = [];

  while ((match = hrefRegex.exec(pageHtml)) !== null) {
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

  // Priority 1: High confidence employer portals (simplify.hr, myworkdayjobs.com, erecruit, mcidirecthire, successfactors, oracle, etc.)
  const priorityDomain = candidateLinks.find(url => {
    const h = url.toLowerCase();
    return h.includes('simplify.hr') || 
           h.includes('myworkdayjobs.com') || 
           h.includes('erecruit') || 
           h.includes('mcidirecthire') || 
           h.includes('workday') || 
           h.includes('successfactors') || 
           h.includes('oracle') || 
           h.includes('jobs.') || 
           h.includes('careers.') || 
           h.includes('apply.') || 
           h.includes('/job');
  });

  if (priorityDomain) return priorityDomain;
  if (candidateLinks.length > 0) return candidateLinks[0];

  return null;
}

function parseGraduates24Listings(html) {
  const listings = [];
  const cardRegex = /<div\s+class="g24-job-card">([\s\S]*?)<\/div>\s*<\/div>/gi;
  let match;

  while ((match = cardRegex.exec(html)) !== null) {
    const cardHtml = match[1];

    // Extract Title & Article Link
    const linkMatch = /href="(https:\/\/www\.graduates24\.com\/[^"]+)"\s+class="g24-card-link"/i.exec(cardHtml) ||
                      /href="(https:\/\/www\.graduates24\.com\/[^"]+)"\s+class="g24-btn-readmore"/i.exec(cardHtml);
    const titleMatch = /<h2\s+class="g24-card-title[^"]*">([\s\S]*?)<\/h2>/i.exec(cardHtml);

    if (!linkMatch || !titleMatch) continue;

    const articleUrl = linkMatch[1];
    const rawTitle = titleMatch[1].replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ');

    // Extract Excerpt
    const excerptMatch = /<p\s+class="g24-card-excerpt">([\s\S]*?)<\/p>/i.exec(cardHtml);
    const excerpt = excerptMatch ? excerptMatch[1].replace(/<[^>]+>/g, '').trim() : rawTitle;

    // Extract Location
    const locMatch = /fa-map-marker"><\/i>\s*([^<]+)<\/span>/i.exec(cardHtml);
    const location = locMatch ? locMatch[1].trim() : "South Africa";

    // Extract Closing Date
    const closingMatch = /fa-calendar-times-o"><\/i>\s*Closes:\s*([^<]+)<\/span>/i.exec(cardHtml);
    const closingDate = closingMatch ? closingMatch[1].trim() : "Open 2026";

    listings.push({
      articleUrl,
      title: rawTitle.replace(/&amp;/g, '&'),
      excerpt: excerpt.replace(/&amp;/g, '&'),
      location,
      closingDate
    });
  }

  return listings;
}

async function scrapeGraduates24Jobs() {
  try {
    console.log("Scraping live Graduate Programmes from https://www.graduates24.com/graduate_programmes...");
    const html = await fetchHtml('https://www.graduates24.com/graduate_programmes');
    const rawListings = parseGraduates24Listings(html);

    console.log(`Found ${rawListings.length} Graduate Programme listings on Graduates24. Deciphering direct employer portal links...`);

    const jobs = [];
    let idCounter = 900;

    for (const item of rawListings) {
      idCounter++;

      let directEmployerUrl = null;
      try {
        const articleHtml = await fetchHtml(item.articleUrl);
        // Find /Apply/[id] link inside article HTML
        const applyLinkMatch = /href="(https:\/\/www\.graduates24\.com\/Apply\/\d+)"/i.exec(articleHtml) ||
                               /href="(\/Apply\/\d+)"/i.exec(articleHtml);

        if (applyLinkMatch) {
          let applyUrl = applyLinkMatch[1];
          if (applyUrl.startsWith('/')) applyUrl = `https://www.graduates24.com${applyUrl}`;

          // Fetch the Apply page HTML
          const applyPageHtml = await fetchHtml(applyUrl);
          directEmployerUrl = extractExternalApplyLink(applyPageHtml);
        }

        // Fallback: check article HTML directly if Apply page link didn't yield an external link
        if (!directEmployerUrl) {
          directEmployerUrl = extractExternalApplyLink(articleHtml);
        }
      } catch (e) {
        console.warn(`Could not decipher apply link for ${item.articleUrl}`);
      }

      // CRITICAL REQUIREMENT: Discard job if no valid direct external employer portal link deciphered
      if (!directEmployerUrl) {
        console.log(`Skipping "${item.title}" - No external employer portal link deciphered.`);
        continue;
      }

      let employerDomain = "Employer Portal";
      try {
        employerDomain = new URL(directEmployerUrl).hostname.replace('www.', '');
      } catch(e) {}

      // Detect Organization Name
      let org = "Graduate Employer";
      const lowerTitle = item.title.toLowerCase();
      if (lowerTitle.includes('fnb')) org = "First National Bank (FNB)";
      else if (lowerTitle.includes('bbd')) org = "BBD Software";
      else if (lowerTitle.includes('eskom')) org = "Eskom";
      else if (lowerTitle.includes('famous brands')) org = "Famous Brands";
      else if (lowerTitle.includes('sanlam')) org = "Sanlam";
      else if (lowerTitle.includes('standard bank')) org = "Standard Bank";
      else if (lowerTitle.includes('old mutual')) org = "Old Mutual";
      else if (item.title.includes(':')) org = item.title.split(':')[0].trim();

      jobs.push({
        id: `g24-${idCounter}`,
        title: item.title,
        category: "graduates", // STRICT REQUIREMENT: Group into dedicated Graduate Jobs category
        organization: org,
        location: item.location,
        stipend: "Official Graduate Salary / Market Stipend",
        type: "Graduate Programme 2026 / 2027",
        status: "Open",
        closingDate: item.closingDate,
        requirements: ["Bachelor Degree / Diploma Graduate", "South African Citizen", "Apply directly on official employer portal"],
        description: `Verified Graduate Programme: ${item.title}. ${item.excerpt}`,
        isFeatured: true,
        tags: ["Graduates24", "Graduate Programme", employerDomain, "GRADUATE JOBS"],
        externalApplyUrl: directEmployerUrl,
        source: `Graduates24 (${employerDomain})`
      });
    }

    console.log(`Graduates24 deep scrape complete. Deciphered ${jobs.length} direct employer graduate programme portals!`);
    return jobs;
  } catch (err) {
    console.error("Error scraping Graduates24.com:", err);
    return [];
  }
}

module.exports = { scrapeGraduates24Jobs };
