const axios = require('axios');
const AdmZip = require('adm-zip');

async function test() {
    const DART_API_KEY = 'ada6c56075f9a424d6fba903e7bdd7202bd760aa';
    const corpCode = '00126380'; // Samsung Electronics

    console.log("1. Finding Spot Disclosure...");
    const listUrl = `https://opendart.fss.or.kr/api/list.json`;
    const listRes = await axios.get(listUrl, {
        params: {
            crtfc_key: DART_API_KEY,
            corp_code: corpCode,
            bgn_de: '20230101',
            end_de: '20251231', // Future proof as user is in 2026
            pblntf_ty: 'I', // Spot
            page_count: 50
        }
    });

    const reports = listRes.data.list || [];
    // Find one that strictly matches typical spot dividend
    const target = reports.find(r => r.report_nm.includes('현금') && r.report_nm.includes('배당결정'));

    if (!target) {
        console.log("No '현금ㆍ현물배당결정' found. List:", reports.map(r => r.report_nm));
        return;
    }

    console.log(`Target: ${target.report_nm} (${target.rcept_dt}) - ${target.rcept_no}`);

    console.log("2. Downloading XML...");
    const url = `https://opendart.fss.or.kr/api/document.xml?crtfc_key=${DART_API_KEY}&rcept_no=${target.rcept_no}`;

    try {
        const response = await axios.get(url, { responseType: 'arraybuffer' });
        const zip = new AdmZip(response.data);
        const zipEntries = zip.getEntries();

        if (zipEntries.length === 0) {
            console.log("ZIP is empty.");
            return;
        }

        const xmlContent = zipEntries[0].getData().toString('utf8');
        console.log(`XML Content Length: ${xmlContent.length}`);

        // Simplify for Regex
        const simplified = xmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        // console.log("Simplified Content Snippet:", simplified.substring(0, 1000));

        console.log("3. Testing Regex...");
        const cashDividendIdx = simplified.indexOf('주당 현금배당금');
        if (cashDividendIdx === -1) {
            console.log("FAIL: '주당 현금배당금' string not found in simplified content.");
            // Print a chunk to see what it looks like
            const checkIdx = simplified.indexOf('배당금');
            if (checkIdx !== -1) {
                console.log("Found '배당금' at:", simplified.substring(checkIdx - 50, checkIdx + 100));
            } else {
                console.log("Snippet:", simplified.substring(0, 500));
            }
            return;
        }

        const context = simplified.substring(cashDividendIdx, cashDividendIdx + 400);
        console.log("Context found:", context);

        const commonMatch = context.match(/보통주.*?(\d{1,3}(,\d{3})*|\d+)/);
        if (commonMatch) {
            console.log("MATCH Common:", commonMatch[1]);
        } else {
            console.log("FAIL: Common stock match failed.");
        }

        const preferredMatch = context.match(/우선주.*?(\d{1,3}(,\d{3})*|\d+)/);
        if (preferredMatch) {
            console.log("MATCH Preferred:", preferredMatch[1]);
        }

    } catch (e) {
        console.error(e);
    }
}

test();
