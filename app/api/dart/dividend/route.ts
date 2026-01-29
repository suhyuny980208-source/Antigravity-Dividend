import { NextRequest, NextResponse } from 'next/server';
import { getCorpInfo, searchDisclosures, getDetailedDividendHistory, getDividendPolicy } from '@/lib/dart-client';
import { format, subDays, subYears } from 'date-fns';

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action'); // 'alerts' | 'history' | 'policy'
    const ticker = searchParams.get('ticker');
    const providedCorpCode = searchParams.get('corpCode');

    // 0. Policy Action (Independent of Ticker)
    if (action === 'policy') {
        const rceptNo = searchParams.get('rceptNo');
        if (!rceptNo) {
            return NextResponse.json({ error: 'rceptNo is required for policy action' }, { status: 400 });
        }
        try {
            const policyText = await getDividendPolicy(process.env.DART_API_KEY!, rceptNo);
            return NextResponse.json({ rceptNo, policy: policyText });
        } catch (error) {
            console.error('Policy API Error:', error);
            return NextResponse.json({ error: error instanceof Error ? error.message : 'Internal Server Error' }, { status: 500 });
        }
    }

    if (!ticker && !providedCorpCode) {
        return NextResponse.json({ error: 'Ticker or CorpCode is required' }, { status: 400 });
    }

    try {
        // 1. Convert Ticker to CorpCode (Optimization: Skip if provided)
        let corpCode = providedCorpCode;
        let corpName = ''; // Default if skipped

        if (!corpCode) {
            // Check ticker again
            if (!ticker) return NextResponse.json({ error: 'Ticker is required if CorpCode is missing' }, { status: 400 });

            const info = await getCorpInfo(ticker);
            if (!info) {
                return NextResponse.json({ error: 'Invalid Ticker or Ticker not found' }, { status: 404 });
            }
            corpCode = info.code;
            corpName = info.name;
        } else {
            // If corpCode provided, strictly speaking we don't *need* the name for the logic below, 
            // but if we want to return it, we might rely on client already having it.
            // For consistency, let's just return what we have.
        }

        if (action === 'alerts') {
            // Fetch recent disclosures (last 14 days to be safe)
            const endDe = format(new Date(), 'yyyyMMdd');
            const bgnDe = format(subDays(new Date(), 14), 'yyyyMMdd');

            const disclosures = await searchDisclosures(corpCode, bgnDe, endDe);

            // Filter for Dividend related keywords
            // Keywords: "배당", "현금", "주식배당"
            const dividendDisclosures = disclosures.filter((d: any) =>
                d.report_nm.includes('배당') || d.report_nm.includes('이익잉여금처분') || d.report_nm.includes('주주총회소집결의')
            );

            return NextResponse.json({ corpCode, corpName, ticker, alerts: dividendDisclosures });
        }

        if (action === 'history') {
            // Use detailed history with periodic reports & links
            const historyData = await getDetailedDividendHistory(corpCode);
            return NextResponse.json({ corpCode, corpName, ticker, history: historyData });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });

    } catch (error) {
        console.error('API Error:', error);
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Internal Server Error' }, { status: 500 });
    }
}
