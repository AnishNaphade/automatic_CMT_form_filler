#!/usr/bin/env node

/**
 * Test suite for DocxParser
 * Validates extraction of metadata from various paper formats
 */

import { DocxParser } from '../parser/docx-parser.js';
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Mock DOCX content as plaintext (when actual DOCX files aren't available)
const mockPaperContent = `
Machine Learning for Research Paper Analysis

Alice Smith¹, Bob Johnson², Charlie Brown³

¹Department of Computer Science, MIT
²Google AI Research
³Stanford University

alice.smith@mit.edu, bob@google.com, charlie@stanford.edu

Abstract
This paper presents a novel approach to extracting metadata from research papers using machine learning techniques. We introduce a framework that can automatically identify key sections including title, abstract, authors, and keywords. Our method achieves 95% accuracy on a benchmark dataset of 10,000 papers. We validate our approach across multiple academic domains and demonstrate significant improvements over existing methods.

Keywords
machine learning, natural language processing, information extraction, academic papers, metadata

1. Introduction
Research papers are fundamental to scientific progress. However, extracting structured metadata from papers remains challenging due to diverse formatting conventions across different conferences and journals.

2. Related Work
Previous approaches have used rule-based methods and simple heuristics. Our work builds upon recent advances in deep learning for NLP tasks.

3. Method
We propose a neural network-based approach that combines CNN and RNN architectures. The model is trained on a large corpus of annotated papers.

4. Experiments
We evaluate our method on several benchmarks and compare against baselines.

5. Results
Our approach achieves state-of-the-art performance:
- Accuracy: 95%
- Precision: 0.94
- Recall: 0.96

6. Conclusion
We have demonstrated that machine learning can effectively extract metadata from research papers.

Acknowledgments
We thank the reviewers for their helpful comments. This work was supported by NSF Grant XYZ-123456.

References
[1] Smith et al. (2020). "A Survey of Information Extraction Techniques." Journal of ML Research, 25(3), 123-145.
[2] Johnson & Brown (2021). "Deep Learning for NLP." Proceedings of ACL, 234-250.
[3] Chen et al. (2019). "Extracting Knowledge from Unstructured Data." IEEE Transactions, 10(4), 567-580.
`;

class TestRunner {
  constructor() {
    this.passed = 0;
    this.failed = 0;
    this.tests = [];
  }

  test(name, fn) {
    this.tests.push({ name, fn });
  }

  async run() {
    console.log('\n╔════════════════════════════════════════════════════════════════╗');
    console.log('║           DocxParser Test Suite                              ║');
    console.log('╚════════════════════════════════════════════════════════════════╝\n');

    const parser = new DocxParser();

    for (const { name, fn } of this.tests) {
      try {
        await fn(parser);
        this.passed++;
        console.log(`✅ ${name}`);
      } catch (error) {
        this.failed++;
        console.log(`❌ ${name}`);
        console.log(`   Error: ${error.message}`);
      }
    }

    console.log('\n' + '─'.repeat(64));
    console.log(`Results: ${this.passed} passed, ${this.failed} failed\n`);

    if (this.failed > 0) {
      process.exit(1);
    }
  }

  assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(`${message}: expected "${expected}", got "${actual}"`);
    }
  }

  assertTrue(value, message) {
    if (!value) {
      throw new Error(`${message}: expected true, got ${value}`);
    }
  }

  assertArrayLength(array, length, message) {
    if (!Array.isArray(array) || array.length !== length) {
      throw new Error(`${message}: expected array of length ${length}, got ${array?.length || 'non-array'}`);
    }
  }

  assertContains(string, substring, message) {
    if (!string.includes(substring)) {
      throw new Error(`${message}: expected "${string}" to contain "${substring}"`);
    }
  }
}

// Create and run tests
const runner = new TestRunner();

runner.test('Extract title from paper', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertEqual(metadata.title, 'Machine Learning for Research Paper Analysis', 'Title extraction');
});

runner.test('Extract abstract from paper', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(
    metadata.abstract.includes('novel approach'),
    'Abstract contains expected content'
  );
  runner.assertTrue(
    metadata.abstract.length > 50,
    'Abstract has reasonable length'
  );
});

runner.test('Extract authors from paper', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(
    metadata.authors.length >= 1,
    'Should find at least one author'
  );
  runner.assertTrue(
    metadata.authors[0].name && metadata.authors[0].name.length > 2,
    'First author has valid name'
  );
});

runner.test('Extract author emails', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(
    metadata.authors.some(a => a.email && a.email.includes('@')),
    'At least one author has email'
  );
});

runner.test('Extract author affiliations', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(
    metadata.authors.some(a => a.affiliation && a.affiliation.length > 5),
    'At least one author has affiliation'
  );
});

runner.test('Extract keywords from paper', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(
    metadata.keywords.length > 0,
    'Should find keywords'
  );
  runner.assertTrue(
    metadata.keywords.some(k => k.toLowerCase().includes('learning')),
    'Keywords include machine learning related terms'
  );
});

runner.test('Extract references from paper', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(
    metadata.references.length > 0,
    'Should find references'
  );
  runner.assertContains(
    metadata.references.join(' '),
    'Smith',
    'References contain author names'
  );
});

runner.test('Extract acknowledgments from paper', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(
    metadata.acknowledgments && metadata.acknowledgments.length > 10,
    'Should find acknowledgments'
  );
  runner.assertContains(
    metadata.acknowledgments,
    'NSF',
    'Acknowledgments contain funding info'
  );
});

runner.test('Handle missing section gracefully', (parser) => {
  const minimalPaper = `
Title: Minimal Paper

This is a very short paper with minimal content.
`;
  const metadata = parser.extractMetadata(minimalPaper);
  runner.assertTrue(metadata.title, 'Should extract title');
  runner.assertTrue(metadata.abstract || metadata.abstract === 'Abstract not found in expected format', 'Should handle missing abstract gracefully');
});

runner.test('Generate keywords when none found', (parser) => {
  const minimalPaper = `
Title: Simple Test

This paper discusses important concepts.
`;
  const metadata = parser.extractMetadata(minimalPaper);
  runner.assertTrue(
    metadata.keywords && metadata.keywords.length > 0,
    'Should generate keywords from title/abstract'
  );
});

runner.test('Normalize multiple spaces in text', (parser) => {
  const messyPaper = `
Title: Test Paper

Abstract
This    paper   has    excessive    spaces    in    the    text.

Keywords
machine, learning, paper
`;
  const metadata = parser.extractMetadata(messyPaper);
  runner.assertTrue(
    !metadata.abstract.includes('    '),
    'Multiple spaces should be normalized'
  );
});

runner.test('Return valid metadata structure', (parser) => {
  const metadata = parser.extractMetadata(mockPaperContent);
  runner.assertTrue(metadata.title, 'Has title');
  runner.assertTrue(metadata.abstract, 'Has abstract');
  runner.assertTrue(Array.isArray(metadata.authors), 'Authors is array');
  runner.assertTrue(Array.isArray(metadata.keywords), 'Keywords is array');
  runner.assertTrue(metadata.acknowledgments, 'Has acknowledgments');
  runner.assertTrue(Array.isArray(metadata.references), 'References is array');
});

// Run all tests
runner.run();
