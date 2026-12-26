
// 1. FAKE DATA FOR EACH PLACE LISTED IN THE HACKATHON PAPER
// Format of a service: [name, department, minutes]

const PLACES = {
  "University office": {
    prefix: "U",
    depts: ["Examination", "Student Affairs", "Accounts"],
    services: [
      ["Document Verification", "Examination", 5],
      ["New Registration", "Student Affairs", 20],
      ["Fee Queries", "Accounts", 4],
      ["Certificate Verification", "Examination", 10]
    ]
  },

  "Bank": {
    prefix: "B",
    depts: ["Cash Desk", "Accounts", "Loans"],
    services: [
      ["Cash Deposit", "Cash Desk", 3],
      ["Account Opening", "Accounts", 20],
      ["Loan Enquiry", "Loans", 12],
      ["Cheque Clearance", "Cash Desk", 6]
    ]
  },

  "Clinic": {
    prefix: "C",
    depts: ["Reception", "General Medicine", "Laboratory"],
    services: [
      ["Patient Check-in", "Reception", 3],
      ["Doctor Consultation", "General Medicine", 15],
      ["Lab Sample", "Laboratory", 6],
      ["Prescription Pickup", "Reception", 4]
    ]
  },

  "Government service center": {
    prefix: "G",
    depts: ["ID Cards", "Licenses", "Tax Office"],
    services: [
      ["ID Card Renewal", "ID Cards", 10],
      ["Driving License", "Licenses", 15],
      ["Tax Query", "Tax Office", 8],
      ["Document Attestation", "ID Cards", 6]
    ]
  },

  "Customer support office": {
    prefix: "S",
    depts: ["Billing", "Technical", "Returns"],
    services: [
      ["Billing Complaint", "Billing", 8],
      ["Technical Visit Booking", "Technical", 10],
      ["Product Return", "Returns", 7],
      ["New Connection", "Technical", 15]
    ]
  },

  "Company HR department": {
    prefix: "H",
    depts: ["Payroll", "Recruitment", "Employee Relations"],
    services: [
      ["Leave Request", "Employee Relations", 5],
      ["Payroll Query", "Payroll", 8],
      ["Interview Scheduling", "Recruitment", 15],
      ["Contract Signing", "Recruitment", 10]
    ]
  },

  "Service center": {
    prefix: "R",
    depts: ["Repairs", "Warranty", "Pickup"],
    services: [
      ["Device Drop-off", "Repairs", 6],
      ["Warranty Claim", "Warranty", 12],
      ["Repair Status", "Repairs", 3],
      ["Device Pickup", "Pickup", 4]
    ]
  }
};

const NAMES = ["Ayesha Khan", "Bilal Ahmed", "Sara Malik"];
const STATUSES = ["Available", "Busy", "Break", "Closed"];
const START_STATUS = ["Busy", "Available", "Closed"];

const state = {};
const $ = (s) => document.querySelector(s);


// 2. SUPABASE STORAGE

const SAVE_KEY = "queueflow-admin";
let saveTimer;

function saveState() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {}

  if (!window.queueflowSupabaseReady) return;

  clearTimeout(saveTimer);

  saveTimer = setTimeout(async () => {
    const { error } = await window.queueflowSupabase
      .from("queueflow_dashboard")
      .upsert(
        { place: state.place, data: { ...state } },
        { onConflict: "place" }
      );

    if (error) {
      console.error("Supabase dashboard save failed:", error.message);
    }
  }, 350);
}


// Load saved dashboard state from Supabase first.
async function restoreState(placeName = "University office") {
  if (window.queueflowSupabaseReady) {
    const { data, error } = await window.queueflowSupabase
      .from("queueflow_dashboard")
      .select("data")
      .eq("place", placeName)
      .maybeSingle();

    if (
      !error &&
      data?.data &&
      data.data.place === placeName &&
      PLACES[data.data.place] &&
      data.data.counters &&
      data.data.services &&
      data.data.depts &&
      data.data.hourly
    ) {
      Object.assign(state, data.data);
      return true;
    }

    if (error) {
      console.error("Supabase dashboard load failed:", error.message);
    }
  }

  // Browser backup
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));

    if (
      saved &&
      saved.place === placeName &&
      PLACES[saved.place] &&
      saved.counters &&
      saved.services &&
      saved.depts &&
      saved.hourly
    ) {
      Object.assign(state, saved);
      return true;
    }
  } catch (e) {}

  return false;
}


// 3. HELPER FUNCTIONS

function esc(t) {
  const d = document.createElement("div");
  d.textContent = t;
  return d.innerHTML;
}

function toMin(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}


// 4. LOAD PLACE DATA

function loadPlace(name) {
  const p = PLACES[name];

  state.place = name;

  state.services = p.services.map(([n, d, m]) => ({
    name: n,
    dept: d,
    minutes: m
  }));

  state.depts = p.depts.map((n) => ({
    name: n,
    start: "09:00",
    end: "17:00",
    breakStart: "13:00",
    breakEnd: "14:00",
    slot: 30,
    max: 6
  }));

  state.counters = [0, 1, 2].map((i) => ({
    id: i + 1,
    name: "Counter " + (i + 1),
    service: state.services[i].name,
    staff: NAMES[i],
    served: [31, 24, 9][i],
    status: START_STATUS[i],
    token: START_STATUS[i] === "Busy" ? p.prefix + "-021" : ""
  }));

  state.hours = ["9", "10", "11", "12", "1", "2", "3", "4"];

  state.hourly = [4, 9, 22, 18, 11, 7, 12, 6].map(
    (n) => n + Math.floor(Math.random() * 5)
  );

  state.waiting = 0;
state.appointmentsToday = 0;
state.walkIns = 0;
}
// Load counters and assigned services from Supabase

async function loadOrganizationCounters(placeName) {
  const { data: dbCounters, error: counterError } =
    await window.queueflowSupabase
      .from("counters")
      .select("id, counter_name, is_active")
      .eq("organization", placeName)
      .order("id");

  if (counterError) {
    console.error("Counter loading failed:", counterError.message);
    return false;
  }

  if (!dbCounters || dbCounters.length === 0) {
    console.error("No counters found for:", placeName);
    return false;
  }

  const counterIds = dbCounters.map(c => c.id);

  const { data: serviceRows, error: serviceError } =
    await window.queueflowSupabase
      .from("counter_services")
      .select("counter_id, service_name")
      .in("counter_id", counterIds);

  if (serviceError) {
    console.error("Service loading failed:", serviceError.message);
    return false;
  }

  const { data: activeCallRows, error: activeCallError } =
    await window.queueflowSupabase
      .from("counter_calls")
      .select("id, appointment_id, counter_id, status, called_at")
      .in("counter_id", counterIds)
      .in("status", ["calling", "serving"])
      .order("called_at", { ascending: false });

  if (activeCallError) {
    console.error("Active counter calls loading failed:", activeCallError.message);
    return false;
  }

  const appointmentIds = [
    ...new Set((activeCallRows || []).map(call => call.appointment_id))
  ];

  let activeAppointments = [];

  if (appointmentIds.length > 0) {
    const { data: appointmentRows, error: appointmentError } =
      await window.queueflowSupabase
        .from("appointments")
        .select("id, name, service")
        .in("id", appointmentIds);

    if (appointmentError) {
      console.error("Active customer details loading failed:", appointmentError.message);
      return false;
    }

    activeAppointments = appointmentRows || [];
  }

  const previousCounters = state.counters || [];

  state.counters = dbCounters.map((dbCounter, index) => {
    const previous = previousCounters.find(
      c => Number(c.id) === Number(dbCounter.id)
    );

    const assignedServices = (serviceRows || [])
      .filter(s => Number(s.counter_id) === Number(dbCounter.id))
      .map(s => s.service_name);

    const activeCall = (activeCallRows || []).find(
      call => Number(call.counter_id) === Number(dbCounter.id)
    );

    const activeAppointment = activeCall
      ? activeAppointments.find(
          appointment => Number(appointment.id) === Number(activeCall.appointment_id)
        )
      : null;

    const currentCall = activeCall && activeAppointment
      ? {
          id: activeCall.id,
          appointmentId: activeAppointment.id,
          name: activeAppointment.name,
          service: activeAppointment.service,
          status: activeCall.status
        }
      : null;

    return {
      id: dbCounter.id,
      name: dbCounter.counter_name,
      service: assignedServices.join(", ") || "No services assigned",
      staff: previous?.staff || NAMES[index % NAMES.length],
      served: previous?.served ?? 0,
      status: !dbCounter.is_active
        ? "Closed"
        : currentCall
          ? "Busy"
          : (previous?.status === "Break" ? "Break" : "Available"),
      token: currentCall ? String(currentCall.appointmentId) : "",
      currentCall
    };
  });

  // Load actual waiting appointments
  const { count: waitingCount, error: waitingError } =
    await window.queueflowSupabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("organization", placeName)
      .eq("status", "pending");

  if (waitingError) {
    console.error("Waiting appointments loading failed:", waitingError.message);
    return false;
  }

  state.waiting = waitingCount || 0;

  return true;
}


// Load service details from organization_services and their assigned counters.
async function loadOrganizationServices(placeName) {
  const { data: serviceRows, error: serviceError } =
    await window.queueflowSupabase
      .from("organization_services")
      .select("service_name, department, average_minutes")
      .eq("organization", placeName)
      .order("service_name");

  if (serviceError) {
    console.error("Organization services loading failed:", serviceError.message);
    return false;
  }

  const { data: dbCounters, error: counterError } =
    await window.queueflowSupabase
      .from("counters")
      .select("id, counter_name")
      .eq("organization", placeName);

  if (counterError) {
    console.error("Service counter list loading failed:", counterError.message);
    return false;
  }

  const counterIds = (dbCounters || []).map((counter) => counter.id);
  let assignmentRows = [];

  if (counterIds.length) {
    const { data, error } = await window.queueflowSupabase
      .from("counter_services")
      .select("counter_id, service_name")
      .in("counter_id", counterIds);

    if (error) {
      console.error("Service assignments loading failed:", error.message);
      return false;
    }

    assignmentRows = data || [];
  }

  state.services = (serviceRows || []).map((service) => {
    const assignedCounters = assignmentRows
      .filter((assignment) => assignment.service_name === service.service_name)
      .map((assignment) => {
        const counter = (dbCounters || []).find(
          (item) => item.id === assignment.counter_id
        );
        return counter?.counter_name;
      })
      .filter(Boolean);

    return {
      name: service.service_name,
      dept: service.department,
      minutes: service.average_minutes,
      assignedCounters
    };
  });

  return true;
}

// 5. DASHBOARD CALCULATIONS

function activeCounters() {
  return state.counters.filter(
    (c) => c.status === "Available" || c.status === "Busy"
  ).length;
}

function averageMinutes() {
  return state.services.reduce((s, x) => s + x.minutes, 0) /
    state.services.length;
}

function waitMinutes() {
  const a = activeCounters();

  return a === 0
    ? null
    : Math.ceil((state.waiting * averageMinutes()) / a);
}

function bookingsPerDay(d) {
  const open =
    toMin(d.end) -
    toMin(d.start) -
    Math.max(0, toMin(d.breakEnd) - toMin(d.breakStart));

  return Math.max(0, Math.floor(open / d.slot) * d.max);
}


// 6. RENDER FUNCTIONS

function renderBoard() {
  $("#board").innerHTML = state.counters.map((c) => {
    const busy = c.status === "Busy" && c.token;

    const label = busy
      ? c.token
      : c.status === "Available"
        ? "Idle"
        : c.status;

    return `
      <div class="slot ${busy ? "busy" : ""}">
        <div class="num">${esc(label)}</div>
        <div class="name">${esc(c.name)}</div>
        <div class="svc">${esc(c.service)}</div>
      </div>
    `;
  }).join("");
}


function renderStats() {
  const w = waitMinutes();

  const tiles = [
    [w === null ? "No counter open" : w + " min", "Estimated wait right now"],
    [state.waiting, "People waiting"],
    [activeCounters() + " of " + state.counters.length, "Counters open"],
    [state.appointmentsToday + state.walkIns, "Visitors today"]
  ];

  $("#stats").innerHTML = tiles.map(([b, s]) => `
    <div class="stat">
      <b>${esc(b)}</b>
      <span>${esc(s)}</span>
    </div>
  `).join("");
}


function renderChart() {
  const max = Math.max(...state.hourly);

  $("#bars").innerHTML = state.hourly.map((n, i) => `
    <div class="bar ${n === max ? "peak" : ""}">
      <div style="height:${(n / max) * 100}%"></div>
      ${state.hours[i]}
    </div>
  `).join("");

  const peak = state.hours[state.hourly.indexOf(max)];

  $("#insight").textContent =
    `${state.place}: queues are longest around ${peak} o'clock. Open one more counter then to keep waits short.`;
}




function renderCounters() {
  $("#counter-list").innerHTML = state.counters.map((c) => `
    <article class="counter ${c.status}">
      <h3>
  ${esc(c.name)}
  ${c.currentCall && c.token
    ? `<span class="ticket-number">Ticket: ${esc(c.token)}</span>`
    : ""}
</h3>
      <p>${esc(c.service)}, ${esc(c.staff)}</p>

      <div class="status-row">
        ${STATUSES.map((s) => `
          <button
            data-id="${c.id}"
            data-status="${s}"
            aria-pressed="${c.status === s}"
          >${s}</button>
        `).join("")}
      </div>

      <div class="current-customer">
        ${
          c.currentCall
            ? `
              <h4>Current Customer</h4>
              <p><strong>Name:</strong> ${esc(c.currentCall.name)}</p>
              <p><strong>Service:</strong> ${esc(c.currentCall.service)}</p>
              <p><strong>Status:</strong> ${esc(c.currentCall.status)}</p>

              <div class="counter-actions">
                ${
                  c.currentCall.status === "calling"
                    ? `<button type="button" data-action="serving" data-id="${c.id}">Mark as Serving</button>`
                    : ""
                }
                <button type="button" data-action="complete" data-id="${c.id}">Complete</button>
              </div>
            `
            : `
              <div class="counter-actions">
                <button
                  type="button"
                  data-call-next="${c.id}"
                >Call Next Customer</button>
              </div>
            `
        }
      </div>
    </article>
  `).join("");
}


function renderServices() {
  $("#svc-body").innerHTML = state.services.map((s) => `
    <tr>
      <td>${esc(s.name)}</td>
      <td>${esc(s.dept)}</td>
      <td>${s.minutes}</td>
      <td>${esc((s.assignedCounters || []).join(", ") || "Not assigned")}</td>
    </tr>
  `).join("");

  $("#svc-dept").innerHTML = state.depts.map((d) => `
    <option>${esc(d.name)}</option>
  `).join("");

  const counterOptions = $("#svc-counter-options");
  if (counterOptions) {
    counterOptions.innerHTML = state.counters.map((counter) => `
      <label class="svc-counter-option">
        <input type="checkbox" name="svc-counter" value="${counter.id}">
        ${esc(counter.name)}
      </label>
    `).join("");
  }
}


function renderDepts() {
  const f = (i, k, type, v, extra = "") => `
    <td>
      <input
        type="${type}"
        data-i="${i}"
        data-k="${k}"
        value="${v}"
        ${extra}
      >
    </td>
  `;

  $("#dept-body").innerHTML = state.depts.map((d, i) => `
    <tr>
      <td>${esc(d.name)}</td>
      ${f(i, "start", "time", d.start)}
      ${f(i, "end", "time", d.end)}
      ${f(i, "breakStart", "time", d.breakStart)}
      ${f(i, "breakEnd", "time", d.breakEnd)}
      ${f(i, "slot", "number", d.slot, 'min="5" max="120"')}
      ${f(i, "max", "number", d.max, 'min="1" max="50"')}
      <td><b>${bookingsPerDay(d)}</b></td>
    </tr>
  `).join("");
}



let staffManagementData = [];

async function loadStaffManagement() {
  const db = window.queueflowSupabase;

  const { data: staff, error: staffError } = await db
    .from("staff_members")
    .select("id, email, full_name, is_active");

  if (staffError) {
    console.error("Staff loading error:", staffError);
    return;
  }

  const { data: assignments, error: assignmentError } = await db
    .from("staff_counter_assignments")
    .select("staff_id, counter_id, shift_name");

  if (assignmentError) {
    console.error("Staff assignments error:", assignmentError);
    return;
  }

  staffManagementData = (staff || []).map((member) => {
    const assignment = (assignments || []).find(
      (item) => item.staff_id === member.id
    );

    const counter = assignment
      ? state.counters.find(
          (item) => Number(item.id) === Number(assignment.counter_id)
        )
      : null;

    return {
      ...member,
      counterName: counter?.name || "Not assigned",
      serving: counter?.service || "—",
      served: counter?.served || 0
    };
  });

  renderStaff();
}

function renderStaff() {
  const body = $("#staff-body");
  if (!body) return;

  const most = Math.max(
    1,
    ...staffManagementData.map((member) => member.served)
  );

  body.innerHTML = staffManagementData.map((member) => `
    <tr>
      <td>
        ${esc(member.full_name)}
        <br>
        <small>${esc(member.email)}</small>
        <br>
        <small>${member.is_active ? "Active" : "Inactive"}</small>
      </td>
      <td>${esc(member.counterName)}</td>
      <td>${esc(member.serving)}</td>
      <td>${member.served}</td>
      <td>
        <div class="meter">
          <div style="width:${(member.served / most) * 100}%"></div>
        </div>
      </td>
    </tr>
  `).join("");
}


// Render everything and save.
function renderAll() {
  renderBoard();
  renderStats();
  renderChart();
  renderCounters();
  renderServices();
  renderDepts();
  renderStaff();
  saveState();
}


// 7. CUSTOMER APPOINTMENTS

function escapeAppointmentText(value) {
  const div = document.createElement("div");
  div.textContent = value ?? "";
  return div.innerHTML;
}



async function loadAppointments() {
  const body = $("#appointments-body");
  const message = $("#appointments-message");

  if (!body || !message) return;

  message.textContent = "Loading appointments...";

  const { data, error } = await window.queueflowSupabase
    .from("appointments")
    .select(`
      id,
      organization,
      name,
      email,
      date,
      time,
      service,
      status,
      counter_id,
      counters (counter_name)
    `)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Appointments loading failed:", error.message);
    message.textContent = "Error: " + error.message;
    body.innerHTML = "";
    return;
  }

  if (!data || data.length === 0) {
    message.textContent = "No appointments found.";
    body.innerHTML = "";
    return;
  }

  message.textContent = data.length + " appointment(s) found.";

  body.innerHTML = data.map((a) => `
    <tr>
      <td>${escapeAppointmentText(a.name)}</td>
      <td>${escapeAppointmentText(a.email)}</td>
      <td>${escapeAppointmentText(a.organization)}</td>
      <td>${escapeAppointmentText(a.date)}</td>
      <td>${escapeAppointmentText(String(a.time).slice(0, 5))}</td>
      <td>${escapeAppointmentText(a.service)}</td>
      <td>${escapeAppointmentText(a.counters?.counter_name || "Not assigned")}</td>
      <td>${escapeAppointmentText(a.status)}</td>
    </tr>
  `).join("");
}



// ADMIN MANAGEMENT

const MAIN_ADMIN_ID = "196cd195-0ec0-4b86-a293-38048bc46d3f";

function escapeAdminText(value) {
  const div = document.createElement("div");
  div.textContent = value ?? "";
  return div.innerHTML;
}

async function loadAdmins() {
  const list = $("#admin-list");
  const message = $("#admin-message");

  if (!list) return;

  const { data, error } = await window.queueflowSupabase
    .from("admin_users")
    .select("user_id, email")
    .order("created_at", { ascending: true });

  if (error) {
    if (message) message.textContent = "Could not load administrators: " + error.message;
    return;
  }

  const { data: { session } } =
    await window.queueflowSupabase.auth.getSession();

  const isMainAdmin = session?.user.id === MAIN_ADMIN_ID;

  list.innerHTML = (data || []).map((admin) => `
    <tr>
      <td>${escapeAdminText(admin.email)}</td>
      <td>${escapeAdminText(admin.user_id)}</td>
      <td>
        ${
          isMainAdmin && admin.user_id !== MAIN_ADMIN_ID
            ? `<button type="button" class="admin-remove" data-user-id="${escapeAdminText(admin.user_id)}">Remove</button>`
            : admin.user_id === MAIN_ADMIN_ID
              ? "Main Administrator"
              : "Protected"
        }
      </td>
    </tr>
  `).join("");

  if (message) {
    message.textContent = `${data?.length || 0} administrator(s) registered.`;
  }
}


// Add an existing Supabase Auth user as an administrator.
$("#admin-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = $("#admin-email").value.trim();
  const userId = $("#admin-user-id").value.trim();
  const message = $("#admin-message");

  const { data: { session } } =
    await window.queueflowSupabase.auth.getSession();

  if (!session || session.user.id !== MAIN_ADMIN_ID) {
    message.textContent = "Only the main administrator can add admins.";
    return;
  }

  if (!email || !userId) {
    message.textContent = "Enter both email and User ID.";
    return;
  }

  message.textContent = "Adding administrator...";

  const { error } = await window.queueflowSupabase
    .from("admin_users")
    .insert({
      user_id: userId,
      email: email
    });

  if (error) {
    message.textContent = "Error: " + error.message;
    return;
  }

  $("#admin-form").reset();
  message.textContent = "Administrator added successfully.";

  await loadAdmins();
});


// Remove an administrator.
$("#admin-list")?.addEventListener("click", async (e) => {
  const btn = e.target.closest(".admin-remove");

  if (!btn) return;

  const userId = btn.dataset.userId;

  if (userId === MAIN_ADMIN_ID) {
    alert("The main administrator cannot be removed.");
    return;
  }

  const { data: { session } } =
    await window.queueflowSupabase.auth.getSession();

  if (!session || session.user.id !== MAIN_ADMIN_ID) {
    alert("Only the main administrator can remove admins.");
    return;
  }

  if (!confirm("Are you sure you want to remove this administrator?")) {
    return;
  }

  const { error } = await window.queueflowSupabase
    .from("admin_users")
    .delete()
    .eq("user_id", userId);

  if (error) {
    alert("Could not remove administrator: " + error.message);
    return;
  }

  await loadAdmins();
});

// 8. NAVIGATION

$("#nav").addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-btn");

  if (!btn) return;

  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });

  document.querySelectorAll(".view").forEach((v) => {
    v.classList.toggle("active", v.id === btn.dataset.view);
  });

  const title = $("#page-title");

  title.textContent = btn.textContent;
  title.classList.remove("swap");

  void title.offsetWidth;

  title.classList.add("swap");

  if (btn.dataset.view === "appointments") {
    loadAppointments();
  }
  if (btn.dataset.view === "admins") {
  loadAdmins();
}
});


// 9. COUNTER STATUS




$("#counter-list").addEventListener("click", async (e) => {
  // Preserve existing counter status buttons.
  const statusBtn = e.target.closest("button[data-status]");

  if (statusBtn) {
    const c = state.counters.find(
      (x) => x.id === Number(statusBtn.dataset.id)
    );

    if (!c) return;

    c.status = statusBtn.dataset.status;

    if (c.status === "Busy" && !c.token) {
      c.token = PLACES[state.place].prefix + "-0" + (22 + c.id);
    }

    if (c.status !== "Busy") {
      c.token = "";
    }

    renderAll();
    return;
  }

  // Find action buttons.
  const callBtn = e.target.closest("button[data-call-next]");
  const actionBtn = e.target.closest("button[data-action]");

  if (!callBtn && !actionBtn) return;

  const counterId = Number(
    callBtn?.dataset.callNext || actionBtn?.dataset.id
  );

  const c = state.counters.find((x) => x.id === counterId);

  if (!c) return;

  // CALL NEXT CUSTOMER
  if (callBtn) {
    callBtn.disabled = true;
    callBtn.textContent = "Calling...";

    const { data, error } = await window.queueflowSupabase
      .rpc("call_next_customer", {
        p_counter_id: counterId
      });

    if (error) {
      alert("Could not call customer: " + error.message);
      callBtn.disabled = false;
      callBtn.textContent = "Call Next Customer";
      return;
    }

    const customer = Array.isArray(data) ? data[0] : data;

    if (!customer) {
      alert("No customer information was returned.");
      callBtn.disabled = false;
      callBtn.textContent = "Call Next Customer";
      return;
    }

    c.currentCall = {
      id: customer.call_id,
      appointmentId: customer.appointment_id,
      name: customer.customer_name,
      service: customer.customer_service,
      status: "calling"
    };

    c.status = "Busy";

    renderAll();
    return;
  }

  // MARK AS SERVING
  if (actionBtn.dataset.action === "serving") {
    actionBtn.disabled = true;

    const { error } = await window.queueflowSupabase
      .rpc("mark_customer_serving", {
        p_counter_id: counterId
      });

    if (error) {
      alert("Could not update customer: " + error.message);
      actionBtn.disabled = false;
      return;
    }

    c.currentCall.status = "serving";
    c.status = "Busy";

    renderAll();
    return;
  }

  // COMPLETE CUSTOMER
  if (actionBtn.dataset.action === "complete") {
    actionBtn.disabled = true;

    const { error } = await window.queueflowSupabase
      .rpc("complete_counter_customer", {
        p_counter_id: counterId
      });

    if (error) {
      alert("Could not complete customer: " + error.message);
      actionBtn.disabled = false;
      return;
    }

    c.currentCall = null;
    c.status = "Available";
    c.token = "";
    c.served = (c.served || 0) + 1;

    renderAll();

    alert("Customer completed successfully!");
  }
});




// 10. ADD SERVICE

$("#service-form").addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = $("#svc-name").value.trim();
  const minutes = Number($("#svc-min").value);
  const department = $("#svc-dept").value;
  const err = $("#svc-error");
  const selectedCounterIds = Array.from(
    document.querySelectorAll('input[name="svc-counter"]:checked')
  ).map((input) => Number(input.value));

  if (!name) {
    err.textContent = "Enter a service name.";
    return;
  }

  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
    err.textContent = "Minutes must be a whole number from 1 to 120.";
    return;
  }

  if (!department) {
    err.textContent = "Choose a department.";
    return;
  }

  if (selectedCounterIds.length === 0) {
    err.textContent = "Select at least one assigned counter.";
    return;
  }

  if (state.services.some(
    (s) => s.name.toLowerCase() === name.toLowerCase()
  )) {
    err.textContent = "That service already exists.";
    return;
  }

  err.textContent = "Saving service...";

  const { data: newService, error: insertError } =
    await window.queueflowSupabase
      .from("organization_services")
      .insert({
        organization: state.place,
        service_name: name,
        department,
        average_minutes: minutes
      })
      .select("id")
      .single();

  if (insertError) {
    console.error("Service save failed:", insertError.message);
    err.textContent = "Could not save service: " + insertError.message;
    return;
  }

  const assignments = selectedCounterIds.map((counterId) => ({
    counter_id: counterId,
    service_name: name
  }));

  const { error: assignmentError } = await window.queueflowSupabase
    .from("counter_services")
    .insert(assignments);

  if (assignmentError) {
    console.error("Counter assignment save failed:", assignmentError.message);

    // Remove the service row if its counter assignments could not be saved.
    await window.queueflowSupabase
      .from("organization_services")
      .delete()
      .eq("id", newService.id);

    err.textContent = "Service was not added because its counter assignments failed: " + assignmentError.message;
    return;
  }

  e.target.reset();
  $("#svc-min").value = 5;

  await loadOrganizationServices(state.place);
  renderAll();
  err.textContent = "Service saved successfully.";
});


// 11. DEPARTMENT SETTINGS

$("#dept-body").addEventListener("change", (e) => {
  const inp = e.target;

  const d = state.depts[Number(inp.dataset.i)];
  const k = inp.dataset.k;
  const err = $("#dept-error");

  if (!d || !k) return;

  const old = d[k];

  d[k] = inp.type === "number"
    ? Number(inp.value)
    : inp.value;

  const bad =
    !inp.value ||
    toMin(d.end) <= toMin(d.start) ||
    toMin(d.breakEnd) < toMin(d.breakStart) ||
    d.slot < 5 ||
    d.max < 1;

  if (bad) {
    d[k] = old;

    err.textContent =
      "Check the values: closing must be after opening, the break must end after it starts, slots need 5 minutes or more.";
  } else {
    err.textContent = "";
  }

  renderDepts();
  saveState();
});


// 12. LIVE UPDATES

function loadData() {
  // Waiting count is loaded directly from Supabase.
}

setInterval(() => {
  loadData();
  renderStats();
  renderChart();
  saveState();
}, 5000);


// 13. ANIMATIONS

const reduceMotion =
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (!reduceMotion) {
  const glow = $(".glow");

  if (glow) {
    window.addEventListener("pointermove", (e) => {
      glow.style.setProperty("--mx", e.clientX + "px");
      glow.style.setProperty("--my", e.clientY + "px");
      glow.style.opacity = 1;
    });
  }

  document.addEventListener("pointerdown", (e) => {
    const ring = document.createElement("span");

    ring.className = "ring";
    ring.style.left = e.clientX + "px";
    ring.style.top = e.clientY + "px";

    document.body.appendChild(ring);

    ring.addEventListener("animationend", () => ring.remove());
  });
}


// 14. ADMIN LOGOUT

const logoutButton = $("#logout-btn");

logoutButton?.addEventListener("click", async () => {
  logoutButton.disabled = true;
  logoutButton.textContent = "Logging out...";

  const { error } = await window.queueflowSupabase.auth.signOut();

  if (error) {
    console.error("Logout failed:", error.message);

    logoutButton.disabled = false;
    logoutButton.textContent = "Logout";

    alert("Could not log out. Please try again.");
    return;
  }

  window.location.replace("login.html");
});


// 15. START QUEUEFLOW AND CHECK ADMIN ACCESS



async function setupStaffCreation() {
  const form = document.getElementById("add-staff-form");
  const counterSelect = document.getElementById("staff-counter");
  const message = document.getElementById("staff-form-message");

  if (!form || form.dataset.connected === "true") return;

  form.dataset.connected = "true";

  // Load counters for the selected organization only
  const { data: counters, error: counterError } =
    await window.queueflowSupabase
      .from("counters")
      .select("id, counter_name")
      .eq("organization", state.place);

  if (counterError) {
    message.textContent =
      "Could not load counters: " + counterError.message;
    return;
  }

  counterSelect.innerHTML =
    '<option value="">No counter assigned</option>';

  (counters || []).forEach((counter) => {
    const option = document.createElement("option");
    option.value = counter.id;
    option.textContent = counter.counter_name;
    counterSelect.appendChild(option);
  });

  // Create staff account
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const full_name =
      document.getElementById("staff-name").value.trim();
    const email =
      document.getElementById("staff-email").value.trim();
    const password =
      document.getElementById("staff-password").value;
    const counterValue = counterSelect.value;
    const shift_name =
      document.getElementById("staff-shift").value;

    message.textContent = "Creating staff account...";

    const { data, error } =
      await window.queueflowSupabase.functions.invoke(
        "create-staff",
        {
          body: {
            full_name,
            email,
            password,
            counter_id: counterValue
              ? Number(counterValue)
              : null,
            shift_name
          }
        }
      );

    if (error || !data?.success) {
      message.textContent =
        data?.error ||
        error?.message ||
        "Could not create staff account.";
      return;
    }

    message.textContent = "Staff account created successfully!";
    form.reset();

    await loadStaffManagement();
  });
}


async function startQueueFlow() {
  if (
    !window.queueflowSupabaseReady ||
    !window.queueflowSupabase
  ) {
    window.location.replace("login.html");
    return;
  }

  const { data: { session }, error } =
    await window.queueflowSupabase.auth.getSession();

  if (error || !session) {
    window.location.replace("login.html");
    return;
  }

  // Check whether the logged-in user exists in admin_users.
  const { data: adminRecord, error: adminError } =
    await window.queueflowSupabase
      .from("admin_users")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle();

  if (adminError || !adminRecord) {
    await window.queueflowSupabase.auth.signOut();
    window.location.replace("login.html");
    return;
  }

  // Load dashboard.
  $("#place").innerHTML = Object.keys(PLACES)
    .map((n) => `<option>${n}</option>`)
    .join("");

  const lastPlace =
  localStorage.getItem("queueflow-selected-place") || "University office";

if (!await restoreState(lastPlace)) {
  loadPlace(lastPlace);
}

await loadOrganizationCounters(lastPlace);
await loadOrganizationServices(lastPlace);
await setupStaffCreation();
await loadStaffManagement();
$("#place").value = state.place;
  // Organization switching
  $("#place").addEventListener("change", async (e) => {
    const selectedPlace = e.target.value;
localStorage.setItem("queueflow-selected-place", selectedPlace);
    clearTimeout(saveTimer);

    const restored = await restoreState(selectedPlace);

if (!restored) {
  loadPlace(selectedPlace);
}

await loadOrganizationCounters(selectedPlace);
await loadOrganizationServices(selectedPlace);
await loadStaffManagement();

renderAll();
  });

  renderAll();
;
}

startQueueFlow();
