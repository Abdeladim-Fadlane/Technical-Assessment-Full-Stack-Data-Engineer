import { useEffect, useState } from 'react'
import axios from 'axios'
import Plot from 'react-plotly.js'
import './App.css'
import RegionMap from './api/map'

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

function App() {
  const regionsData = [{ name: 'Elmassira' }, { name: 'Elheri' }, { name: 'OumErrbia' }]

  const [formData, setFormData] = useState({
    region_name: 'Elmassira',
    variables: ['Temperature', 'Precipitation'],
    aggregation: 'Daily',
    start_date: '2023-01-01',
    end_date: '2023-02-15'
  })

  const [geoData, setGeoData] = useState(null)
  const [chartData, setChartData] = useState([])
  const [stats, setStats] = useState({ Temperature: null, Precipitation: null })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [activeView, setActiveView] = useState('chart')
  const [mapOverlay, setMapOverlay] = useState(null)
  // console.log("Map Overlay:", mapOverlay, "\n\n")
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
    setChartData([])
    setStats({ Temperature: null, Precipitation: null })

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
      const response = await axios.post('http://127.0.0.1:8001/api/visualize/', formData)
        .catch(err => console.error("Map Error:", err))
      console.log(geoData)
      const traces = []
      const newStats = { Temperature: null, Precipitation: null }
      // 1. Process HISTORY (Solid Lines)
      const historyData = response.data.history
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

      // 2. Process PREDICTION (Dashed Lines)
      const predictionData = response.data.prediction || {}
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
      <div className="dashboard-grid">

        <div className="card sidebar">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
            <h2 className="title" style={{ margin: 0 }}>Test Technique</h2>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                onClick={() => setActiveView('chart')}
                className={`btn-toggle ${activeView === 'chart' ? 'active' : ''}`}
                style={{ flex: 1, padding: '0.5rem 1rem', borderRadius: '0.375rem' }}
              >
                Chart
              </button>
              <button
                onClick={() => setActiveView('map')}
                className={`btn-toggle ${activeView === 'map' ? 'active' : ''}`}
                style={{ flex: 1, padding: '0.5rem 1rem', borderRadius: '0.375rem' }}
              >
                Map
              </button>
            </div>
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
                <h3 className="stat-title text-red">Temperature</h3>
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
                <h3 className="stat-title text-blue">Precipitation</h3>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 className="chart-header">Analysis: {formData.start_date} to {formData.end_date}</h2>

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