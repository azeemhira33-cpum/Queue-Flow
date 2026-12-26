
const queueflowClient = window.queueflowSupabase;

const staffName = document.getElementById("staff-name");
const staffEmail = document.getElementById("staff-email");
const staffOrganization = document.getElementById("staff-organization");
const staffCounter = document.getElementById("staff-counter");
const staffShift = document.getElementById("staff-shift");

const currentCustomer = document.getElementById("current-customer");
const staffMessage = document.getElementById("staff-message");

const callNextButton = document.getElementById("call-next");
const servingButton = document.getElementById("mark-serving");
const completeButton = document.getElementById("complete-customer");
const logoutButton = document.getElementById("staff-logout");

let currentUser = null;
let staffAssignment = null;
let currentCall = null;

function showMessage(message) {
  staffMessage.textContent = message;
}

async function loadStaffDashboard() {
  try {
    if (!queueflowClient) {
      throw new Error("Supabase connection not found.");
    }

    const { data: sessionData, error: sessionError } =
      await queueflowClient.auth.getSession();

    if (sessionError) throw sessionError;

    currentUser = sessionData.session?.user;

    if (!currentUser) {
      window.location.href = "staff-login.html";
      return;
    }

    const { data: staff, error: staffError } = await queueflowClient
      .from("staff_members")
      .select("id, full_name, email, is_active")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (staffError) throw staffError;

    if (!staff || !staff.is_active) {
      throw new Error("Your staff account is inactive or unavailable.");
    }

    const { data: assignments, error: assignmentError } =
      await queueflowClient
        .from("staff_counter_assignments")
        .select("counter_id, shift_name, counters(counter_name, organization)")
        .eq("staff_id", currentUser.id);

    if (assignmentError) throw assignmentError;

    if (!assignments || assignments.length === 0) {
      throw new Error("No counter is assigned to your account.");
    }

    staffAssignment = assignments[0];

    staffName.textContent = staff.full_name;
    staffEmail.textContent = staff.email;
    staffOrganization.textContent =
      staffAssignment.counters?.organization || "Not available";
    staffCounter.textContent =
      staffAssignment.counters?.counter_name || "Not available";
    staffShift.textContent = staffAssignment.shift_name || "Not assigned";

    await loadCurrentCustomer();

  } catch (error) {
    console.error("Dashboard error:", error);
    showMessage(error.message);
  }
}

async function loadCurrentCustomer() {
  if (!staffAssignment) return;

  try {
    const { data, error } = await queueflowClient
      .from("counter_calls")
      .select(`
        id,
        status,
        appointments (
          id,
          name,
          service,
          email
        )
      `)
      .eq("counter_id", staffAssignment.counter_id)
      .in("status", ["calling", "serving"])
      .order("called_at", { ascending: false })
      .limit(1);

    if (error) throw error;

    currentCall = data?.[0] || null;

    if (!currentCall) {
      currentCustomer.innerHTML = "<p>No active customer right now.</p>";
      return;
    }

    const appointment = currentCall.appointments;

    currentCustomer.innerHTML = `
      <h3>Ticket #${appointment.id}</h3>
      <p><strong>Name:</strong> ${escapeHTML(appointment.name)}</p>
      <p><strong>Service:</strong> ${escapeHTML(appointment.service)}</p>
      <p><strong>Status:</strong> ${escapeHTML(currentCall.status)}</p>
    `;

  } catch (error) {
    console.error("Customer loading error:", error);
    showMessage(error.message);
  }
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

async function callNextCustomer() {
  if (!staffAssignment) return;

  try {
    callNextButton.disabled = true;
    showMessage("Calling next customer...");

    const { data, error } = await queueflowClient.rpc(
      "call_next_customer",
      {
        p_counter_id: staffAssignment.counter_id
      }
    );

    if (error) throw error;

    await loadCurrentCustomer();

    if (data && data.length > 0) {
      showMessage("Next customer called successfully.");
    } else {
      showMessage("No customer was returned.");
    }

  } catch (error) {
    showMessage(error.message);
  } finally {
    callNextButton.disabled = false;
  }
}

async function markCustomerServing() {
  if (!staffAssignment) return;

  try {
    servingButton.disabled = true;
    showMessage("Updating customer status...");

    const { error } = await queueflowClient.rpc(
      "mark_customer_serving",
      {
        p_counter_id: staffAssignment.counter_id
      }
    );

    if (error) throw error;

    await loadCurrentCustomer();
    showMessage("Customer is now being served.");

  } catch (error) {
    showMessage(error.message);
  } finally {
    servingButton.disabled = false;
  }
}

async function completeCustomer() {
  if (!staffAssignment) return;

  try {
    completeButton.disabled = true;
    showMessage("Completing customer...");

    const { error } = await queueflowClient.rpc(
      "complete_counter_customer",
      {
        p_counter_id: staffAssignment.counter_id
      }
    );

    if (error) throw error;

    await loadCurrentCustomer();
    showMessage("Customer completed successfully.");

  } catch (error) {
    showMessage(error.message);
  } finally {
    completeButton.disabled = false;
  }
}

callNextButton.addEventListener("click", callNextCustomer);
servingButton.addEventListener("click", markCustomerServing);
completeButton.addEventListener("click", completeCustomer);

logoutButton.addEventListener("click", async () => {
  await queueflowClient.auth.signOut();
  sessionStorage.removeItem("queueflowStaff");
  window.location.href = "staff-login.html";
});

loadStaffDashboard();
