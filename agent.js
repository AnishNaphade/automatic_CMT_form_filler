#!/usr/bin/env node

import { readFileSync, existsSync } from 'fs';
import { DocxParser } from './parser/docx-parser.js';
import { CmtFiller } from './filler/cmt-filler.js';

/**
 * Research Paper to CMT Form Filler Agent
 *
 * Usage: node agent.js --paper <path-to-docx> --url <cmt-form-url>
 *
 * The user must log in to CMT first, then provide the form URL.
 */

async function main() {
  const args = process.argv.slice(2);
  const paperPathIndex = args.indexOf('--paper');
  const urlIndex = args.indexOf('--url');

  if (paperPathIndex === -1 || urlIndex === -1) {
    console.log(`
╔════════════════════════════════════════════════════════════════╗
║            CMT Form Filler Agent                              ║
║  Automatically fill research paper metadata in CMT forms       ║
╚════════════════════════════════════════════════════════════════╝

📖 Usage:
   node agent.js --paper <path-to-docx> --url <cmt-form-url>

⚙️  Options:
   --paper <path>    Path to DOCX research paper (required)
   --url <url>       CMT form URL (required)
   --dry-run         Extract metadata without filling form

📝 Example:
   node agent.js --paper ./paper.docx --url "https://cmt3.research.microsoft.com/..."

💡 Notes:
   - Chrome will open with profile selector
   - Pick your profile to use your saved login
   - Review all fields before submitting manually
`);
    process.exit(1);
  }

  const paperPath = args[paperPathIndex + 1];
  const cmtUrl = args[urlIndex + 1];
  const dryRun = args.includes('--dry-run');

  // Validate paper file exists
  if (!existsSync(paperPath)) {
    console.error(`\n❌ Error: Paper file not found: ${paperPath}`);
    process.exit(1);
  }

  console.log(`\n📄 Processing paper: ${paperPath}`);
  console.log(`🔗 Target URL: ${cmtUrl}\n`);

  let parser, filler;

  try {
    // Parse the paper
    parser = new DocxParser();
    const metadata = await parser.parse(paperPath);

    console.log('📋 Extracted Metadata:');
    console.log('─────────────────────────────────────');
    console.log(`  📌 Title: ${metadata.title}`);
    const abstractPreview = metadata.abstract.substring(0, 100);
    const abstractSuffix = metadata.abstract.length > 100 ? '...' : '';
    console.log(`  📝 Abstract: ${abstractPreview}${abstractSuffix}`);
    console.log(`  👥 Authors: ${metadata.authors.map(a => a.name).join(', ')}`);
    if (metadata.keywords && metadata.keywords.length > 0) {
      console.log(`  🏷️  Keywords: ${metadata.keywords.join(', ')}`);
    }
    console.log('─────────────────────────────────────\n');

    if (dryRun) {
      console.log('✅ Dry run complete. Metadata extracted successfully.');
      console.log('   Run without --dry-run to fill the form.');
      process.exit(0);
    }

    // Fill the form
    filler = new CmtFiller();
    await filler.fillForm(cmtUrl, metadata);

    console.log('\n⏰ The browser will remain open for you to review and submit.');
    console.log('   Your Chrome profile login and cookies are cached.');
    console.log('   Press Ctrl+C when done.');

  } catch (error) {
    console.error(`\n❌ Error: ${error.message}`);
    process.exit(1);
  } finally {
    // Cleanup on exit
    process.on('SIGINT', async () => {
      console.log('\n\n🧹 Cleaning up...');
      if (filler) {
        await filler.close();
      }
      process.exit(0);
    });
  }
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});