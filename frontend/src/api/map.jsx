import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet'
import axios from 'axios'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'

function MapUpdater({ geoJson }) {

  const map = useMap()
  useEffect(() => {
    if (geoJson) {
      const layer = L.geoJSON(geoJson)
      map.fitBounds(layer.getBounds())
    }
  }, [geoJson, map])
  return null
}

const RegionMap = ({ selectedRegionName }) => {
  const [geoData, setGeoData] = useState(null)
  const [selectedFeature, setSelectedFeature] = useState(null)

  useEffect(() => {
    axios.get('http://127.0.0.1:8000/api/map/')
      .then(res => {
        setGeoData(res.data)
      })
      .catch(err => console.error("Map Error:", err))
  }, [])

  useEffect(() => {
    if (geoData && selectedRegionName) {
      const feature = geoData.features.find(f => f.properties.name === selectedRegionName)
      setSelectedFeature(feature || null)
    }
  }, [geoData, selectedRegionName])

  return (
    <div className="map-wrapper" style={{ height: '400px', width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e5e7eb', marginTop: '20px' }}>
      <MapContainer center={[32, -6]} zoom={6} style={{ height: '100%', width: '100%' }}>
        <TileLayer 
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" 
          attribution='&copy; OpenStreetMap contributors'
        />
        
        {selectedFeature && (
          <>
            <GeoJSON 
              key={selectedFeature.properties.name}
              data={selectedFeature} 
              style={{ color: '#2563eb', weight: 3, fillOpacity: 0.3 }} 
            />
            <MapUpdater geoJson={selectedFeature} />
          </>
        )}
      </MapContainer>
    </div>
  )
}

export default RegionMap