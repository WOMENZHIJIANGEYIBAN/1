(function () {
  'use strict';

  var state = {
    positions: [],
    changes: [],
    grouped: [],
    summaryRows: [],
    filteredSummaryRows: [],
    urls: [],
    lastRaw: null
  };

  var MARKET_KEYWORDS = ['beijing', 'shanghai', 'hongkong', 'hong kong', 'shenzhen', 'guangzhou'];
  var REGION_ORDER = ['北京', '上海', '广州', '深圳', '香港'];

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    form: $('lookupForm'),
    wallet: $('walletInput'),
    apiBase: $('apiBaseInput'),
    limit: $('limitInput'),
    loadBtn: $('loadBtn'),
    exportBtn: $('exportBtn'),
    demoBtn: $('demoBtn'),
    status: $('status'),
    debug: $('debugBox'),
    holdingsTables: $('holdingsTables'),
    holdingsCount: $('holdingsCount'),
    detailsBody: $('detailsBody'),
    detailsCount: $('detailsCount'),
    summaryKeyword: $('summaryKeyword'),
    summaryOutcome: $('summaryOutcome'),
    summaryType: $('summaryType'),
    summaryMinSize: $('summaryMinSize'),
    resetFiltersBtn: $('resetFiltersBtn'),
    positionsBody: $('positionsBody'),
    groupedBody: $('groupedBody'),
    timeline: $('timeline'),
    positionsCount: $('positionsCount'),
    changesCount: $('changesCount'),
    groupedCount: $('groupedCount'),
    metricPositions: $('metricPositions'),
    metricValue: $('metricValue'),
    metricPnl: $('metricPnl'),
    metricPnlSub: $('metricPnlSub'),
    metricLastChange: $('metricLastChange')
  };

  function first(obj, keys, fallback) {
    if (!obj) return fallback;
    for (var i = 0; i < keys.length; i += 1) {
      var value = obj[keys[i]];
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return fallback;
  }

  function toArray(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.data)) return payload.data;
    if (payload && Array.isArray(payload.results)) return payload.results;
    if (payload && Array.isArray(payload.items)) return payload.items;
    return [];
  }

  function asNum(value, fallback) {
    if (value === undefined || value === null || value === '') return fallback || 0;
    var n = Number(value);
    return Number.isFinite(n) ? n : (fallback || 0);
  }

  function fmtNum(value, digits) {
    var n = asNum(value, 0);
    return Math.round(n).toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
  }

  function fmtUsdInt(value) {
    return '$' + Math.round(asNum(value, 0)).toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
  }

  function fmtUsd(value) {
    return fmtUsdInt(value);
  }

  function fmtPrice(value) {
    var n = asNum(value, 0);
    if (!n) return '--';
    return '$' + n.toLocaleString('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
  }

  function fmtPriceCents(value) {
    var n = asNum(value, 0);
    if (!n) return '--';
    return (n * 100).toLocaleString('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + ' 美分';
  }

  function fmtPct(value) {
    var n = asNum(value, 0);
    if (Math.abs(n) <= 1 && n !== 0) n = n * 100;
    return fmtNum(n, 0) + '%';
  }

  function fmtTime(ts) {
    if (!ts) return '--';
    var n = Number(ts);
    var d = Number.isFinite(n)
      ? new Date(n < 10000000000 ? n * 1000 : n)
      : new Date(ts);
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleString('zh-CN', { hour12: false });
  }

  function shortAddr(value) {
    if (!value) return '';
    var text = String(value);
    return text.length > 14 ? text.slice(0, 8) + '…' + text.slice(-6) : text;
  }

  function safeText(value) {
    if (value === undefined || value === null || value === '') return '--';
    return String(value);
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function regionOfMarket(market) {
    var text = String(market || '').toLowerCase();
    if (text.indexOf('beijing') >= 0 || text.indexOf('北京') >= 0) return '北京';
    if (text.indexOf('shanghai') >= 0 || text.indexOf('上海') >= 0) return '上海';
    if (text.indexOf('guangzhou') >= 0 || text.indexOf('广州') >= 0) return '广州';
    if (text.indexOf('shenzhen') >= 0 || text.indexOf('深圳') >= 0) return '深圳';
    if (text.indexOf('hongkong') >= 0 || text.indexOf('hong kong') >= 0 || text.indexOf('香港') >= 0) return '香港';
    return '--';
  }

  function normalizeMonth(monthName) {
    var months = {
      january: '1月', jan: '1月',
      february: '2月', feb: '2月',
      march: '3月', mar: '3月',
      april: '4月', apr: '4月',
      may: '5月',
      june: '6月', jun: '6月',
      july: '7月', jul: '7月',
      august: '8月', aug: '8月',
      september: '9月', sep: '9月', sept: '9月',
      october: '10月', oct: '10月',
      november: '11月', nov: '11月',
      december: '12月', dec: '12月'
    };
    return months[String(monthName || '').toLowerCase()] || monthName;
  }

  function monthNumber(monthName) {
    var months = {
      january: 1, jan: 1,
      february: 2, feb: 2,
      march: 3, mar: 3,
      april: 4, apr: 4,
      may: 5,
      june: 6, jun: 6,
      july: 7, jul: 7,
      august: 8, aug: 8,
      september: 9, sep: 9, sept: 9,
      october: 10, oct: 10,
      november: 11, nov: 11,
      december: 12, dec: 12
    };
    return months[String(monthName || '').toLowerCase().replace('.', '')] || 0;
  }

  function localTodayStart() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }

  function marketDateInfo(market) {
    var text = String(market || '');
    var currentYear = new Date().getFullYear();
    var month = 0;
    var day = 0;
    var year = currentYear;

    var monthDate = text.match(/\b(January|February|March|April|May|June|July|August|September|Sept|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:,?\s*(20\d{2}))?/i);
    if (monthDate) {
      month = monthNumber(monthDate[1]);
      day = Number(monthDate[2]);
      year = monthDate[3] ? Number(monthDate[3]) : currentYear;
    }

    var ymd = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (!month && ymd) {
      year = Number(ymd[1]);
      month = Number(ymd[2]);
      day = Number(ymd[3]);
    }

    var mdy = text.match(/\b(\d{1,2})[-/](\d{1,2})(?:[-/](20\d{2}))?\b/);
    if (!month && mdy) {
      month = Number(mdy[1]);
      day = Number(mdy[2]);
      year = mdy[3] ? Number(mdy[3]) : currentYear;
    }

    var chinese = text.match(/(?:(20\d{2})年)?(\d{1,2})月(\d{1,2})日/);
    if (!month && chinese) {
      year = chinese[1] ? Number(chinese[1]) : currentYear;
      month = Number(chinese[2]);
      day = Number(chinese[3]);
    }

    if (!month || !day) return { label: '--', time: 0, month: 0, day: 0, year: 0 };
    var time = new Date(year, month - 1, day).getTime();
    return { label: month + '月' + day + '日', time: time, month: month, day: day, year: year };
  }

  function marketDate(market) {
    return marketDateInfo(market).label;
  }

  function marketIsTodayOrFuture(market) {
    var info = marketDateInfo(market);
    return info.time && info.time >= localTodayStart();
  }

  function marketTemperature(market) {
    var text = String(market || '');
    var match = text.match(/(-?\d+(?:\.\d+)?)\s*(?:°\s*[CF]?|degrees?|度|℃|℉)/i);
    if (!match) match = text.match(/(?:above|below|over|under|高于|低于)\s*(-?\d+(?:\.\d+)?)/i);
    return match ? Math.round(Number(match[1])) + '度' : '';
  }

  function marketTemperatureValue(market) {
    var text = String(market || '');
    var match = text.match(/(-?\d+(?:\.\d+)?)\s*(?:°\s*[CF]?|degrees?|度|℃|℉)/i);
    if (!match) match = text.match(/(?:above|below|over|under|高于|低于)\s*(-?\d+(?:\.\d+)?)/i);
    return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
  }

  function marketTopic(market) {
    var text = String(market || '').toLowerCase();
    if (text.indexOf('low temperature') >= 0 || text.indexOf('lowest temperature') >= 0 || text.indexOf('minimum temperature') >= 0 || text.indexOf('min temperature') >= 0 || text.indexOf('cold') >= 0 || text.indexOf('below') >= 0 || text.indexOf('under') >= 0 || text.indexOf('低温') >= 0 || text.indexOf('最低气温') >= 0 || text.indexOf('低于') >= 0) return '低温';
    if (text.indexOf('high temperature') >= 0 || text.indexOf('highest temperature') >= 0 || text.indexOf('maximum temperature') >= 0 || text.indexOf('max temperature') >= 0 || text.indexOf('hot') >= 0 || text.indexOf('temperature') >= 0 || text.indexOf('above') >= 0 || text.indexOf('over') >= 0 || text.indexOf('高温') >= 0 || text.indexOf('最高气温') >= 0 || text.indexOf('气温') >= 0 || text.indexOf('高于') >= 0) return '高温';
    if (text.indexOf('rain') >= 0 || text.indexOf('precipitation') >= 0 || text.indexOf('下雨') >= 0 || text.indexOf('降雨') >= 0) return '降雨';
    if (text.indexOf('snow') >= 0 || text.indexOf('下雪') >= 0) return '降雪';
    if (text.indexOf('aqi') >= 0 || text.indexOf('air quality') >= 0 || text.indexOf('空气') >= 0) return '空气质量';
    return '事件';
  }

  function simpleMarketQuestion(market) {
    var topic = marketTopic(market);
    var region = regionOfMarket(market);
    var temp = marketTemperature(market);
    var date = marketDate(market);
    return [topic, region, temp, date].filter(function (part) { return part && part !== '--'; }).join('-') || translateMarketQuestion(market);
  }

  function translateMarketQuestion(market) {
    var text = String(market || '');
    var replacements = [
      [/Hong\s*Kong|Hongkong/gi, '香港'],
      [/Beijing/gi, '北京'],
      [/Shanghai/gi, '上海'],
      [/Shenzhen/gi, '深圳'],
      [/Guangzhou/gi, '广州'],
      [/\bJanuary\b|\bJan\b\.?/gi, '1月'],
      [/\bFebruary\b|\bFeb\b\.?/gi, '2月'],
      [/\bMarch\b|\bMar\b\.?/gi, '3月'],
      [/\bApril\b|\bApr\b\.?/gi, '4月'],
      [/\bMay\b/gi, '5月'],
      [/\bJune\b|\bJun\b\.?/gi, '6月'],
      [/\bJuly\b|\bJul\b\.?/gi, '7月'],
      [/\bAugust\b|\bAug\b\.?/gi, '8月'],
      [/\bSeptember\b|\bSept\b\.?|\bSep\b\.?/gi, '9月'],
      [/\bOctober\b|\bOct\b\.?/gi, '10月'],
      [/\bNovember\b|\bNov\b\.?/gi, '11月'],
      [/\bDecember\b|\bDec\b\.?/gi, '12月'],
      [/\bWill\b/gi, '是否会'],
      [/\bwill\b/gi, '会'],
      [/\bin\b/gi, '在'],
      [/\bon\b/gi, '于'],
      [/\bby\b/gi, '截至'],
      [/\bbefore\b/gi, '之前'],
      [/\bafter\b/gi, '之后'],
      [/\brain\b/gi, '下雨'],
      [/\bsnow\b/gi, '下雪'],
      [/\btemperature\b/gi, '气温'],
      [/\bhotter than\b/gi, '高于'],
      [/\bcolder than\b/gi, '低于'],
      [/\babove\b/gi, '高于'],
      [/\bbelow\b/gi, '低于'],
      [/\bAQI\b/g, '空气质量指数'],
      [/\?$/g, '？']
    ];
    replacements.forEach(function (pair) {
      text = text.replace(pair[0], pair[1]);
    });
    text = text.replace(/(\d{1,2})月\s+(\d{1,2})(?:,\s*(20\d{2}))?/g, function (_, month, day, year) {
      return (year ? year + '年' : '') + Number(month) + '月' + Number(day) + '日';
    });
    return text.replace(/\s+/g, ' ').replace(/\s+？/g, '？').trim();
  }

  function translateOutcome(outcome) {
    var text = String(outcome || '');
    if (/^yes$/i.test(text)) return '是';
    if (/^no$/i.test(text)) return '否';
    return text;
  }

  function marketMatchesFilter(market) {
    var text = String(market || '').toLowerCase();
    return MARKET_KEYWORDS.some(function (keyword) {
      return text.indexOf(keyword) >= 0;
    });
  }

  function isHoldingPosition(position) {
    return Math.abs(position.size) > 0.000001 && !position.redeemable && !position.mergeable;
  }

  function matchesDisplayedPosition(change, positions) {
    var market = String(change.market || '').toLowerCase();
    var outcome = String(change.outcome || '').toLowerCase();
    return positions.some(function (position) {
      return String(position.market || '').toLowerCase() === market &&
        String(position.outcome || '').toLowerCase() === outcome;
    });
  }

  function setStatus(text, type) {
    els.status.textContent = text;
    els.status.className = 'status' + (type ? ' ' + type : '');
  }

  function endpoint(path, params) {
    var customBase = els.apiBase.value.trim().replace(/\/+$/, '');
    var url = customBase
      ? new URL(customBase + path)
      : new URL('/.netlify/functions/api', window.location.origin);
    if (!customBase) url.searchParams.set('path', path);
    Object.keys(params || {}).forEach(function (key) {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        url.searchParams.set(key, params[key]);
      }
    });
    return url.toString();
  }

  async function fetchJson(url) {
    var response = await fetch(url, { headers: { accept: 'application/json' } });
    if (!response.ok) {
      var body = '';
      try { body = await response.text(); } catch (err) { body = ''; }
      throw new Error(response.status + ' ' + response.statusText + (body ? ': ' + body.slice(0, 300) : ''));
    }
    return response.json();
  }

  async function fetchAll(wallet, limit) {
    var commonSort = { user: wallet, limit: limit, sortBy: 'timestamp', sortDirection: 'DESC' };
    var positionsUrl = endpoint('/positions', { user: wallet, limit: 500 });
    var activityUrl = endpoint('/activity', commonSort);
    var tradesUrl = endpoint('/trades', commonSort);
    state.urls = [positionsUrl, activityUrl, tradesUrl];

    var results = await Promise.allSettled([
      fetchJson(positionsUrl),
      fetchJson(activityUrl),
      fetchJson(tradesUrl)
    ]);

    var positions = results[0].status === 'fulfilled' ? toArray(results[0].value) : [];
    var activity = results[1].status === 'fulfilled' ? toArray(results[1].value) : [];
    var trades = results[2].status === 'fulfilled' ? toArray(results[2].value) : [];
    var errors = results
      .map(function (r, i) { return r.status === 'rejected' ? ['positions', 'activity', 'trades'][i] + ': ' + r.reason.message : null; })
      .filter(Boolean);

    if (!positions.length && !activity.length && !trades.length && errors.length) {
      throw new Error(errors.join('\n'));
    }

    state.lastRaw = {
      positionsRows: positions.length,
      activityRows: activity.length,
      tradeRows: trades.length,
      errors: errors
    };

    return { positions: positions, activity: activity.concat(trades), errors: errors };
  }

  function normalizePosition(row) {
    var size = asNum(first(row, ['size', 'balance', 'shares', 'position', 'quantity'], 0));
    var curPrice = asNum(first(row, ['curPrice', 'currentPrice', 'price', 'lastPrice', 'midpoint'], 0));
    var currentValue = asNum(first(row, ['currentValue', 'value', 'marketValue'], size * curPrice));
    var cashPnl = asNum(first(row, ['cashPnl', 'unrealizedPnl', 'pnl', 'profit'], 0));
    var pctPnl = asNum(first(row, ['percentPnl', 'pnlPercent', 'percentReturn'], 0));

    return {
      key: String(first(row, ['asset', 'tokenId', 'conditionId', 'marketId', 'slug'], Math.random())),
      market: first(row, ['market', 'title', 'question', 'marketTitle', 'eventTitle'], '未知市场'),
      slug: first(row, ['slug', 'marketSlug', 'eventSlug'], ''),
      outcome: first(row, ['outcome', 'outcomeName', 'side', 'name'], '--'),
      conditionId: first(row, ['conditionId', 'condition_id', 'marketId'], ''),
      asset: first(row, ['asset', 'tokenId', 'token_id'], ''),
      size: size,
      avgPrice: asNum(first(row, ['avgPrice', 'averagePrice', 'avg', 'entryPrice'], 0)),
      curPrice: curPrice,
      currentValue: currentValue,
      cashPnl: cashPnl,
      pctPnl: pctPnl,
      redeemable: Boolean(first(row, ['redeemable'], false)),
      mergeable: Boolean(first(row, ['mergeable'], false)),
      raw: row
    };
  }

  function sideOf(row) {
    var side = String(first(row, ['side', 'action', 'type', 'eventType'], '')).toUpperCase();
    if (side.indexOf('BUY') >= 0 || side.indexOf('MINT') >= 0 || side.indexOf('DEPOSIT') >= 0) return 'BUY';
    if (side.indexOf('SELL') >= 0 || side.indexOf('REDEEM') >= 0 || side.indexOf('WITHDRAW') >= 0 || side.indexOf('MERGE') >= 0) return 'SELL';
    return side || 'OTHER';
  }

  function normalizeChange(row) {
    var side = sideOf(row);
    var size = asNum(first(row, ['size', 'shares', 'quantity', 'amount', 'outcomeTokensAmount'], 0));
    var signed = side === 'SELL' ? -Math.abs(size) : side === 'BUY' ? Math.abs(size) : size;
    var price = asNum(first(row, ['price', 'avgPrice', 'tradePrice'], 0));
    var usd = asNum(first(row, ['usdcSize', 'value', 'amountUsd', 'cashAmount'], Math.abs(size * price)));
    var timestamp = first(row, ['timestamp', 'createdAt', 'created_at', 'time', 'date'], '');
    var asset = first(row, ['asset', 'tokenId', 'token_id', 'outcomeTokenId'], '');
    var conditionId = first(row, ['conditionId', 'condition_id', 'marketId'], '');
    var market = first(row, ['market', 'marketTitle', 'title', 'question', 'eventTitle'], '未知市场');
    var outcome = first(row, ['outcome', 'outcomeName', 'name'], '--');
    var tx = first(row, ['transactionHash', 'txHash', 'hash'], '');

    return {
      key: [conditionId, asset, outcome, market].filter(Boolean).join('|'),
      market: market,
      outcome: outcome,
      side: side,
      delta: signed,
      absSize: Math.abs(size),
      price: price,
      usd: usd,
      timestamp: timestamp,
      timeMs: timeMs(timestamp),
      tx: tx,
      raw: row
    };
  }

  function timeMs(ts) {
    if (!ts) return 0;
    var n = Number(ts);
    var d = Number.isFinite(n) ? new Date(n < 10000000000 ? n * 1000 : n) : new Date(ts);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function buildGrouped(changes) {
    var map = new Map();
    changes.slice().sort(function (a, b) { return a.timeMs - b.timeMs; }).forEach(function (item) {
      var g = map.get(item.key);
      if (!g) {
        g = {
          key: item.key,
          market: item.market,
          outcome: item.outcome,
          inc: 0,
          dec: 0,
          net: 0,
          firstInc: '',
          lastDec: '',
          points: []
        };
        map.set(item.key, g);
      }
      if (item.delta >= 0) {
        g.inc += item.delta;
        if (!g.firstInc) g.firstInc = item.timestamp;
      } else {
        g.dec += Math.abs(item.delta);
        g.lastDec = item.timestamp;
      }
      g.net += item.delta;
      g.points.push({ t: item.timeMs, y: g.net });
    });
    return Array.from(map.values()).sort(function (a, b) { return Math.abs(b.net) - Math.abs(a.net); });
  }

  function compareByMarketOutcome(a, b) {
    var regionA = REGION_ORDER.indexOf(regionOfMarket(a.market));
    var regionB = REGION_ORDER.indexOf(regionOfMarket(b.market));
    regionA = regionA < 0 ? 999 : regionA;
    regionB = regionB < 0 ? 999 : regionB;
    if (regionA !== regionB) return regionA - regionB;

    var dateA = marketDateInfo(a.market).time || Number.MAX_SAFE_INTEGER;
    var dateB = marketDateInfo(b.market).time || Number.MAX_SAFE_INTEGER;
    if (dateA !== dateB) return dateA - dateB;

    var tempA = marketTemperatureValue(a.market);
    var tempB = marketTemperatureValue(b.market);
    if (tempA !== tempB) return tempA - tempB;

    var outcomeA = String(a.outcome || '').toLowerCase();
    var outcomeB = String(b.outcome || '').toLowerCase();
    if (outcomeA < outcomeB) return -1;
    if (outcomeA > outcomeB) return 1;

    return (b.sortTime || 0) - (a.sortTime || 0);
  }

  function buildSummaryRows(positions, changes) {
    return changes.map(function (c) {
      var label = c.side === 'BUY' ? '增加' : c.side === 'SELL' ? '减少' : '其它';
      var rowType = c.side === 'BUY' ? 'buy' : c.side === 'SELL' ? 'sell' : 'other';
      return {
        rowType: rowType,
        label: label,
        sortTime: c.timeMs || 0,
        time: c.timestamp,
        market: c.market,
        outcome: c.outcome,
        shares: c.delta,
        price: c.price,
        value: c.usd,
        pnl: null,
        pnlPct: null,
        status: label,
        detail: c.tx || ''
      };
    }).sort(compareByMarketOutcome);
  }

  function rowMatchesSummaryFilters(row) {
    var keyword = (els.summaryKeyword.value || '').trim().toLowerCase();
    var outcome = (els.summaryOutcome.value || '').trim().toLowerCase();
    var type = els.summaryType.value || 'all';
    var minSize = asNum(els.summaryMinSize.value, 0);
    var marketSearchText = [
      row.market,
      translateMarketQuestion(row.market),
      regionOfMarket(row.market),
      marketDate(row.market)
    ].join(' ').toLowerCase();

    if (keyword && marketSearchText.indexOf(keyword) < 0) return false;
    if (outcome && (String(row.outcome || '') + ' ' + translateOutcome(row.outcome)).toLowerCase().indexOf(outcome) < 0) return false;
    if (type !== 'all' && row.rowType !== type) return false;
    if (minSize > 0 && Math.abs(asNum(row.shares, 0)) < minSize) return false;
    return true;
  }

  function renderSummary() {
    var rows = state.summaryRows.filter(rowMatchesSummaryFilters);
    state.filteredSummaryRows = rows;
    els.detailsCount.textContent = rows.length + ' rows';

    if (!rows.length) {
      els.detailsBody.innerHTML = '<tr><td colspan="8" class="muted">没有符合当前筛选条件的增加/减少明细。</td></tr>';
      els.exportBtn.disabled = true;
      return;
    }

    els.detailsBody.innerHTML = rows.map(function (row) {
      var typeClass = row.rowType === 'buy' ? 'buy' : row.rowType === 'sell' ? 'sell' : row.rowType === 'other' ? 'other' : 'buy';
      var sharesClass = asNum(row.shares, 0) >= 0 ? 'pos' : 'neg';
      var detail = row.detail ? '<div class="small mono">' + escapeHtml(shortAddr(row.detail)) + '</div>' : '';

      return '<tr>' +
        '<td class="mono">' + escapeHtml(row.time ? fmtTime(row.time) : '--') + '</td>' +
        '<td><span class="change-chip ' + typeClass + '">' + escapeHtml(row.label) + '</span></td>' +
        '<td><div class="market-title">' + escapeHtml(simpleMarketQuestion(row.market)) + '</div>' + detail + '</td>' +
        '<td>' + escapeHtml(translateOutcome(row.outcome)) + '</td>' +
        '<td class="num ' + sharesClass + '">' + (row.shares > 0 ? '+' : '') + fmtNum(row.shares, 4) + '</td>' +
        '<td class="num">' + fmtPrice(row.price) + '</td>' +
        '<td class="num">' + fmtUsd(row.value) + '</td>' +
        '<td class="mono">' + (row.detail ? escapeHtml(shortAddr(row.detail)) : '--') + '</td>' +
      '</tr>';
    }).join('');

    els.exportBtn.disabled = false;
  }

  function earliestBuyTimeForPosition(position) {
    var market = String(position.market || '').toLowerCase();
    var outcome = String(position.outcome || '').toLowerCase();
    var buys = state.changes.filter(function (change) {
      return change.side === 'BUY' &&
        String(change.market || '').toLowerCase() === market &&
        String(change.outcome || '').toLowerCase() === outcome &&
        change.timeMs;
    });
    if (!buys.length) return '';
    return buys.reduce(function (earliest, item) {
      return item.timeMs < earliest.timeMs ? item : earliest;
    }, buys[0]).timestamp;
  }

  function renderHoldingsTable(positions) {
    var rows = positions.slice().sort(compareByMarketOutcome);
    els.holdingsCount.textContent = rows.length + ' rows';
    if (!rows.length) {
      els.holdingsTables.innerHTML = '<div class="notice" style="margin: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none;">没有符合条件的当前持仓。</div>';
      return;
    }

    var regionCounts = {};
    var dateCounts = {};
    rows.forEach(function (p) {
      var region = regionOfMarket(p.market);
      var date = marketDate(p.market);
      regionCounts[region] = (regionCounts[region] || 0) + 1;
      dateCounts[region + '|' + date] = (dateCounts[region + '|' + date] || 0) + 1;
    });

    var seenRegions = {};
    var seenDates = {};
    var body = rows.map(function (p) {
        var earliestBuy = earliestBuyTimeForPosition(p);
        var region = regionOfMarket(p.market);
        var date = marketDate(p.market);
        var regionKey = region;
        var dateKey = region + '|' + date;
        var regionCell = '';
        var dateCell = '';
        if (!seenRegions[regionKey]) {
          regionCell = '<td class="merged-cell" rowspan="' + regionCounts[region] + '"><strong>' + escapeHtml(region) + '</strong></td>';
          seenRegions[regionKey] = true;
        }
        if (!seenDates[dateKey]) {
          dateCell = '<td class="merged-cell mono" rowspan="' + dateCounts[dateKey] + '">' + escapeHtml(date) + '</td>';
          seenDates[dateKey] = true;
        }
        return '<tr>' +
          regionCell +
          dateCell +
          '<td><div class="market-title">' + escapeHtml(simpleMarketQuestion(p.market)) + '</div><div class="small mono">' + escapeHtml(shortAddr(p.conditionId || p.asset)) + '</div></td>' +
          '<td>' + escapeHtml(translateOutcome(p.outcome)) + '</td>' +
          '<td><span class="pill">持有中</span></td>' +
          '<td class="num">' + fmtNum(p.size, 0) + '</td>' +
          '<td class="num">' + fmtPriceCents(p.avgPrice) + '</td>' +
          '<td class="num">' + fmtPriceCents(p.curPrice) + '</td>' +
          '<td class="num">' + fmtUsd(p.currentValue) + '</td>' +
          '<td class="mono">' + escapeHtml(earliestBuy ? fmtTime(earliestBuy) : '--') + '</td>' +
        '</tr>';
      }).join('');

    els.holdingsTables.innerHTML =
        '<div class="table-wrap"><table class="holdings-table"><thead><tr>' +
        '<th>地区</th>' +
        '<th>问题日期</th>' +
        '<th>市场问题</th>' +
        '<th>结果</th>' +
        '<th>持仓状态</th>' +
        '<th class="num">份额</th>' +
        '<th class="num">购入均价（美分）</th>' +
        '<th class="num">当前市场价格（美分）</th>' +
        '<th class="num">当前价值（美元）</th>' +
        '<th>最早购入时间</th>' +
        '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function renderMetrics(positions, changes) {
    var totalValue = positions.reduce(function (sum, p) { return sum + p.currentValue; }, 0);
    var totalPnl = positions.reduce(function (sum, p) { return sum + p.cashPnl; }, 0);
    var invested = totalValue - totalPnl;
    var pnlPct = invested ? totalPnl / Math.abs(invested) * 100 : 0;
    var latest = changes.slice().sort(function (a, b) { return b.timeMs - a.timeMs; })[0];

    els.metricPositions.textContent = String(positions.length);
    els.metricValue.textContent = fmtUsd(totalValue);
    els.metricPnl.textContent = (totalPnl >= 0 ? '+' : '') + fmtUsd(totalPnl);
    els.metricPnl.className = 'metric-value ' + (totalPnl >= 0 ? 'pos' : 'neg');
    els.metricPnlSub.textContent = '估算收益率 ' + fmtPct(pnlPct);
    els.metricLastChange.textContent = latest ? fmtTime(latest.timestamp).split(' ')[0] : '--';
  }

  function renderPositions(positions) {
    els.positionsCount.textContent = positions.length + ' rows';
    if (!positions.length) {
      els.positionsBody.innerHTML = '<tr><td colspan="8" class="muted">没有当前持仓，或接口未返回持仓数据。</td></tr>';
      return;
    }
    els.positionsBody.innerHTML = positions.map(function (p) {
      var pnlClass = p.cashPnl >= 0 ? 'pos' : 'neg';
      var link = p.slug ? '<div class="small">slug: ' + escapeHtml(p.slug) + '</div>' : '';
      var flags = [];
      if (p.redeemable) flags.push('可赎回');
      if (p.mergeable) flags.push('可合并');
      return '<tr>' +
        '<td><div class="market-title">' + escapeHtml(simpleMarketQuestion(p.market)) + '</div>' + link + '<div class="small mono">' + escapeHtml(shortAddr(p.conditionId || p.asset)) + '</div></td>' +
        '<td>' + escapeHtml(translateOutcome(p.outcome)) + '</td>' +
        '<td class="num">' + fmtNum(p.size, 4) + '</td>' +
        '<td class="num">' + fmtPriceCents(p.avgPrice) + '</td>' +
        '<td class="num">' + fmtPriceCents(p.curPrice) + '</td>' +
        '<td class="num">' + fmtUsd(p.currentValue) + '</td>' +
        '<td class="num ' + pnlClass + '">' + (p.cashPnl >= 0 ? '+' : '') + fmtUsd(p.cashPnl) + '<div class="small">' + fmtPct(p.pctPnl) + '</div></td>' +
        '<td>' + (flags.length ? flags.map(function (f) { return '<span class="pill">' + f + '</span>'; }).join(' ') : '<span class="muted">持有中</span>') + '</td>' +
      '</tr>';
    }).join('');
  }

  function chip(side) {
    if (side === 'BUY') return '<span class="change-chip buy">增加</span>';
    if (side === 'SELL') return '<span class="change-chip sell">减少</span>';
    return '<span class="change-chip other">其它</span>';
  }

  function renderTimeline(changes) {
    var rows = changes.slice().sort(function (a, b) { return b.timeMs - a.timeMs; });
    els.changesCount.textContent = rows.length + ' events';
    if (!rows.length) {
      els.timeline.innerHTML = '<div class="muted">没有活动记录，或接口未返回交易/活动数据。</div>';
      return;
    }
    els.timeline.innerHTML = rows.slice(0, 300).map(function (c) {
      var tx = c.tx ? '<div class="small mono">tx: ' + escapeHtml(shortAddr(c.tx)) + '</div>' : '';
      return '<div class="event">' +
        '<div class="mono">' + escapeHtml(fmtTime(c.timestamp)) + '</div>' +
        '<div>' + chip(c.side) + '</div>' +
        '<div><div class="market-title">' + escapeHtml(simpleMarketQuestion(c.market)) + '</div><div class="small">' + escapeHtml(translateOutcome(c.outcome)) + tx + '</div></div>' +
        '<div class="num ' + (c.delta >= 0 ? 'pos' : 'neg') + '">' + (c.delta >= 0 ? '+' : '') + fmtNum(c.delta, 4) + '<div class="small">' + fmtPrice(c.price) + ' / ' + fmtUsd(c.usd) + '</div></div>' +
      '</div>';
    }).join('');
  }

  function sparkline(points) {
    if (!points || points.length < 2) return '<span class="muted">--</span>';
    var w = 220;
    var h = 54;
    var ys = points.map(function (p) { return p.y; });
    var min = Math.min.apply(null, ys);
    var max = Math.max.apply(null, ys);
    var span = max - min || 1;
    var d = points.map(function (p, i) {
      var x = points.length === 1 ? 0 : i / (points.length - 1) * w;
      var y = h - ((p.y - min) / span * (h - 8) + 4);
      return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<line x1="0" y1="' + (h - 4) + '" x2="' + w + '" y2="' + (h - 4) + '" stroke="var(--rule)" stroke-width="1"/>' +
    '</svg>';
  }

  function renderGrouped(groups) {
    els.groupedCount.textContent = groups.length + ' groups';
    if (!groups.length) {
      els.groupedBody.innerHTML = '<tr><td colspan="7" class="muted">没有可聚合的变化记录。</td></tr>';
      return;
    }
    els.groupedBody.innerHTML = groups.map(function (g) {
      return '<tr>' +
        '<td><div class="market-title">' + escapeHtml(simpleMarketQuestion(g.market)) + '</div><div class="small">' + escapeHtml(translateOutcome(g.outcome)) + '</div></td>' +
        '<td class="num pos">+' + fmtNum(g.inc, 4) + '</td>' +
        '<td class="num neg">-' + fmtNum(g.dec, 4) + '</td>' +
        '<td class="num ' + (g.net >= 0 ? 'pos' : 'neg') + '">' + (g.net >= 0 ? '+' : '') + fmtNum(g.net, 4) + '</td>' +
        '<td class="mono">' + escapeHtml(fmtTime(g.firstInc)) + '</td>' +
        '<td class="mono">' + escapeHtml(fmtTime(g.lastDec)) + '</td>' +
        '<td>' + sparkline(g.points) + '</td>' +
      '</tr>';
    }).join('');
  }

  function renderDebug(extra) {
    var displayUrls = state.urls.map(function (url) {
      return String(url || '').replace('https://data-api.polymarket.com', '默认公开数据接口');
    });
    els.debug.textContent = JSON.stringify({
      requestUrls: displayUrls,
      summary: state.lastRaw,
      activeFilters: {
        status: '只显示持有中，即排除可赎回和可合并状态',
        marketKeywords: MARKET_KEYWORDS
      },
      note: '如果全部请求失败，常见原因是地址不是 Proxy Wallet、网络无法访问默认公开数据接口，或浏览器跨域策略限制。',
      extra: extra || null
    }, null, 2);
  }

  function csvEscape(value) {
    var s = String(value === undefined || value === null ? '' : value);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    var rows = [['时间', '方向', '地区', '问题日期', '市场', '结果', '增加/减少份额', '价格（美元）', '价值（美元）', '交易']];
    state.filteredSummaryRows.forEach(function (row) {
      rows.push([
        row.time ? fmtTime(row.time) : '',
        row.label,
        regionOfMarket(row.market),
        marketDate(row.market),
        simpleMarketQuestion(row.market),
        translateOutcome(row.outcome),
        Math.round(asNum(row.shares, 0)),
        asNum(row.price, 0).toFixed(1),
        Math.round(asNum(row.value, 0)),
        row.detail
      ]);
    });
    var csv = rows.map(function (row) { return row.map(csvEscape).join(','); }).join('\n');
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'portfolio-summary-filtered.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function load() {
    var wallet = els.wallet.value.trim();
    var limit = Math.max(20, Math.min(1000, Number(els.limit.value) || 500));
    if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
      setStatus('请输入有效的 0x 开头 42 位钱包地址。', 'err');
      return;
    }

    localStorage.setItem('portfolio-tracker-wallet', wallet);
    localStorage.setItem('portfolio-tracker-api-base', els.apiBase.value.trim());
    els.loadBtn.disabled = true;
    els.exportBtn.disabled = true;
    setStatus('正在请求公开数据接口…');

    try {
      var data = await fetchAll(wallet, limit);
      var allPositions = data.positions.map(normalizePosition);
      var positionFiltered = allPositions
        .filter(isHoldingPosition)
        .filter(function (p) { return marketMatchesFilter(p.market); })
        .filter(function (p) { return marketIsTodayOrFuture(p.market); })
        .sort(compareByMarketOutcome);

      state.positions = positionFiltered;
      state.changes = data.activity
        .map(normalizeChange)
        .filter(function (c) { return c.timeMs || c.absSize || c.market !== '未知市场'; })
        .filter(function (c) { return marketMatchesFilter(c.market); })
        .filter(function (c) { return matchesDisplayedPosition(c, state.positions); });
      state.grouped = buildGrouped(state.changes);
      state.summaryRows = buildSummaryRows(state.positions, state.changes);

      state.lastRaw.filteredPositionsRows = state.positions.length;
      state.lastRaw.filteredChangeRows = state.changes.length;
      state.lastRaw.summaryRows = state.summaryRows.length;

      renderMetrics(state.positions, state.changes);
      renderHoldingsTable(state.positions);
      renderSummary();
      renderPositions(state.positions);
      renderTimeline(state.changes);
      renderGrouped(state.grouped);
      renderDebug(data.errors.length ? { warnings: data.errors } : null);

      var warn = data.errors.length ? '部分接口失败，但已展示可用数据。' : '加载完成。';
      setStatus(warn + ' 已拆分为两个表格：当前持仓 ' + state.positions.length + ' 条，增加/减少明细 ' + state.changes.length + ' 条。', data.errors.length ? '' : 'ok');
    } catch (err) {
      renderDebug({ error: err.message });
      setStatus('加载失败：' + err.message, 'err');
    } finally {
      els.loadBtn.disabled = false;
    }
  }

  function init() {
    var params = new URLSearchParams(location.search);
    var user = params.get('user') || localStorage.getItem('portfolio-tracker-wallet') || '';
    var apiBase = params.get('api') || '';
    if (user) els.wallet.value = user;
    if (apiBase) els.apiBase.value = apiBase;

    els.form.addEventListener('submit', function (event) {
      event.preventDefault();
      load();
    });
    els.exportBtn.addEventListener('click', exportCsv);
    [els.summaryKeyword, els.summaryOutcome, els.summaryType, els.summaryMinSize].forEach(function (el) {
      el.addEventListener('input', renderSummary);
      el.addEventListener('change', renderSummary);
    });
    els.resetFiltersBtn.addEventListener('click', function () {
      els.summaryKeyword.value = '';
      els.summaryOutcome.value = '';
      els.summaryType.value = 'all';
      els.summaryMinSize.value = '';
      renderSummary();
    });
    els.demoBtn.addEventListener('click', function () {
      els.wallet.value = '0x0000000000000000000000000000000000000000';
      setStatus('已填入地址格式示例，请替换成真实用户地址。');
    });

    if (params.get('user')) load();
  }

  init();
})();
