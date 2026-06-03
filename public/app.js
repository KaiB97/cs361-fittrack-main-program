const screens = [...document.querySelectorAll(".screen")];
const navButtons = [...document.querySelectorAll("nav button[data-view]")];
const exerciseRows = document.querySelector("#exerciseRows");
const exerciseCount = document.querySelector("#exerciseCount");
const createStatus = document.querySelector("#createStatus");
const signinStatus = document.querySelector("#signinStatus");
const workoutStatus = document.querySelector("#workoutStatus");
const heartRateStatus = document.querySelector("#heartRateStatus");
const targetExerciseStatus = document.querySelector("#targetExerciseStatus");
const biometricTrendStatus = document.querySelector("#biometricTrendStatus");
const confirmStatus = document.querySelector("#confirmStatus");
const deleteDialog = document.querySelector("#deleteDialog");
const homeUserName = document.querySelector("#homeUserName");
const privateViews = new Set(["home", "workout", "heartRate", "targetMuscleExercises", "biometricTrends", "confirm"]);

let currentUser = null;
let sessionToken = "";
let lastWorkout = null;
let lastHeartRateRecordDraft = null;
let lastTargetExerciseResult = null;
let lastBiometricTrendSummary = null;
let lastCardioTrendSummary = null;
let editingWorkout = false;
let signinErrorTimer = null;

const starterExercises = [
  ["Leg extension", "Quads", "3 x 10", "40lbs"],
  ["Deadlifts", "Hamstrings", "4 x 15", "95lbs"],
  ["Squats", "Quads", "4 x 15", "115lbs"],
  ["Hamstring curl", "Hamstrings", "4 x 10", "40lbs"]
];

const muscleColors = {
  Quads: "#f8d3df",
  Hamstrings: "#9a5278",
  Chest: "#b82bb8",
  Back: "#3f7758",
  Shoulders: "#7462b6",
  Core: "#92552e",
  "Full Body": "#5d6f78",
  Glutes: "#3b70a6",
  Calves: "#b27a2c",
  "Biceps & Triceps": "#3d6f9f"
};

const muscleTextColors = {
  Quads: "#151515"
};

const muscleColorAliases = {
  quads: "Quads",
  quadriceps: "Quads",
  hamstring: "Hamstrings",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  core: "Core",
  biceps: "Biceps & Triceps",
  triceps: "Biceps & Triceps",
  calves: "Calves"
};

function muscleColor(value) {
  const normalized = String(value || "").trim().toLowerCase();
  const colorKey = muscleColorAliases[normalized] || value;
  return muscleColors[colorKey] || "#9a5278";
}

function muscleTextColor(value) {
  const normalized = String(value || "").trim().toLowerCase();
  const colorKey = muscleColorAliases[normalized] || value;
  return muscleTextColors[colorKey] || "#fff";
}

function applyMuscleColor(element, value) {
  element.style.setProperty("--muscle-color", muscleColor(value));
  element.style.setProperty("--muscle-text-color", muscleTextColor(value));
}

function updateTargetMuscleColor() {
  const targetMuscle = document.querySelector("#targetMuscle");
  applyMuscleColor(targetMuscle, targetMuscle.value);
}

function updateTargetExerciseMuscleColor() {
  const targetMuscle = document.querySelector("#targetExerciseMuscle");
  targetMuscle.style.setProperty("--target-muscle-color", targetMuscle.value ? muscleColor(targetMuscle.value) : "var(--form-bg)");
  targetMuscle.style.setProperty("--target-muscle-text-color", targetMuscle.value ? muscleTextColor(targetMuscle.value) : "#fff");
}

function updateHomeGreeting() {
  homeUserName.textContent = currentUser?.name || "athlete";
}

function setView(view) {
  if (privateViews.has(view) && !sessionToken) {
    setStatus(signinStatus, "Please sign in before using private workout features.", true);
    view = "signin";
  }

  if (view === "home") updateHomeGreeting();
  if (view === "biometricTrends") loadBiometricTrends();
  screens.forEach((screen) => screen.classList.toggle("active", screen.id === view));
  navButtons.forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  document.querySelectorAll(".private-nav").forEach((item) => {
    item.hidden = !sessionToken;
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setStatus(node, message, isError = false) {
  node.textContent = message;
  node.classList.toggle("error", isError);
}

function createInlineLink(label, view) {
  const link = document.createElement("button");
  link.type = "button";
  link.className = "inline-link";
  link.dataset.view = view;
  link.textContent = label;
  return link;
}

function setCreateAccountError(message) {
  createStatus.replaceChildren();
  createStatus.classList.add("error");

  if (message === "An account exists with this E-mail.") {
    createStatus.append("Error! An account exists with this E-mail. Already have an account? Please ");
    createStatus.append(createInlineLink("Sign-In", "signin"), ".");
    return;
  }

  createStatus.textContent = `Error! ${message}`;
}

function setSigninError(message) {
  clearTimeout(signinErrorTimer);
  signinStatus.classList.remove("shake-error");
  setStatus(signinStatus, "", true);

  signinErrorTimer = setTimeout(() => {
    setStatus(signinStatus, message, true);
    signinStatus.classList.add("shake-error");
  }, 500);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {})
    },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.message || payload.error || "Request failed.");
  return payload;
}

function toOptionalNumber(value) {
  return value === "" || value === null ? null : Number(value);
}

function formatNumber(value, digits = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "--";
  return Number.isInteger(number) ? String(number) : number.toFixed(digits);
}

function updateHeartRateResults(zoneResult, targetResult = null, recordDetails = {}) {
  const zoneData = zoneResult.data;
  const reservePercent = zoneData.percent_of_heart_rate_reserve;
  const displayPercent = reservePercent ?? zoneData.percent_of_max;
  const saveButton = document.querySelector("#saveHeartRateRecord");
  document.querySelector("#hrZone").textContent = zoneData.zone;
  document.querySelector("#hrIntensity").textContent = zoneData.intensity;
  document.querySelector("#hrPercentLabel").textContent = reservePercent === undefined ? "% of Max HR" : "% of HRR";
  document.querySelector("#hrPercent").textContent = `${displayPercent}%`;
  document.querySelector("#hrMax").textContent = `${zoneData.estimated_max_heart_rate} bpm`;
  document.querySelector("#hrMessage").textContent = zoneData.message;

  if (targetResult?.data) {
    const targetData = targetResult.data;
    document.querySelector("#hrTargetRange").textContent = `${targetData.target_min_bpm}-${targetData.target_max_bpm} bpm`;
    document.querySelector("#hrTargetMessage").textContent = targetData.message;
  } else {
    document.querySelector("#hrTargetRange").textContent = "Optional";
    document.querySelector("#hrTargetMessage").textContent = "Add resting heart rate and target intensity to calculate a training range.";
  }

  lastHeartRateRecordDraft = {
    average_heart_rate: zoneData.average_heart_rate,
    date: new Date().toISOString().slice(0, 10),
    duration_mins: recordDetails.duration_mins,
    workout_type: zoneData.workout_type || "Workout",
    zone: zoneData.zone,
    intensity: zoneData.intensity,
    percent_of_heart_rate_reserve: reservePercent ?? null,
    percent_of_max: zoneData.percent_of_max,
    target_min_bpm: targetResult?.data?.target_min_bpm ?? null,
    target_max_bpm: targetResult?.data?.target_max_bpm ?? null
  };
  saveButton.disabled = false;
  saveButton.textContent = "Save Average HR";
}

function renderExerciseRecommendations(payload) {
  const message = document.querySelector("#targetExerciseMessage");
  const list = document.querySelector("#recommendationList");
  const recommendations = payload.data?.recommendations || [];

  message.textContent = payload.message;
  list.replaceChildren();

  if (recommendations.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-recommendations";
    empty.textContent = "Try removing one filter or choosing a different equipment category.";
    list.append(empty);
    return;
  }

  recommendations.forEach((exercise) => {
    const card = document.createElement("article");
    card.className = "recommendation-card";
    card.style.setProperty("--recommendation-muscle-color", muscleColor(exercise.primary_muscle));
    card.style.setProperty("--recommendation-muscle-text-color", muscleTextColor(exercise.primary_muscle));
    card.innerHTML = `
      <div>
        <h4>${escapeHtml(exercise.exercise_name)}</h4>
        <span>${escapeHtml(exercise.primary_muscle)}</span>
      </div>
      <dl>
        <div><dt>Equipment</dt><dd>${escapeHtml(formatExerciseValue(exercise.equipment))}</dd></div>
        <div><dt>Difficulty</dt><dd>${escapeHtml(formatExerciseValue(exercise.difficulty))}</dd></div>
      </dl>
      <p>${escapeHtml(exercise.reason)}</p>
    `;
    list.append(card);
  });
}

function formatExerciseValue(value = "") {
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatWorkoutDate(value) {
  const date = value ? new Date(value) : new Date();
  return date.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
}

function workoutSummaryFilename(workout) {
  const datePart = new Date(workout.savedAt || Date.now()).toISOString().slice(0, 10);
  return `fittrack-workout-summary-${datePart}.pdf`;
}

function primaryMuscle(workout) {
  const counts = new Map();
  for (const exercise of workout.exercises || []) {
    const muscle = exercise.muscle?.trim();
    if (muscle) counts.set(muscle, (counts.get(muscle) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || workout.type || "Workout";
}

function escapePdfText(value = "") {
  return String(value)
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}

function truncateText(value, limit = 24) {
  const text = String(value || "");
  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
}

function wrapText(value, limit = 70, maxLines = 2) {
  const words = String(value || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    const nextLine = line ? `${line} ${word}` : word;
    if (nextLine.length > limit) {
      if (line) lines.push(line);
      line = word;
    } else {
      line = nextLine;
    }

    if (lines.length === maxLines) break;
  }

  if (line && lines.length < maxLines) lines.push(line);
  if (words.join(" ").length > lines.join(" ").length && lines.length) {
    lines[lines.length - 1] = truncateText(lines[lines.length - 1], Math.max(8, limit - 3));
  }

  return lines;
}

function pdfText(text, x, y, size = 16, color = "1 1 1", font = "F1") {
  return `${color} rg BT /${font} ${size} Tf ${x} ${y} Td (${escapePdfText(text)}) Tj ET\n`;
}

function pdfRect(x, y, width, height, color, stroke = false) {
  return `${color} ${stroke ? "RG" : "rg"} ${x} ${y} ${width} ${height} re ${stroke ? "S" : "f"}\n`;
}

function hexToPdfRgb(hex) {
  const clean = String(hex || "#9a5278").replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function buildPdfDocument(content) {
  return buildPdfDocumentPages([content]);
}

function buildPdfDocumentPages(contents) {
  const pageCount = contents.length;
  const pageObjectNumbers = Array.from({ length: pageCount }, (_, index) => 3 + index);
  const contentObjectNumbers = Array.from({ length: pageCount }, (_, index) => 3 + pageCount + index);
  const fontRegularObject = 3 + pageCount * 2;
  const fontBoldObject = fontRegularObject + 1;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageObjectNumbers.map((number) => `${number} 0 R`).join(" ")}] /Count ${pageCount} >>`
  ];

  contents.forEach((_, index) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 ${fontRegularObject} 0 R /F2 ${fontBoldObject} 0 R >> >> /Contents ${contentObjectNumbers[index]} 0 R >>`);
  });

  contents.forEach((content) => {
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
  });

  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

function buildWorkoutSummaryPdf(workout) {
  const exercises = workout.exercises?.length ? workout.exercises : [{ name: "No exercises entered", muscle: "", setsReps: "", weight: "" }];
  const muscle = primaryMuscle(workout);
  let content = "";

  content += pdfRect(0, 0, 842, 595, "0.02 0.02 0.02");
  content += pdfRect(35, 50, 772, 495, "0.09 0.09 0.09");
  content += pdfRect(35, 50, 772, 495, "0.94 0.94 0.94", true);
  content += pdfRect(70, 505, 170, 24, "0.63 0.32 0.47");
  content += pdfText(truncateText(muscle, 22), 80, 512, 15, "1 1 1", "F2");
  content += pdfText(`Exercises: ${exercises.length}`, 280, 512, 15, "0.72 0.72 0.72", "F2");
  content += pdfText(`Duration: ${workout.duration || "N/A"}`, 430, 512, 15, "0.72 0.72 0.72", "F2");
  content += pdfText(`Intensity: ${workout.intensity || "N/A"}`, 600, 512, 15, "0.72 0.72 0.72", "F2");

  const columns = [70, 300, 480, 640];
  const widths = [230, 180, 160, 130];
  const headers = ["Exercise Name", "Muscle Group", "Sets x Reps", "Weight"];
  content += pdfText(headers[0], columns[0], 465, 17, "0.74 0.74 0.74", "F2");
  content += pdfText(headers[1], columns[1], 465, 17, "0.74 0.74 0.74", "F2");
  content += pdfText(headers[2], columns[2], 465, 17, "0.74 0.74 0.74", "F2");
  content += pdfText(headers[3], columns[3], 465, 17, "0.74 0.74 0.74", "F2");

  let y = 430;
  exercises.slice(0, 8).forEach((exercise) => {
    content += pdfRect(55, y - 10, 730, 1, "0.18 0.18 0.18");
    content += pdfText(truncateText(exercise.name, 28), columns[0], y, 16, "0.95 0.95 0.95", "F2");
    content += pdfRect(columns[1], y - 8, 150, 22, "0.63 0.32 0.47");
    content += pdfText(truncateText(exercise.muscle || muscle, 18), columns[1] + 8, y - 2, 14, "1 1 1", "F2");
    content += pdfText(truncateText(exercise.setsReps, 16), columns[2], y, 16, "0.95 0.95 0.95", "F2");
    content += pdfText(truncateText(exercise.weight, 12), columns[3], y, 16, "0.95 0.95 0.95", "F2");
    widths.slice(1).forEach((_, index) => {
      content += pdfRect(columns[index + 1] - 14, y - 48, 1, 52, "0.18 0.18 0.18");
    });
    y -= 46;
  });

  content += pdfRect(55, y - 10, 730, 1, "0.18 0.18 0.18");
  content += pdfText(formatWorkoutDate(workout.savedAt), 680, 72, 14, "0.72 0.72 0.72", "F2");
  return buildPdfDocument(content);
}

function targetExerciseFilename(result) {
  const target = result.data?.target_muscle || "target-muscle";
  const datePart = new Date().toISOString().slice(0, 10);
  return `fittrack-${target}-exercise-recommendations-${datePart}.pdf`;
}

function buildTargetExercisePdf(result) {
  const target = result.data?.target_muscle || "Target Muscle";
  const filters = result.data?.filters || {};
  const recommendations = result.data?.recommendations || [];
  const accent = hexToPdfRgb(muscleColor(target));
  const pages = [];
  const perPage = 3;

  for (let pageIndex = 0; pageIndex < Math.max(1, Math.ceil(recommendations.length / perPage)); pageIndex += 1) {
    const pageRecommendations = recommendations.slice(pageIndex * perPage, pageIndex * perPage + perPage);
    let content = "";

    content += pdfRect(0, 0, 842, 595, "0.02 0.02 0.02");
    content += pdfRect(35, 50, 772, 495, "0.09 0.09 0.09");
    content += pdfRect(35, 50, 772, 495, "0.94 0.94 0.94", true);
    content += pdfRect(70, 505, 235, 24, accent);
    content += pdfText(`${formatExerciseValue(target)} Recommendations`, 80, 512, 15, "1 1 1", "F2");
    content += pdfText(`Count: ${recommendations.length}`, 335, 512, 15, "0.72 0.72 0.72", "F2");
    content += pdfText(`Equipment: ${filters.equipment ? formatExerciseValue(filters.equipment) : "Any"}`, 455, 512, 15, "0.72 0.72 0.72", "F2");
    content += pdfText(`Difficulty: ${filters.difficulty ? formatExerciseValue(filters.difficulty) : "Any"}`, 635, 512, 15, "0.72 0.72 0.72", "F2");

    content += pdfText("Exercise", 70, 465, 15, "0.74 0.74 0.74", "F2");
    content += pdfText("Muscle", 300, 465, 15, "0.74 0.74 0.74", "F2");
    content += pdfText("Equipment", 430, 465, 15, "0.74 0.74 0.74", "F2");
    content += pdfText("Difficulty", 575, 465, 15, "0.74 0.74 0.74", "F2");
    let y = 388;
    pageRecommendations.forEach((exercise) => {
      content += pdfRect(55, y + 54, 730, 1, "0.18 0.18 0.18");
      content += pdfText(truncateText(exercise.exercise_name, 30), 70, y + 32, 14, "0.95 0.95 0.95", "F2");
      content += pdfRect(300, y + 23, 110, 20, accent);
      content += pdfText(truncateText(formatExerciseValue(exercise.primary_muscle), 13), 307, y + 29, 12, "1 1 1", "F2");
      content += pdfText(truncateText(formatExerciseValue(exercise.equipment), 17), 430, y + 32, 13, "0.95 0.95 0.95", "F2");
      content += pdfText(truncateText(formatExerciseValue(exercise.difficulty), 16), 575, y + 32, 13, "0.95 0.95 0.95", "F2");
      content += pdfText("Reason", 70, y + 8, 12, "0.74 0.74 0.74", "F2");

      wrapText(exercise.reason, 112, 2).forEach((line, index) => {
        content += pdfText(line, 70, y - 9 - index * 15, 11, "0.9 0.9 0.9");
      });
      content += pdfRect(55, y - 34, 730, 1, "0.18 0.18 0.18");
      y -= 106;
    });
    content += pdfText(formatWorkoutDate(new Date().toISOString()), 70, 72, 14, "0.72 0.72 0.72", "F2");
    content += pdfText(`Page ${pageIndex + 1} of ${Math.max(1, Math.ceil(recommendations.length / perPage))}`, 680, 72, 14, "0.72 0.72 0.72", "F2");
    pages.push(content);
  }

  return buildPdfDocumentPages(pages);
}

async function downloadWorkoutSummary() {
  if (!lastWorkout) return;

  setStatus(confirmStatus, "Creating workout summary file...");
  const filename = workoutSummaryFilename(lastWorkout);
  const summaryFile = new File([buildWorkoutSummaryPdf(lastWorkout)], filename, { type: "application/pdf" });
  const formData = new FormData();
  formData.append("file", summaryFile);
  formData.append("owner_id", currentUser?.id || "FitTrackUser");
  formData.append("source_app", "FitTrack");
  formData.append("category", "workout_summary");
  formData.append("description", "FitTrack saved workout summary");
  formData.append("related_entity_type", "workout_log");
  formData.append("related_entity_id", lastWorkout.id);

  const uploadResponse = await fetch("/api/file-store/files", {
    method: "POST",
    headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
    body: formData
  });
  const uploadPayload = await uploadResponse.json();
  if (!uploadResponse.ok) throw new Error(uploadPayload.message || uploadPayload.error || "File Store upload failed.");

  const file = uploadPayload.data.file || uploadPayload.data.existing_file;
  const downloadResponse = await fetch(`/api/file-store/files/${file.file_id}?disposition=attachment`, {
    headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}
  });
  if (!downloadResponse.ok) throw new Error("File Store download failed.");

  const blob = await downloadResponse.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file.filename || filename;
  link.click();
  URL.revokeObjectURL(link.href);
  setStatus(confirmStatus, "Workout summary downloaded from File Store.");
}

async function downloadTargetExerciseRecommendations() {
  const recommendations = lastTargetExerciseResult?.data?.recommendations || [];
  if (!recommendations.length) {
    setStatus(targetExerciseStatus, "Find exercises before downloading a PDF.", true);
    return;
  }

  setStatus(targetExerciseStatus, "Creating exercise recommendation PDF...");
  const filename = targetExerciseFilename(lastTargetExerciseResult);
  const exerciseFile = new File([buildTargetExercisePdf(lastTargetExerciseResult)], filename, { type: "application/pdf" });
  const formData = new FormData();
  formData.append("file", exerciseFile);
  formData.append("owner_id", currentUser?.id || "FitTrackUser");
  formData.append("source_app", "FitTrack");
  formData.append("category", "exercise_recommendations");
  formData.append("description", "FitTrack target muscle exercise recommendations");
  formData.append("related_entity_type", "target_muscle");
  formData.append("related_entity_id", lastTargetExerciseResult.data.target_muscle);

  const uploadResponse = await fetch("/api/file-store/files", {
    method: "POST",
    headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
    body: formData
  });
  const uploadPayload = await uploadResponse.json();
  if (!uploadResponse.ok) throw new Error(uploadPayload.message || uploadPayload.error || "File Store upload failed.");

  const file = uploadPayload.data.file || uploadPayload.data.existing_file;
  const downloadResponse = await fetch(`/api/file-store/files/${file.file_id}?disposition=attachment`, {
    headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}
  });
  if (!downloadResponse.ok) throw new Error("File Store download failed.");

  const blob = await downloadResponse.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = file.filename || filename;
  link.click();
  URL.revokeObjectURL(link.href);
  setStatus(targetExerciseStatus, "Exercise recommendations downloaded from File Store.");
}

async function saveHeartRateRecord() {
  if (!lastHeartRateRecordDraft) return;

  const saveButton = document.querySelector("#saveHeartRateRecord");
  saveButton.disabled = true;
  setStatus(heartRateStatus, "Saving average heart rate for trend analysis...");
  try {
    await request("/api/workouts/heart-rate-records", {
      method: "POST",
      body: JSON.stringify(lastHeartRateRecordDraft)
    });
    saveButton.textContent = "Average HR Saved";
    setStatus(heartRateStatus, "Average heart rate saved for future biometric trends.");
  } catch (error) {
    saveButton.disabled = false;
    setStatus(heartRateStatus, error.message, true);
  }
}

function biometricRecordsFromSaved(records = []) {
  return records
    .map((record) => ({
      date: record.date || String(record.savedAt || "").slice(0, 10),
      duration_mins: Number(record.duration_mins),
      average_heart_rate: Number(record.average_heart_rate),
      workout_type: record.workout_type || "Workout"
    }))
    .filter((record) => record.date && record.duration_mins > 0 && record.average_heart_rate > 0);
}

function parseDurationMinutes(value) {
  const match = String(value || "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function collectCardioData(formData) {
  const cardio = {
    steps: toOptionalNumber(formData.cardio_steps),
    distance_miles: toOptionalNumber(formData.cardio_distance_miles),
    pace_mph: toOptionalNumber(formData.cardio_pace_mph)
  };

  const hasCardioData = Object.values(cardio).some((value) => value !== null);
  if (!hasCardioData) return null;

  if (cardio.steps !== null && (!Number.isInteger(cardio.steps) || cardio.steps < 0)) {
    throw new Error("Cardio steps must be a whole number of 0 or greater.");
  }
  if (cardio.distance_miles !== null && (!Number.isFinite(cardio.distance_miles) || cardio.distance_miles < 0)) {
    throw new Error("Cardio distance must be 0 miles or greater.");
  }
  if (cardio.pace_mph !== null && (!Number.isFinite(cardio.pace_mph) || cardio.pace_mph < 0)) {
    throw new Error("Cardio pace must be 0 mph or greater.");
  }

  return cardio;
}

function cardioRecordsFromSavedWorkouts(workouts = []) {
  return workouts
    .map((workout) => {
      const cardio = workout.cardio || {};
      const steps = cardio.steps === null || cardio.steps === undefined ? null : Number(cardio.steps);
      return {
        date: String(workout.savedAt || workout.updatedAt || new Date().toISOString()).slice(0, 10),
        duration_mins: parseDurationMinutes(workout.duration),
        workout_type: workout.type || "Workout",
        steps,
        distance_miles: cardio.distance_miles === null || cardio.distance_miles === undefined ? null : Number(cardio.distance_miles),
        pace_mph: cardio.pace_mph === null || cardio.pace_mph === undefined ? null : Number(cardio.pace_mph)
      };
    })
    .filter((record) => record.date && record.duration_mins > 0 && Number.isFinite(record.steps) && record.steps >= 0);
}

function renderChart(frame, svg) {
  frame.replaceChildren();
  if (!svg) {
    frame.textContent = "Chart was not generated.";
    return;
  }
  const wrapper = document.createElement("div");
  wrapper.className = "chart-svg-wrapper";
  wrapper.innerHTML = svg;
  frame.append(wrapper);
}

function setActiveBiometricPanel(panelId) {
  document.querySelectorAll(".biometric-chart-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === panelId);
  });

  document.querySelectorAll(".biometric-tabbar button").forEach((button) => {
    const isActive = button.dataset.trendPanel === panelId;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  updateBiometricHero(panelId);
}

function updateBiometricHero(panelId = "heartRateTrendPanel") {
  const label = document.querySelector("#trendHeroLabel");
  const value = document.querySelector("#trendHeroValue");
  const meta = document.querySelector("#trendHeroMeta");
  const data = lastBiometricTrendSummary;

  if (panelId === "cardioTrendPanel") {
    const cardio = lastCardioTrendSummary;
    label.textContent = "Steps";
    value.textContent = cardio?.latest_cardio ? formatNumber(cardio.latest_cardio.steps, 0) : "--";
    meta.textContent = cardio
      ? "recent cardio workout"
      : "Save cardio details in the workout logger.";
    return;
  }

  if (!data) {
    label.textContent = "Avg Heart Rate";
    value.textContent = "--";
    meta.textContent = "Save records to generate biometric trends.";
    return;
  }

  if (panelId === "durationTrendPanel") {
    label.textContent = "Avg Duration";
    value.textContent = `${data.average_duration_mins}`;
    meta.textContent = `minutes across ${data.workout_count} saved workouts`;
    return;
  }

  if (panelId === "workoutTrendPanel") {
    label.textContent = "Workouts";
    value.textContent = data.workout_count;
    meta.textContent = "total saved workouts used in the breakdown";
    return;
  }

  label.textContent = "Avg Heart Rate";
  value.textContent = `${data.average_heart_rate}`;
  meta.textContent = `bpm average, max saved average ${data.max_average_heart_rate} bpm`;
}

function renderTrendSummary(payload) {
  const data = payload.data;
  lastBiometricTrendSummary = data;
  document.querySelector("#biometricTrendMessage").textContent = payload.message;
  document.querySelector("#trendWorkoutCount").textContent = data.workout_count;
  document.querySelector("#trendAvgDuration").textContent = `${data.average_duration_mins} mins`;
  document.querySelector("#trendAvgHeartRate").textContent = `${data.average_heart_rate} bpm`;
  document.querySelector("#trendMaxHeartRate").textContent = `${data.max_average_heart_rate} bpm`;
  const activeButton = document.querySelector(".biometric-tabbar button.active");
  updateBiometricHero(activeButton?.dataset.trendPanel || "heartRateTrendPanel");
  renderChart(document.querySelector("#barChartFrame"), data.chart_svg);
}

function renderHeartRateTrend(payload) {
  renderChart(document.querySelector("#heartRateTrendFrame"), payload.data?.chart_svg);
}

function renderTrainingBreakdown(payload) {
  const data = payload.data;
  const list = document.querySelector("#trainingBreakdownList");
  document.querySelector("#trainingBreakdownMessage").textContent = payload.message;
  list.replaceChildren();

  Object.entries(data.training_type_breakdown).forEach(([workoutType, percentage]) => {
    const row = document.createElement("div");
    row.className = "breakdown-row";
    row.innerHTML = `<span>${escapeHtml(workoutType)}</span><strong>${percentage}%</strong>`;
    list.append(row);
  });

  renderChart(document.querySelector("#pieChartFrame"), data.chart_svg);
}

function renderCardioSummary(payload) {
  const data = payload.data;
  const latest = data.latest_cardio;
  lastCardioTrendSummary = data;

  document.querySelector("#cardioCalories").textContent = `${formatNumber(latest.calories_burned)} cal`;
  document.querySelector("#cardioDistance").textContent = latest.distance_miles === null ? "--" : `${formatNumber(latest.distance_miles, 2)} mi`;
  document.querySelector("#cardioPace").textContent = latest.pace_mph === null ? "--" : `${formatNumber(latest.pace_mph)} mph`;
  document.querySelector("#cardioDuration").textContent = `${formatNumber(latest.duration_mins)} mins`;
  renderChart(document.querySelector("#cardioTrendFrame"), data.chart_svg);

  const activeButton = document.querySelector(".biometric-tabbar button.active");
  updateBiometricHero(activeButton?.dataset.trendPanel || "heartRateTrendPanel");
}

async function loadBiometricTrends() {
  if (!sessionToken) return;

  setStatus(biometricTrendStatus, "Loading saved workout and biometric records...");
  try {
    const [saved, workoutStore] = await Promise.all([
      request("/api/workouts/heart-rate-records"),
      request("/api/workouts")
    ]);
    const records = biometricRecordsFromSaved(saved.heart_rate_records || []);
    const cardioRecords = cardioRecordsFromSavedWorkouts(workoutStore.workouts || []);
    let generated = false;

    if (records.length >= 2) {
      const summary = await request("/api/biometric-trends/summary", {
        method: "POST",
        body: JSON.stringify({ records, chart_type: "duration_by_workout_type" })
      });
      const heartRateTrend = await request("/api/biometric-trends/summary", {
        method: "POST",
        body: JSON.stringify({ records, chart_type: "heart_rate_trend" })
      });
      const breakdown = await request("/api/biometric-trends/training-breakdown", {
        method: "POST",
        body: JSON.stringify({ records, chart_type: "pie" })
      });

      renderTrendSummary(summary);
      renderHeartRateTrend(heartRateTrend);
      renderTrainingBreakdown(breakdown);
      generated = true;
    }

    if (cardioRecords.length > 0) {
      const cardioSummary = await request("/api/biometric-trends/cardio", {
        method: "POST",
        body: JSON.stringify({ records: cardioRecords, chart_type: "steps_trend" })
      });
      renderCardioSummary(cardioSummary);
      generated = true;
    } else {
      lastCardioTrendSummary = null;
      document.querySelector("#cardioCalories").textContent = "--";
      document.querySelector("#cardioDistance").textContent = "--";
      document.querySelector("#cardioPace").textContent = "--";
      document.querySelector("#cardioDuration").textContent = "--";
      document.querySelector("#cardioTrendFrame").textContent = "Save cardio details in the workout logger to generate a steps trendline.";
    }

    setStatus(
      biometricTrendStatus,
      generated ? "Biometric trends generated." : "Save cardio details or at least two heart-rate records before analyzing biometric trends.",
      !generated
    );
  } catch (error) {
    setStatus(biometricTrendStatus, error.message, true);
  }
}

function rowTemplate(values = ["", document.querySelector("#targetMuscle").value, "", ""]) {
  const row = document.createElement("div");
  row.className = "exercise-row";
  ["Exercise name", "Muscle group", "Sets x Reps", "Weight"].forEach((placeholder, index) => {
    const input = document.createElement("input");
    input.placeholder = placeholder;
    input.value = values[index] || "";
    if (index === 1) {
      input.className = "muscle-pill";
      applyMuscleColor(input, input.value);
      input.addEventListener("input", () => applyMuscleColor(input, input.value));
    }
    row.append(input);
  });
  const removeButton = document.createElement("button");
  removeButton.className = "exercise-row-remove";
  removeButton.type = "button";
  removeButton.setAttribute("aria-label", "Remove exercise");
  removeButton.title = "Remove exercise";
  row.append(removeButton);
  return row;
}

function updateExerciseCount() {
  exerciseCount.textContent = String(exerciseRows.children.length);
}

function resetExercises(rows = starterExercises) {
  exerciseRows.replaceChildren(...rows.map((row) => rowTemplate(row)));
  updateExerciseCount();
}

function collectExercises() {
  return [...exerciseRows.children]
    .map((row) => {
      const [name, muscle, setsReps, weight] = [...row.querySelectorAll("input")].map((input) => input.value.trim());
      return { name, muscle, setsReps, weight };
    })
    .filter((exercise) => Object.values(exercise).some(Boolean));
}

function removeExerciseRow(row) {
  if (exerciseRows.children.length <= 1) {
    row.replaceWith(rowTemplate());
  } else {
    row.remove();
  }
  updateExerciseCount();
}

function fillWorkoutForm(workout) {
  const form = document.querySelector("#workoutForm");
  form.elements.type.value = workout.type;
  form.elements.duration.value = workout.duration;
  form.elements.intensity.value = workout.intensity;
  form.elements.cardio_steps.value = workout.cardio?.steps ?? "";
  form.elements.cardio_distance_miles.value = workout.cardio?.distance_miles ?? "";
  form.elements.cardio_pace_mph.value = workout.cardio?.pace_mph ?? "";
  resetExercises(workout.exercises.map((exercise) => [exercise.name, exercise.muscle, exercise.setsReps, exercise.weight]));
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-view]");
  if (trigger) setView(trigger.dataset.view);
});

document.querySelector("#createForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  try {
    const payload = await request("/api/auth/accounts", { method: "POST", body: JSON.stringify(data) });
    setStatus(createStatus, `Success! ${payload.message} Sign in with the following link: Sign-In.`);
    form.reset();
    setTimeout(() => setView("signin"), 5000);
  } catch (error) {
    setCreateAccountError(error.message);
  }
});

document.querySelector("#signinForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const payload = await request("/api/auth/sessions", { method: "POST", body: JSON.stringify(data) });
    currentUser = payload.user;
    sessionToken = payload.token;
    setStatus(signinStatus, `Welcome back, ${currentUser.name}.`);
    setTimeout(() => setView("home"), 500);
  } catch (error) {
    setSigninError(error.message);
  }
});

document.querySelector("#workoutForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));

  try {
    data.exercises = collectExercises();
    data.cardio = collectCardioData(data);
    delete data.cardio_steps;
    delete data.cardio_distance_miles;
    delete data.cardio_pace_mph;

    const path = editingWorkout && lastWorkout ? `/api/workouts/${lastWorkout.id}` : "/api/workouts";
    const method = editingWorkout && lastWorkout ? "PUT" : "POST";
    const payload = await request(path, { method, body: JSON.stringify(data) });
    lastWorkout = payload.workout;
    editingWorkout = false;
    setStatus(workoutStatus, "");
    setView("confirm");
  } catch (error) {
    setStatus(workoutStatus, error.message, true);
  }
});

document.querySelector("#heartRateForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = Object.fromEntries(new FormData(form));
  const age = Number(formData.age);
  const averageHeartRate = Number(formData.average_heart_rate);
  const restingHeartRate = toOptionalNumber(formData.resting_heart_rate);
  const hasRestingHeartRate = Number.isFinite(restingHeartRate);
  const desiredIntensity = formData.desired_intensity;
  const saveButton = document.querySelector("#saveHeartRateRecord");
  saveButton.disabled = true;
  saveButton.textContent = "Save Average HR";
  lastHeartRateRecordDraft = null;

  const zonePayload = {
    age,
    average_heart_rate: averageHeartRate,
    workout_type: formData.workout_type?.trim()
  };
  if (hasRestingHeartRate) zonePayload.resting_heart_rate = restingHeartRate;

  try {
    setStatus(heartRateStatus, "Analyzing heart-rate data...");
    const zoneResult = await request("/api/heart-rate/zone", {
      method: "POST",
      body: JSON.stringify(zonePayload)
    });

    let targetResult = null;
    if (hasRestingHeartRate && desiredIntensity) {
      targetResult = await request("/api/heart-rate/target", {
        method: "POST",
        body: JSON.stringify({
          age,
          resting_heart_rate: restingHeartRate,
          desired_intensity: desiredIntensity
        })
      });
    }

      updateHeartRateResults(zoneResult, targetResult, {
        duration_mins: Number(formData.duration_mins)
      });
    setStatus(heartRateStatus, "Heart-rate analysis complete.");
  } catch (error) {
    setStatus(heartRateStatus, error.message, true);
  }
});

document.querySelector("#saveHeartRateRecord").addEventListener("click", saveHeartRateRecord);
document.querySelector("#analyzeBiometricTrends").addEventListener("click", loadBiometricTrends);
document.querySelectorAll(".biometric-tabbar button").forEach((button) => {
  button.addEventListener("click", () => setActiveBiometricPanel(button.dataset.trendPanel));
});

document.querySelector("#targetExerciseForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = Object.fromEntries(new FormData(form));
  const payload = {
    target_muscle: formData.target_muscle,
    equipment: formData.equipment || undefined,
    difficulty: formData.difficulty || undefined
  };

  try {
    setStatus(targetExerciseStatus, "Finding matching exercises...");
    const result = await request("/api/target-muscle/recommendations", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    lastTargetExerciseResult = result;
    renderExerciseRecommendations(result);
    setStatus(targetExerciseStatus, `Found ${result.data.count} recommendation${result.data.count === 1 ? "" : "s"}.`);
    document.querySelector("#downloadExercises").disabled = result.data.count === 0;
  } catch (error) {
    lastTargetExerciseResult = null;
    document.querySelector("#downloadExercises").disabled = true;
    document.querySelector("#recommendationList").replaceChildren();
    document.querySelector("#targetExerciseMessage").textContent = error.message;
    setStatus(targetExerciseStatus, error.message, true);
  }
});

document.querySelector("#targetExerciseMuscle").addEventListener("change", updateTargetExerciseMuscleColor);
document.querySelector("#downloadExercises").addEventListener("click", async () => {
  try {
    await downloadTargetExerciseRecommendations();
  } catch (error) {
    setStatus(targetExerciseStatus, error.message, true);
  }
});

document.querySelector("#addExercise").addEventListener("click", () => {
  exerciseRows.append(rowTemplate());
  updateExerciseCount();
});

document.querySelector("#targetMuscle").addEventListener("change", (event) => {
  updateTargetMuscleColor();
});

exerciseRows.addEventListener("click", (event) => {
  const removeButton = event.target.closest(".exercise-row-remove");
  if (!removeButton) return;
  removeExerciseRow(removeButton.closest(".exercise-row"));
});

document.querySelector("#instructionToggle").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const panel = document.querySelector(`#${button.getAttribute("aria-controls")}`);
  const isOpen = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!isOpen));
  panel.setAttribute("aria-hidden", String(isOpen));
});

document.querySelector("#deleteExercise").addEventListener("click", () => {
  if (exerciseRows.lastElementChild) exerciseRows.lastElementChild.remove();
  updateExerciseCount();
});

document.querySelector("#editWorkout").addEventListener("click", () => {
  if (lastWorkout) fillWorkoutForm(lastWorkout);
  editingWorkout = Boolean(lastWorkout);
  setView("workout");
});

document.querySelector("#deleteWorkout").addEventListener("click", () => {
  deleteDialog.showModal();
});

document.querySelector("#downloadWorkout").addEventListener("click", async () => {
  try {
    await downloadWorkoutSummary();
  } catch (error) {
    setStatus(confirmStatus, error.message, true);
  }
});

document.querySelector("#cancelDelete").addEventListener("click", () => {
  deleteDialog.close();
});

document.querySelector("#confirmDelete").addEventListener("click", async () => {
  if (lastWorkout) {
    await request(`/api/workouts/${lastWorkout.id}`, { method: "DELETE" });
  }
  lastWorkout = null;
  deleteDialog.close();
  resetExercises();
  document.querySelector("#workoutForm").reset();
  setView("home");
});

async function signOut() {
  if (sessionToken) {
    await request(`/api/auth/sessions/${sessionToken}`, { method: "DELETE" }).catch(() => {});
  }
  currentUser = null;
  sessionToken = "";
  lastWorkout = null;
  lastTargetExerciseResult = null;
  lastCardioTrendSummary = null;
  editingWorkout = false;
  setStatus(signinStatus, "Signed out. Please sign in to continue.");
  setView("welcome");
}

document.querySelector("#signOutButton").addEventListener("click", signOut);
document.querySelector("#homeSignOut").addEventListener("click", signOut);

resetExercises();
updateTargetMuscleColor();
updateTargetExerciseMuscleColor();
setView("welcome");
