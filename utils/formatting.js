/**
 * Formatting utilities
 */

/**
 * Convert string to title case
 * @param {string} str - Input string
 * @returns {string} Title case version
 */
export function toTitleCase(str) {
  return str.replace(/\b\w/g, l => l.toUpperCase());
}

/**
 * Clean and normalize text
 * @param {string} text - Input text
 * @returns {string} Cleaned text
 */
export function cleanText(text) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7E\n]/g, '')
    .trim();
}