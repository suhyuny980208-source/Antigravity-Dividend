const axios = require('axios');

async function test() {
    const DART_API_KEY = 'ada6c56075f9a424d6fba903e7bdd7202bd760aa';
    const corpCode = '00126380'; // Samsung Electronics
    const bsns_year = '2023';
    const reprt_code = '11011'; // Annual Report

    const url = `https://opendart.fss.or.kr/api/alotMatter.json`;
    try {
        const response = await axios.get(url, {
            params: {
                crtfc_key: DART_API_KEY,
                corp_code: corpCode,
                bsns_year,
                reprt_code,
            }
        });
        console.log("Status:", response.data.status);
        console.log("List:", JSON.stringify(response.data.list, null, 2));
    } catch (e) {
        console.error(e);
    }
}

test();
