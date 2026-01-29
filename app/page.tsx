'use client';

import { useState, useEffect } from 'react';
import axios from 'axios';
import { Search, Bell, History, TrendingUp, Trash2, Plus, Info } from 'lucide-react';

interface Stock {
  ticker: string;
  name?: string; // Will be populated after first fetch
  corpCode?: string;
  alerts?: any[];
  lastDividend?: any;
}

export default function Home() {
  const [tickerInput, setTickerInput] = useState('');
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [selectedStock, setSelectedStock] = useState<Stock | null>(null);
  const [stockHistory, setStockHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [policies, setPolicies] = useState<Record<string, string>>({});
  const [loadingPolicy, setLoadingPolicy] = useState<string | null>(null);

  const handleFetchPolicy = async (rceptNo: string) => {
    if (policies[rceptNo]) return;
    setLoadingPolicy(rceptNo);
    try {
      const res = await axios.get(`/api/dart/dividend?action=policy&rceptNo=${rceptNo}`);
      setPolicies(prev => ({ ...prev, [rceptNo]: res.data.policy }));
    } catch (e: any) {
      console.error(e);
      alert('정책을 불러오는데 실패했습니다: ' + (e.response?.data?.error || e.message));
    } finally {
      setLoadingPolicy(null);
    }
  };



  // Load saved stocks from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('my_stocks');
    if (saved) {
      setStocks(JSON.parse(saved));
    }
  }, []);

  // Save stocks to localStorage whenever changed
  useEffect(() => {
    localStorage.setItem('my_stocks', JSON.stringify(stocks));
  }, [stocks]);

  // Poll for data for all stocks
  useEffect(() => {
    if (stocks.length === 0) return;

    const fetchData = async () => {
      const updatedStocks = await Promise.all(stocks.map(async (stock) => {
        try {
          // Fetch Alerts (Pass corpCode if known to skip lookup)
          let url = `/api/dart/dividend?ticker=${stock.ticker}&action=alerts`;
          if (stock.corpCode) url += `&corpCode=${stock.corpCode}`;

          const res = await axios.get(url);
          const alerts = res.data.alerts;

          return { ...stock, alerts, corpCode: res.data.corpCode, name: res.data.corpName || stock.name };
        } catch (e) {
          console.error(`Failed to update stock ${stock.ticker}`, e);
          return stock;
        }
      }));

      // Only update if there are changes to avoid infinite loop if used incorrectly (but here it's fine)
      // JSON stringify comparison is simple check
      if (JSON.stringify(updatedStocks) !== JSON.stringify(stocks)) {
        setStocks(updatedStocks);
      }
    };

    fetchData();
    // Poll every 5 minutes? For now just once on mount/change is enough or manual refresh
  }, [stocks.length]); // Only re-run when stock list changes.

  const addStock = async () => {
    if (tickerInput.length !== 6) {
      alert('종목코드는 6자리 숫자여야 합니다. (예: 005930)');
      return;
    }
    if (stocks.find(s => s.ticker === tickerInput)) {
      alert('이미 등록된 종목입니다.');
      setTickerInput('');
      return;
    }

    // Verify ticker exists by making a call
    try {
      const res = await axios.get(`/api/dart/dividend?ticker=${tickerInput}&action=alerts`);
      if (res.data.error) {
        alert('종목을 찾을 수 없습니다.');
        return;
      }

      // Add to list
      const newStock: Stock = {
        ticker: tickerInput,
        alerts: res.data.alerts,
        corpCode: res.data.corpCode,
        name: res.data.corpName
      };
      setStocks([...stocks, newStock]);
      setTickerInput('');
    } catch (e) {
      alert('종목 추가 실패. 유효한 코드가 아니거나 API 오류입니다.');
    }
  };

  const removeStock = (ticker: string) => {
    setStocks(stocks.filter(s => s.ticker !== ticker));
    if (selectedStock?.ticker === ticker) setSelectedStock(null);
  };

  const handleStockClick = async (stock: Stock) => {
    setSelectedStock(stock);
    setLoadingHistory(true);
    try {
      let url = `/api/dart/dividend?ticker=${stock.ticker}&action=history`;
      if (stock.corpCode) url += `&corpCode=${stock.corpCode}`;

      const res = await axios.get(url);
      setStockHistory(res.data.history || []);
    } catch (e) {
      console.error(e);
      setStockHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleAlertClick = (stock: Stock) => {
    handleStockClick(stock);
    setTimeout(() => {
      const element = document.getElementById(`stock-card-${stock.ticker}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };

  // Filter stocks that have recent alerts
  const alertStocks = stocks.filter(s => s.alerts && s.alerts.length > 0);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans p-6">
      <div className="max-w-4xl mx-auto space-y-8">

        {/* Header & Input */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <TrendingUp className="text-blue-600" />
            배당 알리미
          </h1>
          <div className="flex gap-2 w-full md:w-auto">
            <input
              type="text"
              placeholder="종목코드 (예: 005930)"
              className="border p-2 rounded-lg w-full md:w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              onKeyDown={(e) => e.key === 'Enter' && addStock()}
            />
            <button
              onClick={addStock}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition flex items-center"
            >
              <Plus size={20} />
            </button>
          </div>
        </div>

        {/* 1. Alerts Section */}
        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-red-600">
            <Bell size={24} />
            최근 배당 공시 (New!)
          </h2>
          {alertStocks.length === 0 ? (
            <div className="bg-white p-6 rounded-xl border border-gray-200 text-gray-500 text-center">
              최근 2주간 새로운 배당 공시가 없습니다.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {alertStocks.map(stock => (
                <div
                  key={stock.ticker}
                  onClick={() => handleAlertClick(stock)}
                  className="bg-red-50 p-3 rounded-xl border border-red-100 shadow-sm relative cursor-pointer hover:shadow-md transition hover:bg-red-100"
                >
                  <div className="font-bold text-base mb-1 text-gray-800">{stock.ticker} <span className="text-gray-500 font-normal text-xs">{stock.name}</span></div>
                  <ul className="space-y-1">
                    {stock.alerts?.slice(0, 3).map((alert, idx) => ( // Show max 3 alerts to keep it compact
                      <li key={idx} className="text-xs border-b border-red-200 last:border-0 pb-1">
                        <span className="font-medium text-gray-700 block truncate">{alert.report_nm}</span>
                        <div className="text-[10px] text-gray-500">{alert.rcept_dt}</div>
                      </li>
                    ))}
                    {stock.alerts && stock.alerts.length > 3 && (
                      <li className="text-[10px] text-gray-400 text-center pt-1">...더보기</li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Latest Summary (Dashboard) */}
        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-blue-900">
            <Info size={24} />
            등록된 종목 리스트
          </h2>
          {stocks.length === 0 ? (
            <div className="text-center text-gray-500 py-10">
              등록된 종목이 없습니다. 상단에서 종목코드를 추가해보세요.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {stocks.map(stock => (
                <div
                  key={stock.ticker}
                  id={`stock-card-${stock.ticker}`}
                  onClick={() => handleStockClick(stock)}
                  className={`bg-white p-3 rounded-lg border shadow-sm cursor-pointer transition hover:shadow-md ${selectedStock?.ticker === stock.ticker ? 'ring-2 ring-blue-500' : 'border-gray-200'}`}
                >
                  <div className="flex justify-between items-start mb-1">
                    <div>
                      <span className="font-bold text-lg text-gray-800 mr-2 block sm:inline">{stock.ticker}</span>
                      {stock.name && <span className="text-xs text-gray-400 font-medium block sm:inline">{stock.name}</span>}
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); removeStock(stock.ticker); }}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="text-xs text-gray-500 truncate">
                    {stock.alerts && stock.alerts.length > 0
                      ? <span className="text-red-500 font-bold">최근 공시 있음</span>
                      : '최근 특이사항 없음'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. History Section */}
        {selectedStock && (
          <section className="bg-white p-6 rounded-xl shadow-lg border border-gray-200 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
              <History size={24} />
              {selectedStock.ticker} 배당 히스토리
            </h2>

            {loadingHistory ? (
              <div className="text-center py-10 text-gray-500">데이터를 불러오는 중입니다...</div>
            ) : stockHistory.length === 0 ? (
              <div className="text-center py-10 text-gray-500">최근 3년간 확인된 배당 관련 보고서가 없습니다.</div>
            ) : (
              <div className="space-y-6">
                {stockHistory.map((hist, idx) => (
                  <div key={idx} className="border-b last:border-0 pb-4">
                    <div className="flex justify-between items-center mb-2">
                      <div>
                        <h3 className="font-bold text-lg text-gray-800">
                          <a
                            href={`http://dart.fss.or.kr/dsaf001/main.do?rcpNo=${hist.rcept_no}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline hover:text-blue-600 flex items-center gap-2"
                          >
                            {hist.report_nm}
                            <span className="text-xs font-normal text-gray-500 border border-gray-200 px-1 rounded">DART 원문</span>
                          </a>
                        </h3>
                        <div className="text-xs text-gray-500 flex gap-3 mt-1">
                          <span>공시접수일: {hist.rcept_dt}</span>
                          {hist.dividendData && hist.dividendData.length > 0 && hist.dividendData[0].stlm_dt && (
                            <span className="font-bold text-blue-600">배당기준일: {hist.dividendData[0].stlm_dt}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {(() => {
                      // Pivot Logic: Group by stock_knd
                      // Data shape: { se: "주당 현금배당금(원)", stock_knd: "보통주", thstrm: "361", ... }
                      // Target rows: [ { type: "보통주", cash: 361, yield: 2.1 }, { type: "우선주", ... } ]

                      const groups: Record<string, { cash: string, yield: string }> = {};

                      if (hist.dividendData) {
                        hist.dividendData.forEach((d: any) => {
                          // Clean up stock_knd (remove whitespace)
                          const kind = d.stock_knd ? d.stock_knd.trim() : '기타';
                          if (!groups[kind]) groups[kind] = { cash: '-', yield: '-' };

                          if (d.se.includes('주당 현금배당금')) {
                            groups[kind].cash = d.thstrm;
                          } else if (d.se.includes('현금배당수익률')) {
                            groups[kind].yield = d.thstrm;
                          }
                        });
                      }

                      const rows = Object.entries(groups);

                      const isPeriodic = hist.report_nm.includes('사업보고서') || hist.report_nm.includes('반기보고서') || hist.report_nm.includes('분기보고서');

                      if (isPeriodic) {
                        const policyText = policies[hist.rcept_no];
                        return (
                          <div className="mt-2">
                            {!policyText ? (
                              <button
                                onClick={() => handleFetchPolicy(hist.rcept_no)}
                                disabled={loadingPolicy === hist.rcept_no}
                                className="text-sm bg-blue-50 text-blue-600 px-3 py-2 rounded hover:bg-blue-100 transition flex items-center"
                              >
                                {loadingPolicy === hist.rcept_no ? '정책 불러오는 중...' : '📄 회사의 배당정책 보기'}
                              </button>
                            ) : (
                              <div className="bg-gray-50 p-3 rounded text-sm text-gray-700 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto border border-gray-200 scrollbar-thin">
                                <strong className="block mb-1 text-gray-900">배당 관련 사항:</strong>
                                {policyText}
                              </div>
                            )}
                          </div>
                        );
                      }

                      // 1. If we have parsed data (Table), show it! (Priority for Spot Disclosures with data)
                      if (rows.length > 0) {
                        return (
                          <div className="overflow-x-auto mt-2">
                            <table className="w-full text-sm text-center border-collapse">
                              <thead className="bg-gray-50 text-gray-600">
                                <tr>
                                  <th className="p-2 border-b w-1/3 text-left">주식 종류</th>
                                  <th className="p-2 border-b w-1/3">주당 배당금(원)</th>
                                  <th className="p-2 border-b w-1/3">배당수익률(%)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {rows.map(([kind, data], rIdx) => (
                                  <tr key={rIdx} className="hover:bg-gray-50">
                                    <td className="p-3 border-b text-left font-medium text-gray-700">{kind}</td>
                                    <td className="p-3 border-b font-bold text-blue-600">{data.cash}</td>
                                    <td className="p-3 border-b text-gray-600">{data.yield}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        );
                      }

                      // 2. If it is Spot Disclosure BUT no data parsed (fallback)
                      if (hist.isSpot) {
                        return (
                          <div className="text-sm text-blue-600 p-2 bg-blue-50 rounded border border-blue-100">
                            수시 공시는 상세 표 데이터를 제공하지 않습니다. 위 <strong>DART 원문</strong> 링크를 통해 확인해주세요.
                          </div>
                        );
                      }

                      // 3. Default Fallback
                      return (
                        <div className="text-sm text-gray-400 p-2 bg-gray-50 rounded">
                          상세 배당 표 데이터가 없습니다. (원문 링크를 확인하세요)
                        </div>
                      );

                    })()}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div >
  );
}
