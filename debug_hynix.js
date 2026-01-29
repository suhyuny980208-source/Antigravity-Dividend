const axios = require('axios');
const AdmZip = require('adm-zip');
const fs = require('fs');

async function test() {
    const DART_API_KEY = 'ada6c56075f9a424d6fba903e7bdd7202bd760aa';

    let fetchedCorpCode = '';
    try {
        const raw = fs.readFileSync('C:\\Users\\LG\\.gemini\\antigravity\\scratch\\dividend-checker\\CORPCODE_CACHE.json', 'utf-8');
        const map = JSON.parse(raw);
        fetchedCorpCode = map['000660']?.code; // SK Hynix
        console.log(`Found CorpCode for 000660: ${fetchedCorpCode}`);
    } catch (e) {
        console.log("Cache not found or read error:", e.message);
        return;
    }

    if (!fetchedCorpCode) return;

    // Now fetch list
    const listUrl = `https://opendart.fss.or.kr/api/list.json`;
    const listRes = await axios.get(listUrl, {
        params: {
            crtfc_key: DART_API_KEY,
            corp_code: fetchedCorpCode,
            bgn_de: '20250101',
            end_de: '20261231', // Future proof
            pblntf_ty: 'I', // Spot
            page_count: 50
        }
    });

    const reports = listRes.data.list || [];
    // Find "현금ㆍ현물배당결정" but SKIP the failed one to test older formats
    const target = reports.find(r => r.report_nm.includes('현금') && r.report_nm.includes('배당결정') && r.rcept_no !== '20260128800597');

    if (!target) {
        console.log("No spot dividend report found.");
        return;
    }
    console.log(`Target: ${target.report_nm} - ${target.rcept_no}`);

    // Download XML
    const url = `https://opendart.fss.or.kr/api/document.xml?crtfc_key=${DART_API_KEY}&rcept_no=${target.rcept_no}`;
    console.log(`Downloading from: ${url}`);

    try {
        const response = await axios.get(url, { responseType: 'arraybuffer' });
        console.log(`Response Status: ${response.status}`);
        console.log(`Response Headers:`, response.headers);
        console.log(`Response Size: ${response.data.length} bytes`);

        // Check if it looks like a ZIP (PK header)
        const header = response.data.slice(0, 2).toString('hex');
        if (header !== '504b') {
            console.log(`ERROR: Not a ZIP file. Header: ${header}`);
            // Print start of content if text
            console.log(response.data.slice(0, 200).toString('utf8'));
            return;
        }

        const zip = new AdmZip(response.data);
        const xmlContent = zip.getEntries()[0].getData().toString('utf8');
        // ... rest of logic

        // Copy rest here because replace needs to match context.
        // Simplified
        const simplified = xmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

        let cashIdx = simplified.indexOf('주당 현금배당금');
        if (cashIdx === -1) cashIdx = simplified.indexOf('주당 배당금');
        if (cashIdx === -1) cashIdx = simplified.indexOf('배당금');

        console.log(`Found '배당금' related index: ${cashIdx}`);

        const start = Math.max(0, cashIdx - 100);
        const context = simplified.substring(start, start + 1000);

        fs.writeFileSync('debug_hynix_output.txt', context);
        console.log("Saved context to debug_hynix_output.txt");

        // Test Current Regex (The Robust One)
        console.log("Testing Regex...");
        // Use the robust regex we established
        const commonMatch = context.match(/(보통주|보통주식)(?:(?!차등배당|시가배당|배당금총액|\d+\.).)*?(\d{1,3}(,\d{3})*|\d+)(?!\.)/);
        if (commonMatch) {
            console.log("MATCH Common:", commonMatch[0]);
            console.log("Captured:", commonMatch[2]);
        } else {
            console.log("FAIL: Common stock match failed.");
        }

    } catch (e) {
        console.error("Download or Parse Error:", e.message);
        if (e.response) {
            console.error("Response Data:", e.response.data.toString('utf8'));
        }
    }
}

test();
