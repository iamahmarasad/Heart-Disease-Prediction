const API_URL = "/predict";
const TIMEOUT_MS = 60000;

const FIELDS = [
  ["Age", "Age (years)", "Patient’s age in years.", 1, 120, 1, "45"],
  ["Sex", "Sex", "Sex as recorded in the clinical data.", [["M", "M (male)"], ["F", "F (female)"]]],
  ["ChestPainType", "Chest pain type", "Angina is chest pain caused by reduced blood flow to the heart.", [["TA", "TA (typical angina)"], ["ATA", "ATA (atypical angina)"], ["NAP", "NAP (non-anginal pain)"], ["ASY", "ASY (no symptoms)"]]],
  ["RestingBP", "Resting blood pressure (mm Hg)", "Blood pressure measured at rest.", 50, 250, 1, "130"],
  ["Cholesterol", "Cholesterol (mg/dL)", "Serum cholesterol level.", 0, 700, 1, "240"],
  ["FastingBS", "Fasting blood sugar", "1 if fasting blood sugar is above 120 mg/dL, otherwise 0.", [["0", "0 (120 mg/dL or less)"], ["1", "1 (above 120 mg/dL)"]]],
  ["RestingECG", "Resting ECG", "Heart’s electrical activity at rest.", [["Normal", "Normal"], ["ST", "ST (ST-T abnormality)"], ["LVH", "LVH (left ventricular hypertrophy)"]]],
  ["MaxHR", "Maximum heart rate (bpm)", "Highest heart rate reached during testing.", 50, 220, 1, "150"],
  ["ExerciseAngina", "Exercise-induced angina", "Chest pain brought on by exercise.", [["N", "N (no)"], ["Y", "Y (yes)"]]],
  ["Oldpeak", "Oldpeak", "ST segment depression on ECG during exercise compared with rest.", -5, 10, 0.1, "1.0"],
  ["ST_Slope", "ST slope", "Direction of the ECG’s ST segment at peak exercise.", [["Up", "Up"], ["Flat", "Flat"], ["Down", "Down"]]],
];

const $ = (id) => document.getElementById(id);

const form = $("form");
const submit = $("submit");
const clear = $("clear");
const result = $("result");
const errorBox = $("error");

let busy = false;

// Generate form fields
$("fields").innerHTML = FIELDS.map(
  ([name, label, tip, a, max, step, hint]) => {
    const attrs = `id="${name}" name="${name}" required aria-describedby="${name}-msg"`;

    const control = Array.isArray(a)
      ? `<select ${attrs}>
           <option value="">Select</option>
           ${a.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}
         </select>`
      : `<input ${attrs} type="number" min="${a}" max="${max}" step="${step}" placeholder="e.g. ${hint}">`;

    return `
      <div>
        <div class="label">
          <label for="${name}">${label}</label>
          <button type="button" class="tip" aria-label="${label}: ${tip}">
            ?<span>${tip}</span>
          </button>
        </div>
        ${control}
        <small class="msg" id="${name}-msg"></small>
      </div>
    `;
  }
).join("");

// Validation
function check(el) {
  let message = "";

  if (el.validity.badInput) {
    message = "Enter a valid number.";
  } else if (el.validity.valueMissing) {
    message = "This field is required.";
  } else if (el.validity.rangeUnderflow || el.validity.rangeOverflow) {
    message = `Use a value from ${el.min} to ${el.max}.`;
  } else if (el.validity.stepMismatch) {
    message = el.step === "1"
      ? "Use a whole number."
      : "Use one decimal place.";
  }

  el.setAttribute("aria-invalid", Boolean(message));
  $(`${el.name}-msg`).textContent = message;

  return !message;
}

// Loading state
function setBusy(state) {
  busy = state;

  submit.disabled = clear.disabled = state;
  $("fields").inert = state;

  submit.classList.toggle("loading", state);
  submit.textContent = state ? "Analysing…" : "Get prediction";
}

// API prediction
async function predict(payload) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    TIMEOUT_MS
  );

  const requestURL = new URL(API_URL, window.location.href).href;

  console.log("API URL:", requestURL);
  console.log("Payload:", payload);

  try {
    const res = await fetch(requestURL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    console.log("HTTP Status:", res.status);

    const responseText = await res.text();

    console.log("Raw Server Response:", responseText);

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Server returned invalid JSON. HTTP Status: ${res.status}`
      );
    }

    if (!res.ok) {
      const detail = Array.isArray(data.detail)
        ? data.detail.map(d => `${d.loc.at(-1)}: ${d.msg}`).join("; ")
        : data.detail || "Check Vercel runtime logs.";

      throw new Error(
        `Server Error ${res.status}: ${detail}`
      );
    }

    const probability =
      data.default_probability ?? data.default_probabilty;

    const prediction =
      data.default_prediction ?? data["default_ prediction"];

    if (
      !Number.isFinite(probability) ||
      !Number.isFinite(data.threshold) ||
      ![0, 1].includes(prediction)
    ) {
      throw new Error(
        "Server response is missing expected values."
      );
    }

    return {
      probability,
      prediction,
      threshold: data.threshold,
      result: data.result
    };

  } catch (err) {

    console.error("Prediction Error:", err);

    if (err.name === "AbortError") {
      throw new Error(
        "Server took too long to respond. Try again."
      );
    }

    if (err instanceof TypeError) {
      throw new Error(
        "Network Error: " + err.message
      );
    }

    throw err;

  } finally {
    clearTimeout(timer);
  }
}

// Display prediction
function show({
  probability,
  prediction,
  threshold,
  result: text
}) {
  const positive = prediction === 1;

  const percent = `${(probability * 100).toFixed(1)}%`;

  result.classList.toggle("positive", positive);

  $("title").textContent = text;

  $("explain").textContent = positive
    ? "The model returned a positive prediction. Consider discussing these measurements with a doctor."
    : "The model returned a negative prediction.";

  $("percent").textContent = percent;
  $("prob").textContent = percent;

  $("threshold").textContent =
    `${(threshold * 100).toFixed(1)}%`;

  $("class").textContent = prediction;

  $("arc").style.strokeDashoffset = 100;

  result.hidden = false;

  result.getBoundingClientRect();

  $("arc").style.strokeDashoffset =
    100 - probability * 100;

  result.focus({ preventScroll: true });
  result.scrollIntoView({ block: "center" });
}

// Form submission
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (busy) return;

  const controls = FIELDS.map(
    ([name]) => form.elements[name]
  );

  const invalid = controls.filter(
    el => !check(el)
  );

  errorBox.hidden = result.hidden = true;

  if (invalid.length) {
    return invalid[0].focus();
  }

  const payload = Object.fromEntries(
    new FormData(form)
  );

  [
    "Age",
    "RestingBP",
    "Cholesterol",
    "FastingBS",
    "MaxHR",
    "Oldpeak"
  ].forEach(
    key => payload[key] = Number(payload[key])
  );

  setBusy(true);

  try {
    const response = await predict(payload);
    show(response);

  } catch (err) {
    console.error(err);

    errorBox.textContent = err.message;
    errorBox.hidden = false;

  } finally {
    setBusy(false);
  }
});

// Hide old result when inputs change
form.addEventListener("input", (event) => {
  result.hidden = errorBox.hidden = true;

  if (event.target.getAttribute("aria-invalid")) {
    check(event.target);
  }
});

// Reset form
form.addEventListener("reset", () => {
  result.hidden = errorBox.hidden = true;

  form.querySelectorAll("[aria-invalid]").forEach(
    el => el.removeAttribute("aria-invalid")
  );

  form.querySelectorAll(".msg").forEach(
    el => el.textContent = ""
  );
});

// Again button
$("again").addEventListener("click", () => {
  form.reset();

  $("check").scrollIntoView();

  $("Age").focus({ preventScroll: true });
});