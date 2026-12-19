/**
 * Cherry Assistant South Africa Jobs Scraper Service
 * Scrapes live remote jobs from https://www.cherryassistant.com/jobs and filters strictly for South Africa postings.
 * Ensures all jobs are tagged with category: "wfh" (Work From Home).
 */

const https = require('https');
const { convertUsdToZar } = require('../utils/currency');

function fetchHtml(url = 'https://www.cherryassistant.com/jobs') {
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

function parseCherryJobs(html) {
  const jobs = [];

  // Regex to capture each job article row
  const rowRegex = /<article\s+class="jobs-module__aG-aeW__jobRow">([\s\S]*?)<\/article>/gi;
  let match;
  let idCounter = 800;

  while ((match = rowRegex.exec(html)) !== null) {
    idCounter++;
    const rowHtml = match[1];
 
    // Extract Job Title & Link
    const titleMatch = /<a\s+class="jobs-module__aG-aeW__jobTitleLink"\s+href="([^"]+)">([^<]+)<\/a>/i.exec(rowHtml);
    if (!titleMatch) continue;

    const relativeLink = titleMatch[1];
    const title = titleMatch[2].trim();
    const fullApplyUrl = relativeLink.startsWith('http') ? relativeLink : `https://www.cherryassistant.com${relativeLink}`;

    // Extract Description
    const descMatch = /<p\s+class="jobs-module__aG-aeW__jobDescription">([\s\S]*?)<\/p>/i.exec(rowHtml);
    let description = descMatch ? descMatch[1].replace(/<[^>]+>/g, '').trim() : title;
    description = description.replace(/&amp;/g, '&').replace(/&#8211;/g, '–');

    // Extract Country Cell
    const countryMatch = /data-label="Country">[\s\S]*?<span>([^<]+)<\/span>/i.exec(rowHtml);
    const country = countryMatch ? countryMatch[1].trim() : "";

    // STRICT REQUIREMENT: Filter ONLY for South Africa roles
    if (!country.toLowerCase().includes('south africa')) {
      continue;
    }

    // Extract Schedule Cell
    const scheduleMatch = /data-label="Schedule">[\s\S]*?<span>([^<]+)<\/span>/i.exec(rowHtml);
    const schedule = scheduleMatch ? scheduleMatch[1].trim() : "Full-time · Remote";

    // Extract Compensation Cell
    const compMatch = /data-label="Compensation">[\s\S]*?<span>([^<]+)<\/span>/i.exec(rowHtml);
    const rawStipend = compMatch ? compMatch[1].trim() : "Market Rate ZAR";
    const stipend = convertUsdToZar(rawStipend);

    // Category requirement: All Cherry Assistant roles are remote / Work From Home
    const category = "wfh";

    jobs.push({
      id: `ca-${idCounter}`,
      title: title,
      category: category,
      organization: "Cherry Assistant Client",
      location: "Remote (South Africa)",
      stipend: stipend,
      type: schedule,
      status: "Open (Remote SA)",
      closingDate: "2026-09-30",
      requirements: ["South African Citizen / Resident", "Quiet home workspace", "English proficiency"],
      description: `Official Cherry Assistant Remote Position: ${title}. ${description}`,
      isFeatured: true,
      tags: ["Cherry Assistant", "Work From Home", "Remote SA", schedule],
      externalApplyUrl: fullApplyUrl,
      source: "Cherry Assistant (South Africa)"
    });
  }

  return jobs;
}

async function scrapeCherryJobs() {
  try {
    console.log("Scraping live South Africa remote jobs from https://www.cherryassistant.com/jobs...");
    const html = await fetchHtml();
    const jobs = parseCherryJobs(html);
    console.log(`Successfully scraped ${jobs.length} South Africa WFH jobs from Cherry Assistant.`);
    return jobs;
  } catch (err) {
    console.error("Error scraping Cherry Assistant jobs:", err);
    return [];
  }
}

module.exports = { scrapeCherryJobs };
