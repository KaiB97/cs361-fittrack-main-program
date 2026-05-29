# FitTrack Microservice Web App

This is the portfolio for the Big Pool Implementation, Integration (Milestone #3)
Course: CS361 (Software Eng I)

## Architecture

- `api-gateway.js` serves the frontend and routes browser API calls.
- `services/auth-service.js` owns account creation and sign-in.
- `services/workout-service.js` owns workout creation, editing, listing, and deletion.
- The Heart Rate Zone microservice runs separately from this folder and is called through the gateway.
- The File Store microservice runs separately from this folder and stores downloadable workout summary files.
- `public/` contains the vanilla HTML, CSS, and JavaScript frontend.
- Private workout screens and workout APIs require a signed-in session token.

## Separate Running Processes

FitTrack is designed so the Main Program and microservices do not run as one combined program. They run as separate processes and communicate through HTTP requests and responses.

- Main Program / API Gateway: `api-gateway.js` on `http://127.0.0.1:4100`
- Auth microservice: `services/auth-service.js` on `http://127.0.0.1:4101`
- Workout microservice: `services/workout-service.js` on `http://127.0.0.1:4102`
- Heart Rate Zone microservice: `heart-rate-zone-service.py` on `http://127.0.0.1:8010`
- File Store microservice: `file-store-microservice.py` on `http://127.0.0.1:8003`

Running `node scripts/dev.js` starts the Main Program gateway, Auth microservice, and Workout microservice as separate Node child processes. The Heart Rate Zone and File Store microservices are started in separate terminals because they are separate Python services.

## Communication Pipe

The Main Program communicates with each microservice programmatically through HTTP. It does not import the Heart Rate Zone or File Store Python files, and it does not call their functions directly.

For the current integration:

- Heart Rate Zone: FitTrack sends JSON requests through the gateway to `POST /heart-rate/zone` and `POST /heart-rate/target`, then receives JSON responses with calculated heart-rate data.
- File Store: FitTrack creates a workout summary file, sends it as a `multipart/form-data` upload to `POST /files`, receives JSON metadata with a `file_id`, then sends `GET /files/{file_id}` to receive the stored file bytes for browser download.

The browser only calls the gateway:

- `POST /api/auth/accounts` -> Auth service `POST /accounts`
- `POST /api/auth/sessions` -> Auth service `POST /sessions`
- `POST /api/workouts` -> Workout service `POST /workouts`
- `PUT /api/workouts/:id` -> Workout service `PUT /workouts/:id`
- `DELETE /api/workouts/:id` -> Workout service `DELETE /workouts/:id`
- `POST /api/heart-rate/zone` -> Heart Rate Zone service `POST /heart-rate/zone`
- `POST /api/heart-rate/target` -> Heart Rate Zone service `POST /heart-rate/target`
- `POST /api/file-store/files` -> File Store service `POST /files`
- `GET /api/file-store/files/:file_id` -> File Store service `GET /files/:file_id`

The gateway validates private workout, heart-rate, and file-store requests against the Auth service before forwarding them to the correct microservice. Data is stored in memory for this prototype, which keeps the service boundaries clear without adding a database dependency.

## Security Behavior

- Passwords are stored as salted PBKDF2 hashes in the in-memory account store.
- Private workout pages and workout APIs require a valid signed-in session token.
- After 4 consecutive failed sign-in attempts, the account is locked for 20 minutes.
- During lockout, the app displays: "Your account has been temporarily locked for 20 minutes - please try again after 20 minutes."

## Run With External Microservices

The File Store, Heart Rate Zone, Target Muscle Exercise Recommendation, and Biometric Trends features require separate microservices to be running before using the FitTrack main program.

Open **Terminal 1** and start the File Store microservice:

```bash
cd /Users/khushee/Desktop/file-store-microservice
python3 file-store-microservice.py
```

You should see:

```text
File Store service listening on http://127.0.0.1:8003
```

Open **Terminal 2** and start the Heart Rate Zone microservice:

```bash
cd /Users/khushee/Desktop/heart-rate-zone-microservice
python3 heart-rate-zone-service.py
```

You should see:

```text
[heart rate] Heart Rate Zone service listening on http://127.0.0.1:8010
```

Then open **Terminal 3** and start the FitTrack main program app:

```bash
cd /Users/khushee/Desktop/fit-track-microservices
node scripts/dev.js
```

Then open:

```text
http://127.0.0.1:4100
```

To test File Store integration, log and save a workout, then click **Download Workout** on the save confirmation page. FitTrack creates a styled workout summary HTML file, uploads it to the File Store microservice, retrieves the saved file, and downloads it through the browser.

To test the integration, sign in, go to the Homescreen, click **Heart Rate Zone**, enter heart-rate data, and click **Analyze Heart Rate**. FitTrack sends the request through the API gateway to the Heart Rate Zone microservice and displays the returned zone and target heart-rate range.


## Prototype Coverage

- Welcome page with app benefits and free/fast signup messaging.
- Create account page with success, duplicate account, and password mismatch feedback.
- Sign-in page with incorrect credential feedback and backtracking.
- Private Home screen with the explicit workout logging path.
- Private Heart Rate Zone page that calls the Heart Rate Zone microservice for zone classification and target heart-rate range calculation.
- Private Log workout page with required workout type, duration, intensity, and optional exercise details.
- Private Save confirmation page with return home, log new workout, edit workout, delete workout confirmation, and File Store-backed workout summary download.

## UML Sequence Diagram

The communication pipe is shown in [mermaid.md](mermaid.md). The same diagram is included below for quick viewing in GitHub:

```mermaid
sequenceDiagram
    actor User
    participant Browser as FitTrack Browser UI
    participant Main as Main Program / API Gateway<br/>localhost:4100
    participant HR as Heart Rate Zone MS<br/>localhost:8010
    participant FS as File Store MS<br/>localhost:8003

    User->>Browser: Sign in and open private FitTrack screen

    rect rgb(30, 30, 30)
    Note over Browser,HR: Heart Rate Zone communication uses JSON over HTTP
    User->>Browser: Click Heart Rate Zone and submit heart-rate form
    Browser->>Main: POST /api/heart-rate/zone with JSON body
    Main->>HR: POST /heart-rate/zone with JSON body
    HR-->>Main: 200 JSON with zone, intensity, percent_of_max
    Main-->>Browser: JSON response from Heart Rate Zone MS
    Browser-->>User: Display calculated zone and workout intensity
    Browser->>Main: POST /api/heart-rate/target with JSON body
    Main->>HR: POST /heart-rate/target with age, resting HR, desired intensity
    HR-->>Main: 200 JSON with target_min_bpm and target_max_bpm
    Main-->>Browser: JSON target heart-rate response
    Browser-->>User: Display target heart-rate range
    end

    rect rgb(30, 30, 30)
    Note over Browser,FS: File Store communication uses multipart upload and file-byte download over HTTP
    User->>Browser: Save workout and click Download Workout
    Browser->>Browser: Build styled workout summary HTML file
    Browser->>Main: POST /api/file-store/files with multipart/form-data
    Main->>FS: POST /files with file, owner_id, source_app, related_entity_id
    FS-->>Main: 201 JSON with file_id, metadata, checksum
    Main-->>Browser: JSON upload response
    Browser->>Main: GET /api/file-store/files/{file_id}?disposition=attachment
    Main->>FS: GET /files/{file_id}?disposition=attachment
    FS-->>Main: 200 file bytes with metadata headers
    Main-->>Browser: File bytes and download headers
    Browser-->>User: Browser downloads workout summary file
    end
```
