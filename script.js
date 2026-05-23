/**
 * ═══════════════════════════════════════════════════════════════════════════
 * THE AGENCY NEXUS — script.js
 * Dual-Engine BI Dashboard: Market Sentinel + Profit Protector
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Architecture:
 *   1. fetch()        → Load nexus_data.json
 *   2. populateKPIs() → Animate KPI ribbon cards
 *   3. renderChart()  → Build Chart.js combo chart
 *   4. renderSentinel()  → Market Sentinel alert feed (left panel)
 *   5. renderProtector() → Profit Protector client feed (right panel)
 *   6. Helpers: formatCurrency, animateCounter, getStatusClass
 */

'use strict';

// ─── Config ────────────────────────────────────────────────────────────────
const DATA_URL = 'nexus_data.json';

// Color tokens (match CSS variables)
const CLR = {
  cyan:       '#00f0ff',
  green:      '#00ff88',
  crimson:    '#ff2d55',
  amber:      '#ffaa00',
  bgSurface:  'rgba(255,255,255,0.05)',
  gridLine:   'rgba(0,240,255,0.08)',
  white:      'rgba(255,255,255,0.7)',
};

// ─── Utility Functions ─────────────────────────────────────────────────────

/**
 * Format a number as USD currency string.
 * Negative values retain their minus sign.
 */
function formatCurrency(value) {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(1)}k`;
  }
  return `${sign}$${abs.toLocaleString()}`;
}

/**
 * Format a plain number as a currency string with full commas.
 */
function formatFull(value) {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString()}`;
}

/**
 * Animate a numeric counter from 0 to target value.
 * @param {HTMLElement} el     - Target element
 * @param {number}      target - Final value
 * @param {string}      prefix - e.g. "$" or ""
 * @param {string}      suffix - e.g. "%" or ""
 * @param {number}      dur    - Duration in ms
 */
function animateCounter(el, target, prefix = '', suffix = '', dur = 1200) {
  const startTime = performance.now();
  const isNeg = target < 0;
  const absTarget = Math.abs(target);

  function tick(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / dur, 1);
    // Ease-out cubic
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(eased * absTarget);
    el.textContent = `${prefix}${isNeg ? '-' : ''}${current.toLocaleString()}${suffix}`;
    if (progress < 1) requestAnimationFrame(tick);
    else el.textContent = `${prefix}${isNeg ? '-' : ''}${absTarget.toLocaleString()}${suffix}`;
  }
  requestAnimationFrame(tick);
}

/**
 * Map clientStatus string → CSS class
 */
function getStatusClass(status) {
  if (status === 'Toxic / Bleeding') return 'toxic';
  if (status === 'At Risk')          return 'at-risk';
  return 'healthy';
}

/**
 * Map clientStatus → badge CSS class
 */
function getBadgeClass(status) {
  if (status === 'Toxic / Bleeding') return 'badge-toxic';
  if (status === 'At Risk')          return 'badge-atrisk';
  return 'badge-healthy';
}

/**
 * Map profit margin → colour token
 */
function getMarginColor(margin) {
  if (margin < 0)   return CLR.crimson;
  if (margin < 20)  return CLR.amber;
  return CLR.green;
}

/**
 * Clamp a value between min and max.
 */
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// ─── Live Timestamp ────────────────────────────────────────────────────────
function startClock() {
  const el = document.getElementById('liveTimestamp');
  function update() {
    const now = new Date();
    el.textContent = now.toLocaleTimeString('en-US', {
      hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  }
  update();
  setInterval(update, 1000);
}

// ─── Phase 2: Populate KPI Cards ──────────────────────────────────────────
function populateKPIs(summary, clients) {
  const totalClients = clients.length;

  // ── Revenue ──────────────────────────────────────────────────────────────
  const revEl = document.getElementById('val-revenue');
  animateCounter(revEl, summary.totalRevenue, '$', '');
  // Bar width: always 100% for revenue (it's the baseline)
  setTimeout(() => {
    document.getElementById('bar-revenue').style.width = '100%';
  }, 100);

  // ── Net Profit ───────────────────────────────────────────────────────────
  const profEl = document.getElementById('val-profit');
  animateCounter(profEl, summary.totalNetProfit, '$', '');
  document.getElementById('sub-margin').textContent =
    `Overall margin: ${summary.overallMarginPct}%`;
  const profBarPct = clamp((summary.totalNetProfit / summary.totalRevenue) * 100, 0, 100);
  setTimeout(() => {
    document.getElementById('bar-profit').style.width = `${profBarPct}%`;
  }, 100);

  // ── Toxic Clients ─────────────────────────────────────────────────────────
  const toxEl = document.getElementById('val-toxic');
  toxEl.textContent = summary.toxicClientCount;
  document.getElementById('sub-atrisk').textContent =
    `At-risk clients: ${summary.atRiskClientCount}`;
  const toxBarPct = clamp((summary.toxicClientCount / totalClients) * 100, 0, 100);
  setTimeout(() => {
    document.getElementById('bar-toxic').style.width = `${toxBarPct}%`;
  }, 100);

  // ── Market Opportunities ──────────────────────────────────────────────────
  const oppEl = document.getElementById('val-opportunities');
  oppEl.textContent = summary.activeOpportunities;
  const oppBarPct = clamp((summary.activeOpportunities / totalClients) * 100, 0, 100);
  setTimeout(() => {
    document.getElementById('bar-opp').style.width = `${oppBarPct}%`;
  }, 100);

  // ── Footer meta ───────────────────────────────────────────────────────────
  document.getElementById('footerGenerated').textContent =
    `Data generated: ${summary.generatedAt}`;
  document.getElementById('footerRate').textContent =
    `$${summary.blendedHourlyCost}`;
}

// ─── Phase 3: Render Chart.js Combo Chart ─────────────────────────────────
function renderChart(clients) {
  const ctx = document.getElementById('profitabilityChart').getContext('2d');

  // Short labels for chart (fit in narrow bars)
  const labels     = clients.map(c => c.clientName.split(' ')[0]);
  const retainers  = clients.map(c => c.monthlyRetainer);
  const costs      = clients.map(c => c.agencyCost);
  const profits    = clients.map(c => c.agencyNetProfit);

  // Profit bar colors: green if positive, crimson if negative
  const profitColors = profits.map(p =>
    p >= 0 ? 'rgba(0, 255, 136, 0.75)' : 'rgba(255, 45, 85, 0.75)'
  );
  const profitBorders = profits.map(p =>
    p >= 0 ? CLR.green : CLR.crimson
  );

  new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        // Dataset 1: Monthly Retainer (grouped bar)
        {
          label:           'Monthly Retainer',
          data:            retainers,
          backgroundColor: 'rgba(0, 240, 255, 0.25)',
          borderColor:     CLR.cyan,
          borderWidth:     1.5,
          borderRadius:    4,
          borderSkipped:   false,
          order:           2,
        },
        // Dataset 2: Agency Cost (grouped bar)
        {
          label:           'Agency Cost',
          data:            costs,
          backgroundColor: 'rgba(255, 45, 85, 0.25)',
          borderColor:     CLR.crimson,
          borderWidth:     1.5,
          borderRadius:    4,
          borderSkipped:   false,
          order:           3,
        },
        // Dataset 3: Net Profit (line overlay)
        {
          label:           'Net Profit',
          data:            profits,
          type:            'line',
          borderColor:     CLR.white,
          backgroundColor: 'rgba(255,255,255,0.06)',
          borderWidth:     2,
          pointBackgroundColor: profitBorders,
          pointBorderColor:     profitBorders,
          pointRadius:          5,
          pointHoverRadius:     8,
          tension:              0.35,
          fill:                 false,
          order:                1,   // render on top
          yAxisID:              'y', // same scale
        },
      ],
    },
    options: {
      responsive:          true,
      maintainAspectRatio: false,
      interaction: {
        mode:      'index',
        intersect: false,
      },
      plugins: {
        legend: { display: false }, // we have custom legend in HTML
        tooltip: {
          backgroundColor: 'rgba(8, 12, 23, 0.95)',
          borderColor:     'rgba(0,240,255,0.25)',
          borderWidth:     1,
          titleColor:      CLR.cyan,
          bodyColor:       'rgba(255,255,255,0.75)',
          titleFont:       { family: 'IBM Plex Mono', weight: '600', size: 11 },
          bodyFont:        { family: 'IBM Plex Mono', size: 11 },
          padding:         12,
          callbacks: {
            title(items) {
              // Show full client name in tooltip
              return clients[items[0].dataIndex].clientName;
            },
            label(item) {
              const val = item.raw;
              const label = item.dataset.label;
              const prefix = val < 0 ? '-$' : '$';
              return ` ${label}: ${prefix}${Math.abs(val).toLocaleString()}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: {
            color:    CLR.gridLine,
            drawBorder: false,
          },
          ticks: {
            color:  'rgba(255,255,255,0.45)',
            font:   { family: 'IBM Plex Mono', size: 10 },
          },
        },
        y: {
          grid: {
            color:    CLR.gridLine,
            drawBorder: false,
          },
          ticks: {
            color:  'rgba(255,255,255,0.45)',
            font:   { family: 'IBM Plex Mono', size: 10 },
            callback(val) { return `$${(val / 1000).toFixed(0)}k`; },
          },
        },
      },
    },
  });

  // ── Hours breakdown table under chart ─────────────────────────────────────
  renderHoursBreakdown(clients);
}

/**
 * Render the mini hours/cost utilization table below the chart.
 */
function renderHoursBreakdown(clients) {
  const container = document.getElementById('hoursBreakdown');
  // Keep the existing header row, append data rows
  clients.forEach((c, i) => {
    const utilPct    = Math.round((c.agencyCost / c.monthlyRetainer) * 100);
    const utilColor  = utilPct > 100 ? CLR.crimson : utilPct > 80 ? CLR.amber : CLR.green;
    const statusClass = getStatusClass(c.clientStatus);

    const row = document.createElement('div');
    row.className = 'hours-row';
    row.style.animationDelay = `${i * 0.08}s`;
    row.innerHTML = `
      <span class="client-col">${c.clientName}</span>
      <span class="num-col">${c.amHours}</span>
      <span class="num-col">${c.designHours}</span>
      <span class="num-col">${c.adsHours}</span>
      <span class="num-col" style="color:#fff; font-weight:600">${c.totalHoursSpent}</span>
      <span class="util-bar-wrap">
        <span class="util-bar-bg">
          <span class="util-bar-fill"
                style="width:0%; background:${utilColor}; box-shadow: 0 0 6px ${utilColor};"
                data-target="${Math.min(utilPct, 100)}"></span>
        </span>
        <span class="util-pct" style="color:${utilColor}">${utilPct}%</span>
      </span>
    `;
    container.appendChild(row);
  });

  // Animate bar fills after a short delay
  setTimeout(() => {
    document.querySelectorAll('.util-bar-fill[data-target]').forEach(bar => {
      bar.style.width = `${bar.dataset.target}%`;
    });
  }, 700);
}

// ─── Phase 4: Render Market Sentinel (Left Panel) ─────────────────────────
function renderSentinel(clients) {
  const feed        = document.getElementById('sentinelFeed');
  const countBadge  = document.getElementById('sentinel-count');

  // Filter clients that have a live market opportunity
  const opportunities = clients.filter(c => c.marketOpportunity);

  countBadge.textContent = `${opportunities.length} SIGNAL${opportunities.length !== 1 ? 'S' : ''}`;

  if (opportunities.length === 0) {
    feed.innerHTML = `
      <div class="no-signals">
        ◌ No active market signals detected.<br>All competitors in-stock and stable.
      </div>`;
    return;
  }

  opportunities.forEach((c, i) => {
    const isPriceDrop  = c.opportunityType === 'Competitor Price Drop';
    const cardClass    = isPriceDrop ? 'alert-card price-drop' : 'alert-card';
    const tagClass     = isPriceDrop ? 'tag-pricedrop' : 'tag-stockout';
    const tagLabel     = isPriceDrop ? '⚡ PRICE DROP' : '🔴 COMPETITOR STOCKOUT';
    const btnClass     = isPriceDrop ? 'btn-amber' : 'btn-green';
    const btnLabel     = isPriceDrop ? 'LAUNCH CAMPAIGN' : 'INCREASE SPEND';

    const card = document.createElement('div');
    card.className   = cardClass;
    card.style.animationDelay = `${i * 0.12}s`;
    card.setAttribute('role', 'listitem');

    card.innerHTML = `
      <span class="alert-type-tag ${tagClass}">${tagLabel}</span>
      <div class="alert-client-name">${c.clientName}</div>
      <div class="alert-competitor">
        Competitor: <strong style="color:rgba(255,255,255,0.6)">${c.competitor}</strong>
        &nbsp;·&nbsp; ${c.industry}
      </div>
      <div class="alert-action">
        ${c.recommendedAction || 'Review competitor landscape and adjust media budget.'}
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; margin-top:0.6rem;">
        <button class="alert-cta-btn ${btnClass}"
                onclick="handleOpportunityClick('${c.clientName}', '${c.opportunityType}')">
          ${btnLabel} ↗
        </button>
        <span style="font-size:0.58rem; color:rgba(255,255,255,0.25);">
          Retainer: ${formatFull(c.monthlyRetainer)}/mo
        </span>
      </div>
    `;
    feed.appendChild(card);
  });

  // Also render any clients without opportunities (show as "monitoring")
  const monitoring = clients.filter(c => !c.marketOpportunity);
  if (monitoring.length > 0) {
    const divider = document.createElement('div');
    divider.style.cssText = `
      font-size:0.55rem; letter-spacing:0.15em; color:rgba(255,255,255,0.2);
      text-transform:uppercase; padding: 0.5rem 0.25rem 0.15rem; border-top: 1px solid rgba(255,255,255,0.05);
      margin-top:0.25rem;
    `;
    divider.textContent = `◌ MONITORING (${monitoring.length})`;
    feed.appendChild(divider);

    monitoring.forEach(c => {
      const chip = document.createElement('div');
      chip.style.cssText = `
        display:flex; align-items:center; gap:0.5rem; padding:0.45rem 0.75rem;
        background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.05);
        border-radius:6px; font-size:0.62rem; color:rgba(255,255,255,0.35);
      `;
      chip.innerHTML = `
        <span style="width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,0.2);display:inline-block;flex-shrink:0;"></span>
        <span style="flex:1;color:rgba(255,255,255,0.5)">${c.clientName}</span>
        <span>${c.competitor} · In Stock</span>
      `;
      feed.appendChild(chip);
    });
  }
}

/**
 * Simulated CTA handler for "Increase Spend / Launch Campaign" buttons.
 * In production, this would open a media-buying workflow.
 */
function handleOpportunityClick(clientName, opportunityType) {
  const msg = opportunityType === 'Competitor Price Drop'
    ? `CAMPAIGN BRIEFING OPENED\n${clientName}: Competitor price-drop counter-campaign initiated.`
    : `BUDGET REALLOCATION QUEUED\n${clientName}: Ad spend increase request submitted.`;
  // Simple UI feedback — replace with modal in production
  const btn = event.target;
  const original = btn.textContent;
  btn.textContent = '✓ QUEUED';
  btn.style.opacity = '0.7';
  btn.style.cursor  = 'not-allowed';
  btn.disabled = true;
  console.info('[Market Sentinel]', msg);
}

// ─── Phase 5: Render Profit Protector (Right Panel) ───────────────────────
function renderProtector(clients, summary) {
  const feed       = document.getElementById('clientFeed');
  const countBadge = document.getElementById('protector-count');

  countBadge.textContent = `${clients.length} CLIENTS`;

  // Sort: toxic first, then at-risk, then healthy
  const sorted = [...clients].sort((a, b) => {
    const order = { 'Toxic / Bleeding': 0, 'At Risk': 1, 'Healthy': 2 };
    return order[a.clientStatus] - order[b.clientStatus];
  });

  sorted.forEach((c, i) => {
    const statusClass = getStatusClass(c.clientStatus);
    const badgeClass  = getBadgeClass(c.clientStatus);
    const marginColor = getMarginColor(c.profitMarginPct);
    // Clamp margin bar to 0-100 range for display
    const marginBarPct = clamp(c.profitMarginPct, 0, 100);

    const profitFormatted = c.agencyNetProfit < 0
      ? `<span class="mv-crimson">-${formatFull(Math.abs(c.agencyNetProfit))}</span>`
      : `<span class="mv-green">${formatFull(c.agencyNetProfit)}</span>`;

    const marginFormatted = c.profitMarginPct < 0
      ? `<span class="mv-crimson">${c.profitMarginPct}%</span>`
      : c.profitMarginPct < 20
        ? `<span class="mv-amber">${c.profitMarginPct}%</span>`
        : `<span class="mv-green">${c.profitMarginPct}%</span>`;

    // Over-servicing warning label
    let warningHtml = '';
    if (c.totalHoursSpent > (c.monthlyRetainer / 45) * 1.2) {
      const overBy = c.totalHoursSpent - Math.round(c.monthlyRetainer / 45);
      warningHtml = `
        <div style="margin-top:0.4rem; font-size:0.6rem; color:${CLR.crimson}; font-weight:500;">
          ⚠ Over-serviced by ${overBy} hrs — initiate retainer renegotiation.
        </div>`;
    }

    const card = document.createElement('div');
    card.className = `client-card ${statusClass}`;
    card.style.animationDelay = `${i * 0.1}s`;
    card.setAttribute('role', 'listitem');

    card.innerHTML = `
      <span class="status-badge ${badgeClass}">${c.clientStatus}</span>
      <div class="client-card-name">${c.clientName}</div>
      <div class="client-card-industry">${c.industry}</div>

      <div class="client-metrics">
        <div class="metric-item">
          <span class="metric-label">RETAINER</span>
          <span class="metric-value mv-cyan">${formatFull(c.monthlyRetainer)}</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">AGENCY COST</span>
          <span class="metric-value" style="color:${c.agencyCost > c.monthlyRetainer ? CLR.crimson : CLR.amber}">
            ${formatFull(c.agencyCost)}
          </span>
        </div>
        <div class="metric-item">
          <span class="metric-label">NET PROFIT</span>
          <span class="metric-value">${profitFormatted}</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">MARGIN</span>
          <span class="metric-value">${marginFormatted}</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">TOTAL HRS</span>
          <span class="metric-value mv-white">${c.totalHoursSpent}h</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">AM / DSN / ADS</span>
          <span class="metric-value mv-white" style="font-size:0.65rem">
            ${c.amHours}/${c.designHours}/${c.adsHours}
          </span>
        </div>
      </div>

      ${warningHtml}

      <div class="card-margin-bar">
        <span class="card-margin-label">MARGIN</span>
        <div class="card-margin-track">
          <div class="card-margin-fill"
               style="width:0%; background:${marginColor}; box-shadow: 0 0 8px ${marginColor};"
               data-margin="${marginBarPct}">
          </div>
        </div>
      </div>
    `;
    feed.appendChild(card);
  });

  // Animate margin bars
  setTimeout(() => {
    document.querySelectorAll('.card-margin-fill[data-margin]').forEach(bar => {
      bar.style.width = `${bar.dataset.margin}%`;
    });
  }, 600);

  // ── Health Score + Breakdown ────────────────────────────────────────────
  const healthScore = Math.max(0, Math.round(summary.overallMarginPct));
  document.getElementById('healthScore').textContent = `${healthScore}%`;
  document.getElementById('healthBar').style.width = `${clamp(healthScore, 0, 100)}%`;

  // Breakdown stats
  const healthyCount  = clients.filter(c => c.clientStatus === 'Healthy').length;
  const atRiskCount   = clients.filter(c => c.clientStatus === 'At Risk').length;
  const toxicCount    = clients.filter(c => c.clientStatus === 'Toxic / Bleeding').length;

  document.getElementById('marginBreakdown').innerHTML = `
    <div class="mb-item">
      <div class="mb-count" style="color:${CLR.green}">${healthyCount}</div>
      <div class="mb-label">Healthy</div>
    </div>
    <div class="mb-item">
      <div class="mb-count" style="color:${CLR.amber}">${atRiskCount}</div>
      <div class="mb-label">At Risk</div>
    </div>
    <div class="mb-item">
      <div class="mb-count" style="color:${CLR.crimson}">${toxicCount}</div>
      <div class="mb-label">Toxic</div>
    </div>
  `;
}

// ─── Show Loading State ────────────────────────────────────────────────────
function showLoading(container) {
  container.innerHTML = `
    <div class="loading-spinner">
      <div class="spinner-ring"></div>
      LOADING INTEL...
    </div>
  `;
}

// ─── Show Error State ──────────────────────────────────────────────────────
function showError(container, message) {
  container.innerHTML = `
    <div class="no-signals" style="color:rgba(255,45,85,0.6)">
      ⚠ ${message}
    </div>
  `;
}

// ─── Main Entry Point ──────────────────────────────────────────────────────
async function initNexus() {
  startClock();

  // Show loading spinners in both feeds
  showLoading(document.getElementById('sentinelFeed'));
  showLoading(document.getElementById('clientFeed'));

  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);

    const data = await response.json();
    const { summary, clients } = data;

    // Validate structure
    if (!summary || !Array.isArray(clients) || clients.length === 0) {
      throw new Error('nexus_data.json has unexpected structure.');
    }

    // Clear loading spinners
    document.getElementById('sentinelFeed').innerHTML  = '';
    document.getElementById('clientFeed').innerHTML    = '';

    // Stagger rendering phases for visual polish
    populateKPIs(summary, clients);

    setTimeout(() => renderChart(clients),     150);
    setTimeout(() => renderSentinel(clients),  300);
    setTimeout(() => renderProtector(clients, summary), 450);

    console.info(`[Agency Nexus] ✓ Loaded ${clients.length} clients. Summary:`, summary);

  } catch (err) {
    console.error('[Agency Nexus] Data load failed:', err);
    showError(document.getElementById('sentinelFeed'),
      `Failed to load nexus_data.json — ${err.message}`);
    showError(document.getElementById('clientFeed'),
      'Data unavailable. Run generator.py to rebuild.');
  }
}

// ─── Bootstrap ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', initNexus);
