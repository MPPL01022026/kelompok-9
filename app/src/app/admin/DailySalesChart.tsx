export type DailySalesSeries = { id: string; name: string; quantities: number[] };

const colors = ["#17324a", "#d5a116", "#2f7b57", "#b54a32", "#7562a3", "#267d91", "#d87536", "#637381"];

export function DailySalesChart({ monthLabel, dayCount, series }: { monthLabel: string; dayCount: number; series: DailySalesSeries[] }) {
  if (!series.length) return <section className="daily-sales-chart" aria-labelledby="daily-sales-title"><div className="daily-sales-chart-heading"><div><h3 id="daily-sales-title">Penjualan harian per menu</h3><p>Jumlah unit dari pesanan selesai, dikelompokkan menurut tanggal WIB.</p></div></div><p>Belum ada menu untuk ditampilkan.</p></section>;

  const plotHeight = 196;
  const top = 18;
  const bottom = 38;
  const left = 42;
  const right = 12;
  const gap = 1.5;
  const barWidth = series.length <= 4 ? 6.5 : series.length <= 8 ? 5 : 3.5;
  const groupWidth = Math.max(36, series.length * barWidth + Math.max(0, series.length - 1) * gap + 8);
  const width = left + dayCount * groupWidth + right;
  const height = top + plotHeight + bottom;
  const maxQuantity = Math.max(0, ...series.flatMap((item) => item.quantities));
  const scaleMax = Math.max(4, Math.ceil(maxQuantity / 4) * 4);
  const ticks = Array.from({ length: 5 }, (_, index) => (scaleMax * index) / 4);
  const barsWidth = series.length * barWidth + Math.max(0, series.length - 1) * gap;

  return <section className="daily-sales-chart" aria-labelledby="daily-sales-title">
    <div className="daily-sales-chart-heading"><div><h3 id="daily-sales-title">Penjualan harian per menu</h3><p>{monthLabel} · jumlah unit dari pesanan selesai, dikelompokkan menurut tanggal WIB.</p></div><span>Unit terjual</span></div>
    <div className="daily-sales-chart-scroll" role="region" aria-label={`Grafik penjualan harian ${monthLabel}; geser mendatar untuk melihat semua tanggal`} tabIndex={0}>
      <svg className="daily-sales-chart-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="daily-sales-svg-title daily-sales-svg-description">
        <title id="daily-sales-svg-title">Penjualan harian per menu pada {monthLabel}</title>
        <desc id="daily-sales-svg-description">Setiap tanggal memiliki satu batang untuk setiap menu. Tinggi batang menunjukkan jumlah unit terjual.</desc>
        {ticks.map((tick) => {
          const y = top + plotHeight - (tick / scaleMax) * plotHeight;
          return <g key={tick}>
            <line className="daily-sales-grid-line" x1={left} x2={width - right} y1={y} y2={y}/>
            <text className="daily-sales-axis-label" x={left - 8} y={y + 4} textAnchor="end">{tick}</text>
          </g>;
        })}
        {Array.from({ length: dayCount }, (_, dayIndex) => {
          const groupX = left + dayIndex * groupWidth;
          const firstBarX = groupX + (groupWidth - barsWidth) / 2;
          return <g key={dayIndex + 1}>
            {series.map((item, seriesIndex) => {
              const quantity = item.quantities[dayIndex] ?? 0;
              const barHeight = quantity ? Math.max(2, (quantity / scaleMax) * plotHeight) : 1;
              const x = firstBarX + seriesIndex * (barWidth + gap);
              const y = top + plotHeight - barHeight;
              return <rect key={item.id} x={x} y={y} width={barWidth} height={barHeight} rx="2" fill={colors[seriesIndex % colors.length]}>
                <title>{`${item.name}: ${quantity} unit pada tanggal ${dayIndex + 1}`}</title>
              </rect>;
            })}
            <text className="daily-sales-axis-label" x={groupX + groupWidth / 2} y={top + plotHeight + 21} textAnchor="middle">{dayIndex + 1}</text>
          </g>;
        })}
        <text className="daily-sales-axis-title" x={left + (dayCount * groupWidth) / 2} y={height - 4} textAnchor="middle">Tanggal</text>
      </svg>
    </div>
    <ul className="daily-sales-legend" aria-label="Legenda menu">
      {series.map((item, index) => <li key={item.id}><span aria-hidden="true" style={{ backgroundColor: colors[index % colors.length] }}/><span>{item.name}</span></li>)}
    </ul>
  </section>;
}
