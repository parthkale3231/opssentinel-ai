import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

function ResourceTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null

  return (
    <div className="chart-tooltip">
      <p className="tooltip-label">{label}</p>
      {payload.map((point) => (
        <div className="tooltip-row" key={point.dataKey}>
          <span className={`tooltip-dot ${point.dataKey}`} />
          <span>{point.name}</span>
          <strong>{point.value}%</strong>
        </div>
      ))}
    </div>
  )
}

function ResourceChart({ data, visibleSeries }) {
  return (
    <ResponsiveContainer height="100%" width="100%">
      <AreaChart data={data} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="cpuFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#36a5ff" stopOpacity={0.22} />
            <stop offset="95%" stopColor="#36a5ff" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="memoryFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#9b7bff" stopOpacity={0.18} />
            <stop offset="95%" stopColor="#9b7bff" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border-soft)" strokeDasharray="3 5" vertical={false} />
        <XAxis
          axisLine={false}
          dataKey="time"
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          tickLine={false}
          tickMargin={12}
        />
        <YAxis
          axisLine={false}
          domain={[0, 100]}
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          tickFormatter={(value) => `${value}%`}
          tickLine={false}
          tickMargin={8}
          ticks={[0, 25, 50, 75, 100]}
        />
        <Tooltip content={<ResourceTooltip />} />
        {visibleSeries.cpu && (
          <Area
            dataKey="cpu"
            fill="url(#cpuFill)"
            isAnimationActive={false}
            name="CPU"
            stroke="#36a5ff"
            strokeWidth={2.5}
            type="monotone"
          />
        )}
        {visibleSeries.memory && (
          <Area
            dataKey="memory"
            fill="url(#memoryFill)"
            isAnimationActive={false}
            name="Memory"
            stroke="#9b7bff"
            strokeWidth={2.5}
            type="monotone"
          />
        )}
      </AreaChart>
    </ResponsiveContainer>
  )
}

export default ResourceChart
