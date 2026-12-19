/**
 * FirstJobly.co.za South Africa Scraper Service
 * Scrapes live learnerships, graduate programs, internships, bursaries, and entry-level vacancies from https://firstjobly.co.za/jobs.
 * Deciphers direct corporate ATS portal apply URLs (Simplify.hr, MCI Direct Hire, Standard Bank, Eskom, Gauteng Gov, etc.)
 */

const https = require('https');
const { convertUsdToZar } = require('../utils/currency');

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function extractOutboundUrl(html, fallbackUrl) {
  const allUrls = html.match(/https?:\/\/[^\s"'<>\\]+/gi) || [];
  const candidates = Array.from(new Set(allUrls.filter(u => 
    !u.includes('firstjobly.co.za') && 
    !u.includes('schema.org') && 
    !u.includes('w3.org') && 
    !u.includes('googletagmanager') && 
    !u.includes('whatsapp') && 
    !u.includes('twitter.com') && 
    !u.includes('avads.live') &&
    !u.includes('facebook.com') &&
    !u.includes('linkedin.com') &&
    !u.match(/\.(png|jpg|jpeg|gif|svg|webp|ico)(\?.*)?$/i)
  )));

  // Priority 1: High confidence employer portals (simplify.hr, erecruit, mcidirecthire, successfactors, workday, standardbank, eskom, gauteng.gov, etc.)
  const priority = candidates.find(u => {
    const l = u.toLowerCase();
    return l.includes('simplify.hr') || l.includes('erecruit') || l.includes('mcidirecthire') || 
           l.includes('workday') || l.includes('successfactors') || l.includes('careers') || 
           l.includes('jobs.') || l.includes('/vacancy/') || l.includes('/job/');
  });

  return priority || candidates[0] || fallbackUrl;
}

function categorizeTitle(title) {
  const t = title.toLowerCase();
  if (t.includes('learnership') || t.includes('apprentice')) return 'learnerships';
  if (t.includes('bursar')) return 'free-courses';
  if (t.includes('graduate') || t.includes('internship') || t.includes('intern') || t.includes('trainee')) return 'internships';
  if (t.includes('remote') || t.includes('wfh') || t.includes('virtual')) return 'wfh';
  return 'no-experience';
}

async function scrapeFirstJoblyJobs() {
  try {
    console.log("Scraping live opportunities from https://firstjobly.co.za/jobs...");
    const indexHtml = await fetchUrl('https://firstjobly.co.za/jobs');
    
    const linkRegex = /href="(\/jobs\/[^"]+)"/gi;
    let match;
    const links = new Set();
    while ((match = linkRegex.exec(indexHtml)) !== null) {
      links.add(match[1]);
    }

    const slugs = Array.from(links).slice(0, 15);
    console.log(`Found ${slugs.length} FirstJobly job postings. Extracting direct employer portal links...`);

    const jobs = [];
    let idCounter = 5000;

    for (const slug of slugs) {
      idCounter++;
      const detailUrl = `https://firstjobly.co.za${slug}`;
      try {
        const detailHtml = await fetchUrl(detailUrl);
        const outboundApplyUrl = extractOutboundUrl(detailHtml, detailUrl);

        // Parse JobPosting Schema JSON-LD
        let title = slug.replace('/jobs/', '').replace(/-/g, ' ');
        let org = 'South African Employer';
        let description = `Opportunity from FirstJobly SA: ${title}`;
        let location = 'South Africa';

        const ldJsonMatches = detailHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi) || [];
        for (const s of ldJsonMatches) {
          const cleanJson = s.replace(/<script[^>]*>/, '').replace(/<\/script>/, '');
          try {
            const parsed = JSON.parse(cleanJson);
            if (parsed['@type'] === 'JobPosting') {
              if (parsed.title) title = parsed.title;
              if (parsed.hiringOrganization?.name) org = parsed.hiringOrganization.name;
              if (parsed.description) description = parsed.description.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
              if (parsed.jobLocation?.address?.addressLocality) location = parsed.jobLocation.address.addressLocality;
            }
          } catch(e) {}
        }

        const category = categorizeTitle(title);

        jobs.push({
          id: `fj-${idCounter}`,
          title: title,
          category: category,
          organization: org,
          location: location,
          stipend: convertUsdToZar("Market Stipend (ZAR)"),
          type: category === 'learnerships' ? '12-Month Learnership' : 'Graduate / Internship',
          status: "Open (Live)",
          closingDate: "2026-10-31",
          requirements: ["Grade 12 / Matric Certificate", "South African Youth (18-35)", "Apply directly on official employer portal"],
          description: description.substring(0, 250) + '...',
          isFeatured: true,
          tags: ["FirstJobly", "Youth SA", category.toUpperCase(), org],
          externalApplyUrl: outboundApplyUrl,
          source: "FirstJobly SA"
        });
      } catch(err) {
        console.warn(`Error scraping FirstJobly posting ${slug}:`, err.message);
      }
    }

    console.log(`Successfully scraped ${jobs.length} direct-link opportunities from FirstJobly SA.`);
    return jobs;
  } catch (err) {
    console.error("Error scraping FirstJobly jobs:", err);
    return [];
  }
}

module.exports = { scrapeFirstJoblyJobs };
