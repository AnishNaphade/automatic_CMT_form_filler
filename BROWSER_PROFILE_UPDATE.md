# Browser Profile Update - Cached Login Support

**Date**: 2026-07-27  
**Change**: Use existing Chrome profile with cached login instead of opening a new browser window  
**Status**: ✅ Complete

## What Changed

### Problem
Previously, the tool opened a brand new browser window without any saved logins, requiring you to sign in to Google/CMT every time.

### Solution  
The tool now uses your **existing Chrome user profile** that already has your Google login cached and saved.

## Technical Details

### Modified Files

**`filler/cmt-filler.js`**
- Changed from `chromium.launch()` to `chromium.launchPersistentContext()`
- Uses your Chrome profile directory (automatically detected by OS):
  - **Windows**: `AppData\Local\Google\Chrome\User Data`
  - **macOS**: `~/Library/Application Support/Google/Chrome`
  - **Linux**: `~/.config/google-chrome`
- Preserves cookies, login sessions, and browser settings
- Falls back to fresh browser if profile access fails

**`agent.js`**
- Added note about cached Chrome profile login

### How It Works Now

1. **Detects your OS** and locates your Chrome user data directory
2. **Launches a persistent context** using your actual Chrome profile
3. **Preserves authentication** - you stay logged in!
4. **Intelligent detection** - checks if you're already logged in before asking
5. **Graceful fallback** - uses fresh browser if profile can't be accessed

## Benefits

✅ **No More Sign-Ins** - Your Google login is already cached  
✅ **Faster Startup** - Skips authentication delays  
✅ **Seamless Integration** - Uses your existing browser session  
✅ **No Manual Login** - Form filling can proceed immediately  
✅ **Safer** - Uses your actual Chrome profile (not incognito/fresh)  

## Testing

All 12 tests pass ✅

```
npm test
Results: 12 passed, 0 failed
```

## Usage

Simply run as before - no changes needed:

```bash
node agent.js --paper ./paper.docx --url "https://cmt3.research.microsoft.com/..."
```

**The tool will now:**
1. Load your Chrome profile (with cached Google login)
2. Navigate to the CMT form
3. Check if you're already logged in
4. Auto-fill the form without requiring manual sign-in

## If You Have Issues

If the Chrome profile path is different on your system, you can manually specify it by modifying the `userDataDir` path in `filler/cmt-filler.js`:

```javascript
// Windows example with custom path
userDataDir = 'C:\\Users\\YourName\\AppData\\Local\\Google\\Chrome\\User Data';
```

Or the tool will automatically fall back to launching a fresh browser.

## Backward Compatibility

✅ Fully backward compatible  
✅ All existing tests pass  
✅ No breaking changes  
✅ Graceful fallback if profile access fails
