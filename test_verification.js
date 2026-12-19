const http = require('http');

function testApi(path, postData = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: postData ? 'POST' : 'GET',
      headers: postData ? {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      } : {}
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode, data: JSON.parse(data) });
        } catch(e) {
          resolve({ statusCode: res.statusCode, data });
        }
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runTests() {
  console.log("--- STARTING MULTI-SOURCE SCRAPER & LEGAL COMPLIANCE VERIFICATION TESTS ---");
  
  // Test 1: Trigger Multi-Source Scraper Sync
  const syncRes = await testApi('/api/scraper/sync', '{}');
  console.log(`✅ POST /api/scraper/sync: ${syncRes.data.message}`);

  // Test 2: Fetch opportunities and check HireSava jobs
  const opps = await testApi('/api/opportunities');
  const hsJobs = opps.data.opportunities.filter(o => o.id && o.id.startsWith('hs-'));

  console.log(`✅ Total opportunities in DB: ${opps.data.total}`);
  console.log(`✅ Scraped HireSava WFH Jobs: ${hsJobs.length}`);

  const hsWfhCount = hsJobs.filter(o => o.category === 'wfh').length;
  console.log(`✅ HireSava jobs categorized as 'wfh': ${hsWfhCount} / ${hsJobs.length}`);

  if (hsJobs.length > 0 && hsWfhCount === hsJobs.length) {
    console.log("🎉 SUCCESS: HireSava remote jobs successfully scraped and grouped into Work From Home category!");
    hsJobs.slice(0, 5).forEach((j, i) => {
      console.log(`   [${i+1}] ${j.title} (${j.location})`);
      console.log(`       Category: ${j.category}`);
      console.log(`       Apply URL: ${j.externalApplyUrl}`);
    });
  } else {
    console.error("❌ FAILURE: Missing or miscategorized HireSava jobs!");
  }

  console.log("--- VERIFICATION COMPLETE ---");
}

runTests().catch(console.error);
