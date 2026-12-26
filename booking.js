
const bookingForm = document.querySelector("#booking-form");
const bookingMessage = document.querySelector("#booking-message");
const dateInput = document.querySelector("#booking-date");
const organizationInput = document.querySelector("#organization");
const serviceInput = document.querySelector("#service-name");

const liveQueueContainer = document.querySelector("#live-queue-counters");
const liveQueueUpdated = document.querySelector("#live-queue-updated");

dateInput.min = new Date().toLocaleDateString("en-CA");

// Load services for the selected organization
async function loadBookingServices() {
  serviceInput.innerHTML = '<option value="">Loading services...</option>';
  serviceInput.disabled = true;

  if (!window.queueflowSupabaseReady || !window.queueflowSupabase) {
    serviceInput.innerHTML =
      '<option value="">Supabase is not connected</option>';
    return;
  }

  const { data, error } = await window.queueflowSupabase
    .from("organization_services")
    .select("service_name")
    .eq("organization", organizationInput.value)
    .order("service_name");

  if (error) {
    console.error("Service loading failed:", error.message);
    serviceInput.innerHTML =
      '<option value="">Could not load services</option>';
    return;
  }

  serviceInput.innerHTML = '<option value="">Select a service</option>';

  if (!data || data.length === 0) {
    serviceInput.innerHTML =
      '<option value="">No services available</option>';
    return;
  }

  data.forEach((service) => {
    const option = document.createElement("option");
    option.value = service.service_name;
    option.textContent = service.service_name;
    serviceInput.appendChild(option);
  });

  serviceInput.disabled = false;
}

// Load live queue for the selected organization
async function loadLiveQueue() {
  if (!window.queueflowSupabaseReady || !window.queueflowSupabase) {
    liveQueueContainer.textContent = "Supabase is not connected.";
    return;
  }

  const { data, error } = await window.queueflowSupabase.rpc(
    "get_live_queue",
    { p_organization: organizationInput.value }
  );

  if (error) {
    console.error("Live queue loading failed:", error.message);
    liveQueueContainer.textContent = "Could not load live queue.";
    liveQueueUpdated.textContent = "Please try again later.";
    return;
  }

  if (!data || data.length === 0) {
    liveQueueContainer.textContent = "No counters available.";
    return;
  }

  liveQueueContainer.innerHTML = data.map((counter) => {
    const isActive = counter.ticket_number !== null;
    const status = counter.counter_status || "Available";
    const ticket = isActive
      ? `No. ${counter.ticket_number}`
      : status;

    return `
      <div class="live-counter">
        <h3>${escapeHTML(counter.counter_name)}</h3>
        <div class="live-ticket">${escapeHTML(ticket)}</div>
        <p class="live-status">${escapeHTML(status)}</p>
      </div>
    `;
  }).join("");

  liveQueueUpdated.textContent =
    "Last updated: " + new Date().toLocaleTimeString();
}

// Safely display text received from Supabase
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

// Update services and queue when organization changes
organizationInput.addEventListener("change", async () => {
  await loadBookingServices();
  await loadLiveQueue();
});

// Initial page loading
loadBookingServices();
loadLiveQueue();

// Refresh the queue every 5 seconds
setInterval(loadLiveQueue, 5000);

// Submit appointment with automatic counter assignment
bookingForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  bookingMessage.className = "booking-message";

  if (!window.queueflowSupabaseReady || !window.queueflowSupabase) {
    bookingMessage.textContent = "Connect Supabase first.";
    bookingMessage.classList.add("error");
    return;
  }

  const booking = {
    p_organization: organizationInput.value,
    p_name: document.querySelector("#customer-name").value.trim(),
    p_email: document.querySelector("#customer-email").value.trim(),
    p_date: dateInput.value,
    p_time: document.querySelector("#booking-time").value,
    p_service: serviceInput.value
  };

  if (
    !booking.p_name ||
    !booking.p_email ||
    !booking.p_date ||
    !booking.p_time ||
    !booking.p_service
  ) {
    bookingMessage.textContent = "Please complete every field.";
    bookingMessage.classList.add("error");
    return;
  }

  const submitButton = bookingForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "Assigning counter...";

  try {
    const { data, error } = await window.queueflowSupabase.rpc(
      "create_booking_with_counter",
      booking
    );

    if (error) {
      console.error("Appointment save failed:", error.message);
      bookingMessage.textContent =
        "We couldn't save your appointment. Please try again.";
      bookingMessage.classList.add("error");
      return;
    }

    const result = data && data[0];

    if (!result) {
      throw new Error("No appointment confirmation was returned.");
    }

    bookingMessage.textContent =
      `Appointment saved successfully! Your assigned counter is ${result.counter_name}.`;

    bookingMessage.classList.add("success");

    bookingForm.reset();
    dateInput.min = new Date().toLocaleDateString("en-CA");

    await loadBookingServices();
    await loadLiveQueue();

  } catch (error) {
    console.error("Booking error:", error);
    bookingMessage.textContent =
      "Something went wrong while saving your appointment.";
    bookingMessage.classList.add("error");

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Request Appointment";
  }
});
