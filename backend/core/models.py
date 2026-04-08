# from django.contrib.gis.db import models

# class Region(models.Model):
#     name = models.CharField(max_length=100) 
    
#     source_id = models.BigIntegerField(null=True, blank=True) 
#     gridcode = models.BigIntegerField(null=True, blank=True)
    
#     geom = models.MultiPolygonField(srid=4326)

#     def __str__(self):
#         return self.name