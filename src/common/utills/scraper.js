
const { chromium } = require('playwright');
const CommonMethod = require('./common-method');
const pdfParse = require('pdf-parse');
const axios = require('axios');

class Scraper {
  async extractAllLinksFlat(url, options = {}) {
    const {
      headless = true,
      timeout = 30000,
      sameOrigin = true,
      includeHashLinks = false,
      allowedProtocols = ['http:', 'https:'],
      excludePatterns = []
    } = options;

    const browser = await chromium.launch({ headless });
    const page = await browser.newPage();
    try {
      await page.setDefaultTimeout(timeout);
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      const links = await page.evaluate((evalOptions) => {
        const results = [];
        const baseUrl = new URL(window.location.href);
        document.querySelectorAll('a[href]').forEach(element => {
          try {
            const href = element.href.trim();
            if (!href) return;
            if (/^(mailto|tel|javascript):/i.test(href)) return;
            const url = new URL(href);
            const shouldInclude =
              evalOptions.allowedProtocols.includes(url.protocol) &&
              (evalOptions.includeHashLinks || !url.hash) &&
              (!evalOptions.sameOrigin || url.hostname === baseUrl.hostname) &&
              !evalOptions.excludePatterns.some(pattern => new RegExp(pattern).test(url.href));
            if (shouldInclude) {
              results.push(url.href);
            }
          } catch (e) {}
        });
        return results;
      }, {
        sameOrigin,
        includeHashLinks,
        allowedProtocols,
        excludePatterns
      });
      return [...new Set(links)];
    } catch (error) {
      console.error(`✖ Error extracting links: ${error.message}`);
      return [];
    } finally {
      await page.close();
      await browser.close();
    }
  }

  async scrapeWebsite(url, options = {}, logFileName = 'storage-file', isRankDetails = false, uniqueId) {
    let logBuffer = "";
    const {
      headless = true,
      timeout = 40000,
      waitAfterLoad = 0,
    } = options;
    logBuffer += `\n Starting scrapeWebsite for ${url}`;
    const browser = await chromium.launch({
      headless,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      slowMo: 0,
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      logBuffer += "\n Setting up route to abort unwanted resources";
      await page.route('**/*.{png,jpg,jpeg,gif,svg,webp,woff,woff2,css,js,mp4,webm}', route => {
        route.abort();
      });
      logBuffer += `\n Setting default timeout: ${timeout}`;
      page.setDefaultTimeout(timeout);
      logBuffer += `\n Navigating to ${url}`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
      logBuffer += "\n Navigation complete";
      if (waitAfterLoad > 0) {
        logBuffer += `\n Waiting for ${waitAfterLoad} ms after load`;
        await page.waitForTimeout(waitAfterLoad);
      }
      logBuffer += "\n Evaluating page content";
      let content = await page.evaluate(() => document.body.innerText.trim());
      logBuffer += `\n Content retrieved. Length: ${content.length}`;
      let rank = '';
      if (isRankDetails === true) {
        const afterContent = await page.evaluate(() => {
          const el = document.querySelector('.ranking-num');
          if (!el) return null;
          return window.getComputedStyle(el, '::after').getPropertyValue('content');
        });
        if (afterContent === '"Study Ranking"') {
          const rankContent = await page.evaluate(() => {
            const el = document.querySelector('.ranking-num');
            if (!el) return null;
            return el.innerText.trim();
          });
          rank = rankContent;
          logBuffer += `\n Rank details found: ${rank}`;
        }
      }
      if (process.env.INFRA_PROVIDER === 'azure') {
        const pdfLinks = await page.evaluate((allowedProtocols) => {
          const results = new Set();
          const baseUrl = new URL(window.location.href);
          document.querySelectorAll('a[href$=".pdf"]').forEach(a => {
            try {
              let href = a.getAttribute('href');
              if (!href) return;
              let urlObj = new URL(href, baseUrl);
              results.add(urlObj.href);
            } catch {}
          });
          return Array.from(results);
        }, ['http:', 'https:']);
        let pdfContent = await this.fetchMultiplePdfTextsBatch(pdfLinks, 5);
        content += `\n\n Document content  = ${pdfLinks.length} -  ${pdfContent}`;
      }
      await CommonMethod.writeNewLog(logBuffer, logFileName);
      return { content, rank };
    } catch (error) {
      logBuffer += `\n ❌ Error scraping ${url}: ${error.message}`;
      console.error(`❌ Error scraping ${url}:`, error.message);
      await CommonMethod.writeNewLog(`${uniqueId} - Error scraping ${url}: ${error.message}`, logFileName);
      throw error;
    } finally {
      await context.close();
      await browser.close();
    }
  }

  async fetchMultiplePdfTextsBatch(urls, batchSize = 5) {
    let combinedText = '';
    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize);
      const results = await Promise.all(batch.map(async (url) => {
        try {
          const response = await axios.get(url, { responseType: 'arraybuffer' });
          const pdfData = await pdfParse(response.data);
          response.data = null;
          return pdfData.text || '';
        } catch (err) {
          console.error(`Error parsing PDF (${url}): ${err.message}`);
          return '';
        }
      }));
      combinedText += results.filter(Boolean).join('\n') + '\n';
    }
    return combinedText.trim();
  }
}

module.exports = new Scraper();
