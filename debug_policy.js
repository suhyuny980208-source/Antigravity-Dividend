const axios = require('axios');
const AdmZip = require('adm-zip');
const fs = require('fs');

async function test() {
    const DART_API_KEY = 'ada6c56075f9a424d6fba903e7bdd7202bd760aa';

    // Use Samsung Electronics (00126380) as a heavy test case
    const corpCode = '00126380';

    console.log("1. Finding Business Report...");
    const listUrl = `https://opendart.fss.or.kr/api/list.json`;
    const listRes = await axios.get(listUrl, {
        params: {
            crtfc_key: DART_API_KEY,
            corp_code: corpCode,
            bgn_de: '20240101',
            end_de: '20241231',
            pblntf_ty: 'A', // Periodic
            page_count: 10
        }
    });

    const reports = listRes.data.list || [];
    const target = reports.find(r => r.report_nm.includes('사업보고서') || r.report_nm.includes('분기보고서') || r.report_nm.includes('반기보고서'));

    if (!target) {
        console.log("No periodic report found.");
        return;
    }
    console.log(`Target: ${target.report_nm} - ${target.rcept_no}`);

    console.log("2. Downloading XML (This might take a while)...");
    const url = `https://opendart.fss.or.kr/api/document.xml?crtfc_key=${DART_API_KEY}&rcept_no=${target.rcept_no}`;

    try {
        const start = Date.now();
        const response = await axios.get(url, { responseType: 'arraybuffer' });
        console.log(`Download took: ${(Date.now() - start)}ms`);
        console.log(`Size: ${response.data.length} bytes`);

        const zip = new AdmZip(response.data);
        const xmlContent = zip.getEntries()[0].getData().toString('utf8');

        console.log(`XML Content Length: ${xmlContent.length}`);

        // Simplified
        const simplified = xmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

        // Search for Policy Section
        // Keywords: "배당에 관한 사항", "배당정책", "주주환원"
        // Usually IV. 이사의 경영진단 및 분석의견 or similar sections? 
        // Or "배당에 관한 사항" is a standard header.

        const keywords = ['배당에 관한 사항', '배당정책', '주주환원정책'];
        let foundIdx = -1;
        let keywordUsed = '';

        for (const k of keywords) {
            foundIdx = simplified.indexOf(k);
            if (foundIdx !== -1) {
                keywordUsed = k;
                break;
            }
        }

        if (foundIdx !== -1) {
            const context = simplified.substring(foundIdx, foundIdx + 1500);
            console.log(`\n--- Found Section via '${keywordUsed}' ---`);
            console.log(context.substring(0, 500) + '...'); // Print first 500 chars

            fs.writeFileSync('debug_policy_output.txt', context);
            console.log("Saved full context to debug_policy_output.txt");
        } else {
            console.log("Could not find dividend policy section.");
        }

    } catch (e) {
        console.error(e);
    }
}

test();
