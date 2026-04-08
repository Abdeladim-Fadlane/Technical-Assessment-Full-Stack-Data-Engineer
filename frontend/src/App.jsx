import { useEffect, useState } from 'react'
import axios from 'axios'
import Plot from 'react-plotly.js'
import './App.css'
import RegionMap from './api/map'
import um6pLogo from './assets/logo.png'
import iwriLogo from './assets/iwri.png'
import { FiBarChart2, FiMapPin, FiThermometer, FiCloudRain, FiCalendar } from 'react-icons/fi'

const USE_MOCK_CHART_DATA = true

const calculateStats = (data) => {
  if (!data || data.length === 0) return null
  const values = data.map(d => d.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const sum = values.reduce((a, b) => a + b, 0)
  const mean = sum / values.length
  const squareDiffs = values.map(value => Math.pow(value - mean, 2))
  const std = Math.sqrt(squareDiffs.reduce((a, b) => a + b, 0) / values.length)

  const minObj = data.find(d => d.value === min)
  const maxObj = data.find(d => d.value === max)

  return {
    min: min.toFixed(2),
    max: max.toFixed(2),
    mean: mean.toFixed(2),
    std: std.toFixed(2),
    minDate: minObj ? minObj.date : '-',
    maxDate: maxObj ? maxObj.date : '-'
  }
}

const toIsoDate = (dateObj) => dateObj.toISOString().slice(0, 10)

const buildDateRange = (startDate, endDate) => {
  const start = new Date(startDate)
  const end = new Date(endDate)

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return []
  }

  const safeStart = start <= end ? start : end
  const safeEnd = start <= end ? end : start
  const dates = []
  const cursor = new Date(safeStart)

  while (cursor <= safeEnd && dates.length < 366) {
    dates.push(toIsoDate(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }

  return dates
}

const ensureMinDates = (dates, minPoints = 10, endDate = null) => {
  if (dates.length >= minPoints) return dates

  const end = endDate ? new Date(endDate) : new Date()
  if (Number.isNaN(end.getTime())) return dates

  const padded = []
  const start = new Date(end)
  start.setDate(end.getDate() - (minPoints - 1))
  const cursor = new Date(start)

  while (cursor <= end) {
    padded.push(toIsoDate(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }

  return padded
}

const buildMockChartPayload = ({ variables, start_date, end_date }) => {
  const selectedVariables = (variables && variables.length > 0)
    ? variables
    : ['Temperature', 'Precipitation']

  const rawDates = buildDateRange(start_date, end_date)
  const historyDates = ensureMinDates(rawDates, 10, end_date)
  const history = {}
  const prediction = {}

  selectedVariables.forEach((variable) => {
    history[variable] = historyDates.map((date, index) => {
      if (variable === 'Temperature') {
        const value = 21 + Math.sin(index / 2.2) * 4 + index * 0.06 + (index % 3) * 0.2
        return { date, value: Number(value.toFixed(2)) }
      }

      const rainfallPulse = index % 5 === 0 ? 3.5 : 0
      const value = Math.max(0, 6 + Math.sin(index / 2.7 + 0.8) * 4 + rainfallPulse)
      return { date, value: Number(value.toFixed(2)) }
    })

    const forecastStart = new Date(historyDates[historyDates.length - 1])
    prediction[variable] = Array.from({ length: 7 }, (_, offset) => {
      const nextDate = new Date(forecastStart)
      nextDate.setDate(forecastStart.getDate() + offset + 1)
      const step = historyDates.length + offset

      if (variable === 'Temperature') {
        const value = 21 + Math.sin(step / 2.3) * 3.8 + step * 0.06 + 0.35
        return { date: toIsoDate(nextDate), value: Number(value.toFixed(2)) }
      }

      const value = Math.max(0, 5.5 + Math.sin(step / 2.6 + 0.7) * 3.6 + (offset % 3 === 0 ? 1.2 : 0))
      return { date: toIsoDate(nextDate), value: Number(value.toFixed(2)) }
    })
  })

  return { history, prediction }
}

const buildChartTracesAndStats = (responseData = {}) => {
  const traces = []
  const newStats = { Temperature: null, Precipitation: null }

  const historyData = responseData.history || {}
  Object.keys(historyData).forEach(variable => {
    const dataPoints = historyData[variable]
    if (dataPoints.length > 0) {
      traces.push({
        x: dataPoints.map(d => d.date),
        y: dataPoints.map(d => d.value),
        type: variable === 'Precipitation' ? 'bar' : 'scatter',
        mode: 'lines',
        name: `${variable} (History)`,
        yaxis: variable === 'Precipitation' ? 'y2' : 'y',
        marker: { color: variable === 'Temperature' ? '#ef4444' : '#3b82f6' },
        line: { color: variable === 'Temperature' ? '#ef4444' : '#3b82f6' }
      })
      newStats[variable] = calculateStats(dataPoints)
    }
  })

  const predictionData = responseData.prediction || {}
  Object.keys(predictionData).forEach(variable => {
    const predPoints = predictionData[variable]
    if (predPoints.length > 0) {
      traces.push({
        x: predPoints.map(d => d.date),
        y: predPoints.map(d => d.value),
        type: 'scatter',
        mode: 'lines+markers',
        name: `${variable} (Forecast)`,
        yaxis: variable === 'Precipitation' ? 'y2' : 'y',
        line: {
          dash: 'dot',
          width: 3,
          color: variable === 'Temperature' ? '#b91c1c' : '#1d4ed8'
        },
        marker: { symbol: 'circle-open' }
      })
    }
  })

  return { traces, newStats }
}

function App() {
  const regionsData = [{ name: 'Elmassira' }, { name: 'Elheri' }, { name: 'OumErrbia' }]
  const todayDate = new Date().toISOString().slice(0, 10)

  const [formData, setFormData] = useState({
    region_name: 'Elmassira',
    variables: ['Temperature', 'Precipitation'],
    aggregation: 'Daily',
    start_date: todayDate,
    end_date: todayDate
  })

  const [geoData, setGeoData] = useState(null)
  const [chartData, setChartData] = useState([])
  const [stats, setStats] = useState({ Temperature: null, Precipitation: null })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [activeView, setActiveView] = useState('map')
  const [mapOverlay, setMapOverlay] = useState(null)

  useEffect(() => {
    if (!USE_MOCK_CHART_DATA) return
    const responseData = buildMockChartPayload(formData)
    const { traces, newStats } = buildChartTracesAndStats(responseData)
    setChartData(traces)
    setStats(newStats)
  }, [])

  const handleChange = (e) => setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }))

  const handleMultiSelect = (variable) => {
    setFormData(prev => {
      const exists = prev.variables.includes(variable)
      return {
        ...prev,
        variables: exists ? prev.variables.filter(v => v !== variable) : [...prev.variables, variable]
      }
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      if (activeView === 'map') {
        axios.get('http://127.0.0.1:8001/api/map/')
          .then(res => {
            setGeoData(res.data)
          })

        axios.post('http://127.0.0.1:8001/api/map-raster/', formData)
          .then(response => {
            setMapOverlay({
              imageUrl: response.data.image,
              bounds: response.data.bounds
            })
          })
      }
    else {
      const responseData = USE_MOCK_CHART_DATA
        ? buildMockChartPayload(formData)
        : (await axios.post('http://127.0.0.1:8001/api/visualize/', formData)).data
      const { traces, newStats } = buildChartTracesAndStats(responseData)
      setChartData(traces)
      setStats(newStats)
    }
    } catch (err) {
      console.error(err)
      setError("Failed to fetch data.")
    } finally {
      setLoading(false)
    }

  }

  return (
    <div className="app-container">
      <nav className="dashboard-navbar">
        <div className="navbar-brand">
          <img src={um6pLogo} alt="UM6P Logo" className="brand-logo" />
          
        </div>
        <div className="navbar-actions">
          <div className="brand-text">
            <p className="brand-title">
              {/* <FiBarChart2 className="icon-inline" />
              International Water Research Institute */}
              <img src={iwriLogo} alt="IWRI Logo" className="brand-logo-iwri" />
            </p>
            {/* <p className="brand-subtitle">Hydro Simulation & Insights</p> */}
          </div>
        </div>
      </nav>

      <div className="dashboard-grid">

        <div className="card sidebar">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
            <h2 className="title" style={{ margin: 0 }}>Hydro® Modeling System</h2>
          </div>
          <form onSubmit={handleSubmit} className="form-stack">
            <div className="form-group">
              <label className="label">Variables</label>
              <div className="input-group">
                {['Temperature', 'Precipitation'].map(v => (
                  <button key={v} type="button" onClick={() => handleMultiSelect(v)} className={`btn-toggle ${formData.variables.includes(v) ? 'active' : ''}`}>{v}</button>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label className="label">Aggregation</label>
              <select name="aggregation" value={formData.aggregation} onChange={handleChange} className="form-control">
                <option value="Daily">Daily</option>
                <option value="Monthly">Monthly</option>
              </select>
            </div>
            <div className="form-group">
              <label className="label">Region</label>
              <select name="region_name" value={formData.region_name} onChange={handleChange} className="form-control">
                {regionsData.map(r => <option key={r.name} value={r.name}>{r.name}</option>)}
              </select>
            </div>
            <div className="date-grid">
              <div className="form-group"><label className="label">Start</label><input type="date" name="start_date" value={formData.start_date} onChange={handleChange} className="form-control" /></div>
              <div className="form-group"><label className="label">End</label><input type="date" name="end_date" value={formData.end_date} onChange={handleChange} className="form-control" /></div>
            </div>
            <button type="submit" disabled={loading} className="submit-btn">{loading ? 'Processing...' : 'Visualize'}</button>
          </form>
        </div>


        <div className="content-area">
          <div className="stats-grid">
            {
              <div className="stat-card red">
                <h3 className="stat-title text-red"><FiThermometer className="icon-inline" />Temperature</h3>
                <div className="stat-values">
                  <div><p className="stat-label">Min</p><p className="stat-value">{stats?.Temperature?.min || '-'} °C</p> <span>{stats?.Temperature?.minDate}</span></div>
                  <div><p className="stat-label">Mean</p><p className="stat-value">{stats?.Temperature?.mean || '-'} °C</p></div>
                  <div><p className="stat-label">Max</p><p className="stat-value">{stats?.Temperature?.max || '-'} °C</p> <span>{stats?.Temperature?.maxDate}</span></div>
                  <div><p className="stat-label">Std Dev</p><p className="stat-value">{stats?.Temperature?.std || '-'} °C</p></div>
                </div>
              </div>
            }
            {
              <div className="stat-card blue">
                <h3 className="stat-title text-blue"><FiCloudRain className="icon-inline" />Precipitation</h3>
                <div className="stat-values">
                  <div><p className="stat-label">Min</p><p className="stat-value">{stats?.Precipitation?.min || '-'}   mm</p> <span>{stats?.Precipitation?.minDate}</span></div>
                  <div><p className="stat-label">Mean</p><p className="stat-value">{stats?.Precipitation?.mean || '-'} mm</p></div>
                  <div><p className="stat-label">Max</p><p className="stat-value">{stats?.Precipitation?.max || '-'} mm</p> <span>{stats?.Precipitation?.maxDate}</span></div>
                  <div><p className="stat-label">Std Dev</p><p className="stat-value">{stats?.Precipitation?.std || '-'} mm</p></div>
                </div>
              </div>
            }
          </div>

          <div className="chart-container">
            <div className="content-toolbar">
              <h2 className="chart-header">
                {activeView === 'chart' ? <FiCalendar className="icon-inline" /> : <FiMapPin className="icon-inline" />}
                {activeView === 'chart'
                  ? `Analysis: ${formData.start_date} to ${formData.end_date}`
                  : `Region Map: ${formData.region_name}`}
              </h2>
              <div className="view-toggle-group">
                <button
                  type="button"
                  onClick={() => setActiveView('map')}
                  className={`btn-toggle ${activeView === 'map' ? 'active' : ''}`}
                >
                  <FiMapPin className="icon-inline" />
                  Map
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('chart')}
                  className={`btn-toggle ${activeView === 'chart' ? 'active' : ''}`}
                >
                  <FiBarChart2 className="icon-inline" />
                  Chart
                </button>
              </div>
            </div>
            {error && <div className="error-msg">{error}</div>}

            {activeView === 'chart' ? (
              <div className="plot-wrapper">
                {chartData.length > 0 ? (
                  <Plot data={chartData} layout={{ autosize: true, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', xaxis: { title: 'Date', showgrid: true, gridcolor: '#e5e7eb' }, yaxis: { title: 'Temperature (°C)', side: 'left', titlefont: { color: '#ef4444' }, tickfont: { color: '#ef4444' } }, yaxis2: { title: 'Precipitation (mm)', overlaying: 'y', side: 'right', showgrid: false, titlefont: { color: '#3b82f6' }, tickfont: { color: '#3b82f6' } }, legend: { orientation: 'h', y: 1.1 }, margin: { t: 30, r: 60, l: 60, b: 50 } }} useResizeHandler={true} style={{ width: "100%", height: "100%" }} />
                ) : <div className="empty-state">Select parameters and click Visualize</div>}
              </div>
            ) : (
              <div className="plot-wrapper">
                <RegionMap selectedRegionName={formData.region_name}
                  overlayData={geoData}
                  overlay={mapOverlay}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default App