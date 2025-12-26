# Climate App Setup Guide

## Prerequisites
- Ubuntu/Debian-based system
- Python 3.x
- Node.js and npm
- Docker
- PostgreSQL with PostGIS

## Backend Setup

### 0. Add Data to Backend

```bash
mv /path/to/test backend/
```

### 1. Create Virtual Environment

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
```

### 2. Install System Dependencies

```bash
sudo apt update
sudo apt install -y gdal-bin libgdal-dev
```

### 3. Install Python Dependencies

```bash
pip install --upgrade pip
pip install -r requirements.txt
```

### 4. Setup PostgreSQL Database

```bash
docker run --name climate-db \
  -e POSTGRES_USER=admin \
  -e POSTGRES_PASSWORD=admin \
  -e POSTGRES_DB=climate_app_db \
  -p 5433:5432 \
  -d postgis/postgis
```

### 5. Run Database Migrations

```bash
python manage.py makemigrations
python manage.py migrate
```

### 6. Create Superuser

```bash
python manage.py createsuperuser
```

### 7. Load Region Data

```bash
python manage.py load_regions test/2_data/shapefiles
```

### 8. Start Development Server

```bash
python manage.py runserver 8001
```

Access admin panel at: http://127.0.0.1:8001/admin/

## Frontend Setup

### Install Dependencies

```bash
cd frontend
npm run dev
```
### Start Development Server

```bash
npm run dev
```
Access Dashboard : http://localhost:5173/


```
1. User Selection (Frontend)
   ├─ Region: Elmassira/Elheri/OumErrbia
   ├─ Variables: Temperature/Precipitation
   ├─ Date Range: 2023-01-01 to 2023-12-31
   └─ Aggregation: Daily/Monthly
                │
                ▼
2. HTTP POST Request
   └─ Endpoint: /api/visualize/
   └─ Payload: JSON with parameters
                │
                ▼
3. Backend Processing
   ├─ Query Historical Data (PostgreSQL)
   ├─ Apply Date Filtering
   ├─ Aggregate Data (Daily/Monthly)
   └─ AI Prediction (if end_date > today)
                │
                ▼
4. JSON Response
   ├─ history: { Temperature: [...], Precipitation: [...] }
   └─ prediction: { Temperature: [...], Precipitation: [...] }
                │
                ▼
5. Frontend Visualization
   ├─ Statistics Cards (Min/Max/Mean/Std)
   ├─ Plotly Chart (Solid lines for history)
   └─ Dashed Lines (AI forecasts)
```

---