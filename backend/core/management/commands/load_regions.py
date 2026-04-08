# import os
# from django.core.management.base import BaseCommand
# from django.contrib.gis.gdal import DataSource
# from django.contrib.gis.geos import MultiPolygon, Polygon
# from core.models import Region

# class Command(BaseCommand):
#     help = 'Batch load all shapefiles from a directory'

#     def add_arguments(self, parser):
#         # Changed argument to accept a directory
#         parser.add_argument('data_dir', type=str, help='Path to the directory containing shapefiles')

#     def handle(self, *args, **options):
#         root_dir = options['data_dir']
        
#         if not os.path.exists(root_dir):
#             self.stdout.write(self.style.ERROR(f'Directory not found: {root_dir}'))
#             return

#         # 1. Find all .shp files recursively
#         shp_files = []
#         for dirpath, _, filenames in os.walk(root_dir):
#             for filename in filenames:
#                 if filename.endswith('.shp'):
#                     shp_files.append(os.path.join(dirpath, filename))

#         self.stdout.write(f"Found {len(shp_files)} shapefiles. Starting import...")

#         # 2. Loop through each file and load it
#         total_loaded = 0
#         for file_path in shp_files:
#             self.load_single_file(file_path)
#             total_loaded += 1
        
#         self.stdout.write(self.style.SUCCESS(f'\nJob Complete! Processed {total_loaded} files.'))

#     def load_single_file(self, file_path):
#         region_name = os.path.splitext(os.path.basename(file_path))[0]
#         self.stdout.write(f"Processing: {region_name}...")
        
#         try:
#             ds = DataSource(file_path)
#             layer = ds[0] 
#             available_fields = layer.fields 

#             count = 0
#             for feature in layer:
#                 # 1. Get the geometry
#                 geom = feature.geom
                
#                 # --- CRITICAL FIX: Transform to WGS84 ---
#                 # This converts local coordinates (meters/Lambert) to Lat/Lon
#                 try:
#                     geom.transform(4326)
#                 except Exception as e:
#                     self.stdout.write(self.style.WARNING(f"Could not transform geometry: {e}"))

#                 # Convert to Django GEOS format after transformation
#                 geos_geom = geom.geos

#                 if isinstance(geos_geom, Polygon):
#                     geos_geom = MultiPolygon(geos_geom)

#                 # Flexible Field Mapping (same as before)
#                 source_id = None
#                 for key in ['id', 'ID', 'OBJECTID', 'Id']:
#                     if key in available_fields:
#                         source_id = feature.get(key)
#                         break
                
#                 grid_code = None
#                 if 'gridcode' in available_fields:
#                     grid_code = feature.get('gridcode')

#                 Region.objects.update_or_create(
#                     name=region_name,
#                     defaults={
#                         'source_id': source_id,
#                         'gridcode': grid_code,
#                         'geom': geos_geom 
#                     }
#                 )
#                 count += 1
            
#             self.stdout.write(f"  -> Loaded {count} features.")

#         except Exception as e:
#             self.stdout.write(self.style.ERROR(f"  -> Failed to load {region_name}: {e}"))