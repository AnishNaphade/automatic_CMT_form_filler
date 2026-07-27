// Background service worker - minimal functionality
// Could be extended for persistent tasks or communication with Node.js

chrome.runtime.onInstalled.addListener(() => {
  console.log('CMT Form Filler extension installed');
});
