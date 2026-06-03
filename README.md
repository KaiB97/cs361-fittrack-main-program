# FitTrack Microservice Web App

**FitTrack** is the Main Program for a multi-process fitness web app built for CS361 Software Engineering I.

## Software Value For Users

FitTrack helps users manage workouts in one place and get useful feedback from the data they save. Instead of only logging workouts, the software lets users:

- save workouts with exercise and cardio details
- understand workout intensity through heart-rate analysis
- get exercise recommendations for a target muscle group
- view trends across saved workout and cardio history
- download polished PDF workout summaries and exercise recommendation files

The main value FitTrack offers is that it combines **tracking, analysis, recommendations, and downloadable records** in one fitness workflow.

## Main Features Summary

FitTrack's main user-facing features are:

- **Create account / Sign in** with private-session protection and lockout behavior after repeated failed sign-in attempts
- **Workout logging** for workout type, duration, intensity, exercises, and optional cardio fields
- **Heart Rate Zone analysis** using a Big Pool microservice
- **Target Muscle Exercise Recommendations** using a Big Pool microservice
- **Biometric Trends dashboard** using a Big Pool microservice
- **Workout summary PDF download** using the Small Pool File Store microservice
- **Exercise recommendation PDF download** using the Small Pool File Store microservice

## FitTrack Architecture

FitTrack is the **Main Program**. It serves the frontend and routes browser requests to separate services.

- `api-gateway.js` = Main Program / API Gateway
- `services/auth-service.js` = account and session service
- `services/workout-service.js` = workout storage service
- `public/` = frontend HTML/CSS/JS
- **Small Pool microservice** = File Store
- **Big Pool microservice #1** = Heart Rate Zone
- **Big Pool microservice #2** = Target Muscle Exercise Recommendation
- **Big Pool microservice #3** = Biometric Trends

## Separate Processes Requirement

The Main Program and the four connected microservices run in **different processes**.

### Running Processes

- Main Program / API Gateway: `api-gateway.js` on `http://127.0.0.1:4100`
- Auth service: `services/auth-service.js` on `http://127.0.0.1:4101`
- Workout service: `services/workout-service.js` on `http://127.0.0.1:4102`
- Small Pool File Store microservice: `file-store-microservice.py` on `http://127.0.0.1:8003`
- Big Pool Heart Rate Zone microservice: `heart-rate-zone-service.py` on `http://127.0.0.1:8010`
- Big Pool Target Muscle Exercise Recommendation microservice: `target-muscle-exercise-service.py` on `http://127.0.0.1:8020`
- Big Pool Biometric Trends microservice: `biometric-trends-service.py` on `http://127.0.0.1:8030`

### Main Program and Microservices: HTTP Communcation Pipe

- `node scripts/dev.js` starts the FitTrack Main Program, Auth service, and Workout service as separate Node processes.
- File Store, Heart Rate Zone, Target Muscle Exercise Recommendation, and Biometric Trends are each started in **their own Python terminal process**.
- The Main Program routes traffic to `http://127.0.0.1:8003`, `8010`, `8020`, and `8030`, which proves the services are separate programs communicating through HTTP.

## Main Program Communication Summary

The browser only calls FitTrack. FitTrack then forwards requests to the correct microservice.

- `POST /api/heart-rate/zone` -> Heart Rate Zone `POST /heart-rate/zone`
- `POST /api/heart-rate/target` -> Heart Rate Zone `POST /heart-rate/target`
- `POST /api/target-muscle/recommendations` -> Target Muscle Exercise Recommendation `POST /target-muscle/recommendations`
- `POST /api/biometric-trends/summary` -> Biometric Trends `POST /biometric-trends/summary`
- `POST /api/biometric-trends/training-breakdown` -> Biometric Trends `POST /biometric-trends/training-breakdown`
- `POST /api/biometric-trends/cardio` -> Biometric Trends `POST /biometric-trends/cardio`
- `POST /api/file-store/files` -> File Store `POST /files`
- `GET /api/file-store/files/:file_id` -> File Store `GET /files/:file_id`

This is important because it shows the Main Program is forwarding HTTP requests and responses, not directly importing or calling the Python microservice functions.

## Small Pool Microservice: File Store

### Purpose

The **File Store** microservice is the Small Pool microservice. Its purpose is to store downloadable files created by FitTrack, especially:

- workout summary PDFs
- target muscle exercise recommendation PDFs

It gives FitTrack a separate service boundary for file upload, retrieval, and metadata tracking.

### Request Made To The Small Pool Microservice

When a user clicks **Download Workout** or **Download Exercises**, FitTrack builds a PDF in the browser and uploads it to File Store using `multipart/form-data`.

Example request:

```http
POST /files
Content-Type: multipart/form-data

file=<PDF bytes>
owner_id=<current user id>
source_app=FitTrack
category=workout_summary
related_entity_type=workout_log
related_entity_id=<workout id>
```

Example from FitTrack frontend code in `public/app.js`:

```js
const formData = new FormData();
formData.append("file", summaryFile);
formData.append("owner_id", currentUser?.id || "FitTrackUser");
formData.append("source_app", "FitTrack");
formData.append("category", "workout_summary");
formData.append("related_entity_type", "workout_log");
formData.append("related_entity_id", lastWorkout.id);

await fetch("/api/file-store/files", {
  method: "POST",
  headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
  body: formData
});
```

FitTrack then requests the stored file back with:

```http
GET /files/{file_id}?disposition=attachment
```

### Response From The Small Pool Microservice

Example upload response:

```json
{
  "success": true,
  "message": "File uploaded successfully.",
  "data": {
    "file": {
      "file_id": "123e4567-e89b-12d3-a456-426614174000",
      "owner_id": "user_42",
      "filename": "fittrack-workout-summary.pdf",
      "content_type": "application/pdf",
      "size_bytes": 58214,
      "url": "/files/123e4567-e89b-12d3-a456-426614174000"
    }
  }
}
```

The later `GET /files/{file_id}` response returns the saved file bytes and download headers so the browser downloads the PDF.

### What The Response Means

- The upload response confirms File Store accepted the file and generated a `file_id`.
- The download response returns the stored bytes for the browser.
- This shows the file work is happening inside File Store, not inside the Main Program.

## Big Pool Microservice #1: Heart Rate Zone

### Purpose

The **Heart Rate Zone** microservice analyzes workout heart-rate data. Its purpose is to:

- classify a workout's average heart rate into a zone
- describe the workout intensity
- calculate a target heart-rate range for moderate or vigorous training

### Request Made To Big Pool Microservice #1

FitTrack sends JSON when the user submits the Heart Rate Zone form.

Example request:

```http
POST /heart-rate/zone
Content-Type: application/json

{
  "age": 22,
  "average_heart_rate": 154,
  "workout_type": "Running",
  "resting_heart_rate": 62
}
```

FitTrack can also send:

```http
POST /heart-rate/target
Content-Type: application/json

{
  "age": 22,
  "resting_heart_rate": 62,
  "desired_intensity": "vigorous"
}
```

Example from FitTrack frontend code in `public/app.js`:

```js
const zoneResult = await request("/api/heart-rate/zone", {
  method: "POST",
  body: JSON.stringify(zonePayload)
});

const targetResult = await request("/api/heart-rate/target", {
  method: "POST",
  body: JSON.stringify({
    age,
    resting_heart_rate: restingHeartRate,
    desired_intensity: desiredIntensity
  })
});
```

### Response From Big Pool Microservice #1

Example response:

```json
{
  "success": true,
  "message": "Heart rate zone calculated successfully.",
  "data": {
    "estimated_max_heart_rate": 198,
    "average_heart_rate": 154,
    "percent_of_max": 77.8,
    "classification_method": "heart_rate_reserve",
    "workout_type": "Running",
    "zone": "Cardio/Vigorous",
    "intensity": "vigorous",
    "message": "Your Running workout reached a vigorous effort range.",
    "resting_heart_rate": 62,
    "percent_of_heart_rate_reserve": 67.6
  }
}
```

A second response for `POST /heart-rate/target` contains `target_min_bpm` and `target_max_bpm`.

### What The Response Means

- FitTrack receives a zone label and effort message for the user.
- It also receives training numbers such as `percent_of_max` and target heart-rate range.
- This turns raw heart-rate input into useful workout feedback.

## Big Pool Microservice #2: Target Muscle Exercise Recommendation

### Purpose

The **Target Muscle Exercise Recommendation** microservice returns exercises that match the user's selected muscle group and optional filters.

Its purpose is to help users decide what exercises to perform for a chosen target muscle.

### Request Made To Big Pool Microservice #2

FitTrack sends JSON when the user submits the Target Muscle Exercises form.

Example request:

```http
POST /target-muscle/recommendations
Content-Type: application/json

{
  "target_muscle": "quads",
  "equipment": "dumbbell",
  "difficulty": "beginner"
}
```

Example from FitTrack frontend code in `public/app.js`:

```js
const payload = {
  target_muscle: formData.target_muscle,
  equipment: formData.equipment || undefined,
  difficulty: formData.difficulty || undefined
};

const result = await request("/api/target-muscle/recommendations", {
  method: "POST",
  body: JSON.stringify(payload)
});
```

### Response From Big Pool Microservice #2

Example response:

```json
{
  "success": true,
  "message": "Exercise recommendations returned.",
  "data": {
    "target_muscle": "quads",
    "filters": {
      "equipment": "dumbbell",
      "difficulty": "beginner"
    },
    "count": 1,
    "recommendations": [
      {
        "exercise_name": "Goblet Squat",
        "primary_muscle": "quads",
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "reason": "Squatting with a front-held dumbbell keeps the quads highly involved through knee extension."
      }
    ],
    "processing_ms": 0.731
  }
}
```

### What The Response Means

- FitTrack receives a filtered exercise list.
- Each recommendation includes muscle, equipment, difficulty, and a reason.
- The frontend can display the results immediately and also export them to a PDF using File Store.

## Big Pool Microservice #3: Biometric Trends

### Purpose

The **Biometric Trends** microservice analyzes saved workout and cardio history over time.

Its purpose is to transform stored records into:

- average heart-rate metrics
- average duration metrics
- workout-type breakdowns
- recent cardio stats
- SVG chart data for trend visualization

### Request Made To Big Pool Microservice #3

FitTrack first reads saved records, then sends them as JSON to the Biometric Trends microservice.

Example request:

```http
POST /biometric-trends/summary
Content-Type: application/json

{
  "records": [
    {
      "date": "2026-06-01",
      "duration_mins": 45,
      "average_heart_rate": 142,
      "workout_type": "Running"
    },
    {
      "date": "2026-06-02",
      "duration_mins": 60,
      "average_heart_rate": 155,
      "workout_type": "Strength Training"
    }
  ],
  "chart_type": "duration_by_workout_type"
}
```

Example cardio request:

```http
POST /biometric-trends/cardio
Content-Type: application/json

{
  "records": [
    {
      "date": "2026-06-01",
      "duration_mins": 30,
      "workout_type": "Running",
      "steps": 8500,
      "distance_miles": 3.2,
      "pace_mph": 4.5
    }
  ],
  "chart_type": "steps_trend"
}
```

Example from FitTrack frontend code in `public/app.js`:

```js
const summary = await request("/api/biometric-trends/summary", {
  method: "POST",
  body: JSON.stringify({ records, chart_type: "duration_by_workout_type" })
});

const breakdown = await request("/api/biometric-trends/training-breakdown", {
  method: "POST",
  body: JSON.stringify({ records, chart_type: "pie" })
});

const cardioSummary = await request("/api/biometric-trends/cardio", {
  method: "POST",
  body: JSON.stringify({ records: cardioRecords, chart_type: "steps_trend" })
});
```

### Response From Big Pool Microservice #3

Example response:

```json
{
  "success": true,
  "message": "Biometric trend summary generated.",
  "data": {
    "workout_count": 2,
    "average_duration_mins": 52.5,
    "average_heart_rate": 148.5,
    "max_average_heart_rate": 155,
    "latest_cardio": {
      "steps": 8500,
      "duration_mins": 30,
      "distance_miles": 3.2,
      "pace_mph": 4.5,
      "calories_burned": 318
    },
    "chart_svg": "<svg>...</svg>"
  }
}
```

### What The Response Means

- FitTrack receives calculated summary numbers, not just raw records.
- It also receives SVG chart markup that the page can render visually.
- This gives the user an overview of workout patterns and cardio progress.

## Code Evidence That The Main Program And Microservices Do Not Call Each Other Directly

The rubric asks for code that lets the grader confirm the Main Program and the four connected microservices are not directly calling each other. The specific code below shows that FitTrack uses **HTTP URLs and request forwarding**, while each microservice starts its **own HTTP server** and handles routes through `do_GET` and `do_POST`.

### Main Program Code Evidence (`api-gateway.js`)

```js
const HEART_RATE_URL = process.env.HEART_RATE_URL || "http://127.0.0.1:8010";
const TARGET_MUSCLE_URL = process.env.TARGET_MUSCLE_URL || "http://127.0.0.1:8020";
const BIOMETRIC_TRENDS_URL = process.env.BIOMETRIC_TRENDS_URL || "http://127.0.0.1:8030";
const FILE_STORE_URL = process.env.FILE_STORE_URL || "http://127.0.0.1:8003";

async function proxy(req, res, targetBase, prefix) {
  const target = `${targetBase}${req.url.replace(prefix, "") || "/"}`;
  response = await fetch(target, {
    method: req.method,
    headers,
    body
  });
}

if (req.url?.startsWith("/api/heart-rate")) {
  return proxy(req, res, HEART_RATE_URL, "/api");
}
if (req.url?.startsWith("/api/target-muscle")) {
  return proxy(req, res, TARGET_MUSCLE_URL, "/api");
}
if (req.url?.startsWith("/api/biometric-trends")) {
  return proxy(req, res, BIOMETRIC_TRENDS_URL, "/api");
}
if (req.url?.startsWith("/api/file-store")) {
  return proxy(req, res, FILE_STORE_URL, "/api/file-store");
}
```

This proves the Main Program forwards requests to external service URLs. It does not import those Python services or call their functions directly.

### Small Pool File Store Code Evidence (`file-store-microservice.py`)

Specific route-handler code:

```python
class FileStoreHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if path == "/file-store/status":
            self.send_json(200, success("File Store service is running."))
        elif len(parts) == 2 and parts[0] == "files":
            self.get_file(unquote(parts[1]), query=query)

    def do_POST(self):
        if path == "/files":
            self.upload_file()

    def upload_file(self):
        content_type = self.headers.get("Content-Type", "")
        if not content_type.startswith("multipart/form-data"):
            self.send_json(400, error("INVALID_CONTENT_TYPE", "Upload must use multipart/form-data."))
```

And the process start:

```python
server = ThreadingHTTPServer((HOST, PORT), FileStoreHandler)
print(f"[file store] File Store service listening on http://{HOST}:{PORT}")
```

This proves File Store is its own HTTP process and accepts HTTP uploads/downloads.

### Big Pool #1 Heart Rate Zone Code Evidence (`heart-rate-zone-service.py`)

Specific route-handler code:

```python
class HeartRateZoneHandler(BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        payload = self.read_json_body()

        if self.path == "/heart-rate/zone":
            status_code, response = calculate_zone(payload)
            self.send_json(status_code, response)
            return

        if self.path == "/heart-rate/target":
            status_code, response = calculate_target_range(payload)
            self.send_json(status_code, response)
            return
```

And the process start:

```python
server = ThreadingHTTPServer((HOST, PORT), HeartRateZoneHandler)
print(f"[heart rate] Heart Rate Zone service listening on http://{HOST}:{PORT}")
```

This proves Heart Rate Zone is listening for HTTP requests in its own process.

### Big Pool #2 Target Muscle Exercise Recommendation Code Evidence (`target-muscle-exercise-service.py`)

Specific recommendation logic and HTTP handler code:

```python
def make_recommendations(payload):
    target_muscle = normalize_muscle(payload.get("target_muscle"))
    equipment = normalize_value(payload.get("equipment"))
    difficulty = normalize_value(payload.get("difficulty"))
    ...
    return 200, response_body(True, message, data={
        "target_muscle": target_muscle,
        "count": len(recommendations),
        "recommendations": recommendations,
    })

class TargetMuscleHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if path == "/target-muscle/status":
            self.send_json(200, response_body(True, "Target Muscle Exercise Recommendation service is running."))
```

This proves the recommendation logic lives inside the separate target-muscle microservice and is returned over HTTP rather than called directly by FitTrack.

### Big Pool #3 Biometric Trends Code Evidence (`biometric-trends-service.py`)

Specific route-handler code:

```python
class BiometricTrendsHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        if path == "/biometric-trends/summary":
            status, body = trend_summary(payload)
        elif path == "/biometric-trends/training-breakdown":
            status, body = training_breakdown(payload)
        elif path == "/biometric-trends/cardio":
            status, body = cardio_summary(payload)
        self.send_json(status, body)
```

And the process start:

```python
server = HTTPServer((HOST, PORT), BiometricTrendsHandler)
print(f"[biometric trends] Biometric Trends service listening on http://{HOST}:{PORT}")
```

This proves Biometric Trends is another separate HTTP service process.

## Security Behavior

- Passwords are stored as salted PBKDF2 hashes in the in-memory account store.
- Private workout pages and private API routes require a valid signed-in session token.
- After 4 consecutive failed sign-in attempts, the account is locked for 20 minutes.

## How To Run FitTrack And The Four Connected Microservices

Open **Terminal 1** and start the Small Pool File Store microservice:

```bash
cd /Users/khushee/Desktop/file-store-microservice
python3 file-store-microservice.py
```

Expected output:

```text
[file store] File Store service listening on http://127.0.0.1:8003
```

Open **Terminal 2** and start Big Pool microservice #1, Heart Rate Zone:

```bash
cd /Users/khushee/Desktop/heart-rate-zone-microservice
python3 heart-rate-zone-service.py
```

Expected output:

```text
[heart rate] Heart Rate Zone service listening on http://127.0.0.1:8010
```

Open **Terminal 3** and start Big Pool microservice #2, Target Muscle Exercise Recommendation:

```bash
cd /Users/khushee/Desktop/target-muscle-exercise-microservice
python3 target-muscle-exercise-service.py
```

Expected output:

```text
[target muscle] Target Muscle Exercise Recommendation service listening on http://127.0.0.1:8020
```

Open **Terminal 4** and start Big Pool microservice #3, Biometric Trends:

```bash
cd /Users/khushee/Desktop/biometric-trends-microservice
python3 biometric-trends-service.py
```

Expected output:

```text
[biometric trends] Biometric Trends service listening on http://127.0.0.1:8030
```

Open **Terminal 5** and start the FitTrack Main Program:

```bash
cd /Users/khushee/Desktop/fit-track-microservices
node scripts/dev.js
```

Then open:

```text
http://127.0.0.1:4100
```

## Quick Demonstration Checklist

- **File Store**: log and save a workout, then click **Download Workout** to upload a PDF to File Store and immediately download the stored file.
- **Heart Rate Zone**: sign in, open **Heart Rate Zone**, submit the form, and view the returned zone and target-range calculations.
- **Target Muscle**: sign in, open **Target Muscle Exercises**, select a muscle and filters, and view the recommendation list.
- **Biometric Trends**: save at least two heart-rate records and one or more workouts, open **Biometric Trends**, and click **Analyze Trends** to display the returned metrics and chart data.

## UML Sequence Diagram

The communication pipe is also shown in [mermaid.md](mermaid.md).

```mermaid
sequenceDiagram
    actor User
    participant Browser as FitTrack Browser UI
    participant Main as Main Program / API Gateway<br/>localhost:4100
    participant HR as Heart Rate Zone MS<br/>localhost:8010
    participant TM as Target Muscle Exercise MS<br/>localhost:8020
    participant BT as Biometric Trends MS<br/>localhost:8030
    participant FS as File Store MS<br/>localhost:8003

    User->>Browser: Use a FitTrack feature
    Browser->>Main: Request via /api/* route
    Main->>HR: HTTP request for heart-rate analysis
    Main->>TM: HTTP request for target-muscle recommendations
    Main->>BT: HTTP request for biometric trends
    Main->>FS: HTTP request for file upload/download
    HR-->>Main: JSON response
    TM-->>Main: JSON response
    BT-->>Main: JSON response + SVG chart data
    FS-->>Main: JSON metadata or file bytes
    Main-->>Browser: Forwarded response
```
