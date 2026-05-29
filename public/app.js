const screens = [...document.querySelectorAll(".screen")];
const navButtons = [...document.querySelectorAll("nav button[data-view]")];
const exerciseRows = document.querySelector("#exerciseRows");
const exerciseCount = document.querySelector("#exerciseCount");
const createStatus = document.querySelector("#createStatus");
const signinStatus = document.querySelector("#signinStatus");
const workoutStatus = document.querySelector("#workoutStatus");
const heartRateStatus = document.querySelector("#heartRateStatus");
const confirmStatus = document.querySelector("#confirmStatus");
const deleteDialog = document.querySelector("#deleteDialog");
const homeUserName = document.querySelector("#homeUserName");
const privateViews = new Set(["home", "workout", "heartRate", "confirm"]);

let currentUser = null;
let sessionToken = "";
let lastWorkout = null;
let lastHeartRateRecordDraft = null;
let editingWorkout = false;
let signinErrorTimer = null;

const starterExercises = [
  ["Leg extension", "Quads & Hamstring", "3 x 10", "40lbs"],
  ["Deadlifts", "Quads & Hamstring", "4 x 15", "95lbs"],
  ["Squats", "Quads & Hamstring", "4 x 15", "115lbs"],
  ["Hamstring curl", "Quads & Hamstring", "4 x 10", "40lbs"]
];

const muscleColors = {
  "Quads & Hamstring": "#9a5278",
  Chest: "#b82bb8",
  Back: "#3f7758",
  Shoulders: "#7462b6",
  Core: "#92552e",
  "Full Body": "#5d6f78",
  Glutes: "#3b70a6",
  Calves: "#b27a2c",
  "Biceps & Triceps": "#3d6f9f"
};

function muscleColor(value) {
  return muscleColors[value] || "#9a5278";
}

function applyMuscleColor(element, value) {
  element.style.setProperty("--muscle-color", muscleColor(value));
}

function updateTargetMuscleColor() {
  const targetMuscle = document.querySelector("#targetMuscle");
  applyMuscleColor(targetMuscle, targetMuscle.value);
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

function updateHeartRateResults(zoneResult, targetResult = null) {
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

function pdfText(text, x, y, size = 16, color = "1 1 1", font = "F1") {
  return `${color} rg BT /${font} ${size} Tf ${x} ${y} Td (${escapePdfText(text)}) Tj ET\n`;
}

function pdfRect(x, y, width, height, color, stroke = false) {
  return `${color} ${stroke ? "RG" : "rg"} ${x} ${y} ${width} ${height} re ${stroke ? "S" : "f"}\n`;
}

function buildPdfDocument(content) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"
  ];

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

function fillWorkoutForm(workout) {
  const form = document.querySelector("#workoutForm");
  form.elements.type.value = workout.type;
  form.elements.duration.value = workout.duration;
  form.elements.intensity.value = workout.intensity;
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
  data.exercises = collectExercises();

  try {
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

    updateHeartRateResults(zoneResult, targetResult);
    setStatus(heartRateStatus, "Heart-rate analysis complete.");
  } catch (error) {
    setStatus(heartRateStatus, error.message, true);
  }
});

document.querySelector("#saveHeartRateRecord").addEventListener("click", saveHeartRateRecord);

document.querySelector("#addExercise").addEventListener("click", () => {
  exerciseRows.append(rowTemplate());
  updateExerciseCount();
});

document.querySelector("#targetMuscle").addEventListener("change", (event) => {
  updateTargetMuscleColor();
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
  editingWorkout = false;
  setStatus(signinStatus, "Signed out. Please sign in to continue.");
  setView("welcome");
}

document.querySelector("#signOutButton").addEventListener("click", signOut);
document.querySelector("#homeSignOut").addEventListener("click", signOut);

resetExercises();
updateTargetMuscleColor();
setView("welcome");
