import os
import xarray as xr
import pandas as pd
import numpy as np
from django.conf import settings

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
        df = df.set_index('date').resample('ME').mean().reset_index()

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