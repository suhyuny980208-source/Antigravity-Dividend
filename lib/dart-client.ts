import axios from 'axios';
import { format, subYears } from 'date-fns';
import AdmZip from 'adm-zip';
import { parseStringPromise } from 'xml2js';
import fs from 'fs';
import path from 'path';

const DART_API_KEY = process.env.DART_API_KEY;
const BASE_URL = 'https://opendart.fss.or.kr/api';

// Cache for corp_code mapping
let corpCodeMap: Record<string, { code: string, name: string }> | null = null;
let loadCorpCodesPromise: Promise<void> | null = null;

// Interface for CorpCode Data
interface CorpCodeData {
  corp_code: string;
  corp_name: string;
  stock_code: string;
  modify_date: string;
}

export async function getDividendPolicy(apiKey: string, rceptNo: string): Promise<string> {
  try {
    const url = `https://opendart.fss.or.kr/api/document.xml?crtfc_key=${apiKey}&rcept_no=${rceptNo}`;
    const response = await axios.get(url, { responseType: 'arraybuffer' });

    // Check if ZIP
    const header = response.data.slice(0, 2).toString('hex');
    if (header !== '504b') {
      console.error(`Not a ZIP file (Policy). Header: ${header}`);
      return "보고서 파일을 불러올 수 없습니다 (ZIP 오류).";
    }

    const zip = new AdmZip(response.data);
    const xmlEntry = zip.getEntries()[0];
    if (!xmlEntry) return "XML 파일을 찾을 수 없습니다.";

    const xmlContent = xmlEntry.getData().toString('utf8');

    // Improved HTML-to-Text: Preserve newlines for block tags
    let simplified = xmlContent
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<\/div>/gi, '\n')
      .replace(/<\/tr>/gi, '\n')
      .replace(/<\/td>/gi, ' ') // Cells in a row -> space
      .replace(/<[^>]+>/g, '')  // Strip remaining tags
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

    // Collapse multiple spaces to single, but normalize newlines
    simplified = simplified
      .replace(/[ \t]+/g, ' ') // Spaces/tabs -> single space
      .replace(/\n\s*/g, '\n') // Newline + spaces -> Newline
      .replace(/\n+/g, '\n')   // Multiple newlines -> single newline
      .trim();

    const keywords = ['배당에 관한 사항', '배당정책', '주주환원정책', '배당에 관한 사항 등'];

    for (const k of keywords) {
      let searchPos = 0;
      while (true) {
        const foundIdx = simplified.indexOf(k, searchPos);
        if (foundIdx === -1) break;

        // Check proceeding characters for TOC indicators
        const checkArea = simplified.substring(foundIdx + k.length, foundIdx + k.length + 100);

        // TOC indicators: 
        const isDenseList = (checkArea.match(/관한 사항/g) || []).length >= 1;
        const isNextSection = /^\s*[\-\s]*(\d+\.|[IVX]+\.)/.test(checkArea);
        const isSeparator = /[-=.]{3,}/.test(checkArea);
        const isExplicitTOC = checkArea.includes('목 차');

        if (isSeparator || isExplicitTOC || isNextSection || isDenseList) {
          searchPos = foundIdx + k.length;
          continue;
        }

        // Found a candidate! Extract context
        let context = simplified.substring(foundIdx, foundIdx + 1200);

        // Post-Processing for Readability: Ensure list items are on new lines
        // Updated Regex to handle items attached to previous text without space (e.g. "마침표.②")
        context = context
          // 1. Force newline before standard numbers " 1. " or "1. " at start of line
          // We use lookahead or just replacement
          .replace(/([\.\s])(\d{1,2}\.\s)/g, '$1\n$2')

          // 2. Force newline before circled numbers ①-⑮, even if attached to text
          .replace(/([^\n])([①-⑮])/g, '$1\n$2')

          // 3. Force newline before Hangul bullets " 가. ", " 나. "
          .replace(/([\.\s])([가-하]\.\s)/g, '$1\n$2')

          // 4. Force newline before bullet points "- " or "• "
          .replace(/([\.\s])([\-•]\s)/g, '$1\n$2')

          // Final cleanup of excessive newlines
          .replace(/\n{3,}/g, '\n\n')
          .trim();

        if (context.length > 1000) context = context.substring(0, 1000) + "...";

        return context;
      }
    }

    return "배당 관련 정책 섹션을 찾을 수 없습니다.";

  } catch (error) {
    console.error("Error fetching policy:", error);
    return "배당 정책 정보를 가져오는 중 오류가 발생했습니다.";
  }
}

// Ensure unique code logic (005930 -> 00126380)
export async function getCorpCode(ticker: string): Promise<string | null> {
  if (!corpCodeMap) {
    await ensureCorpCodesLoaded();
  }
  return corpCodeMap ? corpCodeMap[ticker]?.code || null : null;
}

export async function getCorpInfo(ticker: string): Promise<{ code: string, name: string } | null> {
  if (!corpCodeMap) {
    await ensureCorpCodesLoaded();
  }
  return corpCodeMap ? corpCodeMap[ticker] || null : null;
}

async function ensureCorpCodesLoaded() {
  if (corpCodeMap) return;
  if (loadCorpCodesPromise) {
    await loadCorpCodesPromise;
    return;
  }
  loadCorpCodesPromise = loadCorpCodes();
  try {
    await loadCorpCodesPromise;
  } catch (e) {
    loadCorpCodesPromise = null; // Retry on next failure
    throw e;
  }
}

const CACHE_FILE_PATH = path.join(process.cwd(), 'CORPCODE_CACHE.json');

// Load and parse corp_code.xml
async function loadCorpCodes() {
  console.time("loadCorpCodes");
  try {
    // 1. Try to load from local JSON cache first (Fastest)
    if (fs.existsSync(CACHE_FILE_PATH)) {
      console.log("Loading CorpCodes from local JSON cache...");
      const raw = fs.readFileSync(CACHE_FILE_PATH, 'utf-8');
      corpCodeMap = JSON.parse(raw);
      console.timeEnd("loadCorpCodes");
      return;
    }

    console.log("Downloading CORPCODE.xml from DART...");
    // 2. Download ZIP from DART
    const url = `${BASE_URL}/corpCode.xml?crtfc_key=${DART_API_KEY}`;
    const response = await axios.get(url, { responseType: 'arraybuffer' });

    const zip = new AdmZip(response.data);
    const zipEntries = zip.getEntries();
    const xmlEntry = zipEntries.find(entry => entry.entryName === 'CORPCODE.xml');

    if (!xmlEntry) {
      throw new Error('CORPCODE.xml not found in ZIP');
    }

    const xmlData = xmlEntry.getData().toString('utf8');

    // 3. Parse XML
    console.log("Parsing XML...");
    const result = await parseStringPromise(xmlData);
    const list = result.result.list as any[];

    // 4. Build Map
    const map: Record<string, { code: string, name: string }> = {};
    list.forEach(item => {
      const stockCode = item.stock_code[0].trim();
      const corpCode = item.corp_code[0].trim();
      const corpName = item.corp_name[0].trim();
      if (stockCode && stockCode.length > 0) {
        map[stockCode] = { code: corpCode, name: corpName };
      }
    });

    corpCodeMap = map;

    // 5. Save to local JSON cache for next time
    try {
      fs.writeFileSync(CACHE_FILE_PATH, JSON.stringify(map));
      console.log("Saved CorpCode cache to disk.");
    } catch (writeErr) {
      console.error("Failed to write cache file:", writeErr);
    }

    console.log(`Loaded ${Object.keys(map).length} corp codes.`);
    console.timeEnd("loadCorpCodes");

  } catch (error) {
    console.error('Failed to load CorpCodes:', error);
    throw error;
  }
}

// Interface for Disclosure
export interface DartDisclosure {
  corp_code: string;
  corp_cls: string;
  corp_name: string;
  rcept_no: string;
  rcept_dt: string;
  report_nm: string;
  flr_nm: string;
  rm: string;
}

// 1. Search for recent disclosures (Alerts)
export async function searchDisclosures(corpCode: string, bgn_de: string, end_de: string) {
  const url = `${BASE_URL}/list.json`;
  try {
    const response = await axios.get(url, {
      params: {
        crtfc_key: DART_API_KEY,
        corp_code: corpCode,
        bgn_de, // YYYYMMDD
        end_de,
        page_count: 20, // Limit to recent
      }
    });

    if (response.data.status !== '000') {
      // '013' means no data found, which is fine
      if (response.data.status === '013') return [];
      console.error('DART Error:', response.data.message);
      return [];
    }

    return response.data.list as DartDisclosure[];
  } catch (e) {
    console.error('Error fetching disclosures:', e);
    return [];
  }
}

// Cache for dividend history (Simple In-Memory)
const dividendHistoryCache = new Map<string, { timestamp: number, data: any[] }>();
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

// 3. New: Detailed History with Links (Quarterly/Annual + Spot Disclosures)
export async function getDetailedDividendHistory(corpCode: string) {
  // Check Cache
  const cacheKey = `history_${corpCode}`;
  const now = Date.now();
  if (dividendHistoryCache.has(cacheKey)) {
    const cached = dividendHistoryCache.get(cacheKey)!;
    if (now - cached.timestamp < CACHE_DURATION) {
      console.log(`Using cached history for ${corpCode}`);
      return cached.data;
    }
  }

  // 1. Find all periodic reports and dividend decisions for last 3 years
  const endDe = format(new Date(), 'yyyyMMdd');
  const bgnDe = format(subYears(new Date(), 3), 'yyyyMMdd');

  const url = `${BASE_URL}/list.json`;

  // Helper to fetch keys
  const fetchType = async (type: string) => {
    try {
      const response = await axios.get(url, {
        params: {
          crtfc_key: DART_API_KEY,
          corp_code: corpCode,
          bgn_de: bgnDe,
          end_de: endDe,
          pblntf_ty: type,
          page_count: 50
        }
      });
      return (response.data.list || []) as DartDisclosure[];
    } catch (e) {
      return [];
    }
  };

  try {
    // Fetch Periodic (A) and Spot/Exchange (I) separately to ensure we get both within limits
    const [reportsA, reportsI] = await Promise.all([
      fetchType('A'),
      fetchType('I')
    ]);

    let reports = [...reportsA, ...reportsI];

    // Filter: Periodic Reports OR Dividend Decision Disclosures
    reports = reports.filter(r =>
      r.report_nm.includes('분기보고서') ||
      r.report_nm.includes('반기보고서') ||
      r.report_nm.includes('사업보고서') ||
      r.report_nm.includes('현금ㆍ현물배당결정')
    );

    // Now for each report, fetch dividend data (alotMatter)
    const results = await Promise.all(reports.map(async (report) => {
      let bsns_year = '';
      let reprt_code = '';
      let isSpot = false;

      // Determine report type
      if (report.report_nm.includes('1분기')) { reprt_code = '11013'; }
      else if (report.report_nm.includes('반기')) { reprt_code = '11012'; }
      else if (report.report_nm.includes('3분기')) { reprt_code = '11014'; }
      else if (report.report_nm.includes('사업보고서')) { reprt_code = '11011'; }
      else if (report.report_nm.includes('현금ㆍ현물배당결정')) { isSpot = true; } // Spot disclosure
      else return null;

      // Calculate Year (Same logic as before)
      const rceptYear = parseInt(report.rcept_dt.substring(0, 4));
      const rceptMonth = parseInt(report.rcept_dt.substring(4, 6));

      bsns_year = rceptYear.toString();
      if (reprt_code === '11011') { // Annual
        if (rceptMonth <= 5) bsns_year = (rceptYear - 1).toString();
      }

      let dividendData: any[] = [];

      // Only fetch alotMatter for specific Periodic Reports. 
      // Spot disclosures don't support alotMatter in this way.
      if (!isSpot) {
        dividendData = await getDividendHistory(corpCode, bsns_year, reprt_code);
      } else {
        dividendData = await getSpotDividendData(report.rcept_no);
      }

      return {
        ...report,
        bsns_year,
        reprt_code,
        dividendData: dividendData || [],
        isSpot // Flag to UI
      };
    }));

    // Sort desc by date
    const finalResults = results
      .filter(r => r !== null)
      .sort((a: any, b: any) => parseInt(b.rcept_dt) - parseInt(a.rcept_dt));

    // Save to Cache
    dividendHistoryCache.set(cacheKey, { timestamp: Date.now(), data: finalResults });

    return finalResults;

  } catch (e) {
    console.error('Detailed History Error:', e);
    return [];
  }
}

// 2. Get Dividend Details (History - from Business Reports)
// Note: 'alotMatter' gets details from "Regular Reports" (Quarterly/Annual)
export async function getDividendHistory(corpCode: string, bsns_year: string, reprt_code: string) {
  const url = `${BASE_URL}/alotMatter.json`;
  try {
    const response = await axios.get(url, {
      params: {
        crtfc_key: DART_API_KEY,
        corp_code: corpCode,
        bsns_year,
        reprt_code,
      }
    });

    if (response.data.status !== '000') {
      return [];
    }
    return response.data.list;
  } catch (e) {
    console.error('Error fetching dividend history:', e);
    return [];
  }
}

// 4. Spot Dividend Data Extraction (XML Parsing)
async function getSpotDividendData(rcept_no: string) {
  const url = `${BASE_URL}/document.xml?crtfc_key=${DART_API_KEY}&rcept_no=${rcept_no}`;
  try {
    const response = await axios.get(url, { responseType: 'arraybuffer' });
    const zip = new AdmZip(response.data);
    const zipEntries = zip.getEntries();
    if (zipEntries.length === 0) return [];

    // Usually the first entry is the main XML
    const xmlContent = zipEntries[0].getData().toString('utf8');

    // Regex Basic Strategy to find keys and values in HTML/XML table cells
    // Clean tags to simplified text stream or use regex on tokens
    // DART XMLs are often HTML tables. 
    // e.g. <TD>주당 현금배당금(원)</TD> ... <TD>361</TD>

    const result: any[] = [];

    // Helper to extract value after key
    // We look for the Key, then look for subsequent numeric values
    // Common Keys: "주당 현금배당금(원)", "시가배당율(%)"

    // Since structure varies, we try a heuristics approach:
    // Find key "주당 현금배당금(원)"
    // The following cells should be: [Type(Common)], [Value], [Type(Preferred)], [Value] OR [Type], [Value]...

    // Simplify XML by removing attributes and just keeping tags
    const simplified = xmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

    // Find "주당 현금배당금(원)"
    // Note: Won symbol or text might vary
    // Find "주당 현금배당금(원)" OR "1주당 배당금(원)" (Samsung style)
    let cashDividendIdx = simplified.indexOf('주당 현금배당금');
    if (cashDividendIdx === -1) {
      cashDividendIdx = simplified.indexOf('주당 배당금');
    }

    if (cashDividendIdx !== -1) {
      // Context extraction
      const context = simplified.substring(cashDividendIdx, cashDividendIdx + 400);

      // Regex for Common Stock: Look for "보통주" or "보통주식"
      // Robust Match: (보통주|보통주식) ... (number)
      // Exclude matches if we cross "Diff Dividend", "Market Yield", "Total Amount", or "Section Number" (digit + dot)
      const commonMatch = context.match(/(보통주|보통주식)(?:(?!차등배당|시가배당|배당금총액|\d+\.).)*?(\d{1,3}(,\d{3})*|\d+)(?!\.)/);
      if (commonMatch) {
        result.push({
          se: '주당 현금배당금(원)',
          stock_knd: '보통주',
          thstrm: commonMatch[2] // The number group is now index 2
        });
      }

      // Regex for Preferred Stock: Look for "우선주" or "종류주식"
      const preferredMatch = context.match(/(우선주|종류주식)(?:(?!차등배당|시가배당|배당금총액|\d+\.).)*?(\d{1,3}(,\d{3})*|\d+)(?!\.)/);
      if (preferredMatch) {
        result.push({
          se: '주당 현금배당금(원)',
          stock_knd: '우선주',
          thstrm: preferredMatch[2]
        });
      }
    }

    // Find "배당기준일"
    const recordDateMatch = simplified.match(/배당기준일.*?(\d{4}년\s?\d{1,2}월\s?\d{1,2}일|\d{4}-\d{2}-\d{2})/);
    if (recordDateMatch) {
      // If we found dividend items, append date to them, or add a dummy item if strictly needed
      // For layout compat, we attach to first item
      if (result.length > 0) {
        result[0].stlm_dt = recordDateMatch[1];
      }
    }

    return result;

  } catch (e) {
    console.error('Spot Data Parse Error:', e);
    return [];
  }
}
