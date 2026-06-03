// Name: Kaia Bahar
// Course: CS361 (Software Eng I)
// Assignment: Assignment 9: Big Pool Implementation, Integration (Milestone #3) [Portfolio]
// Description: FitTrack app workout microservice, which handles workout-related data, including saving workouts, 
//              deleting workouts, editing existing workouts, and also listing the saved workouts. This microservice
//              also validates that the required workout logger fields (exercise type, duration, and intensity) have 
//              been input by the user.



import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { notFound, readJson, sendJson } from "./http-utils.js";

const PORT = Number(process.env.WORKOUT_PORT || 4102);
const HOST = process.env.HOST || "127.0.0.1";
const workouts = new Map();
const heartRateRecords = new Map();

function normalizeOptionalNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

function normalizeCardio(cardio) {
  if (!cardio || typeof cardio !== "object") return null;

  const normalized = {
    steps: normalizeOptionalNumber(cardio.steps),
    distance_miles: normalizeOptionalNumber(cardio.distance_miles),
    pace_mph: normalizeOptionalNumber(cardio.pace_mph)
  };

  const hasCardioData = Object.values(normalized).some((value) => value !== null);
  return hasCardioData ? normalized : null;
}

function validateCardio(cardio) {
  if (cardio === null) return "";
  if (cardio.steps !== null && (!Number.isInteger(cardio.steps) || cardio.steps < 0)) {
    return "Cardio steps must be a whole number of 0 or greater.";
  }
  if (cardio.distance_miles !== null && (!Number.isFinite(cardio.distance_miles) || cardio.distance_miles < 0)) {
    return "Cardio distance must be 0 miles or greater.";
  }
  if (cardio.pace_mph !== null && (!Number.isFinite(cardio.pace_mph) || cardio.pace_mph < 0)) {
    return "Cardio pace must be 0 mph or greater.";
  }
  return "";
}

function validateWorkout(workout) {
  if (!workout.type?.trim()) return "Exercise type is required.";
  if (!workout.duration?.trim()) return "Duration is required.";
  if (!workout.intensity?.trim()) return "Intensity is required.";
  const cardioError = validateCardio(normalizeCardio(workout.cardio));
  if (cardioError) return cardioError;
  return "";
}

const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") return sendJson(res, 204, {});

  try {
    if (req.method === "GET" && req.url === "/workouts") {
      return sendJson(res, 200, { workouts: [...workouts.values()] });
    }

    if (req.method === "GET" && req.url === "/workouts/heart-rate-records") {
      return sendJson(res, 200, { heart_rate_records: [...heartRateRecords.values()] });
    }

    if (req.method === "POST" && req.url === "/workouts") {
      const payload = await readJson(req);
      const error = validateWorkout(payload);
      if (error) return sendJson(res, 400, { error });

      const workout = {
        id: randomUUID(),
        type: payload.type.trim(),
        duration: payload.duration.trim(),
        intensity: payload.intensity,
        exercises: Array.isArray(payload.exercises) ? payload.exercises : [],
        cardio: normalizeCardio(payload.cardio),
        savedAt: new Date().toISOString()
      };
      workouts.set(workout.id, workout);
      return sendJson(res, 201, { workout, message: "Workout saved." });
    }

    if (req.method === "POST" && req.url === "/workouts/heart-rate-records") {
      const payload = await readJson(req);
      if (!Number.isFinite(payload.average_heart_rate)) {
        return sendJson(res, 400, { error: "Average heart rate is required." });
      }

      const record = {
        id: randomUUID(),
        date: payload.date || new Date().toISOString().slice(0, 10),
        duration_mins: Number.isFinite(payload.duration_mins) ? payload.duration_mins : null,
        average_heart_rate: payload.average_heart_rate,
        workout_type: payload.workout_type || "Workout",
        zone: payload.zone || "",
        intensity: payload.intensity || "",
        percent_of_heart_rate_reserve: payload.percent_of_heart_rate_reserve ?? null,
        percent_of_max: payload.percent_of_max ?? null,
        target_min_bpm: payload.target_min_bpm ?? null,
        target_max_bpm: payload.target_max_bpm ?? null,
        savedAt: new Date().toISOString()
      };
      heartRateRecords.set(record.id, record);
      return sendJson(res, 201, { heart_rate_record: record, message: "Average heart rate saved for trend analysis." });
    }

    const match = req.url?.match(/^\/workouts\/([^/]+)$/);
    if (match && req.method === "PUT") {
      const id = match[1];
      if (!workouts.has(id)) return sendJson(res, 404, { error: "Workout not found." });
      const payload = await readJson(req);
      const error = validateWorkout(payload);
      if (error) return sendJson(res, 400, { error });
      const workout = {
        id,
        type: payload.type.trim(),
        duration: payload.duration.trim(),
        intensity: payload.intensity,
        exercises: Array.isArray(payload.exercises) ? payload.exercises : [],
        cardio: normalizeCardio(payload.cardio),
        savedAt: workouts.get(id).savedAt,
        updatedAt: new Date().toISOString()
      };
      workouts.set(id, workout);
      return sendJson(res, 200, { workout, message: "Workout updated." });
    }

    if (match && req.method === "DELETE") {
      const deleted = workouts.delete(match[1]);
      return sendJson(res, deleted ? 200 : 404, deleted ? { message: "Workout deleted." } : { error: "Workout not found." });
    }

    return notFound(res);
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Workout service listening on http://${HOST}:${PORT}`);
});
