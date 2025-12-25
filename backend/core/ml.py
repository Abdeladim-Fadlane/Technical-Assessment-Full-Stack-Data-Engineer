import os
import pickle
import numpy as np
from datetime import datetime, timedelta
from django.conf import settings

MODEL_CONFIG = {
    'Temperature': {
        'path': os.path.join(settings.BASE_DIR, 'test/3_models/model_temp.pkl'),
        'lag': 7
    },
    'Precipitation': {
        'path': os.path.join(settings.BASE_DIR, 'test/3_models/model_precip.pkl'),
        'lag': 15 
    }
}

def predict_recursive(variable, historical_data, days_to_predict):
    """
    Predicts future values using a rolling window approach.
    """
    config = MODEL_CONFIG.get(variable)
    if not config: 
        return []

    model_path = config['path']
    lag = config['lag']

    if not historical_data or len(historical_data) < lag:
        print(f"Not enough data for {variable}. Need {lag}, got {len(historical_data)}")
        return []

    if not os.path.exists(model_path):
        print(f"Model missing: {model_path}")
        return []

    try:
        with open(model_path, 'rb') as f:
            model = pickle.load(f)

        # Prepare Initial Window (Last N days from history)
        sorted_history = sorted(historical_data, key=lambda x: x['date'])
        last_date_str = sorted_history[-1]['date']
        last_date = datetime.strptime(last_date_str, '%Y-%m-%d')
        
        # Extract just the values 
        current_window = [d['value'] for d in sorted_history[-lag:]]

        predictions = []

        for i in range(1, days_to_predict + 1):
            # Reshape input to (1, lag)
            input_vector = np.array(current_window).reshape(1, -1)
            
            next_val = model.predict(input_vector)[0]
            
            # Precip cannot be negative
            if variable == 'Precipitation' and next_val < 0:
                next_val = 0

            next_date = last_date + timedelta(days=i)
            predictions.append({
                'date': next_date.strftime('%Y-%m-%d'),
                'value': round(float(next_val), 2)
            })

            # Update Window: Drop oldest, add new prediction
            current_window.pop(0)
            current_window.append(next_val)

        return predictions

    except Exception as e:
        print(f"AI Error ({variable}): {e}")
        return []