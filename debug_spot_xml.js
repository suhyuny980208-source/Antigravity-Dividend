const axios = require('axios');
const AdmZip = require('adm-zip');

async function test() {
    const DART_API_KEY = 'ada6c56075f9a424d6fba903e7bdd7202bd760aa';
    const corpCode = '00126380'; // Samsung Electronics
    // Search for "현금ㆍ현물배당결정"

    console.log("Searching for disclosures...");
    const listUrl = `https://opendart.fss.or.kr/api/list.json`;
    const listRes = await axios.get(listUrl, {
        params: {
            crtfc_key: DART_API_KEY,
            corp_code: corpCode,
            bgn_de: '20230101',
            end_de: '20241231',
            pblntf_ty: 'I', // Spot Disclosures
            page_count: 50
        }
    });

    const reports = listRes.data.list || [];
    console.log(`Fetched ${reports.length} reports.`);
    reports.forEach(r => console.log(r.report_nm));

    const target = reports.find(r => r.report_nm.replace(/ /g, '').includes('현금현물배당결정'));

    if (!target) {
        console.log("No spot disclosure found.");
        return;
    }

    console.log(`Found: ${target.report_nm} (${target.rcept_dt}) - ${target.rcept_no}`);

    // Download Document
    console.log("Downloading document...");
    const docUrl = `https://opendart.fss.or.kr/api/document.xml?crtfc_key=${DART_API_KEY}&rcept_no=${target.rcept_no}`;

    const docRes = await axios.get(docUrl, { responseType: 'arraybuffer' });
    const zip = new AdmZip(docRes.data);
    const zipEntries = zip.getEntries();

    // Usually only one xml file, but let's check
    const xmlEntry = zipEntries[0];
    if (xmlEntry) {
        console.log("Extracting XML...");
        const xmlData = xmlEntry.getData().toString('utf8');
        console.log("--- XML START (First 2000 chars) ---");
        console.log(xmlData.substring(0, 2000));
        console.log("--- XML END ---");

        // Basic Search for '배당금'
        if (xmlData.includes('배당금')) {
            console.log("Found '배당금' keyword in XML.");
            // Try to print context
            const idx = xmlData.indexOf('주당 배당금(원)');
            if (idx !== -1) {
                console.log("Context around keyword:");
                console.log(xmlData.substring(idx, idx + 500));
            }
        }
    }
}

test();
