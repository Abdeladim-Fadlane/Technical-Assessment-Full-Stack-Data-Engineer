import os
import io
import xarray as xr
import pandas as pd
import numpy as np
from django.conf import settings
import matplotlib.pyplot as plt
import base64
# import rioxarray
import json

FILES = {
    'Temperature': os.path.join(settings.BASE_DIR, 'test/2_data/t2m.nc'),
    'Precipitation': os.path.join(settings.BASE_DIR, 'test/2_data/tp.nc')
}

def get_climate_data(variable, region_geom, start_date, end_date, aggregation='Daily'):
    file_path = FILES.get(variable)
    
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    try:
        ds = xr.open_dataset(file_path)
    except Exception as e:
        raise Exception(f"Error opening NetCDF: {e}")

    # Get Bounding Box
    min_lon, min_lat, max_lon, max_lat = region_geom.extent

    # Slice the data 
    ds_filtered = ds.sel(
        lon=slice(min_lon, max_lon), 
        lat=slice(max_lat, min_lat) 
    )

    # Check data exit
    if ds_filtered.time.size == 0:
        ds_filtered = ds.sel(
            lon=slice(min_lon, max_lon), 
            lat=slice(min_lat, max_lat) 
        )

    # Spatial Aggregation (Mean over 'lat' and 'lon')
    time_series = ds_filtered.mean(dim=['lat', 'lon'])

    # Convert to Pandas
    df = time_series.to_dataframe().reset_index()

    # Clean up Column Names
    exclude_cols = ['time', 'lat', 'lon', 'spatial_ref']
    data_var = [c for c in df.columns if c not in exclude_cols][0]
    
    df = df.rename(columns={'time': 'date', data_var: 'value'})

    # Filter by Date
    df['date'] = pd.to_datetime(df['date'])
    mask = (df['date'] >= pd.to_datetime(start_date)) & (df['date'] <= pd.to_datetime(end_date))
    df = df.loc[mask]

    # Handle Aggregation
    if aggregation == 'Monthly':
        df = df.set_index('date').resample('M').mean().reset_index()

    results = []
    for _, row in df.iterrows():
        val = row['value']
        
        if pd.notnull(val):
            if variable == 'Temperature':
                val = val - 273.15
        results.append({
            'date': row['date'].strftime('%Y-%m-%d'),
            'value': round(float(val), 2) if pd.notnull(val) else 0
        })

    return results


def get_temporal_mean_raster(variable, region_geom, start_date, end_date):
    file_path = FILES.get(variable)
    
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    try:
        ds = xr.open_dataset(file_path)
    except Exception as e:
        raise Exception(f"Error opening NetCDF: {e}")

    # --- 1. SET SPATIAL DIMENSIONS ---
    # must explicitly tell rioxarray which dimensions are Lat/Lon
    ds.rio.set_spatial_dims(x_dim="lon", y_dim="lat", inplace=True)
    ds.rio.write_crs("EPSG:4326", inplace=True) # Standard GPS coordinates

    # --- 2. CLIP THE DATA TO THE POLYGON ---
    # Convert Django Polygon to GeoJSON format
    geometry_json = json.loads(region_geom.json)
    
    try:
        # This cuts the data! Pixels outside the polygon become NaN
        ds_clipped = ds.rio.clip([geometry_json], "EPSG:4326", drop=True)
    except Exception as e:
        print(f"Clipping failed, falling back to box: {e}")
        # Fallback to bounding box if clipping fails (e.g., grid issues)
        min_lon, min_lat, max_lon, max_lat = region_geom.extent
        ds_clipped = ds.sel(lon=slice(min_lon, max_lon), lat=slice(max_lat, min_lat))

    # --- 3. FILTER BY TIME ---
    ds_filtered = ds_clipped.sel(time=slice(start_date, end_date))

    if ds_filtered.time.size == 0:
        return None, None

    # --- 4. CALCULATE MEAN ---
    spatial_mean = ds_filtered.mean(dim='time')
    data_var_name = list(spatial_mean.data_vars)[0]
    data_grid = spatial_mean[data_var_name].values

    # Unit Conversion
    if variable == 'Temperature':
        data_grid = data_grid - 273.15
    
    # --- 5. GENERATE IMAGE ---
    fig, ax = plt.subplots(figsize=(5, 5))
    ax.axis('off')
    
    cmap = 'RdYlBu_r' if variable == 'Temperature' else 'Blues'
    
    # The 'NaN' values from clipping will automatically be transparent!
    im = ax.imshow(
        data_grid, 
        cmap=cmap, 
        interpolation='nearest', 
        origin='upper'
    )
    
    buf = io.BytesIO()
    plt.savefig(buf, format='png', bbox_inches='tight', pad_inches=0, transparent=True)
    plt.close(fig)
    
    buf.seek(0)
    image_base64 = base64.b64encode(buf.getvalue()).decode('utf-8')
    
    # Get the new bounds from the clipped dataset
    # Note: must grab the extent from the CLIPPED data to align the image correctly
    min_lon = ds_clipped.lon.min().item()
    max_lon = ds_clipped.lon.max().item()
    min_lat = ds_clipped.lat.min().item()
    max_lat = ds_clipped.lat.max().item()
    
    # Leaflet expects [[Lat1, Lon1], [Lat2, Lon2]] (Top-Left, Bottom-Right)
    # BE CAREFUL: NetCDF lat often goes High->Low. need min/max logic.
    bounds = [[max_lat, min_lon], [min_lat, max_lon]]
    
    return image_base64, bounds