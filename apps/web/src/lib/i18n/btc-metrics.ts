/** Spanish for BTC metrics (on-chain charts). See lib/i18n.ts. */
const btcMetrics: Record<string, string> = {
  "BTC metrics": "Métricas de BTC",
  "BTC: MVRV Extreme Deviation Pricing Bands":
    "BTC: bandas de precio por desviación extrema del MVRV",
  "BTC: Price": "BTC: precio",
  "BTC: Realized Price": "BTC: precio realizado",
  Mean: "Media",
  Range: "Rango",
  Log: "Log",
  Linear: "Lineal",
  "1M": "1M",
  "3M": "3M",
  "6M": "6M",
  "1Y": "1A",
  "2Y": "2A",
  "4Y": "4A",
  "Bitcoin price, Realized Price and the five MVRV deviation bands over time":
    "Precio de bitcoin, precio realizado y las cinco bandas de desviación del MVRV a lo largo del tiempo",
  "Pricing bands from how far the MVRV ratio sits from its all-time mean, with spot price (grey) and the Realized Price (purple). Each band is (all-time mean of MVRV + k × its all-time standard deviation) × Realized Price, for k = -1, -0.5, 0, +0.5 and +1: the whole history so far, not a rolling window. Price near the upper bands has marked late-cycle euphoria; near or below the lower bands, bear market capitulation.":
    "Bandas de precio según cuánto se aleja el ratio MVRV de su media histórica, con el precio al contado (gris) y el precio realizado (morado). Cada banda es (media histórica del MVRV + k × su desviación típica histórica) × precio realizado, para k = -1, -0,5, 0, +0,5 y +1: toda la historia hasta ese día, no una ventana móvil. Un precio cerca de las bandas superiores ha marcado la euforia del final de ciclo; cerca o por debajo de las inferiores, la capitulación de los mercados bajistas.",
  "Daily data from {source}, latest {date}. Realized Price is price / MVRV, and the statistics start on {from}. {source}'s realized cap differs slightly from Glassnode's, so levels can differ a little while the bands keep their shape.":
    "Datos diarios de {source}, el último del {date}. El precio realizado es precio / MVRV y las estadísticas empiezan el {from}. La capitalización realizada de {source} difiere ligeramente de la de Glassnode, así que los niveles pueden variar un poco mientras las bandas mantienen su forma.",
};

export default btcMetrics;
