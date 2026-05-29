# FitTrack Microservice Communication UML

This UML sequence diagram shows the communication pipe between the FitTrack Main Program and the currently integrated external microservices. The Main Program communicates with the Heart Rate Zone and File Store microservices through HTTP requests and responses. It does not directly import their files or call their internal functions.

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
