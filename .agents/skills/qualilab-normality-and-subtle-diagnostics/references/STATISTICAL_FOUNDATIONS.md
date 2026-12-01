# Authoritative Statistical Foundations — Normality & Subtle Departures

## 1. Probability Plot Scaling & Confidence Bounds
- **Benard Median Ranks:** $p_i = \frac{i - 0.3}{n + 0.4}$, $z_i = \Phi^{-1}(p_i)$.
- **Percent Grid Levels:** Standard quality probability scale ticks at
  `[0.1, 1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99, 99.9]` plotted at $y = \Phi^{-1}(p/100)$.
- **Beta Pointwise Bounds:** For order statistic $X_{(i)}$ at confidence $1-\alpha$:
  $p_{\text{low}, i} = B^{-1}(\alpha/2;\, i,\, n - i + 1)$, $p_{\text{high}, i} = B^{-1}(1 - \alpha/2;\, i,\, n - i + 1)$.
  Under a fitted distribution $F_{\hat{\theta}}$, the horizontal confidence interval bounds at probability $p_i$ are $x_{\text{low}, i} = F_{\hat{\theta}}^{-1}(p_{\text{low}, i})$ and $x_{\text{high}, i} = F_{\hat{\theta}}^{-1}(p_{\text{high}, i})$.

## 2. Anderson-Darling Adjusted (`AD*`, Stephens 1974 / 1986)
$$A^2 = -n - \frac{1}{n}\sum_{i=1}^n (2i - 1)\left[\ln \Phi(z_{(i)}) + \ln(1 - \Phi(z_{(n+1-i)}))\right]$$
$$A^{2*} = A^2 \left(1 + \frac{0.75}{n} + \frac{2.25}{n^2}\right)$$
Piecewise Case 3 p-value calibration (`mean` and `stdev` estimated from sample).

## 3. Ryan-Joiner Correlation Test (Ryan & Joiner 1976)
Blom normal scores $m_i = \Phi^{-1}\left(\frac{i - 0.375}{n + 0.25}\right)$:
$$R_p = \frac{\sum (x_{(i)} - \bar{x})(m_i - \bar{m})}{\sqrt{\sum (x_{(i)} - \bar{x})^2 \sum (m_i - \bar{m})^2}}$$
Published polynomial critical values:
- $CV_{0.10}(n) \approx 1.0071 - 0.1371/\sqrt{n} - 0.3682/n + 0.7780/n^2$
- $CV_{0.05}(n) \approx 1.0063 - 0.1288/\sqrt{n} - 0.6118/n + 1.3505/n^2$
- $CV_{0.01}(n) \approx 0.9963 - 0.0211/\sqrt{n} - 1.4106/n + 3.1791/n^2$

## 4. Shapiro-Wilk, D'Agostino-Pearson `K²`, Lilliefors & Jarque-Bera
- **Shapiro-Wilk (`W`):** Best overall power across skewness & kurtosis for $n \le 5000$.
- **D'Agostino-Pearson `K²`:** $K^2 = Z_{g_1}^2 + Z_{g_2}^2 \sim \chi^2_2$ ($n \ge 8$); isolates skew significance vs tail kurtosis significance.
- **Lilliefors:** Parameter-estimated Kolmogorov-Smirnov (`statsmodels.stats.diagnostic.lilliefors`) avoids the extreme conservativeness of known-parameter `scipy.stats.kstest`.

## 5. Hartigan's Dip Test (AS 217) & Bimodality Coefficient
- **Hartigan Dip $D_n$:** Minimum half-maximum vertical distance between the empirical CDF $F_n$ and any unimodal CDF $G$ via Greatest Convex Minorant (GCM) and Least Concave Majorant (LCM) envelopes.
- **Sarle's Bimodality Coefficient (`BC`):**
  $$BC = \frac{g_1^2 + 1}{g_2 + 3\frac{(n-1)^2}{(n-2)(n-3)}}$$
  Values $> 5/9 \approx 0.5556$ flag bimodal/multimodal tendency even under exact symmetry ($g_1 = 0$).

## 6. Detrended Normal / Worm Plot (van Buuren & Fredriks 2001)
$$\Delta z_i = \frac{x_{(i)} - \hat{\mu}}{\hat{\sigma}} - \Phi^{-1}(p_i)$$
with pointwise 95% confidence funnel $[\Phi^{-1}(p_{\text{low}, i}) - z_i,\; \Phi^{-1}(p_{\text{high}, i}) - z_i]$.
Flattening the diagonal magnifies local departures by up to 10× across the entire body and tails.
