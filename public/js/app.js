/**
 * Sarport System - Youth Opportunity Hub Core Application Engine
 */

const app = {
  currentPage: 'home',
  opportunities: [],
  universities: [],
  universitySearchQuery: '',
  universityProvinceFilter: 'all',
  universityTypeFilter: 'all',
  user: null,
  userCv: null,
  talentPoolFile: null,
  savedOpportunities: [],
  selectedOpportunityForApply: null,
  selectedTemplate: 'ats-modern',
  activeCategoryFilter: 'all',
  currentLegalTab: 'tos',

  formatStipendInZar(input) {
    if (!input) return 'Market Related (ZAR)';
    let str = String(input).trim();
    const USD_TO_ZAR = 16.5;

    function formatNumber(num) {
      return Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    if (str.includes('Market Rate ZAR / USD') || str.includes('Market Rate ZAR') || str === 'Market Rate') {
      return 'Market Rate (ZAR)';
    }
    if (str.includes('Market Stipend / Official Salary') || str.includes('Official Graduate Salary / Market Stipend') || str.includes('Market Stipend / Standard Wage')) {
      return 'Market Stipend (ZAR)';
    }

    if (str.includes('(~$')) {
      return str;
    }

    if (!/\$|USD/i.test(str)) {
      return str;
    }

    const rangeRegex = /(?:USD|\$)\s*([\d,]+(?:\.\d+)?)\s*(?:-|to)\s*(?:USD|\$)?\s*([\d,]+(?:\.\d+)?)/gi;
    let hasRangeMatch = false;

    str = str.replace(rangeRegex, (match, p1, p2) => {
      hasRangeMatch = true;
      const val1 = parseFloat(p1.replace(/,/g, ''));
      const val2 = parseFloat(p2.replace(/,/g, ''));
      if (isNaN(val1) || isNaN(val2)) return match;
      const zar1 = val1 * USD_TO_ZAR;
      const zar2 = val2 * USD_TO_ZAR;
      return `R${formatNumber(zar1)} - R${formatNumber(zar2)} (~$${p1}-$${p2})`;
    });

    if (!hasRangeMatch) {
      const singleRegex = /(?:USD|\$)\s*([\d,]+(?:\.\d+)?)/gi;
      str = str.replace(singleRegex, (match, p1) => {
        const val = parseFloat(p1.replace(/,/g, ''));
        if (isNaN(val)) return match;
        const zar = val * USD_TO_ZAR;
        return `R${formatNumber(zar)} (~$${p1})`;
      });
    }

    return str;
  },

  async init() {
    console.log("Initializing Sarport System...");
    await this.fetchProfile();
    await this.fetchCv();
    await this.fetchOpportunities();
    await this.fetchUniversities();
    this.render();
  },

  async fetchUniversities() {
    try {
      const res = await fetch('/data/universities.json');
      this.universities = await res.json();
    } catch (err) {
      console.error("Failed to load universities:", err);
      this.universities = [];
    }
  },

  async fetchOpportunities(category = '', search = '') {
    try {
      let url = '/api/opportunities?';
      if (category && category !== 'all') url += `category=${encodeURIComponent(category)}&`;
      if (search) url += `search=${encodeURIComponent(search)}`;
      
      const res = await fetch(url);
      const data = await res.json();
      this.opportunities = data.opportunities || [];
    } catch (err) {
      console.error("Failed to load opportunities:", err);
      this.opportunities = [];
    }
  },

  async syncScrapers() {
    const btn = document.getElementById('sync-scraper-btn');
    if (btn) {
      btn.innerText = "Syncing Live Jobs...";
      btn.disabled = true;
    }

    try {
      const res = await fetch('/api/scraper/sync', { method: 'POST' });
      const data = await res.json();
      const addedCount = typeof data.added === 'number' ? data.added : 0;
      alert(`${addedCount} new opportunities added`);
      await this.fetchOpportunities();
      this.render();
    } catch (err) {
      console.error("Scraper sync failed:", err);
      alert("Failed to sync live jobs.");
    } finally {
      if (btn) {
        btn.innerText = "Sync Live Jobs";
        btn.disabled = false;
      }
    }
  },

  async fetchProfile() {
    try {
      const res = await fetch('/api/user/profile');
      const data = await res.json();
      this.user = data.user;
      this.savedOpportunities = data.user ? data.user.savedOpportunities : [];
      this.updateSavedBadge();
    } catch (err) {
      console.error("Failed to fetch user profile:", err);
    }
  },

  async fetchCv() {
    try {
      const res = await fetch('/api/ats/cv');
      this.userCv = await res.json();
    } catch (err) {
      console.error("Failed to load CV:", err);
    }
  },

  updateSavedBadge() {
    const badge = document.getElementById('saved-count-badge');
    if (badge) badge.innerText = this.savedOpportunities.length;
  },

  navigateTo(page, categoryFilter = 'all') {
    this.currentPage = page;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.trackVisitor(page);

    document.querySelectorAll('.nav-link').forEach(el => {
      if (el.dataset.page === page) {
        el.classList.add('text-secondary', 'font-bold');
        el.classList.remove('text-slate-600');
      } else {
        el.classList.remove('text-secondary', 'font-bold');
        el.classList.add('text-slate-600');
      }
    });

    if (page === 'universities' || page === 'analytics' || page === 'admin') {
      this.render();
    } else if (['graduates', 'learnerships', 'internships', 'wfh', 'no-experience', 'phanda', 'free-courses', 'bizniss'].includes(page)) {
      this.fetchOpportunities(page).then(() => this.render());
    } else {
      this.fetchOpportunities().then(() => this.render());
    }
  },

  async searchNav(query) {
    if (!query) return;
    this.currentPage = 'search-results';
    await this.fetchOpportunities('', query);
    this.render();
  },

  render() {
    const container = document.getElementById('main-content');
    if (!container) return;

    if (this.currentPage === 'home') {
      container.innerHTML = this.renderHomeView();
    } else if (this.currentPage === 'analytics' || this.currentPage === 'admin') {
      container.innerHTML = this.renderAdminPortalView();
      if (this.isAdminAuthenticated()) {
        this.loadAnalyticsData();
      }
    } else if (this.currentPage === 'ats-cv') {
      container.innerHTML = this.renderAtsCvView();
      this.calculateAtsScoreLive();
    } else if (this.currentPage === 'talent-pool') {
      container.innerHTML = this.renderTalentPoolView();
    } else if (this.currentPage === 'profile') {
      container.innerHTML = this.renderProfileView();
    } else if (this.currentPage === 'universities') {
      container.innerHTML = this.renderUniversitiesView();
    } else {
      container.innerHTML = this.renderOpportunitiesView();
    }
  },

  renderHomeView() {
    const featured = this.opportunities.filter(o => o.isFeatured).slice(0, 6);

    return `
      <!-- Hero Banner -->
      <section class="bg-gradient-to-br from-primary via-slate-900 to-slate-800 text-white rounded-2xl p-6 sm:p-10 mb-10 shadow-xl relative overflow-hidden">
        <div class="max-w-2xl relative z-10">
          <div class="flex flex-wrap items-center gap-2 mb-4">
            <span class="bg-secondary text-white text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full">
              Official 2026 Youth Hub
            </span>
            <button id="sync-scraper-btn" onclick="app.syncScrapers()" class="bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold px-3 py-1 rounded-full transition-all flex items-center gap-1 shadow">
              <span class="material-symbols-outlined text-xs">sync</span> Sync Live Jobs
            </button>
          </div>
          
          <h1 class="font-headline text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight mb-4">
            Your Next Opportunity is <span class="text-emerald-400">Open</span>
          </h1>
          <p class="text-slate-300 text-sm sm:text-base leading-relaxed mb-6">
            Connecting South Africa's youth with Work From Home jobs, Graduate Programmes, SETA Learnerships, and verified employment opportunities.
          </p>

          <!-- Search Bar -->
          <div class="flex flex-col sm:flex-row gap-2 bg-white/10 p-2 rounded-xl backdrop-blur-md border border-white/20">
            <div class="flex-grow flex items-center bg-white rounded-lg px-3 py-2">
              <span class="material-symbols-outlined text-slate-400 text-base mr-2">search</span>
              <input id="hero-search" class="w-full text-xs text-slate-800 bg-transparent border-none focus:outline-none" placeholder="Search remote jobs, graduate programmes, learnerships, virtual assistant..."/>
            </div>
            <button onclick="app.searchNav(document.getElementById('hero-search').value)" class="bg-secondary hover:bg-blue-600 text-white font-bold text-xs px-6 py-2.5 rounded-lg transition-all shadow">
              Find Opportunities
            </button>
          </div>
        </div>
      </section>

      <!-- Category Shortcuts -->
      <section class="mb-12">
        <div class="flex justify-between items-center mb-6">
          <h2 class="font-headline text-xl font-bold text-primary">Browse Categories</h2>
          <span class="text-xs text-slate-500 font-lato">100% Free Access</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4">
          <button onclick="app.navigateTo('bizniss')" class="bg-white p-4 rounded-xl border border-amber-300 hover:border-amber-500 hover:shadow-md transition-all text-center group bg-amber-50/30">
            <div class="w-10 h-10 bg-amber-100 text-amber-700 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">storefront</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Bizniss Guides</h3>
            <p class="text-[10px] text-amber-600 font-semibold mt-0.5">Playbooks & Runner Services</p>
          </button>

          <button onclick="app.navigateTo('graduates')" class="bg-white p-4 rounded-xl border border-emerald-300 hover:border-emerald-500 hover:shadow-md transition-all text-center group bg-emerald-50/20">
            <div class="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">school</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Graduate Jobs</h3>
            <p class="text-[10px] text-emerald-600 font-semibold mt-0.5">2026 Openings</p>
          </button>

          <button onclick="app.navigateTo('learnerships')" class="bg-white p-4 rounded-xl border border-slate-200 hover:border-secondary hover:shadow-md transition-all text-center group">
            <div class="w-10 h-10 bg-blue-50 text-secondary rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">workspace_premium</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Learnerships</h3>
            <p class="text-[10px] text-slate-400 mt-0.5">SETA 2026 Open</p>
          </button>

          <button onclick="app.navigateTo('internships')" class="bg-white p-4 rounded-xl border border-slate-200 hover:border-secondary hover:shadow-md transition-all text-center group">
            <div class="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">work</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Internships</h3>
            <p class="text-[10px] text-slate-400 mt-0.5">Workplace Training</p>
          </button>

          <button onclick="app.navigateTo('wfh')" class="bg-white p-4 rounded-xl border border-emerald-400 hover:border-emerald-600 hover:shadow-md transition-all text-center group bg-emerald-50/10">
            <div class="w-10 h-10 bg-rose-50 text-rose-600 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">laptop_mac</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Work From Home</h3>
            <p class="text-[10px] text-emerald-600 font-semibold mt-0.5">Remote & Virtual</p>
          </button>

          <button onclick="app.navigateTo('no-experience')" class="bg-white p-4 rounded-xl border border-slate-200 hover:border-secondary hover:shadow-md transition-all text-center group">
            <div class="w-10 h-10 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">person_add</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">No Experience</h3>
            <p class="text-[10px] text-slate-400 mt-0.5">Entry Level Jobs</p>
          </button>

          <button onclick="app.navigateTo('phanda')" class="bg-white p-4 rounded-xl border border-slate-200 hover:border-secondary hover:shadow-md transition-all text-center group">
            <div class="w-10 h-10 bg-purple-50 text-purple-600 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">payments</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Phanda Hustles</h3>
            <p class="text-[10px] text-slate-400 mt-0.5">Side Income</p>
          </button>

          <button onclick="app.navigateTo('free-courses')" class="bg-white p-4 rounded-xl border border-slate-200 hover:border-secondary hover:shadow-md transition-all text-center group">
            <div class="w-10 h-10 bg-cyan-50 text-cyan-600 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">menu_book</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Free Courses</h3>
            <p class="text-[10px] text-slate-400 mt-0.5">Certifications</p>
          </button>

          <button onclick="app.navigateTo('universities')" class="bg-white p-4 rounded-xl border border-violet-300 hover:border-violet-500 hover:shadow-md transition-all text-center group bg-violet-50/20">
            <div class="w-10 h-10 bg-violet-100 text-violet-700 rounded-lg flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <span class="material-symbols-outlined">school</span>
            </div>
            <h3 class="font-bold text-xs text-slate-800">Universities</h3>
            <p class="text-[10px] text-violet-600 font-semibold mt-0.5">2027 Applications</p>
          </button>
        </div>
      </section>

      <!-- Featured Opportunities Grid -->
      <section class="mb-12">
        <div class="flex justify-between items-center mb-6">
          <div>
            <h2 class="font-headline text-xl font-bold text-primary">Featured Vacancies & Verified Openings</h2>
            <p class="text-xs text-slate-500 font-lato">100% Direct Application Links</p>
          </div>
          <button onclick="app.navigateTo('all')" class="text-xs font-bold text-secondary hover:underline">View All Opportunities →</button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          ${featured.map(opp => this.renderOpportunityCard(opp)).join('')}
        </div>
      </section>

      <!-- ATS CV Builder + Talent Pool + Universities Callout Banners -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <section class="bg-gradient-to-r from-emerald-900 to-slate-900 text-white rounded-2xl p-6 flex flex-col justify-between shadow-lg">
          <div class="space-y-2 mb-4">
            <span class="bg-emerald-500/20 text-emerald-300 text-[10px] font-lato font-bold px-2.5 py-1 rounded border border-emerald-500/30">
              SHOMA ATS PERIPHERAL TOOL
            </span>
            <h3 class="font-headline text-xl font-bold">Build an ATS-Proof Curriculum Vitae</h3>
            <p class="text-xs text-slate-300 leading-relaxed">
              Generate ATS-compliant CVs tailored for South African recruiters and top employer portal submissions.
            </p>
          </div>
          <div>
            <button onclick="app.navigateTo('ats-cv')" class="w-full sm:w-auto bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-6 py-2.5 rounded-lg transition-all shadow-md">
              Launch ATS CV Builder
            </button>
          </div>
        </section>

        <section class="bg-gradient-to-r from-indigo-950 via-slate-900 to-primary text-white rounded-2xl p-6 flex flex-col justify-between shadow-lg border border-indigo-900/50">
          <div class="space-y-2 mb-4">
            <span class="bg-indigo-500/20 text-indigo-300 text-[10px] font-lato font-bold px-2.5 py-1 rounded border border-indigo-500/30 uppercase tracking-wider">
              2026 SARPORT TALENT POOL
            </span>
            <h3 class="font-headline text-xl font-bold">Upload CV for Future Opportunities</h3>
            <p class="text-xs text-slate-300 leading-relaxed">
              Submit your CV document to be considered for unadvertised SETA learnerships, graduate programs, and new positions.
            </p>
          </div>
          <div>
            <button onclick="app.navigateTo('talent-pool')" class="w-full sm:w-auto bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs px-6 py-2.5 rounded-lg transition-all shadow-md flex items-center justify-center gap-1.5">
              <span class="material-symbols-outlined text-base">upload_file</span> Join Talent Pool
            </button>
          </div>
        </section>

        <section class="bg-gradient-to-br from-violet-950 via-purple-900 to-fuchsia-950 text-white rounded-2xl p-6 flex flex-col justify-between shadow-lg border border-violet-800/50">
          <div class="space-y-2 mb-4">
            <span class="bg-violet-500/20 text-violet-300 text-[10px] font-lato font-bold px-2.5 py-1 rounded border border-violet-500/30 uppercase tracking-wider">
              🎓 2027 APPLICATIONS OPEN
            </span>
            <h3 class="font-headline text-xl font-bold">University & College Applications</h3>
            <p class="text-xs text-slate-300 leading-relaxed">
              Apply to SA universities & TVET colleges. Get NSFAS guidance, deadline alerts, and step-by-step application help.
            </p>
          </div>
          <div>
            <button onclick="app.navigateTo('universities')" class="w-full sm:w-auto bg-violet-500 hover:bg-violet-400 text-white font-bold text-xs px-6 py-2.5 rounded-lg transition-all shadow-md flex items-center justify-center gap-1.5">
              <span class="material-symbols-outlined text-base">school</span> Explore Universities
            </button>
          </div>
        </section>
      </div>
    `;
  },

  renderOpportunitiesView() {
    const pageTitles = {
      'graduates': '2026 Graduate Programmes & Graduate Jobs',
      'learnerships': 'SETA Learnerships 2026 (Open)',
      'internships': 'Graduate Internships 2026',
      'wfh': 'Work From Home & Remote Opportunities',
      'no-experience': 'No Experience Jobs (Entry Level)',
      'phanda': 'Phanda Side Hustles & Micro-Gigs',
      'free-courses': 'Free Upskilling Courses & Certificates',
      'bizniss': 'Bizniss Guides, Runner Services & Entrepreneurship Playbooks',
      'search-results': 'Search Results'
    };

    const title = pageTitles[this.currentPage] || 'All Youth Opportunities';

    return `
      ${this.currentPage === 'bizniss' ? `
        <!-- Dedicated Bizniss & Runner Services Spotlight Banner -->
        <div class="bg-gradient-to-br from-amber-950 via-amber-900 to-yellow-950 text-white rounded-2xl p-6 mb-8 shadow-lg border border-amber-800/40 relative overflow-hidden">
          <div class="absolute -right-6 -bottom-6 w-44 h-44 bg-amber-500/10 rounded-full blur-2xl pointer-events-none"></div>
          <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
            <div class="max-w-2xl">
              <div class="flex flex-wrap items-center gap-2 mb-2">
                <span class="bg-amber-500/20 text-amber-300 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-amber-400/30 flex items-center gap-1">
                  <span class="material-symbols-outlined text-xs">local_shipping</span> Runner Services & Distance Sourcing
                </span>
                <span class="bg-yellow-400/20 text-yellow-300 text-[10px] font-bold px-2.5 py-1 rounded-full border border-yellow-400/30">
                  Bizniss Playbooks
                </span>
              </div>
              <h2 class="font-headline text-2xl font-extrabold text-white mb-2">
                Stock Sourcing Runner Services <span class="text-amber-300">& Business Playbooks</span>
              </h2>
              <p class="text-xs text-amber-100/90 leading-relaxed">
                Connect with or become a <strong>Stock Procurement Runner</strong>! Assisting traders, spaza owners, and township entrepreneurs who are far away from city wholesale hubs (Joburg CBD, Marabastad, Makro, Dragon City, Durban Markets) to source, purchase, package, and transport stock directly to their storefronts.
              </p>
            </div>
            
            <div class="flex flex-wrap md:flex-col gap-2 shrink-0 w-full md:w-auto">
              <button onclick="app.fetchOpportunities('bizniss', 'runner').then(() => app.render())" 
                class="bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold px-4 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-md">
                <span class="material-symbols-outlined text-sm">directions_run</span> Filter Runner Services
              </button>
              <button onclick="app.fetchOpportunities('bizniss', '').then(() => app.render())" 
                class="bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-2 rounded-xl border border-white/20 transition-all text-center">
                All Bizniss Playbooks
              </button>
            </div>
          </div>

          <!-- Quick Sub-Category Badges -->
          <div class="mt-5 pt-4 border-t border-amber-800/60 flex flex-wrap gap-2 items-center">
            <span class="text-[11px] font-bold text-amber-200 uppercase tracking-wider mr-1">Quick Filters:</span>
            <button onclick="app.fetchOpportunities('bizniss', 'runner').then(() => app.render())" class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold px-3 py-1 rounded-lg border border-amber-500/30 transition-colors flex items-center gap-1">
              🏃 Runner Services
            </button>
            <button onclick="app.fetchOpportunities('bizniss', 'spaza').then(() => app.render())" class="bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-semibold px-3 py-1 rounded-lg border border-amber-500/20 transition-colors">
              🏬 Spaza & Retail
            </button>
            <button onclick="app.fetchOpportunities('bizniss', 'solar').then(() => app.render())" class="bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-semibold px-3 py-1 rounded-lg border border-amber-500/20 transition-colors">
              ☀️ Solar & Tech
            </button>
            <button onclick="app.fetchOpportunities('bizniss', 'cleaning').then(() => app.render())" class="bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-semibold px-3 py-1 rounded-lg border border-amber-500/20 transition-colors">
              🧹 Cleaning & Services
            </button>
          </div>
        </div>
      ` : ''}

      <div class="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-lato font-bold uppercase tracking-wider text-slate-400">Opportunity Portal</span>
            <button onclick="app.syncScrapers()" class="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-300 hover:bg-emerald-200">
              Sync Live Portals
            </button>
          </div>
          <h1 class="font-headline text-2xl font-bold text-primary mt-1">${title}</h1>
          <p class="text-xs text-slate-500">Showing ${this.opportunities.length} open position(s)</p>
        </div>

        <div class="flex gap-2 w-full md:w-auto">
          <input type="text" id="filter-search" oninput="app.fetchOpportunities('${this.currentPage}', this.value).then(() => app.render())" 
            placeholder="Filter list..." class="text-xs rounded-lg border-slate-300 focus:border-secondary focus:ring-0 px-3 py-1.5 w-full md:w-64"/>
        </div>
      </div>

      ${this.opportunities.length === 0 ? `
        <div class="bg-white p-12 text-center rounded-xl border border-slate-200 my-8">
          <span class="material-symbols-outlined text-4xl text-slate-300 mb-2">search_off</span>
          <h3 class="font-bold text-slate-700 text-sm">No opportunities match your filter</h3>
          <p class="text-xs text-slate-400 mt-1">Try clicking 'Sync Live Portals' above or search for alternative keywords.</p>
        </div>
      ` : `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          ${this.opportunities.map(opp => this.renderOpportunityCard(opp)).join('')}
        </div>
      `}
    `;
  },

  renderOpportunityCard(opp) {
    const isSaved = this.savedOpportunities.includes(opp.id);
    const isExternal = Boolean(opp.externalApplyUrl);
    const isRunnerService = (opp.tags || []).includes('Runner Services') || (opp.title || '').includes('Runner Services');

    return `
      <div class="opportunity-card bg-white rounded-xl p-5 border border-slate-200 flex flex-col justify-between relative shadow-sm hover:shadow-md transition-shadow">
        <div>
          <div class="flex justify-between items-start mb-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="bg-blue-50 text-secondary text-[10px] font-bold font-lato px-2.5 py-1 rounded uppercase tracking-wider">
                ${opp.category}
              </span>
              ${isRunnerService ? `
                <span class="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold font-lato px-2.5 py-1 rounded uppercase tracking-wider flex items-center gap-1">
                  <span class="material-symbols-outlined text-[12px]">directions_run</span> Runner Services
                </span>
              ` : ''}
            </div>

            <button onclick="app.toggleBookmark('${opp.id}')" class="text-slate-400 hover:text-amber-500 transition-colors">
              <span class="material-symbols-outlined text-lg">${isSaved ? 'bookmark_added' : 'bookmark_add'}</span>
            </button>
          </div>

          <h3 class="font-headline font-bold text-base text-primary mb-1">${opp.title}</h3>
          <p class="text-xs font-semibold text-slate-600 mb-3 flex items-center gap-1">
            <span class="material-symbols-outlined text-xs text-slate-400">domain</span>
            ${opp.organization} • <span class="text-slate-500 font-normal">${opp.location}</span>
          </p>

          <p class="text-xs text-slate-600 line-clamp-2 leading-relaxed mb-4">
            ${opp.description}
          </p>

          <div class="flex flex-wrap gap-1.5 mb-4">
            ${(opp.tags || []).filter(t => !['HireSava', 'Graduates24', 'Cherry Assistant', 'YouthSpace', 'FirstJobly'].includes(t)).map(t => `<span class="bg-slate-100 text-slate-600 text-[10px] px-2 py-0.5 rounded font-medium">${t}</span>`).join('')}
          </div>
        </div>

        <div class="pt-3 border-t border-slate-100 flex items-center justify-between">
          <div>
            <span class="text-[10px] text-slate-400 block font-lato">COMPENSATION / STIPEND</span>
            <span class="text-xs font-bold text-slate-800 font-lato">${this.formatStipendInZar(opp.stipend)}</span>
          </div>

          <div>
            ${isExternal ? `
              <a href="${opp.externalApplyUrl}" target="_blank" onclick="app.recordExternalClick('${opp.id}')" 
                class="bg-primary hover:bg-secondary text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm">
                Apply <span class="material-symbols-outlined text-xs">arrow_outward</span>
              </a>
            ` : `
              <button onclick="app.openApplyModal('${opp.id}')" class="bg-primary hover:bg-secondary text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors">
                Apply
              </button>
            `}
          </div>
        </div>
      </div>
    `;
  },

  async recordExternalClick(id) {
    try {
      await fetch(`/api/opportunities/${id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicantName: "Portal Visitor", notes: "Direct link click" })
      });
    } catch (err) {
      console.error(err);
    }
  },

  // --- LEGAL COMPLIANCE MODAL & TERMS OF SERVICE ---
  openLegalModal(tab = 'tos') {
    this.currentLegalTab = tab;
    this.switchLegalTab(tab);
    document.getElementById('legal-modal').classList.remove('hidden');
  },

  closeLegalModal() {
    document.getElementById('legal-modal').classList.add('hidden');
  },

  switchLegalTab(tab) {
    this.currentLegalTab = tab;
    
    // Reset active tab button styles
    const tosBtn = document.getElementById('legal-tab-tos');
    const privBtn = document.getElementById('legal-tab-privacy');
    const rightsBtn = document.getElementById('legal-tab-rights');
    
    [tosBtn, privBtn, rightsBtn].forEach(b => {
      if (b) {
        b.className = "px-4 py-2 rounded-lg text-slate-600 hover:text-primary font-bold";
      }
    });

    const activeBtn = document.getElementById(`legal-tab-${tab}`);
    if (activeBtn) {
      activeBtn.className = "px-4 py-2 rounded-lg bg-white shadow text-primary font-bold border border-slate-200";
    }

    const contentDiv = document.getElementById('legal-modal-content');
    if (!contentDiv) return;

    if (tab === 'tos') {
      contentDiv.innerHTML = `
        <div class="space-y-4">
          <div class="bg-blue-50 border-l-4 border-blue-600 p-3 rounded text-blue-900 font-medium">
            <strong>TERMS OF SERVICE FOR SHOMA WEBSITE</strong><br/>
            Last Updated: July 2026
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">1. Acceptance of Terms</h4>
            <p>By accessing, registering on, or using the SHOMA WEBSITE ("Platform", "we", "us", or "our"), you ("User", "Job Seeker", or "Employer") agree to be bound by these Terms of Service. If you do not agree to these terms, you may not use the Platform.</p>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">2. Nature of Service</h4>
            <p>SHOMA WEBSITE acts as an intermediary job matching platform connecting Job Seekers with prospective Employers.</p>
            <p>SHOMA WEBSITE does not act as an employment agency, headhunter, or employer. We do not guarantee employment for Job Seekers or candidate placement for Employers.</p>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">3. Account Registration & Security</h4>
            <ul class="list-disc pl-5 space-y-1">
              <li><strong>Eligibility:</strong> Users must be at least 18 years old or have reached legal capacity to register.</li>
              <li><strong>Accuracy:</strong> You warrant that all information provided during registration (including CVs, qualifications, and company details) is truthful and accurate.</li>
              <li><strong>Credentials:</strong> You are responsible for keeping your account credentials confidential and for all activities that occur under your account.</li>
            </ul>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">4. User Conduct & Acceptable Use</h4>
            <p class="mb-1 font-semibold">You agree NOT to:</p>
            <ul class="list-disc pl-5 space-y-1">
              <li>Post false, misleading, fraudulent, or deceptive job listings or candidate profiles.</li>
              <li>Request upfront payments or application fees from Job Seekers.</li>
              <li>Scrape, harvest, or extract data/CVs from the Platform using automated tools without written authorization.</li>
              <li>Upload malicious code, viruses, or attempt to compromise Platform infrastructure.</li>
            </ul>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">5. Intellectual Property</h4>
            <p>All content on SHOMA WEBSITE (including branding, UI/UX design, software code, and logos) belongs to SHOMA WEBSITE or its licensors. Users retain ownership of their uploaded content (e.g., CVs, job descriptions) but grant SHOMA WEBSITE a non-exclusive, worldwide license to host, display, and transmit that content for platform functionality.</p>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">6. Limitation of Liability & Indemnity</h4>
            <p>To the maximum extent permitted by South African law, SHOMA WEBSITE is provided on an "AS IS" and "AS AVAILABLE" basis without warranties of any kind. We are not liable for direct, indirect, or consequential damages resulting from employment disputes, fraudulent job posts by third parties, or service outages.</p>
          </div>
        </div>
      `;
    } else if (tab === 'privacy') {
      contentDiv.innerHTML = `
        <div class="space-y-4">
          <div class="bg-emerald-50 border-l-4 border-emerald-600 p-3 rounded text-emerald-900 font-medium">
            <strong>PART 2: PRIVACY POLICY & POPIA COMPLIANCE STATEMENT</strong><br/>
            This policy complies with the Protection of Personal Information Act 4 of 2013 (POPIA).
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">1. Information We Collect</h4>
            <p class="mb-1 font-semibold">We collect and process the following personal information:</p>
            <ul class="list-disc pl-5 space-y-1">
              <li><strong>Job Seekers:</strong> Name, surname, ID/passport number, contact details (email, phone, address), employment history, educational qualifications, CV uploads, skill assessments, and salary expectations.</li>
              <li><strong>Employers & Recruiters:</strong> Business name, registration details, company contact person, email, physical address, and billing/payment details.</li>
              <li><strong>Technical & Usage Data:</strong> IP address, browser type, device information, and interaction logs collected via cookies and analytics.</li>
            </ul>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">2. Purpose and Lawful Basis for Data Processing</h4>
            <p class="mb-1 font-semibold">We process personal data based on Consent, Contractual Necessity, or Legitimate Business Interests:</p>
            <ul class="list-disc pl-5 space-y-1">
              <li><strong>To facilitate job applications:</strong> Presenting Candidate profiles and CVs to registered Employers.</li>
              <li><strong>Communication:</strong> Sending job alerts, platform updates, and transactional communications.</li>
              <li><strong>Account Verification:</strong> Preventing spam, fraud, and unverified postings.</li>
              <li><strong>Legal Obligations:</strong> Complying with statutory requirements in South Africa.</li>
            </ul>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">3. How We Store, Share, and Protect Data</h4>
            <div class="space-y-2">
              <div>
                <strong>A. Data Sharing:</strong>
                <p>With Employers: When a Job Seeker applies for a job or opts into the public curriculum vitae database, their profile/CV becomes visible to verified Employers.</p>
                <p>With Service Providers (Operators): We share data with secure third-party infrastructure providers (e.g., cloud hosting, email service providers, database backup systems) under strict confidentiality agreements.</p>
                <p>Legal Authorities: When required by law or court order.</p>
              </div>
              <div>
                <strong>B. Storage & Cross-Border Transfers:</strong>
                <p>Data is stored securely in encrypted cloud environments. If personal data is transferred or hosted outside of South Africa, we ensure the receiving party is bound by laws or contracts offering equivalent data protection under POPIA Section 72.</p>
              </div>
              <div>
                <strong>C. Technical Safeguards:</strong>
                <p>SSL/TLS encryption for all data in transit; database encryption for sensitive fields. Access control limits data visibility solely to authorized personnel.</p>
              </div>
            </div>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">4. Data Retention Period</h4>
            <ul class="list-disc pl-5 space-y-1">
              <li><strong>Active Accounts:</strong> We retain your data for as long as your account is active.</li>
              <li><strong>Inactive Profiles:</strong> CVs and candidate profiles inactive for more than 24 months will be archived or permanently deleted following a notification email.</li>
              <li><strong>Billing/Transaction Data:</strong> Retained for statutory periods required by SARS and commercial laws.</li>
            </ul>
          </div>
        </div>
      `;
    } else if (tab === 'rights') {
      contentDiv.innerHTML = `
        <div class="space-y-4">
          <div class="bg-amber-50 border-l-4 border-amber-600 p-3 rounded text-amber-900 font-medium">
            <strong>PART 3: YOUR LEGAL RIGHTS & CONTACTS UNDER POPIA</strong>
          </div>

          <div>
            <h4 class="font-bold text-sm text-primary mb-1">1. Data Subject Rights under POPIA</h4>
            <p class="mb-1 font-semibold">You have the following rights regarding your personal data:</p>
            <ul class="list-disc pl-5 space-y-1">
              <li><strong>Access:</strong> Request a copy of the personal information we hold about you.</li>
              <li><strong>Correction/Rectification:</strong> Update or correct inaccurate details.</li>
              <li><strong>Deletion ("Right to be Forgotten"):</strong> Request deletion of your profile and personal data.</li>
              <li><strong>Objection:</strong> Object to processing based on legitimate interests or opt out of direct marketing at any time.</li>
            </ul>
          </div>

          <div class="bg-slate-100 p-4 rounded-lg border border-slate-300 space-y-2">
            <h4 class="font-bold text-sm text-primary border-b pb-1">2. Information Officer Contact Details</h4>
            <p>For data privacy inquiries, deletion requests, or POPIA complaints:</p>
            <div class="font-lato text-[11px] space-y-0.5">
              <div><strong>Company:</strong> SHOMA WEBSITE (Myceller Holdings)</div>
              <div><strong>Attention:</strong> Information Officer</div>
              <div><strong>Email:</strong> privacy@shoma.co.za / info@myceller.co.za</div>
              <div><strong>Address:</strong> Gauteng, South Africa</div>
            </div>
            <p class="pt-2 text-slate-500">If you feel your privacy rights are violated, you also have the right to lodge a complaint with the South African Information Regulator at <strong>inquiries@inforegulator.org.za</strong>.</p>
          </div>
        </div>
      `;
    }
  },

  renderAtsCvView() {
    const cv = this.userCv || {};

    return `
      <div class="mb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span class="text-[10px] font-lato font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
            SHOMA ATS PERIPHERAL
          </span>
          <h1 class="font-headline text-2xl font-bold text-primary mt-1">ATS CV Builder & Optimization Engine</h1>
          <p class="text-xs text-slate-500">Live curriculum vitae generator with automated ATS keyword compatibility scoring</p>
        </div>

        <div class="flex gap-2">
          <button onclick="window.print()" class="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1">
            <span class="material-symbols-outlined text-sm">print</span> Print / Export PDF
          </button>
          <button onclick="app.exportCvJson()" class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1">
            <span class="material-symbols-outlined text-sm">download</span> Save JSON
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- CV Form Inputs (5 Cols) -->
        <div class="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4 max-h-[800px] overflow-y-auto custom-scrollbar">
          <h3 class="font-bold text-sm text-primary border-b pb-2 flex items-center gap-1.5">
            <span class="material-symbols-outlined text-sm text-secondary">edit_note</span> Edit Curriculum Vitae Content
          </h3>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input type="text" id="cv-fullName" value="${cv.fullName || ''}" oninput="app.updateCvField('fullName', this.value)" class="w-full text-xs rounded border-slate-300"/>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Email</label>
              <input type="email" id="cv-email" value="${cv.email || ''}" oninput="app.updateCvField('email', this.value)" class="w-full text-xs rounded border-slate-300"/>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Phone</label>
              <input type="text" id="cv-phone" value="${cv.phone || ''}" oninput="app.updateCvField('phone', this.value)" class="w-full text-xs rounded border-slate-300"/>
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Target Job Title</label>
            <input type="text" id="cv-jobTitle" value="${cv.jobTitle || ''}" oninput="app.updateCvField('jobTitle', this.value)" class="w-full text-xs rounded border-slate-300"/>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Professional Summary</label>
            <textarea id="cv-summary" rows="3" oninput="app.updateCvField('summary', this.value)" class="w-full text-xs rounded border-slate-300">${cv.summary || ''}</textarea>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Skills (comma separated)</label>
            <input type="text" id="cv-skills" value="${(cv.skills || []).join(', ')}" onchange="app.updateCvSkills(this.value)" class="w-full text-xs rounded border-slate-300"/>
          </div>

          <div class="pt-2 border-t">
            <label class="block text-xs font-bold text-slate-700 mb-1">Target Job Keywords for ATS Check</label>
            <input type="text" id="target-keywords-input" value="javascript, developer, html, css, node.js, sql" oninput="app.calculateAtsScoreLive()" class="w-full text-xs rounded border-emerald-300 bg-emerald-50/50"/>
            <span class="text-[10px] text-slate-400">Separate keywords with commas to score your CV match.</span>
          </div>
        </div>

        <!-- Live Preview & ATS Meter (7 Cols) -->
        <div class="lg:col-span-7 space-y-4">
          <!-- ATS Score Meter -->
          <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Live Evaluation</span>
              <h4 class="font-bold text-sm text-primary" id="ats-grade-text">Evaluating...</h4>
              <div id="ats-suggestions-box" class="text-[11px] text-slate-500 mt-1 space-y-0.5"></div>
            </div>

            <div class="flex items-center gap-3">
              <div class="text-right">
                <span class="text-2xl font-extrabold text-secondary font-lato" id="ats-score-num">0</span>
                <span class="text-xs text-slate-400 font-lato">/100</span>
              </div>
            </div>
          </div>

          <!-- Template Selector Tabs -->
          <div class="flex items-center gap-2 bg-slate-200 p-1 rounded-lg">
            <button onclick="app.switchTemplate('ats-modern')" class="template-tab flex-1 py-1.5 text-xs font-bold rounded ${this.selectedTemplate === 'ats-modern' ? 'bg-white shadow text-primary' : 'text-slate-600'}">
              ATS Modern Hybrid
            </button>
            <button onclick="app.switchTemplate('ats-classic')" class="template-tab flex-1 py-1.5 text-xs font-bold rounded ${this.selectedTemplate === 'ats-classic' ? 'bg-white shadow text-primary' : 'text-slate-600'}">
              ATS Classic
            </button>
            <button onclick="app.switchTemplate('ats-density')" class="template-tab flex-1 py-1.5 text-xs font-bold rounded ${this.selectedTemplate === 'ats-density' ? 'bg-white shadow text-primary' : 'text-slate-600'}">
              ATS High Density
            </button>
          </div>

          <!-- Template Live Output Area -->
          <div id="cv-live-preview">
            ${this.renderTemplateOutput()}
          </div>
        </div>
      </div>
    `;
  },

  renderTemplateOutput() {
    if (this.selectedTemplate === 'ats-classic') {
      return CvTemplates.renderClassic(this.userCv || {});
    } else if (this.selectedTemplate === 'ats-density') {
      return CvTemplates.renderHighDensity(this.userCv || {});
    } else {
      return CvTemplates.renderModernHybrid(this.userCv || {});
    }
  },

  switchTemplate(tpl) {
    this.selectedTemplate = tpl;
    this.render();
  },

  updateCvField(field, val) {
    if (!this.userCv) this.userCv = {};
    this.userCv[field] = val;
    document.getElementById('cv-live-preview').innerHTML = this.renderTemplateOutput();
    this.calculateAtsScoreLive();
    this.saveCvDebounced();
  },

  updateCvSkills(skillsStr) {
    if (!this.userCv) this.userCv = {};
    this.userCv.skills = skillsStr.split(',').map(s => s.trim()).filter(Boolean);
    document.getElementById('cv-live-preview').innerHTML = this.renderTemplateOutput();
    this.calculateAtsScoreLive();
    this.saveCvDebounced();
  },

  saveCvDebounced() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(async () => {
      await fetch('/api/ats/cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.userCv)
      });
    }, 1000);
  },

  async calculateAtsScoreLive() {
    const input = document.getElementById('target-keywords-input');
    const keywords = input ? input.value.split(',').map(k => k.trim()).filter(Boolean) : [];

    try {
      const res = await fetch('/api/ats/calculate-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cvData: this.userCv, targetKeywords: keywords })
      });
      const data = await res.json();

      const scoreNum = document.getElementById('ats-score-num');
      const gradeText = document.getElementById('ats-grade-text');
      const suggBox = document.getElementById('ats-suggestions-box');

      if (scoreNum) scoreNum.innerText = data.totalScore;
      if (gradeText) gradeText.innerText = data.grade;
      if (suggBox) {
        suggBox.innerHTML = (data.suggestions || []).map(s => `<div>• ${s}</div>`).join('');
      }
    } catch (err) {
      console.error("Live ATS calculation error:", err);
    }
  },

  exportCvJson() {
    const jsonStr = JSON.stringify(this.userCv, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(this.userCv?.fullName || 'SPANE_CV').replace(/\s+/g, '_')}_ATS_Curriculum_Vitae.json`;
    a.click();
  },

  // --- TALENT POOL & CV UPLOAD VIEW ---
  renderTalentPoolView() {
    const submission = this.user?.talentPoolSubmission || null;

    return `
      <!-- Hero Header -->
      <div class="mb-8 bg-gradient-to-r from-slate-900 via-indigo-950 to-primary text-white p-6 sm:p-8 rounded-2xl shadow-lg border border-indigo-900/50">
        <div class="max-w-3xl">
          <span class="bg-indigo-500/20 text-indigo-300 text-[10px] font-lato font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-indigo-500/30">
            2026 SARPORT YOUTH TALENT POOL
          </span>
          <h1 class="font-headline text-2xl sm:text-4xl font-extrabold tracking-tight mt-3 mb-2">
            Upload Your CV for Future Opportunities
          </h1>
          <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Get discovered by South African recruiters, hiring managers, and SETA learnership coordinators. When new vacancies, graduate programmes, or remote positions open, candidates in our talent pool are matched first.
          </p>
        </div>
      </div>

      ${submission ? `
        <!-- Submission Status Banner -->
        <div class="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-6 mb-8 shadow-sm">
          <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 bg-emerald-500 text-white rounded-xl flex items-center justify-center font-bold shadow-md shrink-0 mt-0.5">
                <span class="material-symbols-outlined text-2xl">verified</span>
              </div>
              <div>
                <span class="bg-emerald-200 text-emerald-900 text-[10px] font-bold px-2 py-0.5 rounded font-lato">
                  REGISTRATION ACTIVE
                </span>
                <h3 class="font-headline font-bold text-base text-slate-900 mt-1">
                  You are registered in the Sarport Talent Pool!
                </h3>
                <p class="text-xs text-slate-600">
                  Registered as <strong>${submission.fullName}</strong> (${submission.email}) for <strong>${submission.industry}</strong>.
                </p>
                <div class="flex flex-wrap gap-2 text-[11px] text-slate-500 font-lato mt-2">
                  <span>Location: ${submission.location}</span>
                  <span>Qualification: ${submission.qualification}</span>
                  <span>Experience: ${submission.experience}</span>
                  <span>File: ${submission.fileName || 'Attached CV'}</span>
                </div>
              </div>
            </div>

            <button onclick="app.resetTalentPoolForm()" class="bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold px-4 py-2 rounded-lg border border-slate-300 transition-colors shadow-sm whitespace-nowrap">
              Update / Replace CV
            </button>
          </div>
        </div>
      ` : ''}

      <!-- Form Container -->
      <div id="talent-pool-form-container" class="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <!-- Left Side: CV File Drag & Drop (5 Cols) -->
        <div class="lg:col-span-5 space-y-6">
          <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 class="font-headline font-bold text-base text-primary flex items-center gap-2">
                <span class="material-symbols-outlined text-indigo-600">cloud_upload</span> Attach Curriculum Vitae
              </h3>
              <span class="text-[10px] font-lato text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">PDF, DOC, DOCX • Max 4MB</span>
            </div>

            <!-- Upload Drop Area -->
            <div id="cv-drop-zone" 
              ondragover="app.handleCvDragOver(event)" 
              ondragleave="app.handleCvDragLeave(event)" 
              ondrop="app.handleCvDrop(event)" 
              onclick="document.getElementById('talent-pool-cv-file').click()"
              class="border-2 border-dashed border-indigo-200 hover:border-indigo-500 bg-indigo-50/40 hover:bg-indigo-50/80 rounded-xl p-6 text-center cursor-pointer transition-all">
              
              <input type="file" id="talent-pool-cv-file" accept=".pdf,.doc,.docx" class="hidden" onchange="app.handleCvFileSelected(event)"/>
              
              <div class="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-3">
                <span class="material-symbols-outlined text-2xl">upload_file</span>
              </div>
              <p class="text-xs font-bold text-slate-800 mb-1">Click to select file or drag & drop</p>
              <p class="text-[11px] text-slate-500">Supports PDF (.pdf) or Word (.doc, .docx) up to 4MB max</p>
            </div>

            <!-- File Preview Card -->
            <div id="cv-file-preview-card" class="hidden bg-slate-50 p-4 rounded-xl border border-indigo-200">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-3 overflow-hidden">
                  <div class="w-9 h-9 bg-indigo-600 text-white rounded-lg flex items-center justify-center font-bold text-xs shrink-0">
                    <span class="material-symbols-outlined text-lg">description</span>
                  </div>
                  <div class="truncate">
                    <h4 id="preview-file-name" class="font-bold text-xs text-slate-800 truncate">cv_document.pdf</h4>
                    <span id="preview-file-size" class="text-[10px] text-slate-400 font-lato">0 KB</span>
                  </div>
                </div>

                <button type="button" onclick="app.removeSelectedCvFile()" class="text-rose-500 hover:text-rose-700 text-xs font-bold p-1 rounded">
                  <span class="material-symbols-outlined text-lg">cancel</span>
                </button>
              </div>
            </div>

            <!-- Talent Pool Benefits Card -->
            <div class="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 space-y-2 text-xs text-slate-600">
              <div class="font-bold text-indigo-950 flex items-center gap-1.5">
                <span class="material-symbols-outlined text-indigo-600 text-base">verified_user</span> Why Join the Talent Pool?
              </div>
              <ul class="space-y-1 text-[11px] list-disc pl-4 text-slate-600">
                <li>Direct matching for unadvertised SETA learnerships & graduate roles</li>
                <li>Priority alerts when opportunities match your location and field</li>
                <li>POPIA compliant storage: Your data is protected and never sold</li>
              </ul>
            </div>
          </div>
        </div>

        <!-- Right Side: Candidate Profile Form (7 Cols) -->
        <div class="lg:col-span-7">
          <form onsubmit="app.submitTalentPoolCv(event)" class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 class="font-headline font-bold text-base text-primary border-b border-slate-100 pb-3 flex items-center gap-2">
              <span class="material-symbols-outlined text-indigo-600">person_search</span> Candidate Profile & Preferences
            </h3>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                <input type="text" id="tp-fullName" required value="${this.user?.name || 'Sipho Dlamini'}" placeholder="e.g. Sipho Dlamini" class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0"/>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Email Address *</label>
                <input type="email" id="tp-email" required value="${this.user?.email || 'sipho@spane.co.za'}" placeholder="sipho@example.co.za" class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0"/>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Phone / WhatsApp Number *</label>
                <input type="tel" id="tp-phone" required value="${this.user?.phone || '0712345678'}" placeholder="e.g. 0712345678" class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0"/>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Province / Preferred Location *</label>
                <select id="tp-location" required class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0 bg-white">
                  <option value="Gauteng, South Africa">Gauteng (Johannesburg / Pretoria)</option>
                  <option value="Western Cape, South Africa">Western Cape (Cape Town)</option>
                  <option value="KwaZulu-Natal, South Africa">KwaZulu-Natal (Durban / PMB)</option>
                  <option value="Limpopo, South Africa">Limpopo (Polokwane / Mokopane)</option>
                  <option value="Mpumalanga, South Africa">Mpumalanga (Mbombela / Witbank)</option>
                  <option value="Eastern Cape, South Africa">Eastern Cape (Gqeberha / East London)</option>
                  <option value="Free State, South Africa">Free State (Bloemfontein)</option>
                  <option value="North West, South Africa">North West (Rustenburg / Mahikeng)</option>
                  <option value="Northern Cape, South Africa">Northern Cape (Kimberley)</option>
                  <option value="Remote / Work From Home">Remote / Work From Home</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Primary Industry Interest *</label>
                <select id="tp-industry" required class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0 bg-white">
                  <option value="IT & Software Development">Information Technology & Software</option>
                  <option value="General Workers & Mining">General Work, Mining & Operational</option>
                  <option value="SETA Learnerships & Internships">SETA Learnership & Graduate Programmes</option>
                  <option value="Administration & Office Support">Administration & Office Support</option>
                  <option value="Finance & Insurance">Finance, Banking & Insurance</option>
                  <option value="Retail & Customer Care">Retail, Sales & Call Centre</option>
                  <option value="Logistics & Supply Chain">Logistics, Transport & Warehousing</option>
                  <option value="Engineering & Artisans">Engineering, Electrical & Construction</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Highest Qualification Level *</label>
                <select id="tp-qualification" required class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0 bg-white">
                  <option value="Matric / Grade 12 Certificate">Matric / Grade 12 Certificate</option>
                  <option value="Higher Certificate / NQF Level 5">Higher Certificate / NQF Level 5</option>
                  <option value="National Diploma / NQF Level 6">National Diploma / NQF Level 6</option>
                  <option value="Bachelor's Degree / NQF Level 7">Bachelor's Degree / NQF Level 7</option>
                  <option value="Honours / Master's / Postgraduate">Honours / Master's / Postgraduate</option>
                  <option value="TVET / N-Diploma / Artisan Trade">TVET / N-Diploma / Trade Certificate</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Years of Work Experience *</label>
                <select id="tp-experience" required class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0 bg-white">
                  <option value="Entry-Level / No Experience">Entry-Level / No Experience</option>
                  <option value="0 - 1 Year Experience">0 - 1 Year Experience</option>
                  <option value="1 - 3 Years Experience">1 - 3 Years Experience</option>
                  <option value="3+ Years Experience">3+ Years Experience</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Availability / Notice Period *</label>
                <select id="tp-availability" required class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0 bg-white">
                  <option value="Immediately Available">Immediately Available</option>
                  <option value="1 Week Notice">1 Week Notice</option>
                  <option value="2 Weeks Notice">2 Weeks Notice</option>
                  <option value="1 Month Notice">1 Month Notice</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Brief Cover Note / Key Skills</label>
              <textarea id="tp-notes" rows="3" placeholder="Describe your key strengths, certifications, or desired roles..." class="w-full text-xs rounded-lg border-slate-300 px-3 py-2 focus:border-indigo-500 focus:ring-0"></textarea>
            </div>

            <!-- POPIA Compliance Checkbox -->
            <div class="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <label class="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700 font-medium">
                <input type="checkbox" id="tp-popiaConsent" required checked class="mt-0.5 rounded text-indigo-600 focus:ring-0"/>
                <span>
                  <strong>POPIA Talent Pool Consent:</strong> I agree to store my CV and candidate details in the Moshomo Youth Talent Pool to be contacted for future employment, learnership, and training opportunities in accordance with POPIA Act 4 of 2013.
                </span>
              </label>
            </div>

            <button type="submit" id="tp-submit-btn" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 mt-4">
              <span class="material-symbols-outlined text-sm">send</span> Submit CV to Talent Pool
            </button>
          </form>
        </div>
      </div>
    `;
  },

  handleCvDragOver(e) {
    e.preventDefault();
    const dropZone = document.getElementById('cv-drop-zone');
    if (dropZone) dropZone.classList.add('border-indigo-600', 'bg-indigo-100/50');
  },

  handleCvDragLeave(e) {
    e.preventDefault();
    const dropZone = document.getElementById('cv-drop-zone');
    if (dropZone) dropZone.classList.remove('border-indigo-600', 'bg-indigo-100/50');
  },

  handleCvDrop(e) {
    e.preventDefault();
    this.handleCvDragLeave(e);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      this.processCvFile(e.dataTransfer.files[0]);
    }
  },

  handleCvFileSelected(e) {
    if (e.target.files && e.target.files.length > 0) {
      this.processCvFile(e.target.files[0]);
    }
  },

  processCvFile(file) {
    if (!file) return;

    // 1. Strict File Extension Check (.pdf, .doc, .docx)
    const allowedExts = ['.pdf', '.doc', '.docx'];
    const fileExt = '.' + (file.name.split('.').pop() || '').toLowerCase();

    if (!allowedExts.includes(fileExt)) {
      alert(`Security Violation: Invalid file type '${fileExt}'. Only PDF (.pdf) and Word documents (.doc, .docx) are permitted.`);
      this.removeSelectedCvFile();
      return;
    }

    // 2. Strict 4MB File Size Limit Check
    const maxBytes = 4 * 1024 * 1024; // 4MB
    if (file.size > maxBytes) {
      const actualMb = (file.size / (1024 * 1024)).toFixed(2);
      alert(`File Size Exceeded: Your file is ${actualMb}MB. Maximum permitted size is 4MB.`);
      this.removeSelectedCvFile();
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      this.talentPoolFile = {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        fileData: e.target.result
      };

      const nameEl = document.getElementById('preview-file-name');
      const sizeEl = document.getElementById('preview-file-size');
      const previewCard = document.getElementById('cv-file-preview-card');

      if (nameEl) nameEl.innerText = file.name;
      if (sizeEl) sizeEl.innerText = `${(file.size / 1024).toFixed(1)} KB`;
      if (previewCard) previewCard.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  },

  removeSelectedCvFile() {
    this.talentPoolFile = null;
    const fileInput = document.getElementById('talent-pool-cv-file');
    const previewCard = document.getElementById('cv-file-preview-card');
    if (fileInput) fileInput.value = '';
    if (previewCard) previewCard.classList.add('hidden');
  },

  resetTalentPoolForm() {
    const container = document.getElementById('talent-pool-form-container');
    if (container) {
      container.scrollIntoView({ behavior: 'smooth' });
    }
  },

  async submitTalentPoolCv(e) {
    e.preventDefault();
    const btn = document.getElementById('tp-submit-btn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="material-symbols-outlined text-sm animate-spin">sync</span> Uploading & Registering...`;
    }

    try {
      const fullName = document.getElementById('tp-fullName').value;
      const email = document.getElementById('tp-email').value;
      const phone = document.getElementById('tp-phone').value;
      const location = document.getElementById('tp-location').value;
      const industry = document.getElementById('tp-industry').value;
      const qualification = document.getElementById('tp-qualification').value;
      const experience = document.getElementById('tp-experience').value;
      const availability = document.getElementById('tp-availability').value;
      const notes = document.getElementById('tp-notes').value;
      const popiaConsent = document.getElementById('tp-popiaConsent').checked;

      const payload = {
        fullName,
        email,
        phone,
        location,
        industry,
        qualification,
        experience,
        availability,
        notes,
        popiaConsent,
        fileName: this.talentPoolFile?.fileName || null,
        fileData: this.talentPoolFile?.fileData || null,
        fileType: this.talentPoolFile?.fileType || null
      };

      const res = await fetch('/api/talent-pool/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        throw new Error(data.error || `Upload failed (HTTP ${res.status})`);
      }

      alert(data.message || 'Your CV has been submitted.');
      await this.fetchProfile();
      this.render();
    } catch (err) {
      console.error("Talent pool submission failed:", err);
      alert(`Error submitting CV: ${err.message}`);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<span class="material-symbols-outlined text-sm">send</span> Submit CV to Talent Pool`;
      }
    }
  },

  renderProfileView() {
    const savedList = this.opportunities.filter(o => this.savedOpportunities.includes(o.id));
    const apps = this.user?.applications || [];
    const tp = this.user?.talentPoolSubmission || null;

    return `
      <div class="mb-8">
        <h1 class="font-headline text-2xl font-bold text-primary">Member Dashboard</h1>
        <p class="text-xs text-slate-500">Welcome back, ${this.user?.name || 'Sipho Dlamini'}</p>
      </div>

      <!-- Talent Pool Status Card -->
      <div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm mb-8">
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-indigo-600">badge</span>
              <h3 class="font-bold text-sm text-primary">Talent Pool Registration Status</h3>
            </div>
            <p class="text-xs text-slate-500 mt-0.5">Your profile for future unadvertised job & learnership openings</p>
          </div>

          <button onclick="app.navigateTo('talent-pool')" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs px-4 py-2 rounded-lg border border-indigo-200 transition-colors flex items-center gap-1">
            <span class="material-symbols-outlined text-sm">upload_file</span>
            ${tp ? 'Update CV / Preferences' : 'Register in Talent Pool'}
          </button>
        </div>

        ${tp ? `
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div class="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <span class="text-[10px] text-slate-400 font-lato block">CANDIDATE ID</span>
              <span class="font-bold text-slate-800 font-lato">${tp.id}</span>
            </div>
            <div class="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <span class="text-[10px] text-slate-400 font-lato block">PRIMARY FIELD</span>
              <span class="font-bold text-slate-800">${tp.industry}</span>
            </div>
            <div class="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <span class="text-[10px] text-slate-400 font-lato block">STATUS</span>
              <span class="bg-emerald-100 text-emerald-800 font-bold text-[10px] px-2 py-0.5 rounded font-lato">${tp.status}</span>
            </div>
          </div>
        ` : `
          <div class="text-xs text-slate-500 bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 flex items-center justify-between">
            <span>You haven't uploaded a CV for future opportunities yet. Get matched when new roles open!</span>
            <button onclick="app.navigateTo('talent-pool')" class="font-bold text-indigo-700 hover:underline">Upload Now →</button>
          </div>
        `}
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div>
          <h3 class="font-bold text-sm text-primary mb-4 flex items-center gap-1.5">
            <span class="material-symbols-outlined text-amber-500">bookmark</span> Saved Opportunities (${savedList.length})
          </h3>
          ${savedList.length === 0 ? `
            <div class="bg-white p-6 rounded-xl border border-slate-200 text-center text-xs text-slate-400">
              No saved opportunities yet. Click the bookmark icon on any position to save it.
            </div>
          ` : `
            <div class="space-y-4">
              ${savedList.map(opp => this.renderOpportunityCard(opp)).join('')}
            </div>
          `}
        </div>

        <div>
          <h3 class="font-bold text-sm text-primary mb-4 flex items-center gap-1.5">
            <span class="material-symbols-outlined text-emerald-600">send</span> Application History (${apps.length})
          </h3>
          <div class="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            ${apps.length === 0 ? `
              <div class="p-6 text-center text-xs text-slate-400">No applications submitted yet.</div>
            ` : apps.map(app => `
              <div class="p-4 flex justify-between items-center text-xs">
                <div>
                  <h4 class="font-bold text-slate-800">${app.opportunityTitle || 'Application'}</h4>
                  <span class="text-[10px] text-slate-400 font-lato">${app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : 'Recent'}</span>
                  ${app.externalApplyUrl ? `<div class="text-[10px] text-emerald-600"><a href="${app.externalApplyUrl}" target="_blank">Direct External Link →</a></div>` : ''}
                </div>
                <span class="bg-emerald-50 text-emerald-700 font-bold px-2.5 py-1 rounded border border-emerald-200">
                  ${app.status}
                </span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  },

  openApplyModal(id) {
    const opp = this.opportunities.find(o => o.id === id);
    if (!opp) return;

    this.selectedOpportunityForApply = opp;
    document.getElementById('modal-title').innerText = opp.title;
    document.getElementById('modal-org').innerText = `${opp.organization} • ${opp.location}`;
    document.getElementById('modal-category').innerText = opp.category;
    document.getElementById('modal-details').innerHTML = `
      <p class="text-slate-700">${opp.description}</p>
      <div class="pt-2 font-bold text-slate-800">Requirements:</div>
      <ul class="list-disc pl-4 space-y-0.5 text-slate-600">
        ${(opp.requirements || []).map(r => `<li>${r}</li>`).join('')}
      </ul>
    `;

    document.getElementById('apply-modal').classList.remove('hidden');
  },

  closeApplyModal() {
    document.getElementById('apply-modal').classList.add('hidden');
  },

  async submitApplication(e) {
    e.preventDefault();
    if (!this.selectedOpportunityForApply) return;

    const name = document.getElementById('apply-name').value;
    const email = document.getElementById('apply-email').value;
    const phone = document.getElementById('apply-phone').value;

    try {
      const res = await fetch(`/api/opportunities/${this.selectedOpportunityForApply.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicantName: name, email, phone })
      });
      const data = await res.json();

      this.closeApplyModal();
      alert(data.message);
      await this.fetchProfile();
      this.render();
    } catch (err) {
      console.error("Failed to submit application:", err);
    }
  },

  async toggleBookmark(id) {
    try {
      const res = await fetch(`/api/opportunities/${id}/bookmark`, { method: 'POST' });
      const data = await res.json();
      this.savedOpportunities = data.savedOpportunities;
      this.updateSavedBadge();
      this.render();
    } catch (err) {
      console.error("Failed to toggle bookmark:", err);
    }
  },

  openAuthModal() {
    document.getElementById('auth-modal').classList.remove('hidden');
  },

  closeAuthModal() {
    document.getElementById('auth-modal').classList.add('hidden');
  },

  async handleAuthSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('auth-name').value;
    const email = document.getElementById('auth-email').value;
    const phone = document.getElementById('auth-phone').value;

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone })
      });
      const data = await res.json();
      this.user = data.user;
      this.closeAuthModal();
      alert(`Welcome to SPANE Youth Hub, ${this.user.name}!`);
      this.render();
    } catch (err) {
      console.error("Auth error:", err);
    }
  },

  // ===== UNIVERSITIES & APPLICATIONS SECTION =====

  getApplicationStatus(uni) {
    const now = new Date();
    const openDate = new Date(uni.applicationOpenDate);
    const closeDate = new Date(uni.applicationCloseDate);
    const lateClose = uni.lateApplicationCloseDate ? new Date(uni.lateApplicationCloseDate) : null;

    if (now < openDate) return { label: 'Opening Soon', cssClass: 'status-upcoming', icon: 'schedule' };
    if (now >= openDate && now <= closeDate) return { label: 'Applications Open', cssClass: 'status-open', icon: 'check_circle' };
    if (lateClose && now > closeDate && now <= lateClose) return { label: 'Late Applications', cssClass: 'status-upcoming', icon: 'warning' };
    return { label: 'Closed', cssClass: 'status-closed', icon: 'block' };
  },

  filterUniversities() {
    let filtered = [...this.universities];

    if (this.universityProvinceFilter !== 'all') {
      filtered = filtered.filter(u => u.province === this.universityProvinceFilter);
    }

    if (this.universityTypeFilter !== 'all') {
      filtered = filtered.filter(u => u.type === this.universityTypeFilter);
    }

    if (this.universitySearchQuery) {
      const q = this.universitySearchQuery.toLowerCase();
      filtered = filtered.filter(u =>
        u.name.toLowerCase().includes(q) ||
        u.shortName.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.province.toLowerCase().includes(q) ||
        (u.popularProgrammes || []).some(p => p.toLowerCase().includes(q))
      );
    }

    return filtered;
  },

  updateUniSearch(query) {
    this.universitySearchQuery = query;
    const grid = document.getElementById('uni-cards-grid');
    if (grid) grid.innerHTML = this.renderUniCardsGrid();
    this.updateUniStats();
  },

  updateUniProvinceFilter(province) {
    this.universityProvinceFilter = province;
    const grid = document.getElementById('uni-cards-grid');
    if (grid) grid.innerHTML = this.renderUniCardsGrid();
    this.updateUniStats();
  },

  updateUniTypeFilter(type) {
    this.universityTypeFilter = type;
    // Update tab active states
    document.querySelectorAll('.uni-type-tab').forEach(btn => {
      if (btn.dataset.type === type) {
        btn.className = 'uni-type-tab py-2 px-4 text-xs font-bold rounded-lg bg-violet-600 text-white shadow transition-all';
      } else {
        btn.className = 'uni-type-tab py-2 px-4 text-xs font-bold rounded-lg text-slate-600 hover:bg-violet-50 hover:text-violet-700 transition-all';
      }
    });
    const grid = document.getElementById('uni-cards-grid');
    if (grid) grid.innerHTML = this.renderUniCardsGrid();
    this.updateUniStats();
  },

  updateUniStats() {
    const filtered = this.filterUniversities();
    const openCount = filtered.filter(u => this.getApplicationStatus(u).label === 'Applications Open').length;
    const nsfasCount = filtered.filter(u => u.nsfasEligible).length;

    const totalEl = document.getElementById('uni-stat-total');
    const openEl = document.getElementById('uni-stat-open');
    const nsfasEl = document.getElementById('uni-stat-nsfas');

    if (totalEl) totalEl.innerText = filtered.length;
    if (openEl) openEl.innerText = openCount;
    if (nsfasEl) nsfasEl.innerText = nsfasCount;
  },

  toggleUniGuide(id) {
    const panel = document.getElementById(`uni-guide-${id}`);
    const icon = document.getElementById(`uni-guide-icon-${id}`);
    if (!panel) return;

    if (panel.classList.contains('expanded')) {
      panel.classList.remove('expanded');
      if (icon) icon.innerText = 'expand_more';
    } else {
      // Collapse all others
      document.querySelectorAll('.uni-guide-panel.expanded').forEach(p => {
        p.classList.remove('expanded');
        const otherId = p.id.replace('uni-guide-', '');
        const otherIcon = document.getElementById(`uni-guide-icon-${otherId}`);
        if (otherIcon) otherIcon.innerText = 'expand_more';
      });
      panel.classList.add('expanded');
      if (icon) icon.innerText = 'expand_less';
    }
  },

  toggleChecklist(index) {
    const item = document.getElementById(`checklist-${index}`);
    if (!item) return;
    item.classList.toggle('completed');
  },

  renderUniversitiesView() {
    const allUnis = this.universities;
    const provinces = [...new Set(allUnis.map(u => u.province))].sort();
    const openCount = allUnis.filter(u => this.getApplicationStatus(u).label === 'Applications Open').length;
    const nsfasCount = allUnis.filter(u => u.nsfasEligible).length;

    return `
      <!-- Hero Banner -->
      <section class="bg-gradient-to-br from-violet-950 via-purple-900 to-fuchsia-950 text-white rounded-2xl p-6 sm:p-10 mb-10 shadow-xl relative overflow-hidden">
        <div class="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(168,85,247,0.15),transparent_60%)]"></div>
        <div class="max-w-3xl relative z-10">
          <div class="flex flex-wrap items-center gap-2 mb-4">
            <span class="bg-violet-500/20 text-violet-200 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-violet-400/30">
              🎓 2027 Intake Applications
            </span>
            <span class="bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2.5 py-1 rounded-full border border-emerald-500/30">
              ${openCount} Currently Open
            </span>
          </div>

          <h1 class="font-headline text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight mb-4">
            SA University & College <span class="text-violet-300">Applications</span>
          </h1>
          <p class="text-slate-300 text-sm sm:text-base leading-relaxed mb-6">
            Find and apply to South African universities, universities of technology, and TVET colleges. Get step-by-step guidance, NSFAS funding info, and never miss a deadline.
          </p>

          <!-- Search Bar -->
          <div class="flex flex-col sm:flex-row gap-2 bg-white/10 p-2 rounded-xl backdrop-blur-md border border-white/20">
            <div class="flex-grow flex items-center bg-white rounded-lg px-3 py-2">
              <span class="material-symbols-outlined text-slate-400 text-base mr-2">search</span>
              <input id="uni-hero-search" oninput="app.updateUniSearch(this.value)" class="w-full text-xs text-slate-800 bg-transparent border-none focus:outline-none" placeholder="Search universities, programmes, provinces..." value="${this.universitySearchQuery}"/>
            </div>
            <select onchange="app.updateUniProvinceFilter(this.value)" class="bg-white text-slate-800 text-xs font-semibold rounded-lg px-3 py-2 border-none focus:outline-none cursor-pointer">
              <option value="all" ${this.universityProvinceFilter === 'all' ? 'selected' : ''}>All Provinces</option>
              ${provinces.map(p => `<option value="${p}" ${this.universityProvinceFilter === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
        </div>
      </section>

      <!-- Quick Stats Bar -->
      <section class="grid grid-cols-3 gap-4 mb-8">
        <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm text-center">
          <span class="text-2xl font-extrabold text-violet-700 font-lato" id="uni-stat-total">${this.filterUniversities().length}</span>
          <p class="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1">Institutions</p>
        </div>
        <div class="bg-white rounded-xl p-4 border border-emerald-200 shadow-sm text-center">
          <span class="text-2xl font-extrabold text-emerald-600 font-lato" id="uni-stat-open">${this.filterUniversities().filter(u => this.getApplicationStatus(u).label === 'Applications Open').length}</span>
          <p class="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1">Open Now</p>
        </div>
        <div class="bg-white rounded-xl p-4 border border-blue-200 shadow-sm text-center">
          <span class="text-2xl font-extrabold text-blue-600 font-lato" id="uni-stat-nsfas">${this.filterUniversities().filter(u => u.nsfasEligible).length}</span>
          <p class="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-1">NSFAS Eligible</p>
        </div>
      </section>

      <!-- Type Filter Tabs -->
      <section class="mb-8">
        <div class="flex flex-wrap gap-2 bg-slate-100 p-1.5 rounded-xl">
          <button class="uni-type-tab py-2 px-4 text-xs font-bold rounded-lg ${this.universityTypeFilter === 'all' ? 'bg-violet-600 text-white shadow' : 'text-slate-600 hover:bg-violet-50 hover:text-violet-700'} transition-all" data-type="all" onclick="app.updateUniTypeFilter('all')">
            All Institutions
          </button>
          <button class="uni-type-tab py-2 px-4 text-xs font-bold rounded-lg ${this.universityTypeFilter === 'Traditional University' ? 'bg-violet-600 text-white shadow' : 'text-slate-600 hover:bg-violet-50 hover:text-violet-700'} transition-all" data-type="Traditional University" onclick="app.updateUniTypeFilter('Traditional University')">
            🎓 Traditional Universities
          </button>
          <button class="uni-type-tab py-2 px-4 text-xs font-bold rounded-lg ${this.universityTypeFilter === 'Comprehensive University' ? 'bg-violet-600 text-white shadow' : 'text-slate-600 hover:bg-violet-50 hover:text-violet-700'} transition-all" data-type="Comprehensive University" onclick="app.updateUniTypeFilter('Comprehensive University')">
            📘 Comprehensive
          </button>
          <button class="uni-type-tab py-2 px-4 text-xs font-bold rounded-lg ${this.universityTypeFilter === 'University of Technology' ? 'bg-violet-600 text-white shadow' : 'text-slate-600 hover:bg-violet-50 hover:text-violet-700'} transition-all" data-type="University of Technology" onclick="app.updateUniTypeFilter('University of Technology')">
            🔧 Universities of Technology
          </button>
          <button class="uni-type-tab py-2 px-4 text-xs font-bold rounded-lg ${this.universityTypeFilter === 'TVET College' ? 'bg-violet-600 text-white shadow' : 'text-slate-600 hover:bg-violet-50 hover:text-violet-700'} transition-all" data-type="TVET College" onclick="app.updateUniTypeFilter('TVET College')">
            🛠️ TVET Colleges
          </button>
        </div>
      </section>

      <!-- Application Timeline -->
      <section class="mb-10">
        <h2 class="font-headline text-lg font-bold text-primary mb-4 flex items-center gap-2">
          <span class="material-symbols-outlined text-violet-600">timeline</span> Key Application Dates & Timeline
        </h2>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div class="bg-white rounded-xl p-4 border border-violet-200 shadow-sm relative">
            <div class="w-3 h-3 bg-violet-500 rounded-full timeline-dot mb-3"></div>
            <span class="text-[10px] font-lato font-bold text-violet-700 uppercase tracking-wider">Step 1</span>
            <h4 class="font-bold text-sm text-slate-900 mt-1">NSFAS Opens</h4>
            <p class="text-[10px] text-slate-500 mt-1">September – November 2026</p>
            <p class="text-[10px] text-slate-400 mt-1">Apply for financial aid on myNSFAS.org.za before university applications.</p>
          </div>
          <div class="bg-white rounded-xl p-4 border border-emerald-200 shadow-sm relative">
            <div class="w-3 h-3 bg-emerald-500 rounded-full timeline-dot mb-3"></div>
            <span class="text-[10px] font-lato font-bold text-emerald-700 uppercase tracking-wider">Step 2</span>
            <h4 class="font-bold text-sm text-slate-900 mt-1">Early Applications</h4>
            <p class="text-[10px] text-slate-500 mt-1">March – June 2027</p>
            <p class="text-[10px] text-slate-400 mt-1">UCT, UP, and Stellenbosch close as early as June/July. Apply NOW.</p>
          </div>
          <div class="bg-white rounded-xl p-4 border border-blue-200 shadow-sm relative">
            <div class="w-3 h-3 bg-blue-500 rounded-full timeline-dot mb-3"></div>
            <span class="text-[10px] font-lato font-bold text-blue-700 uppercase tracking-wider">Step 3</span>
            <h4 class="font-bold text-sm text-slate-900 mt-1">Main Intake</h4>
            <p class="text-[10px] text-slate-500 mt-1">July – September 2026</p>
            <p class="text-[10px] text-slate-400 mt-1">Most SA universities close applications between August and October.</p>
          </div>
          <div class="bg-white rounded-xl p-4 border border-amber-200 shadow-sm relative">
            <div class="w-3 h-3 bg-amber-500 rounded-full timeline-dot mb-3"></div>
            <span class="text-[10px] font-lato font-bold text-amber-700 uppercase tracking-wider">Step 4</span>
            <h4 class="font-bold text-sm text-slate-900 mt-1">Late & TVET</h4>
            <p class="text-[10px] text-slate-500 mt-1">October – January 2027</p>
            <p class="text-[10px] text-slate-400 mt-1">Some universities accept late applications. TVET colleges open until January.</p>
          </div>
        </div>
      </section>

      <!-- University Cards Grid -->
      <section class="mb-10">
        <div class="flex justify-between items-center mb-6">
          <div>
            <h2 class="font-headline text-lg font-bold text-primary">All Institutions</h2>
            <p class="text-xs text-slate-500">Showing ${this.filterUniversities().length} of ${allUnis.length} institutions</p>
          </div>
        </div>
        <div id="uni-cards-grid">
          ${this.renderUniCardsGrid()}
        </div>
      </section>

      <!-- NSFAS Application Guide -->
      <section class="mb-10">
        <div class="bg-gradient-to-r from-blue-950 to-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg">
          <div class="flex items-center gap-3 mb-6">
            <div class="w-10 h-10 bg-blue-500 rounded-xl flex items-center justify-center shadow-md">
              <span class="material-symbols-outlined text-white text-2xl">account_balance</span>
            </div>
            <div>
              <h2 class="font-headline text-xl font-bold">NSFAS Application Guide</h2>
              <p class="text-xs text-blue-300">National Student Financial Aid Scheme — Step by Step</p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="nsfas-step bg-white/5 border border-white/10 rounded-xl p-4">
              <div class="flex items-center gap-2 mb-2">
                <span class="bg-blue-500 text-white text-[10px] font-bold w-6 h-6 rounded-full flex items-center justify-center">1</span>
                <h4 class="font-bold text-sm">Create a myNSFAS Account</h4>
              </div>
              <p class="text-xs text-slate-300 leading-relaxed">Visit <strong>www.nsfas.org.za</strong> and click "myNSFAS". Register with your SA ID number, create a password, and verify your email/cellphone number.</p>
            </div>
            <div class="nsfas-step bg-white/5 border border-white/10 rounded-xl p-4">
              <div class="flex items-center gap-2 mb-2">
                <span class="bg-blue-500 text-white text-[10px] font-bold w-6 h-6 rounded-full flex items-center justify-center">2</span>
                <h4 class="font-bold text-sm">Complete the Online Application</h4>
              </div>
              <p class="text-xs text-slate-300 leading-relaxed">Log in to myNSFAS and fill in personal details, household income, parent/guardian information, and institution choices. Be accurate.</p>
            </div>
            <div class="nsfas-step bg-white/5 border border-white/10 rounded-xl p-4">
              <div class="flex items-center gap-2 mb-2">
                <span class="bg-blue-500 text-white text-[10px] font-bold w-6 h-6 rounded-full flex items-center justify-center">3</span>
                <h4 class="font-bold text-sm">Upload Supporting Documents</h4>
              </div>
              <p class="text-xs text-slate-300 leading-relaxed">Upload your <strong>certified ID</strong>, parent/guardian IDs, <strong>proof of income</strong> (payslips or SASSA grant letter), and consent forms. If orphaned, include a death certificate.</p>
            </div>
            <div class="nsfas-step bg-white/5 border border-white/10 rounded-xl p-4">
              <div class="flex items-center gap-2 mb-2">
                <span class="bg-blue-500 text-white text-[10px] font-bold w-6 h-6 rounded-full flex items-center justify-center">4</span>
                <h4 class="font-bold text-sm">Submit & Track Status</h4>
              </div>
              <p class="text-xs text-slate-300 leading-relaxed">Submit before the deadline (typically <strong>November 30</strong>). Track your application status via myNSFAS. You'll receive an SMS/email with your funding decision.</p>
            </div>
          </div>

          <div class="mt-6 bg-white/10 rounded-xl p-4 border border-white/20">
            <h4 class="font-bold text-sm text-yellow-300 flex items-center gap-1.5 mb-2">
              <span class="material-symbols-outlined text-base">lightbulb</span> NSFAS Eligibility Requirements
            </h4>
            <ul class="text-xs text-slate-300 space-y-1 list-disc pl-4">
              <li>South African citizen with a valid SA ID</li>
              <li>Combined household income below <strong>R350,000 per year</strong></li>
              <li>Registered or accepted at a public university or TVET college</li>
              <li>SASSA grant recipients automatically qualify (no income proof needed)</li>
              <li>NSFAS covers tuition, accommodation allowance, book allowance, and transport/food allowance</li>
            </ul>
          </div>

          <div class="mt-4">
            <a href="https://www.nsfas.org.za" target="_blank" class="inline-flex items-center gap-1.5 bg-blue-500 hover:bg-blue-400 text-white font-bold text-xs px-6 py-2.5 rounded-lg transition-all shadow-md">
              <span class="material-symbols-outlined text-base">open_in_new</span> Apply on NSFAS Official Website
            </a>
          </div>
        </div>
      </section>

      <!-- Application Checklist -->
      <section class="mb-10">
        <div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
          <div class="flex items-center gap-3 mb-6 border-b border-slate-100 pb-4">
            <div class="w-10 h-10 bg-violet-100 text-violet-700 rounded-xl flex items-center justify-center shadow-sm">
              <span class="material-symbols-outlined text-2xl">checklist</span>
            </div>
            <div>
              <h2 class="font-headline text-lg font-bold text-primary">Application Checklist</h2>
              <p class="text-xs text-slate-500">Make sure you have everything ready before applying</p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${[
              { text: 'Certified copy of your SA ID / birth certificate', icon: 'badge' },
              { text: 'Matric certificate OR latest Grade 12 results', icon: 'school' },
              { text: 'Grade 11 final results (for early applications)', icon: 'description' },
              { text: 'Proof of income (parent/guardian payslips or SASSA letter)', icon: 'payments' },
              { text: 'NSFAS application submitted (if applying for funding)', icon: 'account_balance' },
              { text: 'Application fee payment receipt', icon: 'receipt_long' },
              { text: 'NBT registration and test booked (if required)', icon: 'edit_note' },
              { text: 'Portfolio (for Art, Design, Architecture applicants)', icon: 'palette' },
              { text: 'Valid email address and active cellphone number', icon: 'email' },
              { text: 'Reference number saved after submission', icon: 'bookmark' }
            ].map((item, i) => `
              <div id="checklist-${i}" class="checklist-item flex items-center gap-3 p-3 rounded-xl border border-slate-100 hover:border-violet-200 cursor-pointer transition-all" onclick="app.toggleChecklist(${i})">
                <div class="w-5 h-5 rounded border-2 border-violet-300 flex items-center justify-center shrink-0 transition-colors">
                  <span class="material-symbols-outlined text-violet-600 text-sm" style="display:none">check</span>
                </div>
                <span class="material-symbols-outlined text-slate-400 text-base">${item.icon}</span>
                <span class="checklist-text text-xs text-slate-700 font-medium">${item.text}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </section>
    `;
  },

  renderUniCardsGrid() {
    const filtered = this.filterUniversities();
    if (filtered.length === 0) {
      return `
        <div class="bg-white p-12 text-center rounded-xl border border-slate-200 my-4">
          <span class="material-symbols-outlined text-4xl text-slate-300 mb-2">search_off</span>
          <h3 class="font-bold text-slate-700 text-sm">No institutions match your filter</h3>
          <p class="text-xs text-slate-400 mt-1">Try adjusting your province, type, or search query.</p>
        </div>
      `;
    }

    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        ${filtered.map((uni, i) => this.renderUniversityCard(uni, i)).join('')}
      </div>
    `;
  },

  renderUniversityCard(uni, index = 0) {
    const status = this.getApplicationStatus(uni);
    const closeDate = new Date(uni.applicationCloseDate);
    const closeDateStr = closeDate.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });

    const typeColors = {
      'Traditional University': 'bg-violet-50 text-violet-700 border-violet-200',
      'Comprehensive University': 'bg-blue-50 text-blue-700 border-blue-200',
      'University of Technology': 'bg-amber-50 text-amber-700 border-amber-200',
      'TVET College': 'bg-teal-50 text-teal-700 border-teal-200'
    };
    const typeBadge = typeColors[uni.type] || 'bg-slate-50 text-slate-700 border-slate-200';

    return `
      <div class="university-card bg-white rounded-xl p-5 border border-slate-200 flex flex-col justify-between relative shadow-sm uni-animate-in" style="animation-delay: ${index * 0.05}s">
        <div>
          <!-- Header Row -->
          <div class="flex justify-between items-start mb-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="${typeBadge} text-[10px] font-bold font-lato px-2.5 py-1 rounded border uppercase tracking-wider">
                ${uni.type}
              </span>
              <span class="${status.cssClass} text-[10px] font-bold px-2 py-0.5 rounded font-lato flex items-center gap-0.5">
                <span class="material-symbols-outlined text-[11px]">${status.icon}</span> ${status.label}
              </span>
            </div>
            ${uni.nsfasEligible ? `
              <span class="bg-blue-50 text-blue-700 text-[9px] font-bold px-2 py-0.5 rounded border border-blue-200 font-lato whitespace-nowrap">
                NSFAS ✓
              </span>
            ` : ''}
          </div>

          <!-- Institution Name -->
          <div class="flex items-start gap-2.5 mb-3">
            <div class="text-2xl shrink-0 mt-0.5">${uni.logo}</div>
            <div>
              <h3 class="font-headline font-bold text-base text-primary leading-tight">${uni.name}</h3>
              <p class="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                <span class="material-symbols-outlined text-xs text-slate-400">location_on</span>
                ${uni.city}, ${uni.province}
              </p>
            </div>
          </div>

          <!-- Key Details Row -->
          <div class="grid grid-cols-3 gap-2 mb-3">
            <div class="bg-slate-50 rounded-lg p-2 text-center">
              <span class="text-[9px] text-slate-400 font-lato block uppercase">APS Range</span>
              <span class="text-xs font-bold text-slate-800 font-lato">${uni.apsRange}</span>
            </div>
            <div class="bg-slate-50 rounded-lg p-2 text-center">
              <span class="text-[9px] text-slate-400 font-lato block uppercase">App Fee</span>
              <span class="text-xs font-bold text-slate-800 font-lato">${uni.applicationFee}</span>
            </div>
            <div class="bg-slate-50 rounded-lg p-2 text-center">
              <span class="text-[9px] text-slate-400 font-lato block uppercase">Closes</span>
              <span class="text-xs font-bold text-slate-800 font-lato">${closeDate.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}</span>
            </div>
          </div>

          <!-- Popular Programmes Tags -->
          <div class="flex flex-wrap gap-1 mb-3">
            ${(uni.popularProgrammes || []).slice(0, 5).map(p => `<span class="bg-violet-50 text-violet-700 text-[10px] px-2 py-0.5 rounded font-medium border border-violet-100">${p}</span>`).join('')}
            ${(uni.popularProgrammes || []).length > 5 ? `<span class="text-[10px] text-slate-400 font-medium">+${uni.popularProgrammes.length - 5} more</span>` : ''}
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <button onclick="app.toggleUniGuide('${uni.id}')" class="text-xs font-bold text-violet-700 hover:text-violet-900 flex items-center gap-0.5 transition-colors">
            <span class="material-symbols-outlined text-sm" id="uni-guide-icon-${uni.id}">expand_more</span> Application Guide
          </button>
          <a href="${uni.applicationPortal}" target="_blank" class="bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm">
            Apply <span class="material-symbols-outlined text-xs">arrow_outward</span>
          </a>
        </div>

        <!-- Expandable Guide Panel -->
        <div id="uni-guide-${uni.id}" class="uni-guide-panel mt-3 border-t border-slate-100">
          <div class="pt-4 space-y-4">
            <!-- Required Documents -->
            <div>
              <h4 class="font-bold text-xs text-slate-800 mb-1.5 flex items-center gap-1">
                <span class="material-symbols-outlined text-sm text-violet-600">folder_open</span> Required Documents
              </h4>
              <ul class="text-[11px] text-slate-600 space-y-1 list-disc pl-4">
                ${(uni.requiredDocuments || []).map(d => `<li>${d}</li>`).join('')}
              </ul>
            </div>

            <!-- Step by Step -->
            <div>
              <h4 class="font-bold text-xs text-slate-800 mb-1.5 flex items-center gap-1">
                <span class="material-symbols-outlined text-sm text-emerald-600">format_list_numbered</span> How to Apply
              </h4>
              <ol class="text-[11px] text-slate-600 space-y-1.5 list-decimal pl-4">
                ${(uni.applicationSteps || []).map(s => `<li>${s}</li>`).join('')}
              </ol>
            </div>

            <!-- Tips -->
            <div class="bg-amber-50 rounded-lg p-3 border border-amber-200">
              <h4 class="font-bold text-xs text-amber-900 mb-1 flex items-center gap-1">
                <span class="material-symbols-outlined text-sm">lightbulb</span> Tips & Common Mistakes
              </h4>
              <ul class="text-[11px] text-amber-800 space-y-1 list-disc pl-4">
                ${(uni.tips || []).map(t => `<li>${t}</li>`).join('')}
              </ul>
            </div>

            <!-- Contact Info -->
            <div class="flex flex-wrap gap-4 text-[11px] text-slate-500 font-lato">
              ${uni.contactEmail ? `<span class="flex items-center gap-1"><span class="material-symbols-outlined text-xs">email</span> ${uni.contactEmail}</span>` : ''}
              ${uni.contactPhone ? `<span class="flex items-center gap-1"><span class="material-symbols-outlined text-xs">call</span> ${uni.contactPhone}</span>` : ''}
              <a href="${uni.website}" target="_blank" class="flex items-center gap-1 text-violet-600 hover:underline"><span class="material-symbols-outlined text-xs">language</span> Official Website</a>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async trackVisitor(pageName) {
    try {
      fetch('/api/analytics/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          page: pageName || this.currentPage || 'home',
          userAgent: navigator.userAgent
        })
      }).catch(err => console.error("Track ping error:", err));
    } catch (err) {
      console.error("Failed to ping visitor tracker:", err);
    }
  },

  isAdminAuthenticated() {
    return Boolean(sessionStorage.getItem('sarport_admin_token'));
  },

  async handleAdminLoginSubmit(e) {
    e.preventDefault();
    const email = (document.getElementById('admin-email')?.value || '').trim();
    const password = document.getElementById('admin-password')?.value || '';
    const errBox = document.getElementById('admin-login-error');
    const submitBtn = document.getElementById('admin-login-btn');

    if (errBox) errBox.classList.add('hidden');
    if (submitBtn) {
      submitBtn.innerText = "Authenticating Admin Credentials...";
      submitBtn.disabled = true;
    }

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (res.ok && data.success && data.token) {
        sessionStorage.setItem('sarport_admin_token', data.token);
        sessionStorage.setItem('sarport_admin_user', JSON.stringify(data.user));
        this.render();
      } else {
        if (errBox) {
          errBox.innerText = data.error || "Access Denied: Incorrect administrator email or password.";
          errBox.classList.remove('hidden');
        }
      }
    } catch (err) {
      if (errBox) {
        errBox.innerText = "Authentication Error: Unable to verify credentials. Check details and try again.";
        errBox.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) {
        submitBtn.innerText = "Authenticate & Unlock Admin Portal";
        submitBtn.disabled = false;
      }
    }
  },

  adminLogout() {
    sessionStorage.removeItem('sarport_admin_token');
    sessionStorage.removeItem('sarport_admin_user');
    this.render();
  },

  renderAdminPortalView() {
    const isAuthenticated = this.isAdminAuthenticated();
    const adminUser = JSON.parse(sessionStorage.getItem('sarport_admin_user') || '{}');

    if (!isAuthenticated) {
      return `
        <!-- Encrypted Admin Portal Access Lock -->
        <div class="max-w-md mx-auto my-12 bg-white rounded-2xl p-8 border border-slate-200 shadow-2xl relative overflow-hidden">
          <div class="absolute -top-12 -right-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none"></div>
          
          <div class="text-center mb-6">
            <div class="w-14 h-14 bg-slate-900 text-amber-400 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg border border-slate-700">
              <span class="material-symbols-outlined text-3xl">admin_panel_settings</span>
            </div>
            <span class="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase px-3 py-1 rounded-full tracking-wider inline-block mb-2">
              RESTRICTED ACCESS
            </span>
            <h2 class="font-headline text-2xl font-extrabold text-slate-900">Sarport Admin Portal</h2>
            <p class="text-xs text-slate-500 mt-1">
              Visitor IP Location Analytics & System Management are protected by administrator privileges.
            </p>
          </div>

          <div id="admin-login-error" class="hidden mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-center"></div>

          <form onsubmit="app.handleAdminLoginSubmit(event)" class="space-y-4" autocomplete="off">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1 font-lato">ADMINISTRATOR EMAIL</label>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-slate-400 text-sm absolute left-3">mail</span>
                <input type="email" id="admin-email" required autocomplete="off" placeholder="Enter administrator email" 
                  class="w-full text-xs rounded-xl border-slate-300 pl-9 pr-3 py-2.5 focus:border-amber-500 focus:ring-0 font-medium text-slate-800"/>
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1 font-lato font-bold">ADMINISTRATOR PASSWORD</label>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-slate-400 text-sm absolute left-3">lock</span>
                <input type="password" id="admin-password" required autocomplete="new-password" placeholder="Enter administrator password" 
                  class="w-full text-xs rounded-xl border-slate-300 pl-9 pr-3 py-2.5 focus:border-amber-500 focus:ring-0 font-medium text-slate-800"/>
              </div>
            </div>

            <button type="submit" id="admin-login-btn" 
              class="w-full bg-slate-900 hover:bg-slate-800 text-amber-400 font-extrabold text-xs py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 border border-slate-700 mt-2">
              <span class="material-symbols-outlined text-sm">key</span> Authenticate & Unlock Admin Portal
            </button>
          </form>
        </div>
      `;
    }

    return `
      <!-- Admin Control Panel Header -->
      <section class="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white rounded-2xl p-6 sm:p-8 mb-8 shadow-xl border border-slate-800 relative overflow-hidden">
        <div class="absolute right-0 top-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative z-10">
          <div>
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <span class="bg-amber-500/20 text-amber-300 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-amber-400/30 flex items-center gap-1">
                <span class="material-symbols-outlined text-xs">verified_user</span> System Administrator Portal
              </span>
              <span class="bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2.5 py-1 rounded-full border border-emerald-500/30 flex items-center gap-1">
                <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> Authenticated (${adminUser.email || 'System Administrator'})
              </span>
            </div>
            <h1 class="font-headline text-3xl font-extrabold text-white">
              Website Visitor & <span class="text-amber-400">IP Location Dashboard</span>
            </h1>
            <p class="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
              Privileged access: View live visitor IP addresses, location analytics (city, province, country), network providers, and talent pool submissions.
            </p>
          </div>

          <div class="flex items-center gap-3 shrink-0">
            <button onclick="app.loadAnalyticsData()" class="bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all border border-slate-700 flex items-center gap-1.5 shadow">
              <span class="material-symbols-outlined text-sm">refresh</span> Refresh Stats
            </button>
            <button onclick="app.adminLogout()" class="bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow-md flex items-center gap-1.5">
              <span class="material-symbols-outlined text-sm">lock</span> Lock Admin Session
            </button>
          </div>
        </div>
      </section>

      <!-- KPI Summary Cards -->
      <div id="analytics-kpi-container" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm animate-pulse">
          <div class="h-4 bg-slate-200 rounded w-1/2 mb-2"></div>
          <div class="h-8 bg-slate-200 rounded w-3/4"></div>
        </div>
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm animate-pulse">
          <div class="h-4 bg-slate-200 rounded w-1/2 mb-2"></div>
          <div class="h-8 bg-slate-200 rounded w-3/4"></div>
        </div>
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm animate-pulse">
          <div class="h-4 bg-slate-200 rounded w-1/2 mb-2"></div>
          <div class="h-8 bg-slate-200 rounded w-3/4"></div>
        </div>
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm animate-pulse">
          <div class="h-4 bg-slate-200 rounded w-1/2 mb-2"></div>
          <div class="h-8 bg-slate-200 rounded w-3/4"></div>
        </div>
      </div>

      <!-- Main Analytics Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        <!-- Top Cities Breakdown -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
            <h3 class="font-headline font-bold text-base text-slate-800 flex items-center gap-2">
              <span class="material-symbols-outlined text-cyan-600">location_city</span> Top Visitor Cities
            </h3>
            <span class="text-[11px] font-semibold text-slate-400 font-lato">By Visit Volume</span>
          </div>
          <div id="top-cities-list" class="space-y-4">
            <div class="text-xs text-slate-400">Loading city distribution...</div>
          </div>
        </div>

        <!-- Top Regions / Provinces Breakdown -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
            <h3 class="font-headline font-bold text-base text-slate-800 flex items-center gap-2">
              <span class="material-symbols-outlined text-indigo-600">map</span> Top Provinces / Regions
            </h3>
            <span class="text-[11px] font-semibold text-slate-400 font-lato">Geographic Share</span>
          </div>
          <div id="top-regions-list" class="space-y-4">
            <div class="text-xs text-slate-400">Loading region distribution...</div>
          </div>
        </div>

        <!-- Devices & Countries -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
            <h3 class="font-headline font-bold text-base text-slate-800 flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-600">devices</span> Device & Country Split
            </h3>
            <span class="text-[11px] font-semibold text-slate-400 font-lato">Traffic Profile</span>
          </div>
          <div id="device-country-list" class="space-y-4">
            <div class="text-xs text-slate-400">Loading breakdown...</div>
          </div>
        </div>
      </div>

      <!-- Live Visitor Logs Table -->
      <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm mb-8">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 border-b border-slate-100 pb-4">
          <div>
            <h3 class="font-headline font-bold text-lg text-slate-800 flex items-center gap-2">
              <span class="material-symbols-outlined text-secondary">manage_search</span> Protected Visitor IP Location Logs
            </h3>
            <p class="text-xs text-slate-500">Real-time IP logs restricted to administrator session.</p>
          </div>
          <span id="log-count-badge" class="bg-slate-100 text-slate-600 text-xs font-bold px-3 py-1 rounded-full self-start sm:self-auto">
            0 Records Loaded
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-600 border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 font-lato font-bold uppercase tracking-wider border-b border-slate-200">
                <th class="py-3 px-4">Time</th>
                <th class="py-3 px-4">IP Address</th>
                <th class="py-3 px-4">City</th>
                <th class="py-3 px-4">Province / Region</th>
                <th class="py-3 px-4">Country</th>
                <th class="py-3 px-4">Network / ISP</th>
                <th class="py-3 px-4">Device</th>
                <th class="py-3 px-4">Page</th>
              </tr>
            </thead>
            <tbody id="visitor-logs-tbody" class="divide-y divide-slate-100">
              <tr>
                <td colspan="8" class="text-center py-8 text-slate-400">Loading visitor logs...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  async loadAnalyticsData() {
    try {
      const token = sessionStorage.getItem('sarport_admin_token') || '';
      const res = await fetch('/api/analytics/summary', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Admin-Token': token
        }
      });
      const data = await res.json();
      if (!res.ok) {
        console.warn("Analytics access unauthorized:", data.error);
        if (res.status === 401) {
          this.adminLogout();
        }
        return;
      }
      this.renderAnalyticsData(data);
    } catch (err) {
      console.error("Failed to load analytics data:", err);
    }
  },

  renderAnalyticsData(data) {
    const kpiContainer = document.getElementById('analytics-kpi-container');
    if (kpiContainer) {
      const topCity = (data.topCities && data.topCities[0]) ? `${data.topCities[0].name} (${data.topCities[0].percentage}%)` : 'N/A';
      const topRegion = (data.topRegions && data.topRegions[0]) ? `${data.topRegions[0].name} (${data.topRegions[0].percentage}%)` : 'N/A';

      kpiContainer.innerHTML = `
        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 bg-cyan-50 text-cyan-600 rounded-xl flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-2xl">group</span>
          </div>
          <div>
            <span class="text-[11px] font-bold text-slate-400 font-lato uppercase">Total Site Visits</span>
            <h4 class="text-2xl font-extrabold text-slate-800">${data.totalVisits || 0}</h4>
          </div>
        </div>

        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-2xl">fingerprint</span>
          </div>
          <div>
            <span class="text-[11px] font-bold text-slate-400 font-lato uppercase">Unique Visitor IPs</span>
            <h4 class="text-2xl font-extrabold text-slate-800">${data.uniqueIps || 0}</h4>
          </div>
        </div>

        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-2xl">travel_explore</span>
          </div>
          <div>
            <span class="text-[11px] font-bold text-slate-400 font-lato uppercase">Top Visitor City</span>
            <h4 class="text-base font-bold text-slate-800 truncate">${topCity}</h4>
          </div>
        </div>

        <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-2xl">map</span>
          </div>
          <div>
            <span class="text-[11px] font-bold text-slate-400 font-lato uppercase">Top Province / Region</span>
            <h4 class="text-base font-bold text-slate-800 truncate">${topRegion}</h4>
          </div>
        </div>
      `;
    }

    const citiesList = document.getElementById('top-cities-list');
    if (citiesList) {
      if (!data.topCities || data.topCities.length === 0) {
        citiesList.innerHTML = `<div class="text-xs text-slate-400 py-4 text-center">No city data available yet</div>`;
      } else {
        citiesList.innerHTML = data.topCities.slice(0, 6).map(city => `
          <div>
            <div class="flex justify-between items-center text-xs mb-1 font-semibold">
              <span class="text-slate-700 font-headline">${city.name}</span>
              <span class="text-cyan-700 font-bold font-lato">${city.count} visits (${city.percentage}%)</span>
            </div>
            <div class="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div class="bg-cyan-500 h-2 rounded-full transition-all duration-500" style="width: ${Math.max(city.percentage, 5)}%"></div>
            </div>
          </div>
        `).join('');
      }
    }

    const regionsList = document.getElementById('top-regions-list');
    if (regionsList) {
      if (!data.topRegions || data.topRegions.length === 0) {
        regionsList.innerHTML = `<div class="text-xs text-slate-400 py-4 text-center">No region data available yet</div>`;
      } else {
        regionsList.innerHTML = data.topRegions.slice(0, 6).map(region => `
          <div>
            <div class="flex justify-between items-center text-xs mb-1 font-semibold">
              <span class="text-slate-700 font-headline">${region.name}</span>
              <span class="text-indigo-700 font-bold font-lato">${region.count} visits (${region.percentage}%)</span>
            </div>
            <div class="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div class="bg-indigo-500 h-2 rounded-full transition-all duration-500" style="width: ${Math.max(region.percentage, 5)}%"></div>
            </div>
          </div>
        `).join('');
      }
    }

    const devCountryList = document.getElementById('device-country-list');
    if (devCountryList) {
      const devMobile = data.deviceCounts ? (data.deviceCounts['Mobile'] || 0) : 0;
      const devDesktop = data.deviceCounts ? (data.deviceCounts['Desktop'] || 0) : 0;
      const devTablet = data.deviceCounts ? (data.deviceCounts['Tablet'] || 0) : 0;
      const totalDev = (devMobile + devDesktop + devTablet) || 1;

      const mobilePct = Math.round((devMobile / totalDev) * 100);
      const desktopPct = Math.round((devDesktop / totalDev) * 100);

      devCountryList.innerHTML = `
        <div class="mb-4">
          <span class="text-xs font-bold text-slate-600 block mb-2 font-lato uppercase">Device Breakdown</span>
          <div class="grid grid-cols-2 gap-3">
            <div class="bg-slate-50 p-3 rounded-lg border border-slate-100 text-center">
              <span class="material-symbols-outlined text-rose-500 text-lg">smartphone</span>
              <span class="block text-xs font-bold text-slate-800 mt-0.5">Mobile (${mobilePct}%)</span>
            </div>
            <div class="bg-slate-50 p-3 rounded-lg border border-slate-100 text-center">
              <span class="material-symbols-outlined text-blue-500 text-lg">laptop</span>
              <span class="block text-xs font-bold text-slate-800 mt-0.5">Desktop (${desktopPct}%)</span>
            </div>
          </div>
        </div>

        <div>
          <span class="text-xs font-bold text-slate-600 block mb-2 font-lato uppercase">Top Countries</span>
          ${(data.topCountries || []).slice(0, 3).map(c => `
            <div class="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
              <span class="font-semibold text-slate-700">🇿🇦 ${c.name}</span>
              <span class="font-bold text-emerald-600">${c.count} visits (${c.percentage}%)</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    const tbody = document.getElementById('visitor-logs-tbody');
    const badge = document.getElementById('log-count-badge');
    if (badge) badge.innerText = `${(data.recentLogs || []).length} Records Loaded`;

    if (tbody) {
      if (!data.recentLogs || data.recentLogs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center py-6 text-slate-400">No visitor logs recorded yet</td></tr>`;
      } else {
        tbody.innerHTML = data.recentLogs.map(log => {
          const timeStr = new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          const dateStr = new Date(log.timestamp).toLocaleDateString();
          return `
            <tr class="hover:bg-slate-50/80 transition-colors">
              <td class="py-3 px-4 font-mono text-[11px] text-slate-500">
                <span class="block font-bold text-slate-700">${timeStr}</span>
                <span class="text-[10px]">${dateStr}</span>
              </td>
              <td class="py-3 px-4 font-mono font-bold text-cyan-700">${log.ip}</td>
              <td class="py-3 px-4 font-semibold text-slate-800">${log.city}</td>
              <td class="py-3 px-4 text-slate-600">${log.region}</td>
              <td class="py-3 px-4 font-medium text-slate-700">🇿🇦 ${log.country}</td>
              <td class="py-3 px-4 text-slate-500 text-[11px]">${log.isp}</td>
              <td class="py-3 px-4">
                <span class="bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded">
                  ${log.device}
                </span>
              </td>
              <td class="py-3 px-4 font-semibold text-secondary uppercase text-[10px]">${log.page}</td>
            </tr>
          `;
        }).join('');
      }
    }
  }
};

// Initialize App on DOM Ready
document.addEventListener('DOMContentLoaded', () => app.init());
