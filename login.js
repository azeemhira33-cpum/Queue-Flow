
const form = document.querySelector("#login-form");
const message = document.querySelector("#login-message");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.querySelector("#email").value.trim();
  const password = document.querySelector("#password").value;

  if (!window.queueflowSupabaseReady) {
    message.textContent = "Supabase is not connected.";
    return;
  }

  const button = form.querySelector("button");
  button.disabled = true;
  button.textContent = "Logging in...";

  const { error } = await window.queueflowSupabase.auth.signInWithPassword({
    email,
    password
  });

  button.disabled = false;
  button.textContent = "Login";

  if (error) {
    message.textContent = error.message;
    return;
  }

  window.location.href = "appointment.html";
});
