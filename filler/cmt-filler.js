import { chromium } from 'playwright';
import { createInterface } from 'readline';

/**
 * CMT Form Filler - automates filling Microsoft CMT forms
 */
export class CmtFiller {
  constructor() {
    this.browser = null;
    this.page = null;
    this.context = null;
  }

  /**
   * Initialize browser - open Chrome with profile selector
   */
  async init() {
    try {
      console.log('🌐 Opening Chrome - select your profile...');
      
      // Get temp directory for a temporary profile
      const os = await import('os');
      const path = await import('path');
      const tempDir = path.join(os.tmpdir(), `cmt-profile-${Date.now()}`);
      
      // Launch Chrome with temporary profile - shows profile selector
      this.context = await chromium.launchPersistentContext(tempDir, {
        headless: false,
        args: [
          '--disable-blink-features=AutomationControlled'
        ]
      });
      
      this.browser = this.context;
      
      // Get first page or create new one
      const pages = this.context.pages();
      this.page = pages.length > 0 ? pages[0] : await this.context.newPage();
      
      // Wait briefly for page to stabilize
      await this.page.waitForTimeout(1000);
      
      console.log('✓ Chrome opened - select your profile, then log in if needed');
      
    } catch (error) {
      throw new Error(`Failed to initialize browser: ${error.message}`);
    }
  }

  /**
   * Fill CMT form with extracted paper metadata
   * @param {string} url - The CMT form URL
   * @param {Object} metadata - Extracted paper metadata
   */
  async fillForm(url, metadata) {
    if (!url || !metadata) {
      throw new Error('URL and metadata are required');
    }

    if (!this.page) await this.init();

    try {
      console.log(`\n� Navigating to: ${url}`);
      await this.page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });

      // Give user a moment to see if they're logged in
      await this.page.waitForTimeout(2000);

      const isLoggedIn = await this.page.evaluate(() => {
        return document.body.innerText.toLowerCase().includes('logout') ||
               document.body.innerText.toLowerCase().includes('profile') ||
               document.querySelectorAll('input[type="text"], textarea').length > 0;
      });

      if (!isLoggedIn) {
        console.log('⏳ Please log in to CMT in the browser window.');
        console.log('   Press Enter in terminal once you are logged in...\n');
        await this.waitForUserInput();
      }

      const summary = { filled: 0, skipped: 0 };

      // Fill paper title
      if (metadata.title && metadata.title !== 'Title not found') {
        if (await this.fillField([
          'input[name*="title" i]',
          'input[placeholder*="title" i]',
          '#paper-title',
          '[aria-label*="title" i]'
        ], metadata.title)) {
          summary.filled++;
        } else {
          summary.skipped++;
        }
      }

      // Fill abstract
      if (metadata.abstract && metadata.abstract !== 'Abstract not found in expected format') {
        if (await this.fillField([
          'textarea[name*="abstract" i]',
          'textarea[placeholder*="abstract" i]',
          '#abstract-textarea',
          '[aria-label*="abstract" i]'
        ], metadata.abstract)) {
          summary.filled++;
        } else {
          summary.skipped++;
        }
      }

      // Fill authors
      if (metadata.authors && metadata.authors.length > 0) {
        await this.fillAuthors(metadata.authors);
        summary.filled++;
      }

      // Fill keywords
      if (metadata.keywords && metadata.keywords.length > 0) {
        if (await this.fillField([
          'input[name*="keyword" i]',
          '[placeholder*="keyword" i]'
        ], metadata.keywords.join(', '))) {
          summary.filled++;
        } else {
          summary.skipped++;
        }
      }

      // Fill other common fields
      await this.fillOptionalFields(metadata);

      console.log(`\n✅ Form filling complete!`);
      console.log(`   Fields filled: ${summary.filled}`);
      console.log(`   Fields skipped: ${summary.skipped}`);
      console.log('\n⚠️  Please review all fields and submit the form manually.');
    } catch (error) {
      console.error('❌ Error during form filling:', error.message);
      throw error;
    }
  }

  /**
   * Wait for user input via readline interface
   */
  async waitForUserInput() {
    return new Promise(resolve => {
      const rl = createInterface({
        input: process.stdin,
        output: process.stdout
      });
      rl.question('', () => {
        rl.close();
        resolve();
      });
    });
  }

  /**
   * Try multiple selectors to fill a field
   */
  async fillField(selectors, value) {
    if (!value) return false;
    
    for (const selector of selectors) {
      try {
        const element = await this.page.$(selector);
        if (element) {
          await element.click();
          await this.page.waitForTimeout(100); // Brief wait for focus
          await element.fill(value);
          const preview = typeof value === 'string' ? value.substring(0, 40) : String(value);
          console.log(`   ✓ Filled: ${preview}${value.length > 40 ? '...' : ''}`);
          return true;
        }
      } catch (e) {
        // Continue trying next selector
      }
    }
    return false;
  }

  /**
   * Fill author information - handle CMT's dynamic author fields
   */
  async fillAuthors(authors) {
    if (!authors || authors.length === 0) return;

    console.log(`\n   Filling ${authors.length} author(s)...`);
    
    try {
      // Find author input fields
      const authorInputs = await this.page.$$('input[name*="author" i], input[id*="author" i]');

      if (authorInputs.length > 0) {
        // Fill each author field
        for (let i = 0; i < Math.min(authors.length, authorInputs.length); i++) {
          const author = authors[i];
          await authorInputs[i].click();
          await this.page.waitForTimeout(50);
          await authorInputs[i].fill(author.name);
          console.log(`     ✓ Author ${i + 1}: ${author.name}`);
        }

        // Click "Add author" button if there are more authors
        if (authors.length > authorInputs.length) {
          const addAuthorBtn = await this.page.$('button:has-text("Add"), button:has-text("Add author"), button:has-text("+")');
          if (addAuthorBtn) {
            for (let i = authorInputs.length; i < authors.length; i++) {
              await addAuthorBtn.click();
              await this.page.waitForTimeout(500); // Wait for new field
              const newInputs = await this.page.$$('input[name*="author" i], input[id*="author" i]');
              if (newInputs.length > 0) {
                await newInputs[newInputs.length - 1].fill(authors[i].name);
                console.log(`     ✓ Author ${i + 1}: ${authors[i].name}`);
              }
            }
          }
        }
      } else {
        // Try alternative selectors for author fields
        for (let i = 0; i < authors.length; i++) {
          const author = authors[i];
          const selectors = [
            `input[name*="author${i + 1}" i]`,
            `input[id*="author${i + 1}" i]`,
            `input[placeholder*="author" i]`
          ];
          await this.fillField(selectors, author.name);
        }
      }

      // Fill affiliations
      await this.fillAffiliations(authors);
    } catch (error) {
      console.error(`   ⚠️  Error filling authors: ${error.message}`);
    }
  }

  /**
   * Fill affiliation fields
   */
  async fillAffiliations(authors) {
    const affSelectors = [
      'input[name*="affiliation" i]',
      'input[name*="institution" i]',
      'input[id*="affiliation" i]',
      'input[placeholder*="affiliation" i]'
    ];

    const affInputs = await this.page.$$(affSelectors.join(', '));
    for (let i = 0; i < Math.min(authors.length, affInputs.length); i++) {
      const author = authors[i];
      if (author.affiliation) {
        await affInputs[i].click();
        await affInputs[i].fill(author.affiliation);
        console.log(`Filled affiliation for author ${i + 1}: ${author.affiliation}`);
      }
    }
  }

  /**
   * Fill optional fields with smart defaults
   */
  async fillOptionalFields(metadata) {
    // Fill any acknowledgment field
    if (metadata.acknowledgments) {
      await this.fillField([
        'textarea[name*="acknow" i]',
        'textarea[id*="acknowledgment" i]'
      ], metadata.acknowledgments);
    }

    // Fill references if field exists
    if (metadata.references && metadata.references.length > 0) {
      const refText = metadata.references.slice(0, 10).join('\n');
      await this.fillField([
        'textarea[name*="reference" i]',
        'textarea[id*="reference" i]'
      ], refText);
    }
  }

  /**
   * Upload paper file to CMT form
   * @param {string} paperPath - Path to the DOCX/PDF paper file
   */
  async uploadPaper(paperPath) {
    const fileInputs = await this.page.$$('input[type="file"]');

    for (const input of fileInputs) {
      try {
        await input.setInputFiles(paperPath);
        console.log(`Uploaded paper file: ${paperPath}`);
        return true;
      } catch (e) {
        // Try next input
      }
    }
    console.warn('Could not find file upload input or path was invalid');
    return false;
  }

  /**
   * Close browser and cleanup
   */
  async close() {
    try {
      if (this.browser) {
        // For persistent context, just close the browser
        await this.browser.close();
        console.log('✓ Browser closed successfully');
      }
    } catch (error) {
      console.error('Error closing browser:', error.message);
    }
  }
}