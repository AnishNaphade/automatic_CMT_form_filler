document.getElementById('fill-btn').addEventListener('click', async () => {
  const fileInput = document.getElementById('paper-file');
  const fillBtn = document.getElementById('fill-btn');

  if (!fileInput.files.length) {
    showStatus('Please select a DOCX file', 'error');
    return;
  }

  try {
    fillBtn.disabled = true;
    showStatus('<span class="spinner"></span>Extracting metadata from DOCX...', 'loading');

    const file = fileInput.files[0];
    console.log('File selected:', file.name);

    const text = await extractTextFromDocx(file);
    console.log('=== RAW TEXT (first 2000 chars) ===');
    console.log(text.substring(0, 2000));
    console.log('=== END RAW TEXT ===');

    const data = parseMetadata(text);
    console.log('Parsed metadata:', JSON.stringify(data, null, 2));

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || !tabs.length || !tabs[0]?.id) {
      throw new Error('No active browser tab found');
    }

    showStatus('<span class="spinner"></span>Filling form fields...', 'loading');
    const result = await sendToTabWithFallback(tabs[0].id, data);
    console.log('Form fill response:', result);

    const fieldsText = result?.result?.fieldsFilled ? ` (${result.result.fieldsFilled.join(', ')})` : '';
    showStatus(`✅ Form filled successfully!${fieldsText}`, 'success');
    setTimeout(() => window.close(), 2500);

  } catch (error) {
    console.error('Popup error:', error);
    showStatus('❌ ' + (error.message || 'An unexpected error occurred.'), 'error');
  } finally {
    fillBtn.disabled = false;
  }
});

async function sendToTabWithFallback(tabId, data) {
  try {
    return await sendMessagePromise(tabId, { action: 'fillForm', data });
  } catch (err) {
    console.warn('Initial message failed, injecting content script:', err.message);
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/content-script.js']
      });
      return await sendMessagePromise(tabId, { action: 'fillForm', data });
    } catch (injectionErr) {
      throw new Error('Cannot communicate with active tab. Navigate to the form page and refresh.');
    }
  }
}

function sendMessagePromise(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const lastErr = chrome.runtime.lastError;
      if (lastErr) return reject(new Error(lastErr.message));
      if (!response) return reject(new Error('No response from content script.'));
      if (!response.success) return reject(new Error(response.error || 'Form filling failed.'));
      resolve(response);
    });
  });
}

async function extractTextFromDocx(file) {
  const arrayBuffer = await file.arrayBuffer();
  const mammoth = await loadMammoth();
  const result = await mammoth.extractRawText({ arrayBuffer });
  console.log('Mammoth extractRawText completed, length:', result.value.length);
  return result.value;
}

async function loadMammoth() {
  if (window.mammoth) return window.mammoth;

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'mammoth.browser.min.js';
    script.onload = () => {
      if (window.mammoth) resolve(window.mammoth);
      else reject(new Error('Mammoth not available after load'));
    };
    script.onerror = () => reject(new Error('Failed to load Mammoth library'));
    document.head.appendChild(script);
  });
}

// =============================================================
// METADATA PARSING — designed for academic papers
// =============================================================

function parseMetadata(text) {
  console.log('--- Parsing metadata ---');

  const title = extractTitle(text);
  const abstract = extractAbstract(text);
  const keywords = extractKeywords(text, title, abstract);
  const authors = extractAuthors(text);
  const acknowledgments = extractAcknowledgments(text);
  const references = extractReferences(text);

  console.log(`  Title: "${title}"`);
  console.log(`  Abstract length: ${abstract.length}`);
  console.log(`  Keywords: ${Array.isArray(keywords) ? keywords.join(', ') : keywords}`);
  console.log(`  Authors: ${authors.map(a => `${a.name} <${a.email}>`).join(', ')}`);

  return {
    title,
    abstract,
    keywords: Array.isArray(keywords) ? keywords.join(', ') : keywords,
    authors,
    acknowledgments,
    references
  };
}

function extractTitle(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  for (const line of lines) {
    // Title: long enough, not too long, not a section header, not an email, not a number
    if (
      line.length > 10 &&
      line.length < 250 &&
      // Skip section headers
      !line.match(/^(abstract|keywords|index terms|introduction|author|affiliation|email|references|1\.|i\.|ii\.|iii\.)/i) &&
      // Skip lines containing email addresses
      !/@/.test(line) &&
      // Skip lines that are just numbers
      !line.match(/^\d+$/) &&
      // Skip lines that look like departments/institutions
      !line.match(/^(department|university|institute|college|school|prof\.|dr\.)/i) &&
      // Skip lines that are mostly institution info (contain city, country patterns)
      !line.match(/pune|india|usa|china|germany/i)
    ) {
      return line;
    }
  }
  return 'Title not found';
}

function extractAbstract(text) {
  // Strategy 1: Regex for "Abstract" section followed by a terminator
  const abstractMatch = text.match(
    /(?:^|\n)\s*Abstract[\s—–:\-]*\n?\s*([\s\S]*?)(?:\n\s*(?:Keywords?|Index Terms|Introduction|1\.|I\.\s+[A-Z]|Categories|CCS))/i
  );

  if (abstractMatch && abstractMatch[1].trim().length > 20) {
    return abstractMatch[1].trim().replace(/\s+/g, ' ').substring(0, 2500);
  }

  // Strategy 2: Line-by-line capture after "Abstract"
  const lines = text.split('\n').map(l => l.trim());
  let capturing = false;
  let result = '';

  for (const line of lines) {
    const lower = line.toLowerCase();

    if (lower.match(/^abstract[\s—–:\-]*$/i) || lower.startsWith('abstract—') || lower.startsWith('abstract:') || lower === 'abstract') {
      capturing = true;
      // Capture text after the header on the same line
      const afterHeader = line.replace(/^abstract[\s—–:\-]*/i, '').trim();
      if (afterHeader.length > 0) result += afterHeader + ' ';
      continue;
    }

    if (capturing) {
      if (
        lower.match(/^keywords?[\s—–:\-]*/i) ||
        lower.match(/^index\s+terms/i) ||
        lower.match(/^introduction/i) ||
        lower.match(/^(1\.|I\.)\s/i) ||
        lower.match(/^(ii?\.|II?\.)?\s*introduction/i)
      ) {
        break;
      }
      if (line.length > 0) {
        result += line + ' ';
      }
    }
  }

  return result.trim().replace(/\s+/g, ' ').substring(0, 2500) || 'Abstract not found';
}

function extractKeywords(text, title, abstract) {
  // Look for Keywords/Index Terms section
  const keywordsMatch = text.match(
    /(?:Keywords?|Index Terms)[\s—–:\-]*([\s\S]*?)(?:\n\s*\n|\n\s*(?:Introduction|1\.|I\.\s+[A-Z]))/i
  );

  if (keywordsMatch) {
    const rawKw = keywordsMatch[1].trim();
    // Split by comma, semicolon, or newline
    const list = rawKw
      .split(/[,;\n]/)
      .map(k => k.replace(/[.\s]+$/, '').trim())
      .filter(k => k.length > 1 && k.length < 60 && !k.includes('@'));
    if (list.length > 0) return list;
  }

  return generateKeywords(title, abstract);
}

function generateKeywords(title, abstract) {
  const combined = ((title || '') + ' ' + (abstract || '')).toLowerCase();
  const words = combined.match(/\b[a-z]{4,15}\b/g) || [];

  const stopWords = new Set([
    'this', 'that', 'with', 'from', 'have', 'been', 'which', 'using',
    'based', 'method', 'approach', 'paper', 'study', 'also', 'here',
    'there', 'when', 'such', 'into', 'will', 'can', 'may', 'one',
    'more', 'how', 'all', 'two', 'but', 'not', 'are', 'and', 'the',
    'for', 'was', 'were', 'has', 'had', 'their', 'our', 'results',
    'proposed', 'system', 'performance', 'analysis', 'show', 'between'
  ]);

  const unique = [...new Set(words.filter(w => !stopWords.has(w)))];
  return unique.slice(0, 8).map(w => w.charAt(0).toUpperCase() + w.slice(1));
}

// =============================================================
// AUTHOR EXTRACTION
// =============================================================
// Real DOCX text looks like (all on one line, no separators):
//   "Alankar Jagtap Department of Artificial Intelligence and Data ScienceVishwakarma Institute of TechnologyPune, Indiaalankar.jagtap22@vit.edu"
//
// Strategy: Find all emails, then DERIVE author name from email prefix
// because the raw text concatenates name + department + email with no clean separator.

function extractAuthors(text) {
  const authors = [];
  const seenEmails = new Set();

  // Find all email-like patterns in the document
  // NOTE: DOCX raw text may concatenate words with emails, e.g.:
  //   "Pune, Indiaalankar.jagtap22@vit.edu"
  // So we capture liberally and then clean up.
  const emailMatches = [...text.matchAll(/([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g)];

  const firstSection = text.split('\n').slice(0, 40).join('\n');

  for (const match of emailMatches) {
    let rawPrefix = match[1]; // e.g. "Indiaalankar.jagtap22" or "Indiaanish.naphade22"
    const domain = match[2];

    // Clean prefix: strip leading country/city/institution words glued onto the email
    // Pattern: look for where the real email starts — typically after a word boundary
    // where an uppercase word transitions into a lowercase email prefix
    // "Indiaalankar" → strip "India" → "alankar"
    // "Indiamilind" → strip "India" → "milind"
    const cleanedPrefix = cleanEmailPrefix(rawPrefix);
    const cleanEmail = cleanedPrefix + '@' + domain;

    // Skip duplicates
    if (seenEmails.has(cleanEmail.toLowerCase())) continue;
    seenEmails.add(cleanEmail.toLowerCase());

    // Derive author name from cleaned email prefix
    const name = deriveNameFromEmail(cleanedPrefix);

    // Find affiliation near this email in the text
    const affiliation = findAffiliationNearEmail(text, match.index, firstSection);

    authors.push({ name, email: cleanEmail, affiliation });
    console.log(`  Author found: ${name} <${cleanEmail}> @ ${affiliation}`);
  }

  // Fallback: look for standalone name lines at the top
  if (authors.length === 0) {
    const lines = text.split('\n').slice(0, 20).map(l => l.trim());
    for (const line of lines) {
      if (line.match(/^[A-Z][a-z]+\s+[A-Z][a-z]+$/) && !line.toLowerCase().includes('abstract')) {
        authors.push({
          name: line,
          email: 'author@example.com',
          affiliation: 'Institution'
        });
      }
    }
  }

  return authors;
}

function cleanEmailPrefix(rawPrefix) {
  // DOCX raw text often glues country/city names onto the email with no space:
  //   "Indiaalankar.jagtap22" → should be "alankar.jagtap22"
  //   "Indiamilind.kulkarni"  → should be "milind.kulkarni"
  //
  // Strategy: if the prefix contains a dot (firstname.lastname pattern),
  // take everything from the last uppercase-to-lowercase transition before the first dot.
  // If no dot, look for common country/city words at the start and strip them.

  // If there's a dot, the real email prefix likely starts at a lowercase segment before it
  const dotIdx = rawPrefix.indexOf('.');
  if (dotIdx > 0) {
    // Find where the real first-name part starts: scan backwards from the dot
    // looking for where a run of lowercase letters begins after an uppercase letter
    // "Indiaalankar.jagtap22" → at position 5, 'a' starts a lowercase run after 'India'
    const beforeDot = rawPrefix.substring(0, dotIdx);

    // Look for the transition point: last uppercase letter followed by lowercase
    for (let i = beforeDot.length - 1; i >= 1; i--) {
      const prev = beforeDot[i - 1];
      const curr = beforeDot[i];
      // Found the start of the real name: an uppercase letter followed by lowercase
      // but only if there's stuff before it (the garbage prefix)
      if (prev >= 'A' && prev <= 'Z' && curr >= 'a' && curr <= 'z' && i > 1) {
        // Check if what comes before looks like a word (not part of the email)
        const before = beforeDot.substring(0, i);
        // Verify the prefix part has at least one uppercase char (country name)
        if (/[A-Z]/.test(before)) {
          return beforeDot.substring(i - 1).toLowerCase() + rawPrefix.substring(dotIdx);
        }
      }
    }
  }

  // Common country/city/state words that get glued to emails
  const junkPrefixes = [
    'india', 'china', 'japan', 'korea', 'germany', 'france', 'brazil',
    'russia', 'italy', 'spain', 'canada', 'australia', 'mexico',
    'pune', 'mumbai', 'delhi', 'bangalore', 'hyderabad', 'chennai',
    'kolkata', 'ahmedabad', 'jaipur', 'lucknow',
    'london', 'paris', 'tokyo', 'berlin', 'beijing', 'shanghai',
    'maharashtra', 'karnataka', 'tamilnadu', 'telangana'
  ];

  const lowerPrefix = rawPrefix.toLowerCase();
  for (const junk of junkPrefixes) {
    if (lowerPrefix.startsWith(junk) && rawPrefix.length > junk.length + 3) {
      return rawPrefix.substring(junk.length);
    }
  }

  return rawPrefix;
}

function deriveNameFromEmail(prefix) {
  // Remove trailing numbers: "jagtap22" → "jagtap"
  let cleaned = prefix.replace(/\d+$/g, '');

  // Split on dots, underscores, hyphens
  const parts = cleaned.split(/[._-]/).filter(p => p.length > 0);

  // Remove parts that still look like junk (single chars, numbers)
  const nameParts = parts.filter(p => p.length > 1 && !/^\d+$/.test(p));

  // Capitalize each part
  return nameParts
    .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ');
}

function findAffiliationNearEmail(text, emailIndex, firstSection) {
  // Look for institution patterns near this email
  const searchStart = Math.max(0, emailIndex - 300);
  const searchEnd = Math.min(text.length, emailIndex + 50);
  const nearText = text.substring(searchStart, searchEnd);

  // Try to find institution name
  const instMatch = nearText.match(
    /((?:University|Institute|College|Department|Laboratory|School|Research Center|Academy)[^,\n@]*)/i
  );

  if (instMatch) {
    // Clean up: trim and remove trailing email-like stuff
    let inst = instMatch[1].trim();
    // Remove anything after city/country pattern
    const cityMatch = inst.match(/(.*?(?:Pune|Mumbai|Delhi|New York|London|Beijing|Tokyo|Berlin)[^,]*)/i);
    if (cityMatch) inst = cityMatch[1].trim();
    
    // Fix camel case concatenation (e.g. "ScienceVishwakarma" -> "Science, Vishwakarma")
    // but only if it's not a known acronym like "McGill" (handled simply by just doing basic a-Z split)
    inst = inst.replace(/([a-z])([A-Z])/g, '$1, $2');
    
    return inst.substring(0, 200);
  }

  // Fallback: guess from email domain
  return guessAffiliationFromDomain(text.substring(emailIndex).match(/@([A-Za-z0-9.-]+)/)?.[1] || '');
}

function guessAffiliationFromDomain(domain) {
  if (!domain) return 'Institution';
  if (domain.includes('vit.edu')) return 'Vishwakarma Institute of Technology';
  if (domain.includes('mit.edu')) return 'Massachusetts Institute of Technology';
  if (domain.includes('stanford.edu')) return 'Stanford University';
  if (domain.includes('berkeley.edu')) return 'UC Berkeley';
  if (domain.includes('iitb.ac.in')) return 'IIT Bombay';
  if (domain.includes('iitd.ac.in')) return 'IIT Delhi';
  if (domain.includes('google.com')) return 'Google';
  if (domain.includes('microsoft.com')) return 'Microsoft Research';
  const base = domain.split('.')[0];
  return base ? base.charAt(0).toUpperCase() + base.slice(1) + ' Institution' : 'Institution';
}

function extractAcknowledgments(text) {
  const match = text.match(/(?:Acknowledgments?|Acknowledgement|Funding)[\s—–:\-]*([\s\S]*?)(?:\n\s*\n|\nReferences|\nREFERENCES)/i);
  return match ? match[1].trim().substring(0, 1000) : '';
}

function extractReferences(text) {
  const match = text.match(/(?:References|REFERENCES|Bibliography)[\s—–:\-]*([\s\S]*?)$/i);
  if (match) {
    return match[1]
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 15)
      .slice(0, 20);
  }
  return [];
}

function showStatus(message, type) {
  const el = document.getElementById('status');
  el.innerHTML = message;
  el.className = 'status ' + type;
}
