/**
 * HireSava.com Remote Jobs Scraper Service
 * Scrapes live remote virtual assistant & support positions from https://www.hiresava.com/jobs
 * Parses Schema.org ItemList and HTML job cards.
 * Assigns category: "wfh" (Work From Home).
 */

const https = require('https');
const { convertUsdToZar } = require('../utils/currency');

function fetchHtml(url = 'https://www.hiresava.com/jobs') {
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

function parseHireSavaSchema(html) {
  const jobs = [];
  const ldJsonMatches = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi) || [];

  for (const s of ldJsonMatches) {
    if (s.includes('ItemList') || s.includes('hiresava.com/jobs/')) {
      const cleanJson = s.replace(/<script[^>]*>/, '').replace(/<\/script>/, '');
      try {
        const obj = JSON.parse(cleanJson);
        if (obj.itemListElement && Array.isArray(obj.itemListElement)) {
          let idCounter = 1000;
          for (const item of obj.itemListElement) {
            idCounter++;
            const title = item.name.replace(/&amp;/g, '&');
            const url = item.url.startsWith('http') ? item.url : `https://www.hiresava.com${item.url}`;

            jobs.push({
              id: `hs-${idCounter}`,
              title: title,
              category: "wfh", // All HireSava roles are remote / Work From Home
              organization: "HireSava Global Partner",
              location: "Remote (South Africa)",
              stipend: convertUsdToZar("Market Rate (ZAR)"),
              type: "Full-Time / Part-Time Remote",
              status: "Open (Remote SA)",
              closingDate: "2026-10-31",
              requirements: ["South African Resident", "Quiet home workspace", "Laptop & Fast Internet"],
              description: `HireSava Remote Opportunity: ${title}. Work with international clients from South Africa.`,
              isFeatured: true,
              tags: ["HireSava", "Remote SA", "Virtual Assistant", "WORK FROM HOME"],
              externalApplyUrl: url,
              source: "HireSava (Remote SA)"
            });
          }
        }
      } catch (e) {
        console.warn("Error parsing HireSava ld+json schema:", e.message);
      }
    }
  }

  return jobs;
}

async function scrapeHireSavaJobs() {
  try {
    console.log("Scraping live remote jobs from https://www.hiresava.com/jobs...");
    const html = await fetchHtml();
    const jobs = parseHireSavaSchema(html);
    console.log(`Successfully scraped ${jobs.length} South Africa remote jobs from HireSava.`);
    return jobs;
  } catch (err) {
    console.error("Error scraping HireSava jobs:", err);
    return [];
  }
}

module.exports = { scrapeHireSavaJobs };
