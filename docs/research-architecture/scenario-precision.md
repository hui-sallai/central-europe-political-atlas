# Live industrial electricity price precision

Candidate preregistered on 2026-12-13 against 74661504. Owner approval is pending. No change to frozen results, historical scenario exports, model inputs, definitions, weights, bounds, other scenarios or eligibility.

The legacy three-decimal adjustment can make a positive price shock appear negative. For eligible live energy_price_shock runs only, apply the bounded percentage to the recorded EUR/kWh input at full numerical precision. Apply the registered normalization, round the weighted contribution to one decimal exactly as the baseline model does, retain the other contributions and divide by the available weight. Report the resulting index to one decimal. Preserve exact zero-shock identity. Identify the live precision rule separately in exported results.

Check all available country baselines at zero, +0.01%, standard increments and the upper bound against independently recomputed results. Verify nondecreasing scores, clamping, unavailable inputs and the existing Poland +30% result. Verify Serbia’s 2024 input of 0.1714 becomes 0.17141714 under +0.01% across the bilingual result, chart, CSV and model handoff. At index precision the displayed change may be zero. No causal interpretation or forecast is implied.
