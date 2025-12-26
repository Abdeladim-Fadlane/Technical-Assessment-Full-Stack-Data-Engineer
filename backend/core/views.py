from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from .models import Region
from .ml import predict_recursive, MODEL_CONFIG
from datetime import datetime, timedelta
from rest_framework import viewsets
from .serializers import RegionSerializer
from .services import get_climate_data, get_temporal_mean_raster

class MapVisualizationView(APIView):
    def post(self, request):
        """
        Input: { "region_name": "Elmassira", "variables": "Temperature", "start_date": "...", "end_date": "..." }
        Output: { "image": "base64_string...", "bounds": [[lat1, lon1], [lat2, lon2]] }
        """
        data = request.data
        if not all(k in data for k in ('region_name', 'variables', 'start_date', 'end_date')):
            return Response({"error": "Missing fields"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            region = Region.objects.get(name=data['region_name'])
            
            image_b64, bounds = get_temporal_mean_raster(
                variable=data['variables'][0], 
                region_geom=region.geom,
                start_date=data['start_date'],
                end_date=data['end_date']
            )

            if not image_b64:
                return Response({"error": "No data found for this period"}, status=status.HTTP_404_NOT_FOUND)

            return Response({
                "image": f"data:image/png;base64,{image_b64}",
                "bounds": bounds
            })

        except Region.DoesNotExist:
            return Response({"error": "Region not found"}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            print(e)
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class RegionViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Region.objects.all()
    serializer_class = RegionSerializer

class ClimateAnalyticsView(APIView):
    def post(self, request):
        """
        Input: 
        {
            "region_name": "Elmassira",
            "variables": ["Temperature", "Precipitation"],
            "aggregation": "Daily",
            "start_date": "2023-01-01",
            "end_date": "2024-02-01" 
        }
        """
        data = request.data
        
        if not all(k in data for k in ('region_name', 'variables', 'start_date', 'end_date')):
            return Response({"error": "Missing required fields"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            region = Region.objects.get(name=data['region_name'])
            
            req_start = datetime.strptime(data['start_date'], '%Y-%m-%d')
            req_end = datetime.strptime(data['end_date'], '%Y-%m-%d')

            history_payload = {}
            prediction_payload = {}

            # --- PROCESS EACH VARIABLE ---
            for var_name in data['variables']:
                
                ts_data = get_climate_data(
                    variable=var_name,
                    region_geom=region.geom,
                    start_date=data['start_date'],
                    end_date=data['end_date'],
                    aggregation=data.get('aggregation', 'Daily')
                )
                history_payload[var_name] = ts_data

                # Determine the last date , actually have data for
                last_data_date = None
                if ts_data:
                    last_data_date = datetime.strptime(ts_data[-1]['date'], '%Y-%m-%d')
                else:
                    # Fetch historical data for prediction when no data exists in requested range
                    seed_data = get_climate_data(
                        variable=var_name,
                        region_geom=region.geom,
                        start_date="2000-01-01", 
                        end_date="2025-12-31",
                        aggregation="Daily"
                    )
                    if seed_data:
                        last_data_date = datetime.strptime(seed_data[-1]['date'], '%Y-%m-%d')
                        # data to feed the AI
                        ts_data = seed_data 

                # If the user's End Date is strictly AFTER the last real data point...
                if last_data_date and req_end > last_data_date:
                    
                    # Calculate how many days, need to predict
                    days_needed = (req_end - last_data_date).days
                    
                    if days_needed > 0:
                        # Get the required lag (7 for Temp, 15 for Precip)
                        lag = MODEL_CONFIG[var_name]['lag']
                        
                        # Grab the tail (last N days) to start the prediction
                        seed_window = ts_data[-lag:]
                        
                        # Run the recursive AI model
                        predictions = predict_recursive(var_name, seed_window, days_needed)
                        
                        # Filter: Only keep predictions that are inside the User's requested range
                        valid_predictions = [
                            p for p in predictions 
                            if req_start <= datetime.strptime(p['date'], '%Y-%m-%d') <= req_end
                        ]
                        
                        prediction_payload[var_name] = valid_predictions
            
            return Response({
                "history": history_payload,
                "prediction": prediction_payload
            }, status=status.HTTP_200_OK)

        except Region.DoesNotExist:
            return Response({"error": "Region not found"}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            print(f"Server Error: {e}")
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)