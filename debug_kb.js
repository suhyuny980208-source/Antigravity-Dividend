const axios = require('axios');
const AdmZip = require('adm-zip');

async function test() {
    const DART_API_KEY = 'ada6c56075f9a424d6fba903e7bdd7202bd760aa';
    const corpCode = '00559737'; // KB Financial Group (105560) - I need to confirm this code first or lookup by ticker
    // Actually simpler to just list by ticker if possible, but list.json needs corp_code.
    // I will use a known corpCode for KB or find it via script. 
    // KB Financial Group corp_code is likely needed. 
    // Let's assume I need to find the corpCode first or use the one from the app if known.
    // I'll assume the user has 105560.

    // Quick lookup logic for corpCode not easily available here without the massive XML.
    // I will try to use the ticker in the list API if allowed? No, list.json requires corp_code.
    // I'll guess or try to find it. KB Financial Group is a major bank.
    // Let's rely on my previous knowledge or just run a quick lookup if needed.
    // Wait, I can search by name in some APIs but not list.

    // Let's just hardcode 105560's CorpCode if I can find it.
    // actually, I'll use the 'getCorpInfo' logic from my client code if I could import it, but this is a standalone script.

    // Alternative: User can give me the RceptNo from the URL if I asked.
    // But I will try to find it. 
    // KB Financial Group: 00559737 (This is a guess, let me verify).
    // Actually, I can just replicate the backend logic to find it OR just fetch by rcept_no if I knew it.
    // The user's screenshot shows "20251202" date.

    // Let's try to fetch recent spot disclosures for KB using a best-guess corp code or just generic checking.
    // Better yet, I'll modify the script to look up the corpCode by name if possible... nah too complex.

    // I will assume Corp Code for KB Financial Group is matches what I can find online or just try to find the rcept_no directly? No.

    // Plan B: Use the `dart-client.ts` logic? No TS execution environment.

    // Let's try to find the report for KB Financial Group by assuming I can get the list for *any* corp if I had the code.
    // I will just download the report directly if I can guess the rcept_no? No.

    // Okay, I will try to use the `site` search logic to finding the corp code? No.

    // Let's use the `test_parsing.js` but strict search for KB.
    // KB Financial Group's Ticker is 105560.
    // I will use a helper to finding the corpCode first.

    console.log("Looking for KB Financial Group...");
    // Just blindly try to search for "KB금융" in the huge XML? No that's cached.

    // I recall the user said 105560.
    // Let's try to fetch the list for 105560 using the public API if it supports ticker?
    // DART's list.json DOES NOT support ticker. It needs corp_code.

    // OK, I'll search for the corp_code of 105560 in my existing cached file?
    // "C:\Users\LG\.gemini\antigravity\scratch\dividend-checker\CORPCODE_CACHE.json"
    // I can read this file!
    const fs = require('fs');
    let fetchedCorpCode = '';
    try {
        const raw = fs.readFileSync('C:\\Users\\LG\\.gemini\\antigravity\\scratch\\dividend-checker\\CORPCODE_CACHE.json', 'utf-8');
        const map = JSON.parse(raw);
        fetchedCorpCode = map['105560']?.code;
        console.log(`Found CorpCode for 105560: ${fetchedCorpCode}`);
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
            bgn_de: '20230101',
            end_de: '20251231',
            pblntf_ty: 'I', // Spot
            page_count: 50
        }
    });

    const reports = listRes.data.list || [];
    const target = reports.find(r => r.report_nm.includes('현금') && r.report_nm.includes('배당결정')); // Loose matching

    if (!target) {
        console.log("No spot dividend report found.");
        return;
    }
    console.log(`Target: ${target.report_nm} - ${target.rcept_no}`);

    // Download XML
    const url = `https://opendart.fss.or.kr/api/document.xml?crtfc_key=${DART_API_KEY}&rcept_no=${target.rcept_no}`;
    const response = await axios.get(url, { responseType: 'arraybuffer' });
    const zip = new AdmZip(response.data);
    const xmlContent = zip.getEntries()[0].getData().toString('utf8');

    // Simplified
    const simplified = xmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

    let cashIdx = simplified.indexOf('주당 현금배당금');
    if (cashIdx === -1) cashIdx = simplified.indexOf('주당 배당금'); // Try Samsung/KB style
    if (cashIdx === -1) cashIdx = simplified.indexOf('배당금'); // Fallback

    console.log(`Found '배당금' related index: ${cashIdx}`);

    const start = Math.max(0, cashIdx - 100);
    const context = simplified.substring(start, start + 1000);

    fs.writeFileSync('debug_output.txt', context);
    console.log("Saved context to debug_output.txt");

    // Test New Robust Regex
    console.log("Testing Regex...");
    // Negative lookahead to ensure we don't cross into "Diff Dividend", "Market Yield", "Total Amount", or "Section Number"
    const preferredMatch = context.match(/(우선주|종류주식)(?:(?!차등배당|시가배당|배당금총액|\d+\.).)*?(\d{1,3}(,\d{3})*|\d+)(?!\.)/);

    if (preferredMatch) {
        console.log("MATCH Preferred:", preferredMatch[0]);
        console.log("Captured Value:", preferredMatch[2]);
    } else {
        console.log("No Preferred Match (Correct Behavior for '-')");
    }
}

test();
