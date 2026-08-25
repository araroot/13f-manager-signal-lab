# 13F Manager Signal Lab

Interactive, point-in-time visualizer for the manager-selection path behind the
`h4_p10_t60_qqq_m6_n20` screen.

The dashboard covers 35 historical formation quarters and lets the user move
from the complete reporting-manager funnel to skill-eligible and top-decile
managers, inspect the decisions underlying each manager score, and trace current
manager actions into the selected top-20 stock slate.

The hosted site contains derived 13F research data only. API keys, vendor raw
files, local warehouse data, and unrelated backtest outputs are excluded.

## Method summary

- Four completed manager-skill quarters, weighted 10% / 20% / 30% / 40%.
- Genuine split-adjusted new buys and share additions only.
- Manager outcomes measured relative to QQQ using point-in-time completed skill
  windows.
- Top decile by reliability-shrunk posterior alpha.
- Stock score: 50% market-cap-adjusted skilled attention and 50% six-month
  momentum.
- Top 20 equal-weight slate at T+60.

Open the hosted dashboard from the repository's GitHub Pages link.
