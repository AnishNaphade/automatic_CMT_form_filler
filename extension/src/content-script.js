// CMT Form Filler Content Script
console.log('CMT Form Filler content script loaded');

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Content script received action:', request.action);

  if (request.action === 'fillForm') {
    fillFormAsync(request.data)
      .then(result => sendResponse({ success: true, result }))
      .catch(error => {
        console.error('Error in fillForm:', error);
        sendResponse({ success: false, error: error.message });
      });
  }
  return true;
});

// --- Helpers ---

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function setFieldValue(field, value) {
  if (!field || value === undefined || value === null || value === '') return false;

  const nativeInputSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  const nativeTextareaSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;

  if (field.tagName === 'TEXTAREA' && nativeTextareaSetter) {
    nativeTextareaSetter.call(field, value);
  } else if (nativeInputSetter) {
    nativeInputSetter.call(field, value);
  } else {
    field.value = value;
  }

  field.dispatchEvent(new Event('focus', { bubbles: true }));
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
  field.dispatchEvent(new Event('blur', { bubbles: true }));
  return true;
}

function clickElement(el) {
  if (!el) return false;
  try {
    el.click();
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return true;
  } catch (e) {
    console.warn('Click failed:', e);
    return false;
  }
}

// --- Identify which inputs belong to the author-add row so smart autofill skips them ---
const authorRowInputs = new Set();

function markAuthorRowInputs() {
  // Find the add-author row: the row that contains the "+ Add" / "Cancel" buttons
  const addBtn = findAddButton();
  if (addBtn) {
    // Walk up to find the container holding the input row, but don't go too high
    let container = addBtn.parentElement;
    for (let depth = 0; depth < 5 && container; depth++) {
      const inputs = container.querySelectorAll('input:not([type="hidden"]), select, textarea');
      // An author add row typically has 3-8 inputs (Email, First, Last, Org, Country)
      // If it has more than 12, we've likely hit a parent form container, so stop.
      if (inputs.length >= 3 && inputs.length <= 12) {
        inputs.forEach(inp => authorRowInputs.add(inp));
        console.log(`Marked ${inputs.length} inputs as author-row inputs (excluded from smart autofill)`);
        break;
      }
      container = container.parentElement;
    }
  }
}

// --- Main async form filler ---

async function fillFormAsync(data) {
  console.log('=== CMT Form Filler: Starting ===');
  console.log('Metadata:', data);

  // Mark author row inputs BEFORE smart autofill runs
  markAuthorRowInputs();

  let filledCount = 0;
  const fieldsFilled = [];

  // 1. Title
  if (data.title && data.title !== 'Title not found') {
    const field = document.querySelector(
      'textarea[name*="title" i], input[name*="title" i], #Title, textarea[id*="title" i], input[id*="title" i], textarea[placeholder*="title" i], input[placeholder*="title" i], [aria-label*="title" i]'
    );
    if (field && !authorRowInputs.has(field) && setFieldValue(field, data.title)) {
      console.log('✓ Title filled');
      filledCount++;
      fieldsFilled.push('Title');
    }
  }

  // 2. Abstract
  if (data.abstract && data.abstract !== 'Abstract not found') {
    const field = document.querySelector(
      'textarea[name*="abstract" i], input[name*="abstract" i], #Abstract, textarea[id*="abstract" i], input[id*="abstract" i], textarea[placeholder*="abstract" i], input[placeholder*="abstract" i], [aria-label*="abstract" i]'
    );
    if (field && !authorRowInputs.has(field) && setFieldValue(field, data.abstract)) {
      console.log('✓ Abstract filled');
      filledCount++;
      fieldsFilled.push('Abstract');
    }
  }

  // 3. Keywords
  if (data.keywords) {
    const field = document.querySelector(
      'input[name*="keyword" i], textarea[name*="keyword" i], #Keywords, input[id*="keyword" i], textarea[id*="keyword" i], input[placeholder*="keyword" i], textarea[placeholder*="keyword" i], [aria-label*="keyword" i]'
    );
    if (field && !authorRowInputs.has(field) && setFieldValue(field, data.keywords)) {
      console.log('✓ Keywords filled');
      filledCount++;
      fieldsFilled.push('Keywords');
    }
  }

  // 4. Authors (async — fills row fields then clicks "+ Add" for each)
  if (data.authors && data.authors.length > 0) {
    const authorCount = await fillAuthorsCMT(data.authors);
    if (authorCount > 0) {
      filledCount++;
      fieldsFilled.push(`Authors (${authorCount})`);
    }
  }

  // 5. Subject Areas — Primary & Secondary domain checkboxes
  const subjectCount = fillSubjectAreas(data);
  if (subjectCount > 0) {
    filledCount++;
    fieldsFilled.push(`Subject Areas (${subjectCount})`);
  }

  // 6. References
  if (data.references && data.references.length > 0) {
    const refText = Array.isArray(data.references) ? data.references.join('\n') : data.references;
    const field = document.querySelector(
      'textarea[name*="reference" i], textarea[id*="reference" i], textarea[placeholder*="reference" i], textarea[name*="bibliography" i]'
    );
    if (field && setFieldValue(field, refText)) {
      console.log('✓ References filled');
      filledCount++;
      fieldsFilled.push('References');
    }
  }

  // 7. Acknowledgments
  if (data.acknowledgments && data.acknowledgments !== 'Not specified in paper') {
    const field = document.querySelector(
      'textarea[name*="acknow" i], textarea[id*="acknow" i], textarea[placeholder*="acknow" i]'
    );
    if (field && setFieldValue(field, data.acknowledgments)) {
      console.log('✓ Acknowledgments filled');
      filledCount++;
      fieldsFilled.push('Acknowledgments');
    }
  }

  // 8. Smart autofill remaining fields (skips author-row inputs)
  const remainingCount = smartAutofillRemainingForm(data);
  if (remainingCount > 0) {
    filledCount += remainingCount;
    fieldsFilled.push(`Autofilled (${remainingCount} extra)`);
  }

  if (filledCount === 0) {
    throw new Error('No form fields could be matched on this webpage.');
  }

  console.log(`=== DONE: ${filledCount} sections filled (${fieldsFilled.join(', ')}) ===`);
  return { filledCount, fieldsFilled };
}

// =====================================================
// AUTHOR FILLING — CMT-specific logic
// =====================================================
// CMT author add row layout (from screenshot):
//   Email [input]  |  First Name [input]  |  Last Name [input]  |  Organization [input]  |  Country/Region [select]
//   [+ Add] [Cancel]
//
// Strategy: For each author →
//   1. Find the visible add-row inputs by label text / nearby headers
//   2. Fill Email, First Name, Last Name, Organization, pick Country
//   3. Click "+ Add"
//   4. Wait 1s for the row to be committed and the add-row to reset
//   5. Repeat

async function fillAuthorsCMT(authors) {
  if (!authors || authors.length === 0) return 0;
  let added = 0;

  console.log(`\n--- Adding ${authors.length} author(s) via CMT add-row ---`);

  for (let i = 0; i < authors.length; i++) {
    const author = authors[i];
    const parts = (author.name || '').split(' ');
    const firstName = parts[0] || '';
    const lastName = parts.slice(1).join(' ') || firstName;

    console.log(`\n  Author ${i + 1}: ${firstName} ${lastName} <${author.email}> @ ${author.affiliation}`);

    // Find the add-author row inputs fresh each iteration (DOM changes after each Add)
    const row = findAuthorAddRow();
    if (!row) {
      console.warn('  ⚠ Could not find author add-row, trying to click "+ Add" to open it');
      // Maybe we need to click an "Add Author" link first to show the row
      const showBtn = findAddButton();
      if (showBtn) {
        clickElement(showBtn);
        await sleep(1500); // Give CMT more time to render the new row or modal
      }
      // Try again
      const retryRow = findAuthorAddRow();
      if (!retryRow) {
        console.error('  ✗ Still no add-row found, skipping author');
        continue;
      }
    }

    const inputs = findAuthorAddRow();
    if (!inputs) continue;

    // Clear and fill each field
    if (inputs.email) {
      inputs.email.value = '';
      setFieldValue(inputs.email, author.email || `${firstName.toLowerCase()}.${lastName.toLowerCase()}@institution.edu`);
      console.log('    ✓ Email filled');
    }
    if (inputs.firstName) {
      inputs.firstName.value = '';
      setFieldValue(inputs.firstName, firstName);
      console.log('    ✓ First Name filled');
    }
    if (inputs.lastName) {
      inputs.lastName.value = '';
      setFieldValue(inputs.lastName, lastName);
      console.log('    ✓ Last Name filled');
    }
    if (inputs.organization) {
      inputs.organization.value = '';
      setFieldValue(inputs.organization, author.affiliation || 'Institution');
      console.log('    ✓ Organization filled');
    }
    if (inputs.country) {
      // Select a reasonable country from the dropdown
      selectCountry(inputs.country, author.affiliation);
      console.log('    ✓ Country/Region selected');
    }

    await sleep(200);

    // Click "+ Add"
    const addBtn = findAddButton();
    if (addBtn) {
      clickElement(addBtn);
      console.log('    ✓ Clicked + Add');
      added++;
      await sleep(1000); // Wait for DOM to commit the row and reset the add fields
    } else {
      console.warn('    ⚠ No Add button found');
    }
  }

  console.log(`--- Authors done: ${added}/${authors.length} added ---\n`);
  return added;
}

function findAuthorAddRow() {
  // Strategy: Find all visible text inputs on the page, then look for a group of them
  // that are near labels like "Email", "First Name", "Last Name", "Organization"

  // Method 1: Find by nearby text labels (works for CMT's table-based layout)
  const allInputs = Array.from(document.querySelectorAll('input[type="text"], input[type="email"], input:not([type]), select'));
  
  let emailField = null;
  let firstNameField = null;
  let lastNameField = null;
  let orgField = null;
  let countryField = null;

  for (const input of allInputs) {
    // Skip hidden inputs
    if (input.offsetParent === null && input.type !== 'hidden') continue;
    // Skip inputs that already have the existing author's data (committed rows)
    // We want the EMPTY or editable add-row inputs

    const context = getInputContext(input);

    if (!emailField && matchesLabel(context, ['email'])) {
      emailField = input;
    } else if (!firstNameField && matchesLabel(context, ['first name', 'firstname', 'first'])) {
      // Make sure it's not the "Last Name" field
      if (!matchesLabel(context, ['last'])) {
        firstNameField = input;
      }
    } else if (!lastNameField && matchesLabel(context, ['last name', 'lastname', 'last', 'surname'])) {
      lastNameField = input;
    } else if (!orgField && matchesLabel(context, ['organization', 'organisation', 'affiliation', 'institution', 'org'])) {
      orgField = input;
    } else if (!countryField && matchesLabel(context, ['country', 'region']) && input.tagName === 'SELECT') {
      countryField = input;
    }
  }

  if (!emailField && !firstNameField && !lastNameField) {
    console.warn('  findAuthorAddRow: Could not locate author input fields. The add row may not be visible.');
    return null;
  }

  console.log('  Found add-row fields:', {
    email: !!emailField,
    firstName: !!firstNameField,
    lastName: !!lastNameField,
    org: !!orgField,
    country: !!countryField
  });

  return { email: emailField, firstName: firstNameField, lastName: lastNameField, organization: orgField, country: countryField };
}

function getInputContext(input) {
  // Gather all text clues around this input
  const parts = [];

  // 1. Direct attributes
  if (input.name) parts.push(input.name);
  if (input.id) parts.push(input.id);
  if (input.placeholder) parts.push(input.placeholder);
  if (input.getAttribute('aria-label')) parts.push(input.getAttribute('aria-label'));

  // 2. Associated <label>
  if (input.labels) {
    Array.from(input.labels).forEach(l => parts.push(l.innerText));
  }

  // 3. Header cells above (for table layout — CMT uses tables)
  const td = input.closest('td, th');
  if (td) {
    const table = td.closest('table');
    if (table) {
      const cellIndex = td.cellIndex;
      const headerRow = table.querySelector('tr');
      if (headerRow && headerRow.cells[cellIndex]) {
        parts.push(headerRow.cells[cellIndex].innerText);
      }
    }
  }

  // 4. Text in parent element
  const parent = input.parentElement;
  if (parent) {
    // Get text nodes only (not child input values)
    const textNodes = Array.from(parent.childNodes)
      .filter(n => n.nodeType === 3)
      .map(n => n.textContent.trim())
      .filter(t => t.length > 0);
    parts.push(...textNodes);

    // Check previous sibling text
    if (input.previousElementSibling) {
      parts.push(input.previousElementSibling.innerText || '');
    }
  }

  // 5. Nearby label-like elements
  const prevSibling = input.previousElementSibling;
  if (prevSibling && (prevSibling.tagName === 'LABEL' || prevSibling.tagName === 'SPAN' || prevSibling.tagName === 'B')) {
    parts.push(prevSibling.innerText || '');
  }

  return parts.join(' ').toLowerCase();
}

function matchesLabel(context, keywords) {
  return keywords.some(kw => context.includes(kw.toLowerCase()));
}

function selectCountry(selectEl, affiliation) {
  if (!selectEl || selectEl.tagName !== 'SELECT') return;

  const aff = (affiliation || '').toLowerCase();

  // Build list of country names to look for (exact match)
  const countryHints = [];
  if (aff.includes('india') || aff.includes('iit') || aff.includes('vit') || aff.includes('nit') || aff.includes('pune') || aff.includes('mumbai') || aff.includes('delhi') || aff.includes('bangalore') || aff.includes('hyderabad') || aff.includes('chennai')) countryHints.push('india');
  if (aff.includes('usa') || aff.includes('united states') || aff.includes('mit') || aff.includes('stanford') || aff.includes('berkeley') || aff.includes('harvard') || aff.includes('princeton')) countryHints.push('united states');
  if (aff.includes('china') || aff.includes('tsinghua') || aff.includes('peking') || aff.includes('beijing') || aff.includes('shanghai')) countryHints.push('china');
  if (aff.includes('oxford') || aff.includes('cambridge') || aff.includes('imperial') || aff.includes('london') || aff.includes('united kingdom')) countryHints.push('united kingdom');
  if (aff.includes('germany') || aff.includes('german') || aff.includes('berlin') || aff.includes('munich')) countryHints.push('germany');
  if (aff.includes('japan') || aff.includes('tokyo') || aff.includes('kyoto')) countryHints.push('japan');
  if (aff.includes('canada') || aff.includes('toronto') || aff.includes('waterloo') || aff.includes('montreal')) countryHints.push('canada');
  if (aff.includes('australia') || aff.includes('sydney') || aff.includes('melbourne')) countryHints.push('australia');
  if (aff.includes('korea') || aff.includes('seoul') || aff.includes('kaist')) countryHints.push('korea');
  if (aff.includes('france') || aff.includes('paris') || aff.includes('inria')) countryHints.push('france');

  let bestIdx = -1;
  let bestLen = Infinity; // prefer shorter option text (more exact country name)

  for (const hint of countryHints) {
    // Use word-boundary regex: match "India" but NOT "Indian" or "British Indian"
    const regex = new RegExp('\\b' + hint + '\\b', 'i');

    for (let i = 0; i < selectEl.options.length; i++) {
      const optText = selectEl.options[i].text;
      if (regex.test(optText) && optText.length < bestLen) {
        bestIdx = i;
        bestLen = optText.length;
      }
    }
  }

  // Fallback for VIT/IIT: explicitly find "India" (exact)
  if (bestIdx < 0 && (aff.includes('vit') || aff.includes('iit') || aff.includes('nit'))) {
    for (let i = 0; i < selectEl.options.length; i++) {
      const optText = selectEl.options[i].text.trim();
      if (/^india$/i.test(optText)) {
        bestIdx = i;
        break;
      }
    }
  }

  if (bestIdx >= 0) {
    selectEl.selectedIndex = bestIdx;
    selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    console.log(`    Country selected: "${selectEl.options[bestIdx].text}"`);
  }
}

function findAddButton() {
  const clickables = Array.from(document.querySelectorAll(
    'button, input[type="button"], input[type="submit"], a, [role="button"], span[onclick], div[onclick], .btn, .button'
  ));

  // Look for "+ Add" or "Add" styled button (CMT uses a blue "+ Add" button)
  const patterns = [
    /^\s*\+?\s*add\s*$/i,           // exact "Add" or "+ Add"
    /add\s*author/i,
    /add\s*co-?author/i,
    /add\s*member/i,
    /\+\s*add/i,
    /add\s*\+/i,
    /new\s*author/i,
  ];

  for (const pattern of patterns) {
    for (const el of clickables) {
      const txt = (el.innerText || el.value || el.title || el.getAttribute('aria-label') || '').trim();
      if (pattern.test(txt)) {
        // Make sure it's not the "Cancel" button
        if (!/cancel/i.test(txt)) {
          return el;
        }
      }
    }
  }

  return null;
}

// =====================================================
// SUBJECT AREAS — Primary & Secondary checkboxes
// =====================================================

function fillSubjectAreas(data) {
  let count = 0;
  const keywords = (data.keywords || '').toLowerCase();
  const title = (data.title || '').toLowerCase();
  const abstract = (data.abstract || '').toLowerCase();
  const paperText = `${title} ${keywords} ${abstract}`;

  // Find all checkbox rows in subject areas
  // CMT uses two checkboxes per row: Primary, Secondary
  // The text of the subject area is typically in the same row or next to the checkboxes

  // Strategy 1: Find checkboxes near subject area text
  const allCheckboxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
  
  // Group checkboxes by their row/parent container
  const subjectRows = [];
  const processed = new Set();

  for (const cb of allCheckboxes) {
    if (processed.has(cb)) continue;

    // Find the row container (tr, div, li, etc)
    const row = cb.closest('tr, div, li, fieldset');
    if (!row) continue;

    // Get all checkboxes in this row
    const rowCheckboxes = Array.from(row.querySelectorAll('input[type="checkbox"]'));
    if (rowCheckboxes.length < 1) continue;

    // Get the text label for this subject area
    const rowText = row.innerText || '';
    
    rowCheckboxes.forEach(c => processed.add(c));
    subjectRows.push({ checkboxes: rowCheckboxes, text: rowText, row });
  }

  // Now look for the Subject Areas section specifically
  const subjectSection = findSectionByHeader(['subject area', 'subject areas', 'primary', 'domain', 'topic']);
  
  if (subjectSection) {
    const sectionCheckboxes = Array.from(subjectSection.querySelectorAll('input[type="checkbox"]'));
    console.log(`Found ${sectionCheckboxes.length} checkboxes in Subject Areas section`);

    // Group into subject items — each subject has a Primary and Secondary checkbox
    // In CMT, they're typically in a table or list where each row = one subject area
    const rows = subjectSection.querySelectorAll('tr, li, .row, div > label');
    let primarySelected = false;
    let secondarySelected = false;

    // Approach: find checkboxes paired with label text
    // CMT layout: [Primary checkbox] [Secondary checkbox] [Subject text]
    // OR: columns — Primary column, Secondary column
    
    // Let's find all label-checkbox groups
    const subjectItems = findSubjectItems(subjectSection);
    console.log(`Found ${subjectItems.length} subject area items`);

    for (const item of subjectItems) {
      const itemText = item.text.toLowerCase();
      const score = calculateRelevanceScore(itemText, paperText, keywords, title);

      console.log(`  Subject: "${item.text.substring(0, 60)}" → score=${score}`);

      if (score > 0) {
        if (item.primaryCb && !primarySelected) {
          item.primaryCb.checked = true;
          clickElement(item.primaryCb);
          item.primaryCb.dispatchEvent(new Event('change', { bubbles: true }));
          primarySelected = true;
          count++;
          console.log(`    ✓ Selected as PRIMARY`);
        } else if (item.secondaryCb && !secondarySelected) {
          item.secondaryCb.checked = true;
          clickElement(item.secondaryCb);
          item.secondaryCb.dispatchEvent(new Event('change', { bubbles: true }));
          secondarySelected = true;
          count++;
          console.log(`    ✓ Selected as SECONDARY`);
        }
      }
    }

    // If nothing matched, select first two items as primary/secondary
    if (!primarySelected && subjectItems.length > 0) {
      const first = subjectItems[0];
      if (first.primaryCb) {
        first.primaryCb.checked = true;
        clickElement(first.primaryCb);
        first.primaryCb.dispatchEvent(new Event('change', { bubbles: true }));
        count++;
        console.log(`    ✓ Fallback: selected first item as PRIMARY`);
      }
    }
    if (!secondarySelected && subjectItems.length > 1) {
      const second = subjectItems[1];
      if (second.secondaryCb) {
        second.secondaryCb.checked = true;
        clickElement(second.secondaryCb);
        second.secondaryCb.dispatchEvent(new Event('change', { bubbles: true }));
        count++;
        console.log(`    ✓ Fallback: selected second item as SECONDARY`);
      }
    }
  }

  // Also handle <select> dropdowns for primary/secondary domain
  const domainSelects = document.querySelectorAll(
    'select[name*="domain" i], select[name*="primary" i], select[name*="secondary" i], select[id*="domain" i], select[id*="primary" i], select[id*="secondary" i]'
  );
  domainSelects.forEach(sel => {
    if (sel.selectedIndex <= 0 && sel.options.length > 1) {
      // Pick best matching option
      let bestIdx = 1;
      for (let i = 1; i < sel.options.length; i++) {
        const optText = sel.options[i].text.toLowerCase();
        if (keywords.split(',').some(k => k.trim() && optText.includes(k.trim())) ||
            title.split(' ').some(w => w.length > 4 && optText.includes(w))) {
          bestIdx = i;
          break;
        }
      }
      sel.selectedIndex = bestIdx;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      count++;
    }
  });

  return count;
}

function findSectionByHeader(headerTexts) {
  // Find a section/div/fieldset that has a heading matching one of the header texts
  const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6, legend, label, b, strong, th, .section-header, .header');
  
  for (const heading of headings) {
    const text = (heading.innerText || '').toLowerCase();
    if (headerTexts.some(h => text.includes(h))) {
      // Return the parent container of this heading
      let container = heading.parentElement;
      for (let d = 0; d < 5 && container; d++) {
        const checkboxes = container.querySelectorAll('input[type="checkbox"]');
        if (checkboxes.length >= 2) {
          return container;
        }
        container = container.parentElement;
      }
    }
  }

  // Fallback: look for elements with "subject" in their id/class
  const candidates = document.querySelectorAll('[id*="subject" i], [class*="subject" i], [id*="domain" i], [class*="domain" i]');
  for (const el of candidates) {
    const checkboxes = el.querySelectorAll('input[type="checkbox"]');
    if (checkboxes.length >= 2) return el;
  }

  return null;
}

function findSubjectItems(section) {
  const items = [];
  
  // Try table rows first (CMT commonly uses tables)
  const tableRows = section.querySelectorAll('tr');
  if (tableRows.length > 0) {
    // Find header row to identify Primary/Secondary column indices
    let primaryCol = -1;
    let secondaryCol = -1;
    
    for (const row of tableRows) {
      const cells = row.querySelectorAll('td, th');
      for (let c = 0; c < cells.length; c++) {
        const cellText = (cells[c].innerText || '').toLowerCase().trim();
        if (cellText.includes('primary')) primaryCol = c;
        if (cellText.includes('secondary')) secondaryCol = c;
      }
      if (primaryCol >= 0 || secondaryCol >= 0) break;
    }

    // Now process each data row
    for (const row of tableRows) {
      const cells = row.querySelectorAll('td, th');
      const checkboxes = row.querySelectorAll('input[type="checkbox"]');
      if (checkboxes.length === 0) continue;
      
      // Get the subject text (usually the last/largest cell)
      let subjectText = '';
      for (const cell of cells) {
        const txt = (cell.innerText || '').trim();
        if (txt.length > subjectText.length && !txt.match(/^(primary|secondary)$/i)) {
          subjectText = txt;
        }
      }

      // Map checkboxes to primary/secondary
      let primaryCb = null;
      let secondaryCb = null;

      if (checkboxes.length >= 2) {
        primaryCb = checkboxes[0];
        secondaryCb = checkboxes[1];
      } else if (checkboxes.length === 1) {
        // Figure out if it's in primary or secondary column
        const cbCell = checkboxes[0].closest('td, th');
        if (cbCell) {
          const idx = cbCell.cellIndex;
          if (idx === primaryCol) primaryCb = checkboxes[0];
          else secondaryCb = checkboxes[0];
        }
      }

      if (subjectText && (primaryCb || secondaryCb)) {
        items.push({ text: subjectText, primaryCb, secondaryCb });
      }
    }
  }

  // Fallback: non-table layout — look for label+checkbox groups
  if (items.length === 0) {
    const labels = section.querySelectorAll('label, span, div');
    for (const label of labels) {
      const checkboxes = label.querySelectorAll('input[type="checkbox"]');
      const text = (label.innerText || '').trim();
      if (checkboxes.length >= 1 && text.length > 10) {
        items.push({
          text,
          primaryCb: checkboxes[0] || null,
          secondaryCb: checkboxes[1] || null
        });
      }
    }
  }

  return items;
}

function calculateRelevanceScore(subjectText, paperText, keywords, title) {
  let score = 0;
  const subjectWords = subjectText.split(/\s+/).filter(w => w.length > 3);

  for (const word of subjectWords) {
    if (paperText.includes(word)) score++;
  }

  // Bonus for keyword matches
  const kwList = keywords.split(',').map(k => k.trim().toLowerCase());
  for (const kw of kwList) {
    if (kw && subjectText.includes(kw)) score += 3;
  }

  // Bonus for title word matches
  const titleWords = title.split(/\s+/).filter(w => w.length > 3);
  for (const tw of titleWords) {
    if (subjectText.includes(tw)) score += 2;
  }

  return score;
}

// =====================================================
// SMART AUTOFILL — remaining form fields
// =====================================================

function smartAutofillRemainingForm(data) {
  let count = 0;

  // A. Dropdown Selects (skip ones in author area or subject area already handled)
  document.querySelectorAll('select').forEach(select => {
    if (authorRowInputs.has(select)) return; // skip author row
    if (select.selectedIndex > 0 && select.value) return; // already filled
    if (select.options.length <= 1) return;

    let chosenIdx = 1;
    const kwText = (data.keywords || '').toLowerCase();
    for (let i = 1; i < select.options.length; i++) {
      const optText = select.options[i].text.toLowerCase();
      if (optText.includes('no') || optText.includes('none') || optText.includes('regular')) {
        chosenIdx = i;
      }
      if (kwText.split(',').some(k => k.trim() && optText.includes(k.trim()))) {
        chosenIdx = i;
        break;
      }
    }
    select.selectedIndex = chosenIdx;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    count++;
  });

  // B. Radio Buttons
  const radioGroups = {};
  document.querySelectorAll('input[type="radio"]').forEach(radio => {
    const name = radio.name || 'unnamed_' + radio.id;
    if (!radioGroups[name]) radioGroups[name] = [];
    radioGroups[name].push(radio);
  });

  Object.values(radioGroups).forEach(group => {
    if (group.some(r => r.checked)) return;
    if (group.length === 0) return;

    let pick = group[0];
    for (const r of group) {
      const txt = (r.parentElement?.innerText || r.nextElementSibling?.innerText || r.value || '').toLowerCase();
      if (txt.includes('no') || txt === 'false') { pick = r; break; }
      if (txt.includes('yes') || txt.includes('agree')) { pick = r; }
    }
    pick.checked = true;
    clickElement(pick);
    pick.dispatchEvent(new Event('change', { bubbles: true }));
    count++;
  });

  // C. Agreement/Policy Checkboxes (NOT subject area ones — those are handled in fillSubjectAreas)
  document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    if (cb.checked) return;
    const labelText = (cb.parentElement?.innerText || cb.nextElementSibling?.innerText || cb.name || cb.id || '').toLowerCase();
    if (
      labelText.includes('agree') || labelText.includes('confirm') ||
      labelText.includes('accept') || labelText.includes('certify') ||
      labelText.includes('declare') || labelText.includes('term') ||
      labelText.includes('policy')
    ) {
      cb.checked = true;
      clickElement(cb);
      cb.dispatchEvent(new Event('change', { bubbles: true }));
      count++;
    }
  });

  // D. Empty text fields (SKIP author row inputs)
  document.querySelectorAll('input[type="text"], textarea').forEach(ctrl => {
    if (authorRowInputs.has(ctrl)) return; // SKIP author row!
    if (ctrl.value && ctrl.value.trim() !== '') return;

    const context = (
      (ctrl.labels && ctrl.labels[0]?.innerText) ||
      ctrl.placeholder || ctrl.name || ctrl.id || ctrl.ariaLabel ||
      ctrl.previousElementSibling?.innerText || ''
    ).toLowerCase();

    if (context.includes('conflict') || context.includes('coi')) {
      setFieldValue(ctrl, 'None');
      count++;
    } else if (context.includes('fund') || context.includes('grant') || context.includes('acknow')) {
      setFieldValue(ctrl, data.acknowledgments || 'None');
      count++;
    } else if (context.includes('reference') || context.includes('biblio')) {
      setFieldValue(ctrl, Array.isArray(data.references) ? data.references.join('\n') : (data.references || 'None'));
      count++;
    } else if (context.includes('link') || context.includes('url') || context.includes('code') || context.includes('repo')) {
      setFieldValue(ctrl, 'https://github.com/anonymous/submission-code');
      count++;
    } else if (context.includes('contribution')) {
      setFieldValue(ctrl, 'All authors contributed equally to the conception, design, and execution of this research.');
      count++;
    } else if (context.includes('country') || context.includes('nation')) {
      setFieldValue(ctrl, 'India');
      count++;
    } else if (context.includes('note') || context.includes('remark') || context.includes('comment') || context.includes('additional')) {
      setFieldValue(ctrl, 'Detailed in manuscript upload.');
      count++;
    }
    // Removed the aggressive "required" fallback that was filling author fields with N/A
  });

  return count;
}
