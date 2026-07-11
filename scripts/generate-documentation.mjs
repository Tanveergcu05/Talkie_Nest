/**
 * Generates TalkieNest documentation as HTML, PDF, and DOCX.
 *
 * Usage:
 *   node scripts/generate-documentation.mjs              # technical docs
 *   node scripts/generate-documentation.mjs workflow     # workflow docs
 *   node scripts/generate-documentation.mjs all            # both
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { marked } from 'marked';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
].filter(Boolean);

const DOCS = {
  technical: {
    base: 'TalkieNest-Complete-Documentation',
    title: 'Complete Technical Documentation',
    subtitle: 'Architecture, API, Database, Deployment',
    mermaid: false,
  },
  workflow: {
    base: 'TalkieNest-Workflow-Documentation',
    title: 'Complete Workflow Documentation',
    subtitle: 'A to Z — Screens, Buttons, Use Case Diagrams',
    mermaid: true,
  },
  completion: {
    base: 'TalkieNest-App-Completion-Report',
    title: 'App Completion Report',
    subtitle: 'Feature Status, Percentages & Launch Roadmap',
    mermaid: false,
  },
  roadmap: {
    base: 'TalkieNest-Road-Map',
    title: 'Implementation Road Map',
    subtitle: 'Step-by-Step Launch Plan — Phases, Files & Timeline',
    mermaid: false,
  },
  quickref: {
    base: 'TalkieNest-Quick-Reference',
    title: 'Quick Reference',
    subtitle: 'Kaunsa Kaam Kahan Se Shuru Karein',
    mermaid: false,
  },
};

const STYLES = `
  @page { margin: 20mm 15mm; }
  @media print {
    body { font-size: 11pt; }
    h1 { page-break-before: always; }
    h1:first-of-type, .cover h1 { page-break-before: avoid; }
    pre, table, .mermaid { page-break-inside: avoid; }
  }
  body {
    font-family: 'Segoe UI', Tahoma, sans-serif;
    max-width: 900px;
    margin: 0 auto;
    padding: 40px 24px;
    color: #1a1a1a;
    line-height: 1.6;
  }
  h1 { color: #e11d48; border-bottom: 3px solid #e11d48; padding-bottom: 8px; margin-top: 48px; }
  h2 { color: #be123c; margin-top: 32px; border-bottom: 1px solid #fecdd3; padding-bottom: 4px; }
  h3 { color: #9f1239; margin-top: 24px; }
  table { border-collapse: collapse; width: 100%; margin: 16px 0; font-size: 0.9em; }
  th, td { border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; vertical-align: top; }
  th { background: #fff1f2; font-weight: 600; }
  tr:nth-child(even) { background: #fafafa; }
  code, pre { background: #f3f4f6; border-radius: 4px; font-family: Consolas, 'Courier New', monospace; font-size: 0.88em; }
  pre { padding: 16px; overflow-x: auto; border: 1px solid #e5e7eb; white-space: pre-wrap; word-break: break-word; }
  code { padding: 2px 6px; }
  pre code { padding: 0; background: transparent; }
  .cover { text-align: center; padding: 80px 0 60px; page-break-after: always; }
  .cover h1 { border: none; font-size: 2.4em; color: #e11d48; margin-top: 0; }
  .cover .meta { color: #6b7280; font-size: 1.1em; margin-top: 16px; }
  blockquote { border-left: 4px solid #e11d48; margin: 16px 0; padding: 8px 16px; background: #fff1f2; color: #4b5563; }
  hr { border: none; border-top: 2px solid #fecdd3; margin: 40px 0; }
  ul, ol { padding-left: 24px; }
  a { color: #be123c; }
  .mermaid { margin: 24px 0; text-align: center; overflow-x: auto; }
`;

function findChrome() {
  return CHROME_PATHS.find((p) => existsSync(p));
}

function preprocessMermaid(markdown) {
  return markdown.replace(/```mermaid\n([\s\S]*?)```/g, (_, code) => {
    return `<div class="mermaid">\n${code.trim()}\n</div>`;
  });
}

function buildHtml(markdown, config) {
  const processed = config.mermaid ? preprocessMermaid(markdown) : markdown;
  const body = marked.parse(processed, { gfm: true, breaks: false });
  const mermaidScript = config.mermaid
    ? `<script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"></script>
       <script>mermaid.initialize({ startOnLoad: true, theme: 'default', securityLevel: 'loose' });</script>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TalkieNest — ${config.title}</title>
  <style>${STYLES}</style>
  ${mermaidScript}
</head>
<body>
<div class="cover">
  <h1>TalkieNest</h1>
  <p style="font-size:1.3em;color:#4b5563;">${config.title}</p>
  <p style="font-size:1em;color:#6b7280;">${config.subtitle}</p>
  <p class="meta">Version 1.0.0 &nbsp;|&nbsp; July 2026 &nbsp;|&nbsp; com.talkienest.app</p>
</div>
${body}
</body>
</html>`;
}

async function generatePdf(htmlPath, pdfPath, waitForMermaid = false) {
  const chromePath = findChrome();
  if (!chromePath) {
    throw new Error(`Chrome not found. Open ${htmlPath} and use Ctrl+P → Save as PDF.`);
  }

  const puppeteer = await import('puppeteer-core');
  const browser = await puppeteer.default.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`;
    await page.goto(fileUrl, { waitUntil: 'networkidle0', timeout: 180000 });

    if (waitForMermaid) {
      await page.waitForFunction(
        () => typeof mermaid !== 'undefined' && document.querySelectorAll('.mermaid svg').length > 0,
        { timeout: 60000 },
      ).catch(async () => {
        await new Promise((r) => setTimeout(r, 8000));
      });
    }

    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
    });
    console.log(`  PDF:  ${pdfPath}`);
  } finally {
    await browser.close();
  }
}

async function generateDocx(htmlPath, docxPath, title) {
  const HTMLtoDOCX = (await import('html-to-docx')).default;
  const html = readFileSync(htmlPath, 'utf8');
  const buffer = await HTMLtoDOCX(html, null, {
    table: { row: { cantSplit: true } },
    footer: true,
    pageNumber: true,
    title: `TalkieNest — ${title}`,
  });
  writeFileSync(docxPath, buffer);
  console.log(`  DOCX: ${docxPath}`);
}

async function generateDoc(key) {
  const config = DOCS[key];
  const mdPath = join(root, `${config.base}.md`);
  const htmlPath = join(root, `${config.base}.html`);
  const pdfPath = join(root, `${config.base}.pdf`);
  const docxPath = join(root, `${config.base}.docx`);

  if (!existsSync(mdPath)) {
    throw new Error(`Missing ${mdPath}`);
  }

  console.log(`\n=== ${config.title} ===`);
  const markdown = readFileSync(mdPath, 'utf8');
  const html = buildHtml(markdown, config);
  writeFileSync(htmlPath, html, 'utf8');
  console.log(`  HTML: ${htmlPath}`);

  await generatePdf(htmlPath, pdfPath, config.mermaid);
  await generateDocx(htmlPath, docxPath, config.title);
}

async function main() {
  const arg = (process.argv[2] || 'technical').toLowerCase();
  const keys = arg === 'all' ? Object.keys(DOCS) : [arg in DOCS ? arg : 'technical'];

  console.log('Generating TalkieNest documentation...');
  for (const key of keys) {
    await generateDoc(key);
  }
  console.log('\nDone!');
}

main().catch((err) => {
  console.error('Error:', err.message || err);
  process.exit(1);
});
