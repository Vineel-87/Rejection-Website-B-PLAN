document.addEventListener("DOMContentLoaded", async () => {

  // 1. USER PROFILE LOADING
  
  const token = localStorage.getItem("token");
  const posterAvatar = document.getElementById("poster-avatar");
  const posterName = document.getElementById("poster-name");
  const companyLogoInput = document.getElementById("company-logo");
  const companyLogoPreview = document.getElementById("company-logo-preview");
  const logoPlaceholder = document.getElementById("logo-placeholder");

  // Set default values for guest user
  if (!token) {
    posterName.textContent = "Guest";
    return;
  }

  try {
    // Fetch user profile from server
    const response = await fetch("http://localhost:5000/api/user/profile", {
      headers: { 
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      }
    });

    if (response.ok) {
      const user = await response.json();
      
      // Set poster avatar
      if (user.avatar) {
        posterAvatar.src = user.avatar.startsWith('http') ? 
          user.avatar : 
          `http://localhost:5000${user.avatar}`;
      } else {
        const name = encodeURIComponent(user.name || user.email.split('@')[0]);
        posterAvatar.src = `https://ui-avatars.com/api/?name=${name}&background=random&size=200`;
      }
      
      // Set poster name
      posterName.textContent = user.name || user.email.split('@')[0];
    }
  } catch (error) {
    console.error("Error loading profile:", error);
  }

  // 2. COMPANY LOGO UPLOAD HANDLER
  
  companyLogoInput.addEventListener("change", function(e) {
    const file = e.target.files[0];
    if (file) {
      // Validate file size (max 2MB)
      if (file.size > 2 * 1024 * 1024) {
        alert("File size exceeds 2MB limit");
        return;
      }
      
      const reader = new FileReader();
      reader.onload = function(event) {
        companyLogoPreview.src = event.target.result;
        companyLogoPreview.classList.remove("hidden");
        logoPlaceholder.classList.add("hidden");
      };
      reader.readAsDataURL(file);
    }
  });

  
  // 3. VALIDATION FUNCTIONS
  
  function validateJobTitle(title) {
    const trimmed = title.trim();
    if (trimmed === "") return { valid: false, message: "Job title is required" };
    if (!/^[a-zA-Z]/.test(trimmed)) {
      return { 
        valid: false, 
        message: "Must start with a letter (e.g. 'Software Engineer')"
      };
    }
    return { valid: true };
  }

  function validateSkills(skills) {
    const trimmed = skills.trim();
    if (trimmed === "") return { valid: false, message: "At least one skill is required" };
    
    const skillList = trimmed.split(',')
      .map(skill => skill.trim())
      .filter(skill => skill !== "");
    
    if (skillList.length === 0) {
      return { valid: false, message: "Enter valid skills separated by commas" };
    }
    
    const invalidSkills = skillList.filter(skill => !/^[a-zA-Z]/.test(skill));
    if (invalidSkills.length > 0) {
      return {
        valid: false,
        message: `These skills must start with a letter: ${invalidSkills.join(', ')}`
      };
    }
    
    return { valid: true };
  }

  function validateExperience(exp) {
    const trimmed = exp.trim();
    if (trimmed === "") return { valid: false, message: "Experience is required" };
    if (!/^[0-9]/.test(trimmed)) {
      return {
        valid: false,
        message: "Must start with a number (e.g. '3+ years', '5-7 years')"
      };
    }
    return { valid: true };
  }

  function validateCompanyName(name) {
    const trimmed = name.trim();
    if (trimmed === "") return { valid: false, message: "Company name is required" };
    if (trimmed.length < 2) {
      return { valid: false, message: "Company name is too short" };
    }
    return { valid: true };
  }

  function validateJobLink(link) {
    try {
      new URL(link);
      return { valid: true };
    } catch {
      return { valid: false, message: "Enter a valid URL (e.g. 'https://company.com/jobs')" };
    }
  }

  function validateLocation(location) {
    const trimmed = location.trim();
    if (trimmed === "") return { valid: false, message: "Location is required" };
    if (!/^[a-zA-Z]/.test(trimmed)) {
      return { 
        valid: false, 
        message: "Must start with a letter (e.g. 'New York', 'London')"
      };
    }
    return { valid: true };
  }

  function validateWorkSite(options) {
    const selectedOptions = Array.from(options)
      .filter(option => option.checked)
      .map(option => option.value);
    
    if (selectedOptions.length === 0) {
      return { valid: false, message: "Select at least one work-site option" };
    }
    return { valid: true };
  }

  function validateJobDescription(description) {
  const trimmed = description.trim();
  if (trimmed === "") return { valid: false, message: "Job description is required" };
  if (trimmed.length < 20) {
    return { 
      valid: false, 
      message: "Description should be at least 20 characters long" 
    };
  }
  return { valid: true };
}
   
function validateLastDate(date) {
  const trimmed = date.trim();
  if (trimmed === "") return { valid: false, message: "Last date to apply is required" };
  return { valid: true };
}


  function setupValidation(fieldId, validator) {
    const field = document.getElementById(fieldId);
    const hintElement = field.nextElementSibling;
    
    field.addEventListener('blur', function() {
      validateAndShowFeedback(field, validator, hintElement);
    });
    
    field.addEventListener('input', function() {
      // Clear error state when user starts typing
      field.classList.remove('border-red-500');
      if (hintElement) {
        hintElement.classList.remove('text-red-400');
        hintElement.classList.add('text-gray-400');
      }
    });
  }

  function validateAndShowFeedback(field, validator, hintElement) {
    const { valid, message } = validator(field.value);
    
    if (!valid) {
      field.classList.add('border-red-500');
      if (hintElement) {
        hintElement.textContent = message;
        hintElement.classList.remove('text-gray-400');
        hintElement.classList.add('text-red-400');
      }
    } else {
      field.classList.remove('border-red-500');
      if (hintElement) {
        hintElement.classList.remove('text-red-400');
        hintElement.classList.add('text-gray-400');
        // Restore original hint text
        const originalHints = {
          'job-title': "Start with letters only (e.g. 'Software Engineer')",
          'skills': "Comma separated, start each with letters (e.g. 'JavaScript, Python')",
          'experience': "Start with numbers (e.g. '3+ years', '5-7 years')",
          'company-name': "Enter the company name (e.g. 'Google')",
          'job-link': "Paste the job posting link here",
          'location': "Start with letters only (e.g. 'New York', 'London')"
        };
        hintElement.textContent = originalHints[field.id] || '';
      }
    }
  }

  // Setup validation for all fields

  setupValidation('job-title', validateJobTitle);
  setupValidation('skills', validateSkills);
  setupValidation('experience', validateExperience);
  setupValidation('company-name', validateCompanyName);
  setupValidation('job-link', validateJobLink);
  setupValidation('location', validateLocation);
  setupValidation('job-description', validateJobDescription);
  setupValidation('last-date', validateLastDate);

  
  // 5. WORK-SITE DROPDOWN FUNCTIONALITY

  const workSiteInput = document.getElementById('work-site-input');
  const workSiteDropdown = document.getElementById('work-site-dropdown');
  const workSiteOptions = document.querySelectorAll('.work-site-option');
  const workSiteHint = document.getElementById('work-site-hint');

  // Toggle dropdown visibility
  workSiteInput.addEventListener('click', function(e) {
    e.stopPropagation();
    workSiteDropdown.classList.toggle('hidden');
    
    // Focus the first option when dropdown opens
    if (!workSiteDropdown.classList.contains('hidden')) {
      const firstOption = workSiteDropdown.querySelector('input[type="checkbox"]');
      if (firstOption) {
        firstOption.focus();
      }
    }
  });

  // Close dropdown when clicking outside
  document.addEventListener('click', function(e) {
    if (!workSiteDropdown.contains(e.target) && e.target !== workSiteInput) {
      workSiteDropdown.classList.add('hidden');
    }
  });

  // Handle option selection/deselection
  workSiteOptions.forEach(option => {
    option.addEventListener('change', updateWorkSiteSelection);
    option.addEventListener('click', function(e) {
      e.stopPropagation(); // Prevent dropdown from closing when clicking options
    });
  });

  // Clear all work-site selections
  document.getElementById('clear-work-site').addEventListener('click', function(e) {
    e.stopPropagation();
    workSiteOptions.forEach(option => {
      option.checked = false;
    });
    updateWorkSiteSelection();
  });

  // Keyboard navigation for dropdown
  workSiteDropdown.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      workSiteDropdown.classList.add('hidden');
      workSiteInput.focus();
    }
  });

  // Update the input field and validation
  function updateWorkSiteSelection() {
    const selectedOptions = Array.from(workSiteOptions)
      .filter(opt => opt.checked)
      .map(opt => opt.value);
    
    workSiteInput.value = selectedOptions.join(', ');
    
    // Validate after selection
    const { valid, message } = validateWorkSite(workSiteOptions);
    if (!valid) {
      workSiteInput.classList.add('border-red-500');
      workSiteHint.classList.remove('text-gray-400');
      workSiteHint.classList.add('text-red-400');
      workSiteHint.textContent = message;
    } else {
      workSiteInput.classList.remove('border-red-500');
      workSiteHint.classList.remove('text-red-400');
      workSiteHint.classList.add('text-gray-400');
      workSiteHint.textContent = selectedOptions.length > 0 
        ? "Selected: " + selectedOptions.join(', ')
        : "Click to select work-site options";
    }
  }

  // Character counter for job description
  const jobDescription = document.getElementById('job-description');
  const descriptionCounter = document.getElementById('description-counter');

  if (jobDescription && descriptionCounter) {
    jobDescription.addEventListener('input', function() {
      descriptionCounter.textContent = this.value.length;
      
      // Clear error state when typing
      this.classList.remove('border-red-500');
      const hintElement = this.nextElementSibling;
      if (hintElement) {
        hintElement.classList.remove('text-red-400');
        hintElement.classList.add('text-gray-400');
      }
    });
 }

  // 6. FORM SUBMISSION HANDLER
 
document.querySelector("form").addEventListener("submit", async function(e) {
  e.preventDefault();
  
  // Validate all fields before submission
  const fields = [
    { id: 'job-title', validator: validateJobTitle },
    { id: 'skills', validator: validateSkills },
    { id: 'experience', validator: validateExperience },
    { id: 'company-name', validator: validateCompanyName },
    { id: 'job-link', validator: validateJobLink },
    { id: 'location', validator: validateLocation },
    { id: 'job-description', validator: validateJobDescription },
    { id: 'last-date', validator: validateLastDate }
  ];

  let allValid = true;
  fields.forEach(({ id, validator }) => {
    const field = document.getElementById(id);
    const hintElement = field.nextElementSibling;
    const { valid } = validator(field.value);
    if (!valid) {
      validateAndShowFeedback(field, validator, hintElement);
      allValid = false;
    }
  });

  // Validate work-site options
  const workSiteCheckboxes = document.querySelectorAll('.work-site-option');
  const workSiteValidation = validateWorkSite(workSiteCheckboxes);
  if (!workSiteValidation.valid) {
    workSiteInput.classList.add('border-red-500');
    workSiteHint.classList.remove('text-gray-400');
    workSiteHint.classList.add('text-red-400');
    workSiteHint.textContent = workSiteValidation.message;
    allValid = false;
  }

  if (!allValid) {
    // Scroll to first error
    const firstError = document.querySelector('.border-red-500') || workSiteInput;
    if (firstError) {
      firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (firstError.id) {
        document.getElementById(firstError.id).focus();
      }
    }
    return;
  }

  // Prepare form data
  const formData = new FormData();
  formData.append("jobTitle", document.getElementById("job-title").value.trim());
  formData.append("skills", document.getElementById("skills").value.trim());
  formData.append("experience", document.getElementById("experience").value.trim());
  formData.append("companyName", document.getElementById("company-name").value.trim());
  formData.append("jobLink", document.getElementById("job-link").value.trim());
  formData.append("location", document.getElementById("location").value.trim());
  formData.append("jobDescription", document.getElementById("job-description").value.trim());
  formData.append("lastDate", document.getElementById("last-date").value.trim());
  
  // Convert workSite options to JSON string
  const selectedWorkSiteOptions = Array.from(workSiteCheckboxes)
    .filter(option => option.checked)
    .map(option => option.value);
  formData.append("workSite", JSON.stringify(selectedWorkSiteOptions));

  // Add company logo if uploaded
  const logoFile = companyLogoInput.files[0];
  if (logoFile) {
    formData.append("company_logo", logoFile);
  }

    try {
      const token = localStorage.getItem("token");
      const response = await fetch("http://localhost:5002/api/jobs", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`
        },
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        // Redirect to job-link.html with a success parameter
        window.location.href = `job-link.html?success=true&jobId=${data.jobId}`;
      } else {
        const error = await response.json();
        alert(`Error: ${error.message || 'Failed to submit job post'}`);
      }
    } catch (error) {
      console.error("Submission error:", error);
      alert("Failed to submit job post. Please try again.");
    }
  });
});