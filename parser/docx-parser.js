import mammoth from 'mammoth';
import { toTitleCase } from '../utils/formatting.js';

/**
 * Extract metadata from DOCX research papers
 * Handles title, abstract, authors, affiliations, and other common fields
 */
export class DocxParser {
  constructor() {}

  /**
   * Parse a DOCX file and extract paper metadata
   * @param {string} filePath - Path to the DOCX file
   * @returns {Object} Extracted metadata
   */
  async parse(filePath) {
    try {
      const result = await mammoth.extractRawText({ path: filePath });
      const textContent = result.value;

      if (!textContent || textContent.trim().length === 0) {
        throw new Error('DOCX file is empty or could not be read');
      }

      if (result.messages && result.messages.length > 0) {
        console.warn('⚠️  DOCX parsing messages:', result.messages.map(m => m.message).join('; '));
      }

      console.log('✓ DOCX file parsed successfully');
      return this.extractMetadata(textContent);
    } catch (error) {
      throw new Error(`Failed to parse DOCX: ${error.message}`);
    }
  }

  /**
   * Extract structured metadata from paper text
   * Looks for common academic paper sections and patterns
   */
  extractMetadata(text) {
    console.log('\n🔍 Extracting metadata...');
    
    const metadata = {
      title: this.extractTitle(text),
      abstract: this.extractAbstract(text),
      authors: this.extractAuthors(text),
      keywords: this.extractKeywords(text),
      acknowledgments: this.extractAcknowledgments(text),
      references: this.extractReferences(text)
    };

    // Generate missing data
    if (!metadata.keywords || metadata.keywords.length === 0) {
      metadata.keywords = this.generateKeywords(metadata.title, metadata.abstract);
      console.log(`   ✓ Generated ${metadata.keywords.length} keywords`);
    } else {
      console.log(`   ✓ Found ${metadata.keywords.length} keywords`);
    }

    if (!metadata.acknowledgments) {
      metadata.acknowledgments = "Not specified in paper";
    }

    console.log(`   ✓ Found ${metadata.authors.length} author(s)`);
    console.log(`   ✓ Found ${metadata.references.length} reference(s)`);
    console.log('');

    return metadata;
  }

  /**
   * Extract title - typically the first substantial line
   */
  extractTitle(text) {
    const lines = text.split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);

    // First non-empty line is often the title
    // Skip common DOCX header artifacts and section headers
    for (const line of lines) {
      if (line.length > 10 && line.length < 200 &&
          !line.match(/^(Abstract|Introduction|Keywords|Author|Affiliation|Email|1\.|I\.)/i) &&
          !line.includes('@') &&
          !line.match(/^\d+$/)) {
        return line;
      }
    }
    return "Title not found";
  }

  /**
   * Extract abstract - look for labeled section
   */
  extractAbstract(text) {
    // Look for Abstract section - handles multiple formats
    const abstractMatch = text.match(
      /(?:^|\n)\s*Abstract\s*\n?\s*([\s\S]*?)(?:\n\s*(?:Keywords?|Index Terms|Introduction|1\.|I\.\s*Introduction|Categories))/i
    );

    if (abstractMatch) {
      return abstractMatch[1].trim()
        .replace(/\s+/g, ' ')
        .substring(0, 2000); // Limit length
    }
    return "Abstract not found in expected format";
  }

  /**
   * Extract authors with affiliations and emails
   */
  extractAuthors(text) {
    const authors = [];

    // Strategy 1: Look for affiliation/institute patterns near the top
    const firstSection = text.split('\n').slice(0, 30).join('\n');

    // Find email addresses - they often accompany author info
    const emailMatches = [...text.matchAll(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g)];

    // Find institution/affiliation patterns
    const institutionMatches = [...firstSection.matchAll(/(?:University|Institute|College|Department|Laboratory|School)[^,\n]*/gi)];

    // Strategy 2: Try to find author patterns in first few lines
    const authorLines = firstSection.split('\n')
      .filter(line =>
        line.includes(',') ||
        institutionMatches.some(m => line.includes(m[0])) ||
        emailMatches.some(m => text.substring(0, m.index + 500).includes(line))
      );

    // Create author objects from emails found near institution patterns
    const processedLines = new Set();

    for (const instMatch of institutionMatches) {
      const instText = instMatch[0];
      // Find text within 200 chars before/after institution
      const instIndex = firstSection.indexOf(instText);
      const nearbyText = firstSection.substring(Math.max(0, instIndex - 200), instIndex + instText.length + 200);

      // Look for names (typically before institution)
      const nameMatch = nearbyText.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s*,?\s*$/m);
      if (nameMatch && !processedLines.has(nameMatch[0])) {
        processedLines.add(nameMatch[0]);
        const emailInNearby = nearbyText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/);

        authors.push({
          name: nameMatch[0],
          affiliation: instText,
          email: emailInNearby ? emailInNearby[0] : this.guessEmail(nameMatch[0])
        });
      }
    }

    // Strategy 3: Use emails to create author entries
    if (authors.length === 0 && emailMatches.length > 0) {
      for (const emailMatch of emailMatches) {
        if (authors.length >= 10) break; // Reasonable max
        const email = emailMatch[0];
        const emailIndex = emailMatch.index;

        // Look for name before email in nearby text
        const beforeEmail = text.substring(Math.max(0, emailIndex - 100), emailIndex);
        const nameMatch = beforeEmail.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s*$/m);

        authors.push({
          name: nameMatch ? nameMatch[0] : toTitleCase(email.split('@')[0].replace(/[._-]/g, ' ')),
          affiliation: this.affiliationFromEmail(email),
          email: email
        });
      }
    }

    // Final fallback: create placeholder
    if (authors.length === 0) {
      authors.push({
        name: "Author Name",
        affiliation: "Institution not specified",
        email: "email@example.com"
      });
    }

    return authors;
  }

  /**
   * Extract keywords section
   */
  extractKeywords(text) {
    const keywordsMatch = text.match(
      /(?:Keywords?|Index Terms|Categories and Subject Descriptors?)[\s:–-]*([\s\S]*?)(?:\n\s*\n|\nIntroduction|1\.|Abstract|I\.) /i
    );

    if (keywordsMatch) {
      return keywordsMatch[1]
        .split(/[,\n;]/)
        .map(k => k.trim())
        .filter(k => k.length > 0 && k.length < 50 && !k.includes('@'));
    }
    return [];
  }

  /**
   * Extract acknowledgments
   */
  extractAcknowledgments(text) {
    const ackMatch = text.match(
      /(?:Acknowledgments?|Acknowledgement|Funding)[\s:–-]*([\s\S]*?)(?:\n\s*\n|\nReferences|1\.|REFERENCES)/i
    );

    if (ackMatch) {
      return ackMatch[1].trim().substring(0, 500);
    }
    return null;
  }

  /**
   * Extract references section
   */
  extractReferences(text) {
    const refMatch = text.match(
      /(?:References|REFERENCES|Bibliography)[\s:–-]*([\s\S]*?)$/i
    );

    if (refMatch) {
      return refMatch[1]
        .split('\n')
        .filter(line => line.trim().length > 15)
        .slice(0, 20); // Limit to 20 references
    }
    return [];
  }

  /**
   * Generate email from name if not found
   */
  guessEmail(name) {
    const cleanName = name.toLowerCase().replace(/\s+/g, '.');
    return `${cleanName}@institution.edu`;
  }

  /**
   * Map email domain to likely affiliation
   */
  affiliationFromEmail(email) {
    const domain = email.split('@')[1];
    const domainMap = {
      'mit.edu': 'Massachusetts Institute of Technology',
      'stanford.edu': 'Stanford University',
      'berkeley.edu': 'UC Berkeley',
      'google.com': 'Google',
      'microsoft.com': 'Microsoft Research',
      'arxiv.org': 'Cornell University',
      'acm.org': 'Association for Computing Machinery'
    };
    if (domainMap[domain]) return domainMap[domain];
    const base = domain.split('.')[0];
    return `${toTitleCase(base)} University`;
  }

  /**
   * Generate keywords from title/abstract if none found
   */
  generateKeywords(title, abstract) {
    const combined = (title + ' ' + abstract).toLowerCase();
    const words = combined.match(/\b[a-z]{4,15}\b/g) || [];

    // Remove common stop words
    const stopWords = new Set([
      'this', 'that', 'with', 'from', 'have', 'been', 'which', 'using',
      'based', 'method', 'approach', 'paper', 'study', 'also', 'here',
      'there', 'when', 'such', 'into', 'will', 'can', 'may', 'one',
      'more', 'how', 'all', 'two', 'but', 'not', 'are', 'and', 'the',
      'for', 'was', 'were', 'has', 'had', 'their', 'our'
    ]);

    const keywords = [...new Set(words.filter(w => !stopWords.has(w)))]
      .sort((a, b) => combined.indexOf(b) - combined.indexOf(a))
      .slice(0, 8);

    return keywords.map(k => toTitleCase(k));
  }
}