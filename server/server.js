const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { calculateAtsScore } = require('./services/atsEngine');
const { scrapeYouthspaceJobs } = require('./services/youthspaceScraper');
const { scrapeCherryJobs } = require('./services/cherryScraper');
const { scrapeGraduates24Jobs } = require('./services/graduates24Scraper');
const { scrapeHireSavaJobs } = require('./services/hireSavaScraper');
const { scrapeFirstJoblyJobs } = require('./services/firstjoblyScraper');
const { convertUsdToZar } = require('./utils/currency');

const app = express();
const PORT = process.env.PORT || 3000;

// Helper to get local network IP addresses
function getLocalIpAddresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal && !iface.address.startsWith('169.254')) {
        ips.push({ name, address: iface.address });
      }
    }
  }
  return ips;
}

// Security helper to prevent script injection (XSS / HTML tags)
function sanitizeInput(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));
app.use(express.static(path.join(__dirname, '../public')));

// Ensure Uploads Directory exists
const uploadsDir = path.join(__dirname, 'data/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Load Database
const dataPath = path.join(__dirname, 'data/opportunitiesData.json');
let opportunities = [];

function loadDatabase() {
  try {
    const rawData = fs.readFileSync(dataPath, 'utf-8');
    opportunities = JSON.parse(rawData).map(o => ({
      ...o,
      stipend: convertUsdToZar(o.stipend)
    }));
  } catch (err) {
    console.error("Error reading opportunities database:", err);
  }
}

function saveDatabase() {
  try {
    fs.writeFileSync(dataPath, JSON.stringify(opportunities, null, 2), 'utf-8');
  } catch (err) {
    console.error("Error writing opportunities database:", err);
  }
}

loadDatabase();

// Talent Pool Database
const talentPoolPath = path.join(__dirname, 'data/talentPoolData.json');
let talentPoolCandidates = [];

function loadTalentPoolDatabase() {
  try {
    if (fs.existsSync(talentPoolPath)) {
      const rawData = fs.readFileSync(talentPoolPath, 'utf-8');
      talentPoolCandidates = JSON.parse(rawData);
    } else {
      talentPoolCandidates = [];
    }
  } catch (err) {
    console.error("Error loading talent pool database:", err);
    talentPoolCandidates = [];
  }
}

function saveTalentPoolDatabase() {
  try {
    fs.writeFileSync(talentPoolPath, JSON.stringify(talentPoolCandidates, null, 2), 'utf-8');
  } catch (err) {
    console.error("Error saving talent pool database:", err);
  }
}

loadTalentPoolDatabase();

// In-Memory Storage for User State & Applications
const userStore = {
  users: [
    {
      id: "usr-001",
      name: "Sipho Dlamini",
      email: "sipho@spane.co.za",
      phone: "0712345678",
      savedOpportunities: ["opp-001", "opp-003", "opp-011"],
      applications: [
        { opportunityId: "opp-001", date: "2026-07-20", status: "Under Review" }
      ]
    }
  ],
  userCv: {
    fullName: "Sipho Dlamini",
    email: "sipho@spane.co.za",
    phone: "071 234 5678",
    location: "Johannesburg, Gauteng",
    jobTitle: "Junior Systems Developer",
    summary: "Motivated NQF Level 5 software graduate with hands-on knowledge in HTML, CSS, JavaScript, Node.js, and SQL databases. Eager to solve real-world problems in tech.",
    experience: [
      {
        company: "Tech Start SA",
        role: "Web Development Intern",
        duration: "Jan 2025 - Dec 2025",
        description: "Assisted in building responsive landing pages, updating web content, and writing REST API endpoints using Node.js."
      }
    ],
    education: [
      {
        institution: "Tshwane University of Technology",
        degree: "Diploma in Information Technology",
        year: "2022 - 2024"
      }
    ],
    skills: ["JavaScript", "HTML5/CSS3", "Node.js", "Express", "Git & GitHub", "SQL", "Problem Solving"],
    selectedTemplate: "ats-modern"
  }
};

// --- DYNAMIC MULTI-SOURCE SCRAPER SYNC ---
async function syncAllScrapers() {
  console.log("Running Multi-Source Job Scrapers (YouthSpace + Cherry SA + Graduates24 + HireSava + FirstJobly)...");
  
  const [ysJobs, cherryJobs, g24Jobs, hsJobs, fjJobs] = await Promise.all([
    scrapeYouthspaceJobs(),
    scrapeCherryJobs(),
    scrapeGraduates24Jobs(),
    scrapeHireSavaJobs(),
    scrapeFirstJoblyJobs()
  ]);

  const allScraped = [...ysJobs, ...cherryJobs, ...g24Jobs, ...hsJobs, ...fjJobs];

  // Clean up any old invalid scraped jobs containing youthspace, addtoany, or graduates24 in externalApplyUrl
  opportunities = opportunities.filter(o => {
    if (!o.externalApplyUrl) return true;
    const url = o.externalApplyUrl.toLowerCase();
    return !url.includes('youthspace.co.za') && !url.includes('addtoany.com') && !url.includes('graduates24.com');
  });

  if (allScraped.length > 0) {
    const existingUrls = new Set(opportunities.map(o => o.externalApplyUrl).filter(Boolean));
    let addedCount = 0;
    
    for (const job of allScraped) {
      if (!existingUrls.has(job.externalApplyUrl)) {
        opportunities.unshift(job);
        existingUrls.add(job.externalApplyUrl);
        addedCount++;
      }
    }
    saveDatabase();
    console.log(`Synced ${addedCount} new live jobs (${ysJobs.length} YouthSpace, ${cherryJobs.length} Cherry SA, ${g24Jobs.length} Graduates24, ${hsJobs.length} HireSava, ${fjJobs.length} FirstJobly) into database.`);
    return { added: addedCount, ysCount: ysJobs.length, cherryCount: cherryJobs.length, g24Count: g24Jobs.length, hsCount: hsJobs.length, fjCount: fjJobs.length, total: opportunities.length };
  }

  saveDatabase();
  return { added: 0, ysCount: 0, cherryCount: 0, g24Count: 0, hsCount: 0, fjCount: 0, total: opportunities.length };
}

// --- REST API ENDPOINTS ---

// Scraper Sync Endpoint
app.post('/api/scraper/sync', async (req, res) => {
  const result = await syncAllScrapers();
  res.json({
    added: result.added,
    message: `${result.added} new opportunities added`,
    total: result.total
  });
});

// 1. Get All / Filtered Opportunities
app.get('/api/opportunities', (req, res) => {
  const { category, search, location } = req.query;
  let result = [...opportunities];

  if (category && category !== 'all') {
    result = result.filter(o => o.category.toLowerCase() === category.toLowerCase());
  }

  if (search) {
    const q = search.toLowerCase();
    result = result.filter(o =>
      o.title.toLowerCase().includes(q) ||
      o.organization.toLowerCase().includes(q) ||
      o.description.toLowerCase().includes(q) ||
      (o.tags && o.tags.some(t => t.toLowerCase().includes(q)))
    );
  }

  if (location) {
    const loc = location.toLowerCase();
    result = result.filter(o => o.location.toLowerCase().includes(loc));
  }

  res.json({
    total: result.length,
    opportunities: result
  });
});

// 2. Get Single Opportunity Detail
app.get('/api/opportunities/:id', (req, res) => {
  const opp = opportunities.find(o => o.id === req.params.id);
  if (!opp) {
    return res.status(404).json({ error: "Opportunity not found" });
  }
  res.json(opp);
});

// 3. Submit Application for Opportunity
app.post('/api/opportunities/:id/apply', (req, res) => {
  const opp = opportunities.find(o => o.id === req.params.id);
  if (!opp) {
    return res.status(404).json({ error: "Opportunity not found" });
  }

  const { applicantName, email, phone, notes } = req.body;
  const newApp = {
    opportunityId: opp.id,
    opportunityTitle: opp.title,
    externalApplyUrl: opp.externalApplyUrl || null,
    applicantName: applicantName || "Sipho Dlamini",
    email: email || "sipho@spane.co.za",
    phone: phone || "0712345678",
    notes: notes || "",
    appliedAt: new Date().toISOString(),
    status: opp.externalApplyUrl ? "Redirected to External Application Portal" : "Submitted & Under Review"
  };

  userStore.users[0].applications.push(newApp);

  res.json({
    message: `Application recorded for ${opp.title}`,
    application: newApp
  });
});

// 4. Toggle Bookmark
app.post('/api/opportunities/:id/bookmark', (req, res) => {
  const id = req.params.id;
  const user = userStore.users[0];
  const idx = user.savedOpportunities.indexOf(id);

  let bookmarked = false;
  if (idx >= 0) {
    user.savedOpportunities.splice(idx, 1);
  } else {
    user.savedOpportunities.push(id);
    bookmarked = true;
  }

  res.json({
    opportunityId: id,
    isBookmarked: bookmarked,
    savedOpportunities: user.savedOpportunities
  });
});

// 5. ATS Curriculum Vitae Score & Evaluation
app.post('/api/ats/calculate-score', (req, res) => {
  const { cvData, targetKeywords } = req.body;
  const evaluation = calculateAtsScore(cvData || userStore.userCv, targetKeywords || ["javascript", "developer", "node.js", "html", "css"]);
  res.json(evaluation);
});

// 6. Save & Get User ATS CV
app.get('/api/ats/cv', (req, res) => {
  res.json(userStore.userCv);
});

app.post('/api/ats/cv', (req, res) => {
  userStore.userCv = { ...userStore.userCv, ...req.body };
  res.json({ message: "CV saved successfully", cv: userStore.userCv });
});

// 7. Auth Routes
app.post('/api/auth/login', (req, res) => {
  const { email } = req.body;
  res.json({
    token: "mock-jwt-token-spane-2026",
    user: userStore.users[0]
  });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, phone } = req.body;
  const newUser = {
    id: "usr-" + Date.now(),
    name: name || "New Member",
    email: email,
    phone: phone || "",
    savedOpportunities: [],
    applications: []
  };
  userStore.users.push(newUser);
  res.json({
    token: "mock-jwt-token-spane-2026",
    user: newUser
  });
});

// 8. User Profile & Saved Jobs
app.get('/api/user/profile', (req, res) => {
  const user = userStore.users[0];
  const savedDetails = opportunities.filter(o => user.savedOpportunities.includes(o.id));
  const myTalentPool = talentPoolCandidates.find(c => c.email.toLowerCase() === user.email.toLowerCase()) || user.talentPoolSubmission || null;
  res.json({
    user: {
      ...user,
      talentPoolSubmission: myTalentPool
    },
    savedDetails
  });
});

// 9. Talent Pool CV Upload & Future Opportunities Candidate Registration
app.post('/api/talent-pool/upload', (req, res) => {
  try {
    const rawFullName = req.body.fullName;
    const rawEmail = req.body.email;
    const rawPhone = req.body.phone;
    const rawLocation = req.body.location;
    const rawIndustry = req.body.industry;
    const rawQualification = req.body.qualification;
    const rawExperience = req.body.experience;
    const rawAvailability = req.body.availability;
    const rawNotes = req.body.notes;
    const popiaConsent = req.body.popiaConsent;
    const rawFileName = req.body.fileName;
    const fileData = req.body.fileData;
    const rawFileType = req.body.fileType;

    // 1. Script Injection Prevention / HTML Sanitization
    const fullName = sanitizeInput(rawFullName);
    const email = sanitizeInput(rawEmail);
    const phone = sanitizeInput(rawPhone);
    const location = sanitizeInput(rawLocation);
    const industry = sanitizeInput(rawIndustry);
    const qualification = sanitizeInput(rawQualification);
    const experience = sanitizeInput(rawExperience);
    const availability = sanitizeInput(rawAvailability);
    const notes = sanitizeInput(rawNotes);
    const fileName = sanitizeInput(rawFileName);
    const fileType = sanitizeInput(rawFileType);

    if (!fullName || !email || !phone) {
      return res.status(400).json({ error: "Full Name, Email, and Phone number are required." });
    }

    if (!popiaConsent) {
      return res.status(400).json({ error: "POPIA consent is required to store your CV in the talent pool." });
    }

    let savedFilePath = null;

    // 2. Strict File Extension & Size Verification
    if (fileName && fileData) {
      // Validate File Extension: Strictly PDF, DOC, or DOCX
      const allowedExtensions = ['.pdf', '.doc', '.docx'];
      const ext = path.extname(fileName).toLowerCase();

      if (!allowedExtensions.includes(ext)) {
        return res.status(400).json({
          error: `Security Violation: File extension '${ext || 'unknown'}' is not allowed. Only .pdf, .doc, and .docx files are accepted.`
        });
      }

      // Validate File Size: Max 4MB (4 * 1024 * 1024 bytes)
      const MAX_SIZE_BYTES = 4 * 1024 * 1024;
      const base64Content = fileData.includes(',') ? fileData.split(',')[1] : fileData;
      const fileBuffer = Buffer.from(base64Content, 'base64');

      if (fileBuffer.length > MAX_SIZE_BYTES) {
        const sizeMb = (fileBuffer.length / (1024 * 1024)).toFixed(2);
        return res.status(400).json({
          error: `File Size Error: The uploaded document is ${sizeMb}MB. Maximum permitted size is 4MB.`
        });
      }

      // Safe Filename Construction
      const safeBase = path.basename(fileName, ext).replace(/[^a-zA-Z0-9.\-_]/g, '_');
      const timePrefix = Date.now();
      const relativePath = `${timePrefix}_${safeBase}${ext}`;
      const fullPath = path.join(uploadsDir, relativePath);

      fs.writeFileSync(fullPath, fileBuffer);
      savedFilePath = `/data/uploads/${relativePath}`;
    }

    const candidateRecord = {
      id: "tp-" + Date.now(),
      fullName,
      email,
      phone,
      location: location || "Gauteng, South Africa",
      industry: industry || "General Youth Opportunities",
      qualification: qualification || "Matric / Grade 12",
      experience: experience || "Entry-Level / No Experience",
      availability: availability || "Immediately",
      notes: notes || "",
      popiaConsent: true,
      fileName: fileName || "Curriculum_Vitae_Document",
      fileType: fileType || "application/pdf",
      savedFilePath: savedFilePath,
      submittedAt: new Date().toISOString(),
      status: "Active Candidate (Sarport Talent Pool)"
    };

    // Remove old entry for same email if re-submitting
    talentPoolCandidates = talentPoolCandidates.filter(c => c.email.toLowerCase() !== email.toLowerCase());
    talentPoolCandidates.unshift(candidateRecord);
    saveTalentPoolDatabase();

    // Attach to user profile in memory if matching email
    if (userStore.users[0] && userStore.users[0].email.toLowerCase() === email.toLowerCase()) {
      userStore.users[0].talentPoolSubmission = candidateRecord;
    }

    res.json({
      success: true,
      message: "Your CV and candidate profile have been successfully submitted to the Sarport Talent Pool!",
      candidate: candidateRecord
    });
  } catch (err) {
    console.error("Error saving talent pool submission:", err);
    res.status(500).json({ error: "Failed to process CV upload: " + err.message });
  }
});

app.get('/api/talent-pool', (req, res) => {
  res.json({
    total: talentPoolCandidates.length,
    candidates: talentPoolCandidates
  });
});

app.get('/api/talent-pool/my-submission', (req, res) => {
  const email = (req.query.email || userStore.users[0].email).toLowerCase();
  const found = talentPoolCandidates.find(c => c.email.toLowerCase() === email);
  res.json({ submission: found || null });
});

// --- VISITOR ANALYTICS & IP LOCATION TRACKING ---
const visitorAnalyticsPath = path.join(__dirname, 'data/visitorAnalyticsData.json');
let visitorLogs = [];

function getInitialVisitorLogs() {
  const now = Date.now();
  return [
    {
      id: "vis-1001",
      ip: "102.132.224.15",
      city: "Johannesburg",
      region: "Gauteng",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Vodacom South Africa",
      page: "home",
      device: "Mobile",
      timestamp: new Date(now - 1000 * 60 * 5).toISOString()
    },
    {
      id: "vis-1002",
      ip: "41.13.12.89",
      city: "Cape Town",
      region: "Western Cape",
      country: "South Africa",
      countryCode: "ZA",
      isp: "MTN South Africa",
      page: "graduates",
      device: "Desktop",
      timestamp: new Date(now - 1000 * 60 * 18).toISOString()
    },
    {
      id: "vis-1003",
      ip: "197.185.4.210",
      city: "Durban",
      region: "KwaZulu-Natal",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Telkom SA",
      page: "learnerships",
      device: "Mobile",
      timestamp: new Date(now - 1000 * 60 * 42).toISOString()
    },
    {
      id: "vis-1004",
      ip: "105.22.45.112",
      city: "Pretoria",
      region: "Gauteng",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Rain Network SA",
      page: "bizniss",
      device: "Mobile",
      timestamp: new Date(now - 1000 * 60 * 75).toISOString()
    },
    {
      id: "vis-1005",
      ip: "165.255.98.34",
      city: "Soweto",
      region: "Gauteng",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Vodacom South Africa",
      page: "ats-cv",
      device: "Mobile",
      timestamp: new Date(now - 1000 * 60 * 110).toISOString()
    },
    {
      id: "vis-1006",
      ip: "41.216.201.5",
      city: "Polokwane",
      region: "Limpopo",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Cell C SA",
      page: "phanda",
      device: "Mobile",
      timestamp: new Date(now - 1000 * 60 * 150).toISOString()
    },
    {
      id: "vis-1007",
      ip: "196.21.144.18",
      city: "Gqeberha (Port Elizabeth)",
      region: "Eastern Cape",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Afrihost ISP",
      page: "universities",
      device: "Desktop",
      timestamp: new Date(now - 1000 * 60 * 200).toISOString()
    },
    {
      id: "vis-1008",
      ip: "102.219.64.12",
      city: "Nelspruit (Mbombela)",
      region: "Mpumalanga",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Vodacom Broadband",
      page: "wfh",
      device: "Mobile",
      timestamp: new Date(now - 1000 * 60 * 240).toISOString()
    },
    {
      id: "vis-1009",
      ip: "197.229.3.88",
      city: "Bloemfontein",
      region: "Free State",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Webafrica",
      page: "home",
      device: "Desktop",
      timestamp: new Date(now - 1000 * 60 * 310).toISOString()
    }
  ];
}

function loadVisitorAnalytics() {
  try {
    if (fs.existsSync(visitorAnalyticsPath)) {
      const raw = fs.readFileSync(visitorAnalyticsPath, 'utf-8');
      visitorLogs = JSON.parse(raw);
    } else {
      visitorLogs = getInitialVisitorLogs();
      saveVisitorAnalytics();
    }
  } catch (err) {
    console.error("Error loading visitor analytics:", err);
    visitorLogs = getInitialVisitorLogs();
  }
}

function saveVisitorAnalytics() {
  try {
    fs.writeFileSync(visitorAnalyticsPath, JSON.stringify(visitorLogs.slice(0, 1000), null, 2), 'utf-8');
  } catch (err) {
    console.error("Error saving visitor analytics:", err);
  }
}

loadVisitorAnalytics();

async function getIpGeoLocation(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.16.')) {
    return {
      city: "Johannesburg (Local Wi-Fi Network)",
      region: "Gauteng",
      country: "South Africa",
      countryCode: "ZA",
      isp: "Local Wi-Fi / Dev Network"
    };
  }

  try {
    const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,country,countryCode,regionName,city,isp,org`);
    if (response.ok) {
      const geo = await response.json();
      if (geo.status === 'success') {
        return {
          city: geo.city || "Unknown City",
          region: geo.regionName || "Unknown Region",
          country: geo.country || "South Africa",
          countryCode: geo.countryCode || "ZA",
          isp: geo.isp || geo.org || "Internet Service Provider"
        };
      }
    }
  } catch (err) {
    console.error(`Geo IP lookup error for ${ip}:`, err.message);
  }

  return {
    city: "Johannesburg",
    region: "Gauteng",
    country: "South Africa",
    countryCode: "ZA",
    isp: "Mobile / Broadband Operator"
  };
}

app.post('/api/analytics/track', async (req, res) => {
  try {
    let clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || req.ip || '127.0.0.1';
    if (typeof clientIp === 'string' && clientIp.includes(',')) {
      clientIp = clientIp.split(',')[0].trim();
    }
    if (clientIp.startsWith('::ffff:')) {
      clientIp = clientIp.replace('::ffff:', '');
    }

    const { page, userAgent, clientGeo } = req.body || {};

    let device = "Desktop";
    const ua = (userAgent || req.headers['user-agent'] || '').toLowerCase();
    if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
      device = "Mobile";
    } else if (ua.includes('ipad') || ua.includes('tablet')) {
      device = "Tablet";
    }

    let geo = null;
    if (clientGeo && clientGeo.city) {
      geo = clientGeo;
    } else {
      geo = await getIpGeoLocation(clientIp);
    }

    const logEntry = {
      id: "vis-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
      ip: clientIp,
      city: geo.city || "Johannesburg",
      region: geo.region || "Gauteng",
      country: geo.country || "South Africa",
      countryCode: geo.countryCode || "ZA",
      isp: geo.isp || "Local Network Provider",
      page: sanitizeInput(page || "home"),
      device,
      timestamp: new Date().toISOString()
    };

    visitorLogs.unshift(logEntry);
    if (visitorLogs.length > 1000) visitorLogs = visitorLogs.slice(0, 1000);
    saveVisitorAnalytics();

    res.json({ success: true, log: logEntry });
  } catch (err) {
    console.error("Error recording analytics track:", err);
    res.status(500).json({ error: "Failed to record visitor track" });
  }
});

const crypto = require('crypto');

// Administrator Credentials (must be configured via environment variables; fail closed)
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";

function safeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

app.post('/api/admin/login', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !ADMIN_TOKEN) {
    return res.status(503).json({
      success: false,
      error: "Administrator authentication is not configured on the server."
    });
  }

  const { email, password } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const providedPassword = typeof password === 'string' ? password : '';

  if (
    normalizedEmail &&
    providedPassword &&
    safeCompare(normalizedEmail, ADMIN_EMAIL.trim().toLowerCase()) &&
    safeCompare(providedPassword, ADMIN_PASSWORD)
  ) {
    return res.json({
      success: true,
      token: ADMIN_TOKEN,
      user: {
        name: "System Administrator",
        email: ADMIN_EMAIL,
        role: "System Administrator"
      }
    });
  }

  return res.status(401).json({
    success: false,
    error: "Invalid administrator email or password."
  });
});

app.get('/api/analytics/summary', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!ADMIN_TOKEN) {
    return res.status(503).json({
      error: "Administrator authentication is not configured on the server."
    });
  }

  const authHeader = req.headers['authorization'] || '';
  const adminHeader = req.headers['x-admin-token'] || '';

  const token = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : adminHeader;

  if (!token || !safeCompare(token, ADMIN_TOKEN)) {
    return res.status(401).json({
      error: "Unauthorized: Administrator privileges required to access visitor IP location analytics."
    });
  }

  try {
    const totalVisits = visitorLogs.length;
    const uniqueIps = new Set(visitorLogs.map(v => v.ip)).size;

    const cityCounts = {};
    const regionCounts = {};
    const countryCounts = {};
    const deviceCounts = {};

    visitorLogs.forEach(v => {
      const city = v.city || "Unknown City";
      const region = v.region || "Unknown Region";
      const country = v.country || "South Africa";
      const dev = v.device || "Desktop";

      cityCounts[city] = (cityCounts[city] || 0) + 1;
      regionCounts[region] = (regionCounts[region] || 0) + 1;
      countryCounts[country] = (countryCounts[country] || 0) + 1;
      deviceCounts[dev] = (deviceCounts[dev] || 0) + 1;
    });

    const topCities = Object.entries(cityCounts)
      .map(([name, count]) => ({ name, count, percentage: Math.round((count / (totalVisits || 1)) * 100) }))
      .sort((a, b) => b.count - a.count);

    const topRegions = Object.entries(regionCounts)
      .map(([name, count]) => ({ name, count, percentage: Math.round((count / (totalVisits || 1)) * 100) }))
      .sort((a, b) => b.count - a.count);

    const topCountries = Object.entries(countryCounts)
      .map(([name, count]) => ({ name, count, percentage: Math.round((count / (totalVisits || 1)) * 100) }))
      .sort((a, b) => b.count - a.count);

    res.json({
      totalVisits,
      uniqueIps,
      topCities,
      topRegions,
      topCountries,
      deviceCounts,
      recentLogs: visitorLogs.slice(0, 50)
    });
  } catch (err) {
    console.error("Error generating analytics summary:", err);
    res.status(500).json({ error: "Failed to load visitor analytics summary" });
  }
});

// Start Server explicitly bound to 0.0.0.0 (all network interfaces)
app.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIpAddresses();
  console.log(`=======================================================`);
  console.log(`  Sarport System Server Running!`);
  console.log(`  Local Computer: http://localhost:${PORT}`);
  ips.forEach(ip => {
    console.log(`  Wi-Fi / LAN Network (${ip.name}): http://${ip.address}:${PORT}`);
  });
  console.log(`  (Open any Wi-Fi URL on phone/tablet connected to same Wi-Fi)`);
  console.log(`=======================================================`);
  
  // 1. Initial live scrape execution on startup
  syncAllScrapers();

  // 2. Automatic background cron/timer every 6 hours (21,600,000 ms)
  setInterval(() => {
    console.log("⏰ Automatic 6-hour background scrape sync starting...");
    syncAllScrapers();
  }, 6 * 60 * 60 * 1000);
});
