import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, GeoJSON, useMap,ImageOverlay } from 'react-leaflet'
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

const RegionMap = ({ selectedRegionName,overlayData ,overlay}) => {
  
  const [selectedFeature, setSelectedFeature] = useState(null)
  console.log("Map Overlay in RegionMap:", overlay)
  useEffect(() => {
    if (overlayData && selectedRegionName) {
      const feature = overlayData.features.find(f => f.properties.name === selectedRegionName)
      setSelectedFeature(feature || null)
    }
  }, [overlayData])
  return (
    <div className="map-wrapper" style={{ height: '400px', width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e5e7eb', marginTop: '20px' }}>
      <MapContainer center={[32, -6]} zoom={6} style={{ height: '100%', width: '100%' }}>
        <TileLayer 
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" 
          // attribution='&copy; OpenStreetMap contributors'
        />
        {overlay && overlay.imageUrl && (
          <ImageOverlay 
            url={overlay.imageUrl} 
            bounds={overlay.bounds} 
            opacity={0.8} 
          />
        )}
        {selectedFeature && (
          <>
            <GeoJSON 
              key={selectedFeature.properties.name}
              data={selectedFeature} 
              style={{ color: '#2563eb', weight: 0, fillOpacity: 0.1 }} 
            />
            <MapUpdater geoJson={selectedFeature} />
          </>
        )}
         
      </MapContainer>
    </div>
  )
}

export default RegionMap