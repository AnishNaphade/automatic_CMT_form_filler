# CMT Form Filler Agent 📝

Automatically extract metadata from research papers and fill Microsoft CMT (Conference Management Toolkit) forms with a single command.

## Features ✨

- **Automated Metadata Extraction**: Parse DOCX research papers to extract:
  - Paper title
  - Abstract
  - Author names, emails, and affiliations
  - Keywords (with auto-generation if missing)
  - Acknowledgments
  - References

- **Smart Form Filling**: Intelligently identify and fill CMT form fields using:
  - Multi-selector CSS queries to find fields across different CMT versions
  - Dynamic author field handling (auto-add more authors if needed)
  - Automatic keyword joining and formatting

- **User-Friendly CLI**: Easy-to-use command line interface with:
  - Real-time progress feedback with emoji indicators
  - Dry-run mode to preview extracted metadata
  - Graceful error handling

- **Comprehensive Testing**: Full test suite validating extraction logic

## Installation 🚀

```bash
# Clone or download the project
cd FORM_FILLER

# Install dependencies
npm install
```

## Usage 📖

### Basic Usage

```bash
node agent.js --paper <path-to-paper.docx> --url <cmt-form-url>
```

### Options

| Option | Description | Required |
|--------|-------------|----------|
| `--paper <path>` | Path to the DOCX research paper | ✓ |
| `--url <url>` | CMT submission form URL | ✓ |
| `--dry-run` | Extract metadata without filling form | ✗ |

### Examples

**Extract metadata and preview before filling:**
```bash
node agent.js --paper ./my-paper.docx --url "https://cmt3.research.microsoft.com/..." --dry-run
```

**Auto-fill the CMT form:**
```bash
node agent.js --paper ./my-paper.docx --url "https://cmt3.research.microsoft.com/..."
```

### Workflow

1. **Prepare**: Place your DOCX paper in any accessible location
2. **Login**: Open CMT and navigate to your submission form (keep the URL handy)
3. **Run**: Execute the agent with paper path and form URL
4. **Confirm**: When prompted, confirm you're logged into CMT in the browser
5. **Review**: The agent fills the form; review all fields before submitting
6. **Submit**: Manually submit the form through CMT

## Project Structure 📁

```
FORM_FILLER/
├── agent.js                 # Main entry point
├── parser/
│   └── docx-parser.js      # Extracts metadata from DOCX files
├── filler/
│   └── cmt-filler.js       # Automates CMT form filling
├── utils/
│   └── formatting.js       # Text formatting utilities
├── tests/
│   └── test-parser.js      # Comprehensive test suite
├── package.json            # Project dependencies
└── README.md              # This file
```

## Testing 🧪

Run the test suite to validate the parser:

```bash
npm test
```

Output example:
```
✅ Extract title from paper
✅ Extract abstract from paper
✅ Extract authors from paper
✅ Extract keywords from paper
✅ Extract references from paper
✅ Return valid metadata structure

Results: 12 passed, 0 failed
```

## How It Works 🔧

### DocxParser

Extracts metadata from DOCX files using the `mammoth` library:

1. **Converts DOCX to plaintext** with formatting preserved
2. **Identifies sections** using regex patterns (Abstract, Keywords, etc.)
3. **Extracts structured data**:
   - Title: First substantial non-header line
   - Abstract: Text after "Abstract" keyword
   - Authors: Found via email addresses, affiliations, or name patterns
   - Keywords: Parsed from Keywords section or auto-generated
   - References: Extracted from References section

### CmtFiller

Automates CMT form filling using Playwright browser automation:

1. **Launches browser** in visible mode (allows user authentication)
2. **Waits for user confirmation** that they're logged in
3. **Queries multiple CSS selectors** to find form fields (adapts to different CMT versions)
4. **Fills fields intelligently**:
   - Title and abstract fields
   - Author names and affiliations (handles dynamic additions)
   - Keywords (joined with commas)
   - Optional fields like acknowledgments and references
5. **Keeps browser open** for manual review and submission

## Dependencies 📦

- **mammoth** `^1.9.0` - Convert DOCX to plaintext
- **playwright** `^1.46.0` - Browser automation for form filling
- **dotenv** `^16.4.5` - Environment variable management

## Requirements ⚠️

- Node.js 16+ (for ES module support)
- Research paper in DOCX format
- Active CMT account with submission form URL
- Modern browser (Chrome/Edge recommended for Playwright)

## Tips & Troubleshooting 💡

### Paper Not Found
```
❌ Error: Paper file not found: ./my-paper.docx
```
**Solution**: Verify the file path is correct and the file exists

### Form Fields Not Filled
The agent tries multiple CSS selectors. If fields aren't found:
- Ensure you're logged into CMT in the browser
- Check that the URL points to an active submission form
- Some custom CMT instances may use different field selectors

### Author Extraction Issues
If authors aren't extracted correctly:
- Ensure author names are in standard format (e.g., "John Smith")
- Email addresses help the parser identify authors
- The tool uses affiliations to match authors with email addresses

### Keywords Not Found
If no keywords are in the paper:
- The tool automatically generates keywords from title and abstract
- Keywords are extracted from common variations: "Keywords", "Key terms", "Categories"

## Advanced Usage 🚀

### Dry-Run Mode
Test extraction without filling the form:
```bash
node agent.js --paper ./paper.docx --url "..." --dry-run
```

This shows:
- Extracted title and preview of abstract
- Number of authors found
- Keywords identified
- References parsed

### Integration with CI/CD
The agent can be integrated into workflows:
```bash
npm start -- --paper paper.docx --url "$CMT_FORM_URL" --dry-run
```

## Contributing 🤝

To improve the parser or filler:

1. Add test cases to `tests/test-parser.js`
2. Run `npm test` to validate changes
3. Update extraction logic in `parser/docx-parser.js` or form filling logic in `filler/cmt-filler.js`

## Limitations ⚙️

- **DOCX only**: PDFs and other formats not currently supported
- **Plaintext extraction**: Tables and complex layouts may not parse perfectly
- **Author extraction**: Works best with standard paper formats; custom layouts may need tuning
- **Field matching**: CMT form selectors may vary by conference; requires multiple fallback selectors

## License 📄

MIT

## Support 📞

For issues or questions:
1. Check the troubleshooting section above
2. Review the test suite for usage examples
3. Enable `--dry-run` mode to debug extraction
4. Check browser console in the Playwright window for form filling errors

---

**Happy paper submissions!** 🎓✨
