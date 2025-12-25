import pickle
import numpy as np
import os

model_path = 'test/3_models/model_precip.pkl'
print(f"--- Testing 15-Feature Input on {model_path} ---")

if not os.path.exists(model_path):
    print("Error: File not found.")
    exit()

with open(model_path, 'rb') as f:
    model = pickle.load(f)


fake_history = [0.10] * 15  
input_vector = [fake_history] 

try:
    prediction = model.predict(input_vector)
    print("SUCCESS! The model is a 15-Day Lag Model.")
    print(f"   Input Size: {len(fake_history)}")
    print(f"   Predicted Next Day: {prediction[0]}")
except Exception as e:
    print(f"Failed. Error: {e}")