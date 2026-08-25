const state = {
  index: null,
  quarter: null,
  view: "managers",
  selectedManager: null,
  selectedStock: null,
  managerSort: { key: "manager_rank", direction: "asc" },
  funnelFilter: "top_decile",
};

const els = {
  screenLabel: document.querySelector("#screenLabel"),
  quarter: document.querySelector("#quarterSelect"),
  globalJump: document.querySelector("#globalJump"),
  globalOptions: document.querySelector("#globalOptions"),
  jumpButton: document.querySelector("#jumpButton"),
  funnel: document.querySelector("#funnel"),
  funnelTitle: document.querySelector("#funnelTitle"),
  timingNote: document.querySelector("#timingNote"),
  managerFilters: document.querySelector("#managerFilters"),
  stockFilters: document.querySelector("#stockFilters"),
  performanceFilters: document.querySelector("#performanceFilters"),
  performanceStatusCompact: document.querySelector("#performanceStatusCompact"),
  managerSearch: document.querySelector("#managerSearch"),
  stockSearch: document.querySelector("#stockSearch"),
  topOnly: document.querySelector("#topOnly"),
  contributorsOnly: document.querySelector("#contributorsOnly"),
  managerView: document.querySelector("#managerView"),
  stockView: document.querySelector("#stockView"),
  performanceView: document.querySelector("#performanceView"),
  managerBody: document.querySelector("#managerTable tbody"),
  stockBody: document.querySelector("#stockTable tbody"),
  performanceSummary: document.querySelector("#performanceSummary"),
  performanceBody: document.querySelector("#performanceTable tbody"),
  managerCount: document.querySelector("#managerCount"),
  detail: document.querySelector("#detailPanel"),
  loading: document.querySelector("#loadingTemplate"),
};

const esc = (value) => String(value ?? "").replace(/[&<>'"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[ch]);
const pct = (value, digits = 1) => Number.isFinite(Number(value)) ? `${(Number(value) * 100).toFixed(digits)}%` : "—";
const alpha = (value) => Number.isFinite(Number(value)) ? `${Number(value) >= 0 ? "+" : ""}${(Number(value) * 100).toFixed(2)}%` : "—";
const money = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
};
const num = (value, digits = 0) => Number.isFinite(Number(value)) ? Number(value).toLocaleString(undefined, { maximumFractionDigits: digits }) : "—";
const niceDate = (value) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
const actionLabel = (value) => value === "new_buy" ? "New buy" : value === "add" ? "Add" : value;

function setLoading() {
  els.detail.replaceChildren(els.loading.content.cloneNode(true));
}

async function loadQuarter(quarter) {
  const meta = state.index.quarters.find((row) => row.quarter === quarter);
  if (!meta) return;
  setLoading();
  const response = await fetch(meta.file);
  if (!response.ok) throw new Error(`Could not load ${meta.file}`);
  state.quarter = await response.json();
  state.selectedManager = null;
  state.selectedStock = null;
  renderAll();
}

function renderFunnel() {
  const f = state.quarter.funnel;
  const steps = [
    ["reporting", "reporting_managers", "Reporting managers", "All share filers"],
    ["positive", "positive_action_managers", "Positive actors", "At least one new/add"],
    ["eligible", "skill_eligible_managers", "Skill eligible", "3+ active quarters / 12+ actions"],
    ["top_decile", "top_decile_managers", "Top 10%", "Posterior-alpha rank"],
    ["active", "active_top_decile_managers", "Active this quarter", "Cast a valid vote"],
    ["contributors", "picked_stock_contributors", "Pick contributors", "Voted for top 20"],
  ];
  els.funnel.innerHTML = steps.map(([filter, key, label, note], index) => {
    const previous = index ? f[steps[index - 1][1]] : null;
    const retention = previous ? `${(100 * f[key] / previous).toFixed(1)}% retained` : "Starting universe";
    const active = state.funnelFilter === filter ? " active" : "";
    return `<button class="funnel-step${active}" data-funnel="${filter}" type="button"><strong>${num(f[key])}</strong><span>${label}</span><small>${note} · ${retention}</small></button>`;
  }).join("");
  els.funnelTitle.textContent = `Manager funnel · ${state.quarter.quarter}`;
  els.timingNote.textContent = `Entry ${niceDate(state.quarter.entry_date)} · latest skill outcome ended ${niceDate(state.quarter.latest_skill_exit_date)}`;
}

function managerRows() {
  const query = els.managerSearch.value.trim().toLowerCase();
  let rows = state.quarter.managers.filter((row) => {
    if (els.topOnly.checked && !row.top_decile) return false;
    if (els.contributorsOnly.checked && !row.pick_contribution_count) return false;
    if (state.funnelFilter === "active" && !row.current_action_count) return false;
    if (state.funnelFilter === "contributors" && !row.pick_contribution_count) return false;
    if (query && !`${row.manager_name} ${row.investorid} ${row.contributed_picks}`.toLowerCase().includes(query)) return false;
    return true;
  });
  const { key, direction } = state.managerSort;
  rows.sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    const compared = typeof av === "string" ? av.localeCompare(bv) : (Number(av) || 0) - (Number(bv) || 0);
    return direction === "asc" ? compared : -compared;
  });
  return rows;
}

function renderManagers() {
  const all = managerRows();
  const rows = all.slice(0, 250);
  els.managerBody.innerHTML = rows.map((row) => {
    const selected = row.investorid === state.selectedManager ? " selected" : "";
    return `<tr class="${selected}" data-manager="${esc(row.investorid)}">
      <td class="manager-cell"><strong>${esc(row.manager_name)}${row.top_decile ? '<span class="top-tag">Top 10%</span>' : ""}</strong><small>${esc(row.investorid)}${row.contributed_picks ? ` · ${esc(row.contributed_picks)}` : ""}</small></td>
      <td><span class="rank-badge">${num(row.manager_rank)}</span></td>
      <td>${pct(row.manager_skill_pct)}</td>
      <td class="${row.posterior_alpha >= 0 ? "positive" : "negative"}">${alpha(row.posterior_alpha)}</td>
      <td>${pct(row.reliability)}</td>
      <td>${num(row.pooled_actions)}</td>
      <td>${pct(row.mean_stock_beat_rate)}</td>
      <td>${num(row.current_action_count)}</td>
      <td>${num(row.pick_contribution_count)}</td>
    </tr>`;
  }).join("");
  els.managerCount.textContent = `Showing ${num(rows.length)} of ${num(all.length)} matching skill-eligible managers${all.length > rows.length ? " · refine the filters to narrow further" : ""} · individual rows begin at the skill-eligible stage`;
}

function renderStocks() {
  const query = els.stockSearch.value.trim().toLowerCase();
  const rows = state.quarter.picks.filter((row) => !query || `${row.ticker} ${row.name} ${row.sector} ${row.industry}`.toLowerCase().includes(query));
  els.stockBody.innerHTML = rows.map((row) => {
    const selected = row.ticker === state.selectedStock ? " selected" : "";
    return `<tr class="${selected}" data-stock="${esc(row.ticker)}">
      <td><span class="rank-badge">${num(row.final_rank)}</span></td>
      <td class="stock-cell"><strong>${esc(row.ticker)}</strong><small>${esc(row.name)}</small></td>
      <td>${esc(row.sector || "—")}</td>
      <td>${money(row.market_cap)}</td>
      <td>${pct(row.momentum_6m)}</td>
      <td>${pct(row.adjusted_attention_pct)}</td>
      <td>${num(row.unique_skilled_voters)}</td>
      <td class="${row.stock_return >= 0 ? "positive" : "negative"}">${pct(row.stock_return)}</td>
    </tr>`;
  }).join("");
}

function renderPerformance() {
  const performance = state.quarter.performance;
  const summary = performance.summary;
  const provisional = !summary.performance_complete;
  const label = provisional ? "Provisional" : "Complete T+150";
  const throughLabel = provisional
    ? `Warehouse data through ${niceDate(summary.evaluation_date)}`
    : `Measured through planned T+150 exit ${niceDate(summary.planned_exit_date)}`;
  els.performanceStatusCompact.textContent = `${label} · ${summary.evaluation_date}`;
  els.performanceSummary.innerHTML = `<div class="performance-banner${provisional ? " provisional" : ""}">
    <div><strong>${provisional ? "This quarter is not yet complete" : "This quarter has completed its T+150 holding window"}</strong><span>Entered ${niceDate(summary.entry_date)} · ${throughLabel}</span></div>
    <span class="performance-status">${label}</span>
  </div>
  <div class="performance-kpis">
    <div class="performance-kpi"><span>Top-20 return</span><strong class="${summary.portfolio_return >= 0 ? "positive" : "negative"}">${pct(summary.portfolio_return)}</strong></div>
    <div class="performance-kpi"><span>QQQ return</span><strong>${pct(summary.qqq_return)}</strong></div>
    <div class="performance-kpi"><span>SPY return</span><strong>${pct(summary.spy_return)}</strong></div>
    <div class="performance-kpi"><span>Excess vs QQQ</span><strong class="${summary.excess_vs_qqq >= 0 ? "positive" : "negative"}">${alpha(summary.excess_vs_qqq)}</strong></div>
    <div class="performance-kpi"><span>Priced stocks</span><strong>${num(summary.priced_stocks)} / 20</strong></div>
  </div>`;
  els.performanceBody.innerHTML = performance.stocks.map((row) => {
    let dataFlag = provisional
      ? '<span class="data-flag provisional">Provisional</span>'
      : '<span class="data-flag">Complete</span>';
    if (row.terminal_carry) dataFlag = '<span class="data-flag terminal">Terminal carry</span>';
    return `<tr class="${row.ticker === state.selectedStock ? "selected" : ""}" data-performance-stock="${esc(row.ticker)}">
      <td><span class="rank-badge">${num(row.final_rank)}</span></td>
      <td class="stock-cell"><strong>${esc(row.ticker)}</strong><small>${esc(row.name)}</small></td>
      <td>${esc(row.entry_date)}</td>
      <td>${Number.isFinite(Number(row.entry_price)) ? `$${Number(row.entry_price).toFixed(2)}` : "—"}</td>
      <td>${esc(row.evaluation_price_date)}</td>
      <td>${Number.isFinite(Number(row.evaluation_price)) ? `$${Number(row.evaluation_price).toFixed(2)}` : "—"}</td>
      <td class="${row.return >= 0 ? "positive" : "negative"}">${pct(row.return)}</td>
      <td class="${row.portfolio_contribution >= 0 ? "positive" : "negative"}">${alpha(row.portfolio_contribution)}</td>
      <td>${dataFlag}</td>
    </tr>`;
  }).join("");
}

function managerHistory(investorid) {
  return state.index.managers.find((row) => row.investorid === investorid)?.history || [];
}

function renderManagerDetail(investorid) {
  const manager = state.quarter.managers.find((row) => row.investorid === investorid);
  if (!manager) return;
  state.selectedManager = investorid;
  state.selectedStock = null;
  const detail = state.quarter.manager_details[investorid];
  const history = managerHistory(investorid);
  const maxPct = Math.max(...history.map((row) => row.percentile), 1);
  const bars = history.map((row) => `<i class="history-bar${row.quarter === state.quarter.quarter ? " current" : ""}" style="height:${Math.max(8, 100 * row.percentile / maxPct)}%" title="${row.quarter}: ${pct(row.percentile)}"></i>`).join("");

  if (!detail) {
    els.detail.innerHTML = `<div class="detail-header"><h2>${esc(manager.manager_name)}</h2><p>${esc(manager.investorid)}</p><div class="definition">This manager was skill-eligible but did not rank in the top decile for this formation. Detailed decision evidence is retained for selected top-decile managers.</div></div>${managerStats(manager)}`;
    renderManagers();
    return;
  }
  const skillRows = detail.skill_quarters.map((row) => `<tr><td>${esc(row.report_quarter_end)}</td><td>${num(row.observable_positive_actions)}</td><td>${pct(row.stock_beat_qqq_rate)}</td><td class="${row.quarter_mean_alpha >= 0 ? "positive" : "negative"}">${alpha(row.quarter_mean_alpha)}</td><td>${pct(row.history_weight, 0)}</td><td class="${row.weighted_alpha_contribution >= 0 ? "positive" : "negative"}">${alpha(row.weighted_alpha_contribution)}</td></tr>`).join("");
  const evidenceRows = detail.evidence_decisions.map((row) => `<tr><td>${esc(row.decision_quarter)}</td><td class="stock-cell"><strong>${esc(row.ticker)}</strong><small>${esc(row.stock_name)}</small></td><td><span class="action-chip">${esc(actionLabel(row.action))}</span></td><td>${pct(row.stock_return)}</td><td>${pct(row.qqq_return)}</td><td class="${row.capped_excess_qqq >= 0 ? "positive" : "negative"}">${alpha(row.capped_excess_qqq)}</td><td>${money(row.estimated_purchase_value)}</td><td>${pct(row.purchase_pct_manager_portfolio, 2)}</td></tr>`).join("");
  const currentRows = detail.current_actions.map((row) => `<tr data-stock-link="${esc(row.ticker)}"><td class="stock-cell"><strong>${esc(row.ticker)}${row.is_pick ? '<span class="action-chip pick-chip">Pick</span>' : ""}</strong><small>${esc(row.stock_name)}</small></td><td><span class="action-chip">${esc(actionLabel(row.action))}</span></td><td>${money(row.estimated_purchase_value)}</td><td>${pct(row.purchase_pct_manager_portfolio, 2)}</td><td>${pct(row.purchased_position_fraction)}</td><td>${pct(row.current_position_weight, 2)}</td></tr>`).join("");
  els.detail.innerHTML = `<div class="detail-header">
    <div class="detail-header-row"><div><p class="kicker">Manager profile</p><h2>${esc(manager.manager_name)}</h2><p>${esc(manager.investorid)} · ${manager.contributed_picks ? `Contributed to ${esc(manager.contributed_picks)}` : "No selected-name vote this quarter"}</p></div><span class="detail-rank">#${num(manager.manager_rank)} / ${num(state.quarter.funnel.skill_eligible_managers)}</span></div>
    <div class="definition"><strong>How the score works:</strong> each genuine new buy/add is measured against QQQ over its completed T+60 skill window. Quarterly means receive 10/20/30/40 recency weights, then noisy estimates are shrunk by reliability. Managers are ranked on that posterior alpha.</div>
  </div>
  ${managerStats(manager)}
  <section class="detail-section"><div class="detail-section-head"><h3>Top-decile history</h3><span>${num(history.length)} formation quarters selected</span></div><div class="history-strip">${bars || "No history"}</div><div class="history-caption"><span>${history[0]?.quarter || ""}</span><span>bar height = skill percentile</span><span>${history.at(-1)?.quarter || ""}</span></div></section>
  <section class="detail-section"><div class="detail-section-head"><h3>Four-quarter score build</h3><span>Weighted contributions sum to raw α</span></div><div class="detail-table"><table><thead><tr><th>Decision Q</th><th>Actions</th><th>Beat rate</th><th>Mean α</th><th>Weight</th><th>Contribution</th></tr></thead><tbody>${skillRows}</tbody></table></div></section>
  <section class="detail-section"><div class="detail-section-head"><h3>Decisions behind the score</h3><span>Six strongest contributors + four largest detractors</span></div><div class="detail-table"><table><thead><tr><th>Q</th><th>Stock</th><th>Action</th><th>Return</th><th>QQQ</th><th>Excess</th><th>Purchase</th><th>% portfolio</th></tr></thead><tbody>${evidenceRows}</tbody></table></div></section>
  <section class="detail-section"><div class="detail-section-head"><h3>Formation-quarter decisions</h3><span>Showing ${num(detail.current_actions_displayed)} of ${num(detail.current_actions_total)} · selected names always retained</span></div><div class="detail-table"><table><thead><tr><th>Stock</th><th>Action</th><th>Est. purchase</th><th>% portfolio</th><th>Position increase</th><th>Current weight</th></tr></thead><tbody>${currentRows || '<tr><td colspan="6">No positive action this quarter.</td></tr>'}</tbody></table></div></section>`;
  renderManagers();
}

function managerStats(manager) {
  return `<div class="stat-grid"><div class="stat"><span>Skill percentile</span><strong>${pct(manager.manager_skill_pct)}</strong></div><div class="stat"><span>Posterior alpha</span><strong class="${manager.posterior_alpha >= 0 ? "positive" : "negative"}">${alpha(manager.posterior_alpha)}</strong></div><div class="stat"><span>Reliability</span><strong>${pct(manager.reliability)}</strong></div><div class="stat"><span>Skill actions</span><strong>${num(manager.pooled_actions)}</strong></div><div class="stat"><span>Raw alpha</span><strong>${alpha(manager.raw_capped_alpha)}</strong></div><div class="stat"><span>Stock beat rate</span><strong>${pct(manager.mean_stock_beat_rate)}</strong></div><div class="stat"><span>Current actions</span><strong>${num(manager.current_action_count)}</strong></div><div class="stat"><span>Picked names</span><strong>${num(manager.pick_contribution_count)}</strong></div></div>`;
}

function renderStockDetail(ticker) {
  const stock = state.quarter.picks.find((row) => row.ticker === ticker);
  if (!stock) return;
  state.selectedStock = ticker;
  state.selectedManager = null;
  const scoreMap = new Map(state.quarter.managers.map((row) => [row.investorid, row]));
  const voters = state.quarter.stock_voters[ticker] || [];
  const performance = state.quarter.performance.stocks.find((row) => row.ticker === ticker);
  const performanceSummary = state.quarter.performance.summary;
  const returnLabel = performanceSummary.performance_complete ? "T+60→T+150 return" : `Provisional through ${performanceSummary.evaluation_date}`;
  const voterRows = voters.map((row) => {
    const manager = scoreMap.get(row.investorid) || {};
    return `<tr data-manager-link="${esc(row.investorid)}"><td class="manager-cell"><strong>${esc(manager.manager_name || row.investorid)}</strong><small>${esc(row.investorid)}</small></td><td><span class="action-chip">${esc(actionLabel(row.action))}</span></td><td>#${num(row.manager_rank)}</td><td>${pct(row.manager_skill_pct)}</td><td>${money(row.estimated_purchase_value)}</td><td>${pct(row.purchase_pct_manager_portfolio, 2)}</td><td>${pct(row.purchased_position_fraction)}</td></tr>`;
  }).join("");
  els.detail.innerHTML = `<div class="detail-header"><div class="detail-header-row"><div><p class="kicker">Selected stock</p><h2>${esc(stock.ticker)} · ${esc(stock.name)}</h2><p>${esc(stock.sector || "")}${stock.industry ? ` · ${esc(stock.industry)}` : ""}</p></div><span class="detail-rank">Pick #${num(stock.final_rank)}</span></div><div class="definition">The attention score asks whether this stock received unusually strong top-decile manager interest for a company of its size. Momentum is ranked separately; the final score averages those two percentiles.</div></div>
  <div class="stat-grid"><div class="stat"><span>Market cap</span><strong>${money(stock.market_cap)}</strong></div><div class="stat"><span>6M momentum</span><strong>${pct(stock.momentum_6m)}</strong></div><div class="stat"><span>Skilled voters</span><strong>${num(stock.unique_skilled_voters)}</strong></div><div class="stat"><span>${esc(returnLabel)}</span><strong class="${performance?.return >= 0 ? "positive" : "negative"}">${pct(performance?.return)}</strong></div></div>
  <div class="stock-score-grid"><div class="score-meter"><div class="score-meter-head"><span>Size-adjusted attention</span><strong>${pct(stock.adjusted_attention_pct)}</strong></div><div class="meter-track"><div class="meter-fill" style="width:${100 * stock.adjusted_attention_pct}%"></div></div></div><div class="score-meter"><div class="score-meter-head"><span>6M momentum rank</span><strong>${pct(stock.momentum_6m_pct)}</strong></div><div class="meter-track"><div class="meter-fill" style="width:${100 * stock.momentum_6m_pct}%"></div></div></div></div>
  <section class="detail-section"><div class="detail-section-head"><h3>Managers contributing this vote</h3><span>${num(voters.length)} unique top-decile managers · click one to inspect</span></div><div class="detail-table"><table><thead><tr><th>Manager</th><th>Action</th><th>Rank</th><th>Skill</th><th>Est. purchase</th><th>% portfolio</th><th>Position increase</th></tr></thead><tbody>${voterRows}</tbody></table></div></section>`;
  renderStocks();
  renderPerformance();
}

function switchView(view) {
  state.view = view;
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.view === view));
  els.managerView.hidden = view !== "managers";
  els.managerFilters.hidden = view !== "managers";
  els.stockView.hidden = view !== "stocks";
  els.stockFilters.hidden = view !== "stocks";
  els.performanceView.hidden = view !== "performance";
  els.performanceFilters.hidden = view !== "performance";
}

function renderAll() {
  renderFunnel();
  renderManagers();
  renderStocks();
  renderPerformance();
  const topManager = state.quarter.managers.find((row) => row.top_decile);
  if (topManager) renderManagerDetail(topManager.investorid);
}

async function jump() {
  const query = els.globalJump.value.trim().toLowerCase();
  if (!query) return;
  const manager = state.index.managers.find((row) => `manager: ${row.name} [${row.investorid}]`.toLowerCase() === query) || state.index.managers.find((row) => `${row.name} ${row.investorid}`.toLowerCase().includes(query));
  if (manager) {
    const targetQuarter = manager.history.find((row) => row.quarter === state.quarter.quarter)?.quarter || manager.latest_quarter;
    if (targetQuarter !== state.quarter.quarter) { els.quarter.value = targetQuarter; await loadQuarter(targetQuarter); }
    switchView("managers");
    renderManagerDetail(manager.investorid);
    return;
  }
  const stock = state.index.stocks.find((row) => `stock: ${row.ticker} — ${row.name}`.toLowerCase() === query) || state.index.stocks.find((row) => `${row.ticker} ${row.name}`.toLowerCase().includes(query));
  if (stock) {
    const available = stock.quarters.find((row) => row.quarter === state.quarter.quarter) || stock.quarters.at(-1);
    if (available.quarter !== state.quarter.quarter) { els.quarter.value = available.quarter; await loadQuarter(available.quarter); }
    switchView("stocks");
    renderStockDetail(stock.ticker);
  }
}

function bindEvents() {
  els.quarter.addEventListener("change", () => loadQuarter(els.quarter.value).catch(showError));
  els.jumpButton.addEventListener("click", () => jump().catch(showError));
  els.globalJump.addEventListener("keydown", (event) => { if (event.key === "Enter") jump().catch(showError); });
  document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => switchView(tab.dataset.view)));
  [els.managerSearch, els.topOnly, els.contributorsOnly].forEach((control) => control.addEventListener("input", renderManagers));
  els.stockSearch.addEventListener("input", renderStocks);
  els.managerBody.addEventListener("click", (event) => { const row = event.target.closest("tr[data-manager]"); if (row) renderManagerDetail(row.dataset.manager); });
  els.stockBody.addEventListener("click", (event) => { const row = event.target.closest("tr[data-stock]"); if (row) renderStockDetail(row.dataset.stock); });
  els.performanceBody.addEventListener("click", (event) => { const row = event.target.closest("tr[data-performance-stock]"); if (row) renderStockDetail(row.dataset.performanceStock); });
  els.detail.addEventListener("click", (event) => {
    const manager = event.target.closest("tr[data-manager-link]");
    if (manager) { switchView("managers"); renderManagerDetail(manager.dataset.managerLink); return; }
    const stock = event.target.closest("tr[data-stock-link]");
    if (stock && state.quarter.picks.some((row) => row.ticker === stock.dataset.stockLink)) { switchView("stocks"); renderStockDetail(stock.dataset.stockLink); }
  });
  document.querySelectorAll("#managerTable th[data-sort]").forEach((header) => header.addEventListener("click", () => {
    const key = header.dataset.sort;
    state.managerSort = state.managerSort.key === key ? { key, direction: state.managerSort.direction === "asc" ? "desc" : "asc" } : { key, direction: key === "manager_name" ? "asc" : "desc" };
    renderManagers();
  }));
  els.funnel.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-funnel]");
    if (!button) return;
    state.funnelFilter = button.dataset.funnel;
    if (["reporting", "positive", "eligible"].includes(state.funnelFilter)) { els.topOnly.checked = false; els.contributorsOnly.checked = false; }
    if (state.funnelFilter === "top_decile") { els.topOnly.checked = true; els.contributorsOnly.checked = false; }
    if (state.funnelFilter === "contributors") { els.topOnly.checked = true; els.contributorsOnly.checked = true; }
    renderFunnel(); renderManagers(); switchView("managers");
  });
}

function showError(error) {
  els.detail.innerHTML = `<div class="empty-detail"><span>!</span><h2>Unable to load the manager data</h2><p>${esc(error.message)}. Serve this folder over HTTP rather than opening the HTML file directly.</p></div>`;
}

async function init() {
  bindEvents();
  const response = await fetch("manager_data.json");
  if (!response.ok) throw new Error("Could not load manager_data.json");
  state.index = await response.json();
  els.screenLabel.textContent = state.index.screen.label;
  els.quarter.innerHTML = state.index.quarters.slice().reverse().map((row) => `<option value="${row.quarter}">${row.quarter} · entry ${row.entry_date}</option>`).join("");
  const options = [
    ...state.index.managers.map((row) => `<option value="Manager: ${esc(row.name)} [${esc(row.investorid)}]"></option>`),
    ...state.index.stocks.map((row) => `<option value="Stock: ${esc(row.ticker)} — ${esc(row.name)}"></option>`),
  ];
  els.globalOptions.innerHTML = options.join("");
  const latest = state.index.quarters.at(-1).quarter;
  els.quarter.value = latest;
  await loadQuarter(latest);
}

init().catch(showError);
