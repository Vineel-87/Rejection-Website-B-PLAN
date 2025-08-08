document.addEventListener("DOMContentLoaded", async () => {
  const urlParams = new URLSearchParams(window.location.search);
  
  if (urlParams.has('success')) {
    window.history.replaceState({}, document.title, window.location.pathname);
    await loadMoreJobs(true);
  } else if (urlParams.has('refresh')) {
    window.history.replaceState({}, document.title, window.location.pathname);
    await loadMoreJobs(true);
  }

  let currentFilters = {
    company: null,
    jobTitle: null,
    skills: null,
    location: null,
    postedTime: null
  };

  const profilePic = document.getElementById("profile-pic");
  const navProfilePic = document.getElementById("nav-profile-pic");
  const userNameElement = document.getElementById("user-name");
  const dropdownBtn = document.getElementById('profile-dropdown-btn');
  const dropdown = document.getElementById('profile-dropdown');
  const jobPostsContainer = document.getElementById("job-posts-container");
  const loadingIndicator = document.getElementById("loading-indicator");
  
  // Pagination variables
  let currentPage = 1;
  const postsPerPage = 9;
  let isLoading = false;
  let hasMorePosts = true;

  // Current user token
  const token = localStorage.getItem("token");
  let currentUserId = null;

  setupFilterDropdowns();
  setupClearFilters();

  // Dropdown toggle functionality
  dropdownBtn?.addEventListener('click', function(e) {
    e.stopPropagation();
    dropdown?.classList.toggle('hidden');
  });
  
  // Close dropdown when clicking outside
  document.addEventListener('click', function() {
    dropdown?.classList.add('hidden');
  });
  
  // Prevent dropdown from closing when clicking inside it
  dropdown?.addEventListener('click', function(e) {
    e.stopPropagation();
  });

  // Infinite scroll handler
  window.addEventListener('scroll', () => {
    if (isLoading || !hasMorePosts) return;
    
    const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
    if (scrollTop + clientHeight >= scrollHeight - 100) {
      loadMoreJobs();
    }
  });

  // Add modal event listeners
  document.getElementById('close-modal')?.addEventListener('click', closeJobModal);
  
  // Close modal when clicking outside content
  document.getElementById('job-modal')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('job-modal')) {
      closeJobModal();
    }
  });

  async function loadMoreJobs(shouldReset = false) {
    if (isLoading || (!hasMorePosts && !shouldReset)) return;
    
    if (shouldReset) {
      currentPage = 1;
      hasMorePosts = true;
      jobPostsContainer.innerHTML = ''; // Clear existing posts
    }
    
    isLoading = true;
    
    // Show loading indicator only if we have posts already
    if (currentPage > 1) {
      loadingIndicator.classList.remove('hidden');
    } else {
      document.getElementById('no-jobs-message')?.classList.remove('hidden');
      document.getElementById('no-jobs-message').textContent = "Loading job posts...";
    }
    
    try {
      const response = await fetchJobs(currentPage, postsPerPage);
      
      if (response.length === 0) {
        hasMorePosts = false;
        
        if (currentPage === 1) {
          // No jobs at all
          document.getElementById('no-jobs-message')?.classList.remove('hidden');
          document.getElementById('no-jobs-message').innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h3 class="mt-4 text-lg font-medium text-gray-300">No job posts found</h3>
            <p class="mt-1 text-gray-500">Be the first to post a job opportunity!</p>
          `;
        } else if (jobPostsContainer.children.length > 0) {
          // No more jobs to load, but we have some already
          const noMoreJobs = document.createElement('div');
          noMoreJobs.className = 'no-more-jobs';
          noMoreJobs.style.gridColumn = '1 / -1';
          noMoreJobs.style.textAlign = 'center';
          noMoreJobs.style.padding = '2rem';
          noMoreJobs.style.color = '#666';
          noMoreJobs.textContent = 'No more job posts to load';
          jobPostsContainer.appendChild(noMoreJobs);
        }
      } else {
        // We got some jobs
        renderJobPosts(response);
        currentPage++;
        document.getElementById('no-jobs-message')?.classList.add('hidden');
        
        // Check if we got fewer jobs than requested - means no more
        if (response.length < postsPerPage) {
          hasMorePosts = false;
        }
      }
    } catch (error) {
      console.error("Error loading more jobs:", error);
      hasMorePosts = false; // On error, assume no more posts
      document.getElementById('no-jobs-message')?.classList.remove('hidden');
      document.getElementById('no-jobs-message').textContent = "Error loading job posts";
    } finally {
      isLoading = false;
      loadingIndicator.classList.add('hidden');
    }
  }

  function setupFilterDropdowns() {
  // Company filter
  const companyBtn = document.getElementById('company-filter-btn');
  const companyDropdown = document.getElementById('company-filter-dropdown');
  const companySearch = document.getElementById('company-search');
  
  companyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    companyDropdown.classList.toggle('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!companyDropdown.classList.contains('hidden')) {
      companySearch.focus();
      fetchCompanies();
    }
  });

  // Job Title filter
  const jobTitleBtn = document.getElementById('jobtitle-filter-btn');
  const jobTitleDropdown = document.getElementById('jobtitle-filter-dropdown');
  const jobTitleSearch = document.getElementById('jobtitle-search');
  
  jobTitleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    jobTitleDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!jobTitleDropdown.classList.contains('hidden')) {
      jobTitleSearch.focus();
      fetchJobTitles();
    }
  });

  // Skills filter
  const skillsBtn = document.getElementById('skills-filter-btn');
  const skillsDropdown = document.getElementById('skills-filter-dropdown');
  const skillsSearch = document.getElementById('skills-search');
  
  skillsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    skillsDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!skillsDropdown.classList.contains('hidden')) {
      skillsSearch.focus();
      fetchSkills();
    }
  });

  // Location filter
  const locationBtn = document.getElementById('location-filter-btn');
  const locationDropdown = document.getElementById('location-filter-dropdown');
  const locationSearch = document.getElementById('location-search');
  
  locationBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    locationDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!locationDropdown.classList.contains('hidden')) {
      locationSearch.focus();
      fetchLocations();
    }
  });

  // Posted time filter
  const postedBtn = document.getElementById('posted-filter-btn');
  const postedDropdown = document.getElementById('posted-filter-dropdown');
  
  postedBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    postedDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
  });

  // Close dropdowns when clicking outside
  document.addEventListener('click', () => {
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
  });

  // Prevent dropdown from closing when clicking inside
  companyDropdown.addEventListener('click', (e) => e.stopPropagation());
  jobTitleDropdown.addEventListener('click', (e) => e.stopPropagation());
  skillsDropdown.addEventListener('click', (e) => e.stopPropagation());
  locationDropdown.addEventListener('click', (e) => e.stopPropagation());
  postedDropdown.addEventListener('click', (e) => e.stopPropagation());

  // Search functionality for each filter
  companySearch.addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const items = document.querySelectorAll('#company-results .company-item');
    
    items.forEach(item => {
      const companyName = item.dataset.company.toLowerCase();
      if (companyName.includes(searchTerm)) {
        item.style.display = 'flex';
      } else {
        item.style.display = 'none';
      }
    });
  });

  jobTitleSearch.addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const items = document.querySelectorAll('#jobtitle-results .filter-option');
    
    items.forEach(item => {
      const title = item.textContent.toLowerCase();
      if (title.includes(searchTerm)) {
        item.style.display = 'block';
      } else {
        item.style.display = 'none';
      }
    });
  });

  skillsSearch.addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const items = document.querySelectorAll('#skills-results .filter-option');
    
    items.forEach(item => {
      const skill = item.textContent.toLowerCase();
      if (skill.includes(searchTerm)) {
        item.style.display = 'block';
      } else {
        item.style.display = 'none';
      }
    });
  });

  locationSearch.addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const items = document.querySelectorAll('#location-results .filter-option');
    
    items.forEach(item => {
      const location = item.textContent.toLowerCase();
      if (location.includes(searchTerm)) {
        item.style.display = 'block';
      } else {
        item.style.display = 'none';
      }
    });
  });

  // Posted time filter selection
  document.querySelectorAll('#posted-filter-dropdown button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      currentFilters.postedTime = e.target.dataset.time;
      document.getElementById('posted-filter-btn').textContent = e.target.textContent;
      loadMoreJobs(true); 
    });
  });
}

async function fetchCompanies() {
  try {
    const response = await fetch('http://localhost:5002/api/jobs/companies', {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      }
    });
    
    if (response.ok) {
      const companies = await response.json();
      renderCompanies(companies);
    }
  } catch (error) {
    console.error('Error fetching companies:', error);
  }
}

function renderCompanies(companies) {
  const container = document.getElementById('company-results');
  container.innerHTML = '';
  
  companies.forEach(company => {
    const item = document.createElement('div');
    item.className = 'company-item';
    item.dataset.company = company.companyName;
    item.innerHTML = `
      ${company.companyLogo ? 
        `<img src="${company.companyLogo.startsWith('http') ? company.companyLogo : `http://localhost:5002${company.companyLogo}`}" 
          alt="${company.companyName}" class="company-logo-small">` : 
        `<div class="company-logo-small bg-[#1E1E1E] flex items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-[#8E44AD]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>`
      }
      <span class="text-white text-sm">${company.companyName}</span>
    `;
    
    item.addEventListener('click', () => {
      currentFilters.company = company.companyName;
      document.getElementById('company-filter-btn').textContent = company.companyName;
      loadMoreJobs(true); // Reload with new filters
    });
    
    container.appendChild(item);
  });
}

// Fetch job titles from API
async function fetchJobTitles() {
  try {
    const response = await fetch('http://localhost:5002/api/jobs/titles', {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      }
    });
    
    if (response.ok) {
      const titles = await response.json();
      renderJobTitles(titles);
    }
  } catch (error) {
    console.error('Error fetching job titles:', error);
  }
}

// Render job titles in dropdown
function renderJobTitles(titles) {
  const container = document.getElementById('jobtitle-results');
  container.innerHTML = '';
  
  titles.forEach(title => {
    const item = document.createElement('button');
    item.className = 'w-full text-left px-3 py-2 text-sm text-white hover:bg-[#8E44AD]/20 rounded filter-option';
    item.textContent = title;
    
    item.addEventListener('click', () => {
      currentFilters.jobTitle = title;
      document.getElementById('jobtitle-filter-btn').textContent = title;
      loadMoreJobs(true); // Reload with new filters
    });
    
    container.appendChild(item);
  });
}

// Fetch skills from API
async function fetchSkills() {
  try {
    const response = await fetch('http://localhost:5002/api/jobs/skills', {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      }
    });
    
    if (response.ok) {
      const skills = await response.json();
      renderSkills(skills);
    }
  } catch (error) {
    console.error('Error fetching skills:', error);
  }
}

// Render skills in dropdown
function renderSkills(skills) {
  const container = document.getElementById('skills-results');
  container.innerHTML = '';
  
  skills.forEach(skill => {
    const item = document.createElement('button');
    item.className = 'w-full text-left px-3 py-2 text-sm text-white hover:bg-[#8E44AD]/20 rounded filter-option';
    item.textContent = skill;
    
    item.addEventListener('click', () => {
      currentFilters.skills = skill;
      document.getElementById('skills-filter-btn').textContent = skill;
      loadMoreJobs(true); // Reload with new filters
    });
    
    container.appendChild(item);
  });
}

// Fetch locations from API
async function fetchLocations() {
  try {
    const response = await fetch('http://localhost:5002/api/jobs/locations', {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      }
    });
    
    if (response.ok) {
      const locations = await response.json();
      renderLocations(locations);
    }
  } catch (error) {
    console.error('Error fetching locations:', error);
  }
}

// Render locations in dropdown
function renderLocations(locations) {
  const container = document.getElementById('location-results');
  container.innerHTML = '';
  
  locations.forEach(location => {
    const item = document.createElement('button');
    item.className = 'w-full text-left px-3 py-2 text-sm text-white hover:bg-[#8E44AD]/20 rounded filter-option';
    item.textContent = location;
    
    item.addEventListener('click', () => {
      currentFilters.location = location;
      document.getElementById('location-filter-btn').textContent = location;
      loadMoreJobs(true); // Reload with new filters
    });
    
    container.appendChild(item);
  });
}

  async function fetchJobs(page, limit) {
    try {
      let url = `http://localhost:5002/api/jobs?page=${page}&limit=${limit}`;
      
      // Add filters to URL
      const params = new URLSearchParams();
      if (currentFilters.company) params.append('company', currentFilters.company);
      if (currentFilters.jobTitle) params.append('jobTitle', currentFilters.jobTitle);
      if (currentFilters.skills) params.append('skills', currentFilters.skills);
      if (currentFilters.location) params.append('location', currentFilters.location);
      if (currentFilters.postedTime) params.append('postedTime', currentFilters.postedTime);
      
      if (params.toString()) {
        url += `&${params.toString()}`;
      }
      
      const response = await fetch(url, {
        headers: { 
          "Authorization": `Bearer ${localStorage.getItem('token')}`,
          "Content-Type": "application/json"
        }
      });

      if (response.ok) {
        const data = await response.json();
        return Array.isArray(data) ? data : (data.jobs || []);
      }
      return [];
    } catch (error) {
      console.error("Fetch jobs error:", error);
      return [];
    }
  }

  // Replace the setupFilterDropdowns function with this improved version
function setupFilterDropdowns() {
  // Company filter
  const companyBtn = document.getElementById('company-filter-btn');
  const companyDropdown = document.getElementById('company-filter-dropdown');
  const companySearch = document.getElementById('company-search');
  
  companyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    companyDropdown.classList.toggle('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!companyDropdown.classList.contains('hidden')) {
      companySearch.focus();
      fetchCompanies();
    }
  });

  // Job Title filter
  const jobTitleBtn = document.getElementById('jobtitle-filter-btn');
  const jobTitleDropdown = document.getElementById('jobtitle-filter-dropdown');
  const jobTitleSearch = document.getElementById('jobtitle-search');
  
  jobTitleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    jobTitleDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!jobTitleDropdown.classList.contains('hidden')) {
      jobTitleSearch.focus();
      fetchJobTitles();
    }
  });

  // Skills filter
  const skillsBtn = document.getElementById('skills-filter-btn');
  const skillsDropdown = document.getElementById('skills-filter-dropdown');
  const skillsSearch = document.getElementById('skills-search');
  
  skillsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    skillsDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!skillsDropdown.classList.contains('hidden')) {
      skillsSearch.focus();
      fetchSkills();
    }
  });

  // Location filter
  const locationBtn = document.getElementById('location-filter-btn');
  const locationDropdown = document.getElementById('location-filter-dropdown');
  const locationSearch = document.getElementById('location-search');
  
  locationBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    locationDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
    
    if (!locationDropdown.classList.contains('hidden')) {
      locationSearch.focus();
      fetchLocations();
    }
  });

  // Posted time filter with year/month options
  const postedBtn = document.getElementById('posted-filter-btn');
  const postedDropdown = document.getElementById('posted-filter-dropdown');
  
  postedBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    postedDropdown.classList.toggle('hidden');
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    
    // Generate year options dynamically
    if (!postedDropdown.classList.contains('hidden')) {
      const currentYear = new Date().getFullYear();
      const yearOptions = document.getElementById('year-options');
      if (!yearOptions) {
        const yearContainer = document.createElement('div');
        yearContainer.id = 'year-options';
        yearContainer.className = 'space-y-1 border-t border-[#8E44AD]/30 pt-2 mt-2';
        
        // Add last 5 years
        for (let i = 0; i < 5; i++) {
          const year = currentYear - i;
          const btn = document.createElement('button');
          btn.className = 'w-full text-left px-3 py-2 text-sm text-white hover:bg-[#8E44AD]/20 rounded';
          btn.textContent = year;
          btn.dataset.time = `year-${year}`;
          btn.addEventListener('click', (e) => {
            currentFilters.postedTime = e.target.dataset.time;
            document.getElementById('posted-filter-btn').textContent = e.target.textContent;
            loadMoreJobs(true);
          });
          yearContainer.appendChild(btn);
        }
        postedDropdown.appendChild(yearContainer);
      }
    }
  });

  // Search functionality with suggestions
  function setupSearchWithSuggestions(searchInput, resultsContainer, fetchFunction, renderFunction) {
    let debounceTimer;
    
    searchInput.addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      const searchTerm = e.target.value.toLowerCase();
      
      if (searchTerm.length < 2) {
        fetchFunction();
        return;
      }
      
      debounceTimer = setTimeout(async () => {
        try {
          const response = await fetch(`http://localhost:5002/api/jobs/${fetchFunction.name.replace('fetch', '').toLowerCase()}?search=${encodeURIComponent(searchTerm)}`, {
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            renderFunction(data);
          }
        } catch (error) {
          console.error(`Search error:`, error);
        }
      }, 300);
    });
  }

  setupSearchWithSuggestions(companySearch, document.getElementById('company-results'), fetchCompanies, renderCompanies);
  setupSearchWithSuggestions(jobTitleSearch, document.getElementById('jobtitle-results'), fetchJobTitles, renderJobTitles);
  setupSearchWithSuggestions(skillsSearch, document.getElementById('skills-results'), fetchSkills, renderSkills);
  setupSearchWithSuggestions(locationSearch, document.getElementById('location-results'), fetchLocations, renderLocations);

  // Close dropdowns when clicking outside
  document.addEventListener('click', () => {
    document.getElementById('company-filter-dropdown').classList.add('hidden');
    document.getElementById('jobtitle-filter-dropdown').classList.add('hidden');
    document.getElementById('skills-filter-dropdown').classList.add('hidden');
    document.getElementById('location-filter-dropdown').classList.add('hidden');
    document.getElementById('posted-filter-dropdown').classList.add('hidden');
  });

  // Prevent dropdown from closing when clicking inside
  companyDropdown.addEventListener('click', (e) => e.stopPropagation());
  jobTitleDropdown.addEventListener('click', (e) => e.stopPropagation());
  skillsDropdown.addEventListener('click', (e) => e.stopPropagation());
  locationDropdown.addEventListener('click', (e) => e.stopPropagation());
  postedDropdown.addEventListener('click', (e) => e.stopPropagation());
}

// Update the clear filters function
function setupClearFilters() {
  document.getElementById('clear-filters-btn')?.addEventListener('click', () => {
    currentFilters = {
      company: null,
      jobTitle: null,
      skills: null,
      location: null,
      postedTime: null
    };
    
    // Reset button texts
    document.getElementById('company-filter-btn').textContent = 'Company';
    document.getElementById('jobtitle-filter-btn').textContent = 'Job Title';
    document.getElementById('skills-filter-btn').textContent = 'Skills';
    document.getElementById('location-filter-btn').textContent = 'Location';
    document.getElementById('posted-filter-btn').textContent = 'Posted';
    
    loadMoreJobs(true); // Reload without filters
  });
}
  

  function renderJobPosts(jobs) {
    if (!Array.isArray(jobs)) {
      console.error("Expected jobs to be an array, got:", jobs);
      return;
    }

    if (jobs.length === 0) {
      if (currentPage === 1) {
        jobPostsContainer.innerHTML = `
          <div id="no-jobs-found" class="no-jobs-found" style="grid-column: 1 / -1; text-align: center; padding: 3rem;">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 mx-auto text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h3 class="mt-4 text-lg font-medium text-gray-300">No job posts found</h3>
            <p class="mt-1 text-gray-500">Be the first to post a job opportunity!</p>
          </div>
        `;
      }
      return;
    }

    jobs.forEach(job => {
      // Ensure skills is an array
      const skills = Array.isArray(job.skills) ? job.skills : 
                    (typeof job.skills === 'string' ? JSON.parse(job.skills) : []);

      const jobElement = document.createElement('div');
      jobElement.className = 'job-post-card bg-[#2A2A2A] rounded-lg shadow-lg overflow-hidden border border-[#8E44AD]/30 hover:border-[#8E44AD] transition duration-200';
      jobElement.innerHTML = `
        <div class="job-post-content p-6">
          <div class="job-header flex items-start gap-4 mb-4">
            ${job.companyLogo ? `
              <img src="${job.companyLogo.startsWith('http') ? job.companyLogo : `http://localhost:5002${job.companyLogo}`}" 
                alt="Company Logo" class="company-logo w-16 h-16 rounded-lg object-contain border border-[#3A3A3A]">
            ` : `
              <div class="company-logo w-16 h-16 rounded-lg bg-[#1E1E1E] border border-[#3A3A3A] flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8 text-[#8E44AD]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
            `}
            <div class="flex-1">
              <div class="flex justify-between items-start">
                <div>
                  <h3 class="job-title text-xl font-semibold text-white">${job.jobTitle || job.job_title || 'No title'}</h3>
                  <p class="company-name text-[#8E44AD] font-medium">${job.companyName || job.company_name || 'No company'}</p>
                </div>
                <button class="zoom-job-btn text-[#8E44AD] hover:text-white p-1">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
          
          <div class="job-details mb-4">
            <div class="detail-row flex justify-between mb-2">
              <span class="detail-label text-gray-400">Location:</span>
              <span class="detail-value text-white">${job.location || 'Not specified'}</span>
            </div>
            <div class="detail-row flex justify-between mb-2">
              <span class="detail-label text-gray-400">Work Site:</span>
              <span class="detail-value text-white">${job.workSite || job.work_site || 'Not specified'}</span>
            </div>
            <div class="detail-row flex justify-between mb-2">
              <span class="detail-label text-gray-400">Experience:</span>
              <span class="detail-value text-white">${job.experience || 'Not specified'}</span>
            </div>
            <div class="detail-row flex justify-between mb-2">
              <span class="detail-label text-gray-400">Last Date:</span>
              <span class="detail-value text-white">${job.lastDate || job.last_date || 'Not specified'}</span>
            </div>
          </div>
          
          <div class="job-description mb-4">
            <p class="text-gray-400 text-sm mb-1">Description:</p>
            <p class="job-description-text text-white text-sm">${job.jobDescription || job.job_description || 'No description provided'}</p>
          </div>
          
          <div class="skills-container mb-4">
            <p class="skills-title text-gray-400 text-sm mb-2">Required Skills:</p>
            <div class="skills-list flex flex-wrap gap-2">
              ${skills.map(skill => `
                <span class="skill-tag bg-[#8E44AD]/20 text-[#D0A0E0] px-3 py-1 rounded-full text-xs">${skill}</span>
              `).join('')}
            </div>
          </div>
          
          <div class="flex flex-col gap-2">
            <a href="${job.jobLink || job.job_link || '#'}" target="_blank" class="apply-button bg-[#8E44AD] hover:bg-[#9B59B6] text-white text-center py-2 px-4 rounded-lg transition duration-200">
              Apply Now
            </a>
            
            ${job.canDelete || (job.user_id && job.user_id === currentUserId) ? `
              <button data-job-id="${job.id}" class="delete-job-btn text-[#FF6B6B] hover:bg-[#FF6B6B]/10 py-1 px-3 rounded text-sm transition duration-200">
                Delete Post
              </button>
            ` : ''}
          </div>
        </div>
        
        <div class="job-footer bg-[#1E1E1E] px-6 py-3 border-t border-[#3A3A3A] flex justify-between items-center">
          <div class="posted-by flex items-center gap-2">
            <img src="${getAvatarUrl(job.postedBy?.avatar || job.user_avatar)}" alt="Profile" class="posted-by-avatar w-7 h-7 rounded-full border border-[#8E44AD] object-cover">
            <span class="posted-by-name text-gray-400 text-sm">${job.postedBy?.name || job.user_name || 'Unknown'}</span>
          </div>
          <span class="post-date text-gray-500 text-xs">${new Date(job.createdAt || job.created_at).toLocaleDateString()}</span>
        </div>
      `;
      
      jobPostsContainer.appendChild(jobElement);
      
      // Add click handler for zoom button
      const zoomBtn = jobElement.querySelector('.zoom-job-btn');
      if (zoomBtn) {
        zoomBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openJobModal(job);
        });
      }
      
      // Also make the entire card clickable if desired
      jobElement.addEventListener('click', () => {
        openJobModal(job);
      });
    });

    // Add event listeners to delete buttons
    document.querySelectorAll('.delete-job-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const jobId = btn.dataset.jobId;
        if (confirm('Are you sure you want to delete this job post?')) {
          await deleteJobPost(jobId);
        }
      });
    });
  }

  // Function to open job details modal
  function openJobModal(job) {
    const modal = document.getElementById('job-modal');
    const modalTitle = document.getElementById('modal-job-title');
    const modalContent = document.getElementById('modal-job-content');
    
    if (!modal || !modalTitle || !modalContent) return;
    
    // Set modal title
    modalTitle.textContent = job.jobTitle || job.job_title || 'Job Details';
    
    // Ensure skills is an array
    const skills = Array.isArray(job.skills) ? job.skills : 
                  (typeof job.skills === 'string' ? JSON.parse(job.skills) : []);

    // Populate modal content
    modalContent.innerHTML = `
      <div class="flex flex-col gap-6">
        <!-- Company Info -->
        <div class="flex items-start gap-4">
          ${job.companyLogo ? `
            <img src="${job.companyLogo.startsWith('http') ? job.companyLogo : `http://localhost:5002${job.companyLogo}`}" 
              alt="Company Logo" class="company-logo w-20 h-20 rounded-lg object-contain border border-[#3A3A3A]">
          ` : `
            <div class="company-logo w-20 h-20 rounded-lg bg-[#1E1E1E] border border-[#3A3A3A] flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 text-[#8E44AD]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
          `}
          <div>
            <p class="text-lg font-semibold text-[#8E44AD]">${job.companyName || job.company_name || 'No company'}</p>
            <p class="text-sm text-gray-400">${job.location || 'Location not specified'}</p>
          </div>
        </div>
        
        <!-- Job Details -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="bg-[#1E1E1E] p-4 rounded-lg">
            <p class="text-sm text-gray-400 mb-1">Experience</p>
            <p class="text-white">${job.experience || 'Not specified'}</p>
          </div>
          <div class="bg-[#1E1E1E] p-4 rounded-lg">
            <p class="text-sm text-gray-400 mb-1">Work Site</p>
            <p class="text-white">${job.workSite || job.work_site || 'Not specified'}</p>
          </div>
          <div class="bg-[#1E1E1E] p-4 rounded-lg">
            <p class="text-sm text-gray-400 mb-1">Last Date</p>
            <p class="text-white">${job.lastDate || job.last_date || 'Not specified'}</p>
          </div>
          <div class="bg-[#1E1E1E] p-4 rounded-lg">
            <p class="text-sm text-gray-400 mb-1">Posted On</p>
            <p class="text-white">${new Date(job.createdAt || job.created_at).toLocaleDateString()}</p>
          </div>
        </div>
        
        <!-- Job Description -->
        <div>
          <p class="text-sm font-medium text-[#8E44AD] mb-2">Job Description</p>
          <div class="bg-[#1E1E1E] p-4 rounded-lg">
            <p class="text-white whitespace-pre-line">${job.jobDescription || job.job_description || 'No description provided'}</p>
          </div>
        </div>
        
        <!-- Skills -->
        <div>
          <p class="text-sm font-medium text-[#8E44AD] mb-2">Required Skills</p>
          <div class="flex flex-wrap gap-2">
            ${skills.map(skill => `
              <span class="skill-tag bg-[#8E44AD]/20 text-[#D0A0E0] px-3 py-1 rounded-full text-xs">${skill}</span>
            `).join('')}
          </div>
        </div>
        
        <!-- Action Buttons -->
        <div class="flex flex-col gap-2 mt-6">
          <a href="${job.jobLink || job.job_link || '#'}" target="_blank" class="apply-button bg-[#8E44AD] hover:bg-[#9B59B6] text-white text-center py-2 px-4 rounded-lg transition duration-200">
            Apply Now
          </a>
          
          ${job.canDelete || (job.user_id && job.user_id === currentUserId) ? `
            <button data-job-id="${job.id}" class="delete-job-btn text-[#FF6B6B] hover:bg-[#FF6B6B]/10 py-1 px-3 rounded text-sm transition duration-200">
              Delete Post
            </button>
          ` : ''}
        </div>
      </div>
    `;
    
    // Show modal
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    
    // Add event listener for delete button in modal
    const deleteBtn = modalContent.querySelector('.delete-job-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const jobId = deleteBtn.dataset.jobId;
        if (confirm('Are you sure you want to delete this job post?')) {
          await deleteJobPost(jobId);
          closeJobModal();
        }
      });
    }
  }

  // Function to close job details modal
  function closeJobModal() {
    const modal = document.getElementById('job-modal');
    if (modal) {
      modal.classList.add('hidden');
      document.body.style.overflow = 'auto';
    }
  }

  async function deleteJobPost(jobId) {
    try {
      const response = await fetch(`http://localhost:5002/api/jobs/${jobId}`, {
        method: 'DELETE',
        headers: { 
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });
      
      if (response.ok) {
        showSuccess('Job post deleted successfully');
        // Reload posts from the beginning
        await loadMoreJobs(true);
      } else {
        const error = await response.json();
        showError(error.message || 'Failed to delete job post');
      }
    } catch (error) {
      console.error("Delete error:", error);
      showError("Failed to delete job post");
    }
  }

  // Load user profile
  async function loadUserProfile() {
    if (!token) {
      setGuestUser();
      return;
    }

    try {
      const response = await fetch("http://localhost:5000/api/user/profile", {
        headers: { 
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });

      if (response.ok) {
        const user = await response.json();
        currentUserId = user.id;
        setUserProfile(user);
      } else if (response.status === 401) {
        showError("Session expired. Please sign in again.");
        setGuestUser();
      } else {
        throw new Error("Failed to fetch user data");
      }
    } catch (error) {
      console.error("Error loading profile:", error);
      showError("Failed to load profile information");
      setGuestUser();
    }
  }

  function setUserProfile(user) {
    let avatarSrc;
    if (user.avatar) {
      if (user.avatar.startsWith('http')) {
        avatarSrc = user.avatar;
      } else if (user.avatar.startsWith('/uploads/')) {
        avatarSrc = `http://localhost:5002${user.avatar}`;
      } else {
        avatarSrc = `http://localhost:5000${user.avatar}`;
      }
    } else {
      const name = encodeURIComponent(user.name || user.email.split('@')[0]);
      avatarSrc = `https://ui-avatars.com/api/?name=${name}&background=random`;
    }
    
    if (profilePic) profilePic.src = avatarSrc;
    if (navProfilePic) navProfilePic.src = avatarSrc;
    if (userNameElement) userNameElement.textContent = user.name || user.email.split('@')[0];
  }

  function setGuestUser() {
    if (profilePic) profilePic.src = "Images/default-avatar.png";
    if (navProfilePic) navProfilePic.src = "Images/default-avatar.png";
    if (userNameElement) userNameElement.textContent = "Guest";
  }

  function getAvatarUrl(avatar) {
    if (!avatar) return "Images/default-avatar.png";
    if (avatar.startsWith('http')) return avatar;
    if (avatar.startsWith('/uploads/')) return `http://localhost:5002${avatar}`;
    return `http://localhost:5000${avatar}`;
  }

  // Helper functions for showing messages
  function showError(message) {
    const alertDiv = document.createElement("div");
    alertDiv.className = "fixed top-4 right-4 p-4 rounded-md shadow-lg z-50 bg-red-600 text-white";
    alertDiv.textContent = message;
    
    document.body.appendChild(alertDiv);
    
    setTimeout(() => {
      alertDiv.classList.add("opacity-0", "transition-opacity", "duration-500");
      setTimeout(() => alertDiv.remove(), 500);
    }, 3000);
  }

  function showSuccess(message) {
    const alertDiv = document.createElement("div");
    alertDiv.className = "fixed top-4 right-4 p-4 rounded-md shadow-lg z-50 bg-green-600 text-white";
    alertDiv.textContent = message;
    
    document.body.appendChild(alertDiv);
    
    setTimeout(() => {
      alertDiv.classList.add("opacity-0", "transition-opacity", "duration-500");
      setTimeout(() => alertDiv.remove(), 500);
    }, 3000);
  }

  // Logout functionality
  window.logout = function() {
    localStorage.removeItem("token");
    window.location.href = "/SignIn.html";
  };

  // Initial load
  await loadUserProfile();
  await loadMoreJobs(); // Load first page of jobs
});