# Chrome Extension: CMT Form Filler

A Chrome extension that auto-fills CMT (Common Management Tool) research paper submission forms by extracting metadata from DOCX files.

## How to Use

### 1. Install the Extension

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top right)
3. Click **Load unpacked**
4. Select the `extension` folder from this project
5. The extension should appear in your extensions list

### 2. Use the Extension

1. Navigate to a CMT submission form (e.g., `https://cmt3.research.microsoft.com/...`)
2. Click the **CMT Form Filler** extension icon in your Chrome toolbar
3. A popup will appear asking you to select your DOCX file
4. Choose your research paper DOCX file
5. Click **Fill Form**
6. The extension will:
   - Parse your DOCX file
   - Extract: Title, Abstract, Authors, Keywords, References
   - Auto-fill form fields on the CMT page
   - Close automatically when done

## What Gets Filled

| Field | Extracted From |
|-------|-----------------|
| Title | First substantial line in document |
| Abstract | "Abstract" section (or similar heading) |
| Authors | Email addresses found in document |
| Keywords | "Keywords" section (comma/semicolon separated) |
| References | "References" section |

## Files

- `manifest.json` - Extension configuration
- `src/popup.html` - Extension popup UI
- `src/popup.js` - Popup logic
- `src/content-script.js` - Page interaction & form filling
- `src/background.js` - Background service worker

## How It Works

1. **Popup receives file** - User selects DOCX in the extension popup
2. **File sent to content script** - File data sent to the content script running on the CMT page
3. **DOCX parsed** - Uses bundled Mammoth.js library (`src/mammoth.browser.min.js`) to convert DOCX to HTML text
4. **Metadata extracted** - Regex patterns extract title, abstract, authors, keywords, references
5. **Form filled** - DOM queries find form fields and populate with extracted data
6. **Events dispatched** - Change/input events trigger any form validation

## Advantages over Node.js Automation

✅ Direct DOM access - no Playwright delays  
✅ Works with any login state - doesn't need to authenticate  
✅ Runs in user's browser context - can interact with authenticated sessions  
✅ Lightweight - no external processes needed  
✅ Fast - instant form filling once metadata is parsed  

## Troubleshooting

**Extension not appearing?**
- Make sure Developer mode is enabled in `chrome://extensions/`
- Try reloading the extension

**Form fields not filling?**
- Check browser console for errors
- The CMT form might use different field names/IDs - content-script.js selectors may need updating

**File not processing?**
- Make sure it's a valid DOCX file
- Check if Mammoth.js loaded successfully (check Network tab)
- Try a different DOCX file to test

## Future Enhancements

- [ ] Support for PDF files
- [ ] Custom field mapping for different forms
- [ ] Save extraction presets
- [ ] Batch fill multiple forms
- [ ] Integration with research paper repositories (arXiv, ResearchGate, etc.)
