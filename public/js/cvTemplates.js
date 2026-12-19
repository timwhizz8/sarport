/**
 * ATS CV Template Generators for Youth Opportunity Hub
 */

const CvTemplates = {
  renderModernHybrid(cvData) {
    const skillsList = (cvData.skills || []).map(s => `<span class="inline-block bg-slate-100 text-slate-800 text-xs px-2.5 py-1 rounded font-medium mr-1.5 mb-1.5 border border-slate-200">${s}</span>`).join('');
    
    const expList = (cvData.experience || []).map(e => `
      <div class="mb-4 pb-3 border-b border-slate-100 last:border-0">
        <div class="flex justify-between items-baseline">
          <h4 class="font-bold text-slate-900 text-sm">${e.role || 'Role'}</h4>
          <span class="text-xs text-slate-500 font-lato">${e.duration || ''}</span>
        </div>
        <div class="text-xs text-secondary font-semibold mb-1">${e.company || ''}</div>
        <p class="text-xs text-slate-600 leading-relaxed">${e.description || ''}</p>
      </div>
    `).join('');

    const eduList = (cvData.education || []).map(ed => `
      <div class="mb-2">
        <div class="flex justify-between">
          <span class="font-semibold text-xs text-slate-800">${ed.degree || ''}</span>
          <span class="text-xs text-slate-500 font-lato">${ed.year || ''}</span>
        </div>
        <div class="text-xs text-slate-600">${ed.institution || ''}</div>
      </div>
    `).join('');

    return `
      <div class="bg-white p-6 rounded border border-slate-200 text-slate-800 font-sans shadow-sm" id="ats-cv-print-area">
        <header class="border-b-2 border-primary pb-4 mb-4">
          <h1 class="text-2xl font-bold text-primary uppercase tracking-tight">${cvData.fullName || 'YOUR NAME'}</h1>
          <p class="text-sm font-semibold text-secondary mb-2">${cvData.jobTitle || 'Target Role / Specialty'}</p>
          <div class="flex flex-wrap gap-4 text-xs text-slate-600 font-lato">
            <span><i class="material-symbols-outlined text-xs align-middle">mail</i> ${cvData.email || ''}</span>
            <span><i class="material-symbols-outlined text-xs align-middle">call</i> ${cvData.phone || ''}</span>
            <span><i class="material-symbols-outlined text-xs align-middle">location_on</i> ${cvData.location || ''}</span>
          </div>
        </header>

        <section class="mb-4">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200 pb-1 mb-2">Professional Summary</h3>
          <p class="text-xs text-slate-700 leading-relaxed">${cvData.summary || 'No summary provided.'}</p>
        </section>

        <section class="mb-4">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200 pb-1 mb-2">Work & Practical Experience</h3>
          ${expList || '<p class="text-xs text-slate-400">No experience added yet.</p>'}
        </section>

        <section class="mb-4">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200 pb-1 mb-2">Education & Training</h3>
          ${eduList || '<p class="text-xs text-slate-400">No education added yet.</p>'}
        </section>

        <section>
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200 pb-1 mb-2">Skills & Competencies</h3>
          <div class="flex flex-wrap">${skillsList || '<p class="text-xs text-slate-400">No skills added.</p>'}</div>
        </section>
      </div>
    `;
  },

  renderClassic(cvData) {
    return `
      <div class="bg-white p-6 rounded border border-slate-300 font-serif text-slate-900" id="ats-cv-print-area">
        <div class="text-center border-b pb-3 mb-4">
          <h1 class="text-xl font-bold tracking-widest text-slate-900">${(cvData.fullName || 'YOUR NAME').toUpperCase()}</h1>
          <p class="text-xs text-slate-600 uppercase font-sans tracking-wide mt-1">${cvData.jobTitle || ''}</p>
          <p class="text-xs text-slate-500 font-sans mt-1">${cvData.email || ''} | ${cvData.phone || ''} | ${cvData.location || ''}</p>
        </div>

        <div class="mb-4">
          <h3 class="text-xs font-bold uppercase tracking-widest border-b pb-0.5 mb-1.5 text-slate-800">Summary</h3>
          <p class="text-xs leading-relaxed text-slate-700 font-sans">${cvData.summary || ''}</p>
        </div>

        <div class="mb-4">
          <h3 class="text-xs font-bold uppercase tracking-widest border-b pb-0.5 mb-1.5 text-slate-800">Experience</h3>
          ${(cvData.experience || []).map(e => `
            <div class="mb-2">
              <div class="flex justify-between text-xs font-bold">
                <span>${e.role || ''} - ${e.company || ''}</span>
                <span class="font-normal font-lato text-slate-500">${e.duration || ''}</span>
              </div>
              <p class="text-xs text-slate-700 font-sans mt-0.5">${e.description || ''}</p>
            </div>
          `).join('')}
        </div>

        <div class="mb-4">
          <h3 class="text-xs font-bold uppercase tracking-widest border-b pb-0.5 mb-1.5 text-slate-800">Education</h3>
          ${(cvData.education || []).map(ed => `
            <div class="flex justify-between text-xs font-sans">
              <span><strong>${ed.degree || ''}</strong>, ${ed.institution || ''}</span>
              <span class="text-slate-500 font-lato">${ed.year || ''}</span>
            </div>
          `).join('')}
        </div>

        <div>
          <h3 class="text-xs font-bold uppercase tracking-widest border-b pb-0.5 mb-1.5 text-slate-800">Skills</h3>
          <p class="text-xs text-slate-700 font-sans">${(cvData.skills || []).join(' • ')}</p>
        </div>
      </div>
    `;
  },

  renderHighDensity(cvData) {
    return `
      <div class="bg-slate-50 p-5 rounded border border-slate-300 font-lato text-xs text-slate-900" id="ats-cv-print-area">
        <div class="bg-slate-900 text-white p-3 rounded mb-3 flex justify-between items-center">
          <div>
            <h1 class="text-base font-bold uppercase">${cvData.fullName || 'YOUR NAME'}</h1>
            <p class="text-emerald-400 font-semibold">${cvData.jobTitle || 'ATS High Density Profile'}</p>
          </div>
          <div class="text-right text-[10px] text-slate-300">
            <p>${cvData.email || ''}</p>
            <p>${cvData.phone || ''}</p>
            <p>${cvData.location || ''}</p>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-3">
          <div class="col-span-2 space-y-3">
            <div class="bg-white p-3 rounded border border-slate-200">
              <h4 class="font-bold text-slate-700 text-[11px] uppercase border-b pb-1 mb-1">Executive Summary</h4>
              <p class="font-sans text-[11px] leading-relaxed text-slate-700">${cvData.summary || ''}</p>
            </div>
            <div class="bg-white p-3 rounded border border-slate-200">
              <h4 class="font-bold text-slate-700 text-[11px] uppercase border-b pb-1 mb-1">Work History</h4>
              ${(cvData.experience || []).map(e => `
                <div class="mb-2 last:mb-0">
                  <div class="flex justify-between font-bold text-slate-800 text-[11px]">
                    <span>${e.role}</span>
                    <span class="text-slate-500 text-[10px]">${e.duration}</span>
                  </div>
                  <div class="text-primary text-[10px]">${e.company}</div>
                  <p class="font-sans text-[10px] text-slate-600 mt-1">${e.description}</p>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="space-y-3">
            <div class="bg-white p-3 rounded border border-slate-200">
              <h4 class="font-bold text-slate-700 text-[11px] uppercase border-b pb-1 mb-1">Qualifications</h4>
              ${(cvData.education || []).map(ed => `
                <div class="mb-1 text-[10px]">
                  <p class="font-bold">${ed.degree}</p>
                  <p class="text-slate-500">${ed.institution} (${ed.year})</p>
                </div>
              `).join('')}
            </div>
            <div class="bg-white p-3 rounded border border-slate-200">
              <h4 class="font-bold text-slate-700 text-[11px] uppercase border-b pb-1 mb-1">Indexed Keywords</h4>
              <div class="flex flex-wrap gap-1">
                ${(cvData.skills || []).map(s => `<span class="bg-slate-100 text-slate-700 text-[10px] px-1.5 py-0.5 rounded border border-slate-200">${s}</span>`).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
};
