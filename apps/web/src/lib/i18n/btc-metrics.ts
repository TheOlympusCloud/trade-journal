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
  "BTC Year-To-Date ROI": "BTC: ROI en lo que va de año",
  "Latest value: {value} ({year})": "Último valor: {value} ({year})",
  "Start year": "Año inicial",
  "Add average": "Añadir media",
  Average: "Media",
  "SD multiplier": "Multiplicador de DE",
  "ROI scale": "Escala del ROI",
  Invert: "Invertir",
  "Bitcoin's return since 1 January for each year, on one calendar":
    "Rentabilidad de bitcoin desde el 1 de enero de cada año, en un mismo calendario",
  "Each year's price over its price on 1 January, on one calendar: 1 is flat for the year, 0.5 down 50%, 2 up 100% (2010 counts from its first price, on 18 July). The average is the geometric mean of the years shown before the current one (leaving out 2010, which starts in July, and 29 February), and the standard deviation bands multiply it by e to the ± k standard deviations of their log ROI. Click a year in the legend to hide it; Invert shows only the hidden ones. Daily data from {source}.":
    "El precio de cada año dividido por su precio del 1 de enero, en un mismo calendario: 1 es un año plano, 0,5 una caída del 50% y 2 una subida del 100% (2010 cuenta desde su primer precio, el 18 de julio). La media es la media geométrica de los años mostrados anteriores al actual (sin 2010, que empieza en julio, ni el 29 de febrero), y las bandas de desviación estándar la multiplican por e elevado a ± k desviaciones estándar de su ROI logarítmico. Haz clic en un año de la leyenda para ocultarlo; Invertir muestra solo los ocultos. Datos diarios de {source}.",
  "Bitcoin Price Color Coded By The Fear And Greed Index":
    "Precio de bitcoin coloreado según el índice de miedo y codicia",
  "Latest value: {value} ({label})": "Último valor: {value} ({label})",
  "Viewing option": "Vista",
  "Color-coded": "Coloreado",
  "Raw values": "Valores",
  Both: "Ambos",
  "Moving average": "Media móvil",
  "{n}-day": "{n} días",
  "{n}-day average": "Media de {n} días",
  "Fear & Greed": "Miedo y codicia",
  "Extreme Fear": "Miedo extremo",
  Fear: "Miedo",
  Greed: "Codicia",
  "Extreme Greed": "Codicia extrema",
  "Bitcoin's daily price, each day colored by its Fear & Greed reading":
    "Precio diario de bitcoin, cada día coloreado según su lectura de miedo y codicia",
  "Bitcoin's price each day, colored by that day's Crypto Fear & Greed Index: 0 is extreme fear, 100 extreme greed. The index weighs volatility (25%), market momentum and volume (25%), social media (15%), surveys (15%), Bitcoin dominance (10%) and Google Trends (10%). Extreme fear has often been a buying opportunity, extreme greed a sign of a coming correction. A moving average colors each day by the average of its last readings. Click a range in the legend to hide those days. Daily data from {source}, since February 2018.":
    "El precio de bitcoin cada día, coloreado según el índice de miedo y codicia cripto de ese día: 0 es miedo extremo y 100 codicia extrema. El índice pondera la volatilidad (25%), el impulso y el volumen del mercado (25%), las redes sociales (15%), las encuestas (15%), el dominio de bitcoin (10%) y Google Trends (10%). El miedo extremo ha sido a menudo una oportunidad de compra, y la codicia extrema, señal de una corrección próxima. Una media móvil colorea cada día con la media de sus últimas lecturas. Haz clic en un rango de la leyenda para ocultar esos días. Datos diarios de {source}, desde febrero de 2018.",
};

export default btcMetrics;
