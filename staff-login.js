
const queueflowClient = window.queueflowSupabase;

const loginForm = document.getElementById("staff-login-form");
const message = document.getElementById("login-message");

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("staff-email").value.trim();
  const password = document.getElementById("staff-password").value;

  message.textContent = "Signing in...";

  try {
    // Check that Supabase is connected
    if (!queueflowClient) {
      throw new Error("Supabase connection not found. Check supabase-config.js.");
    }

    // Sign in with Supabase Authentication
    const { data, error } =
      await queueflowClient.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    const user = data.user;

    // Find the staff profile
    const { data: staff, error: staffError } = await queueflowClient
      .from("staff_members")
      .select("id, full_name, email, is_active")
      .eq("id", user.id)
      .eq("email", user.email)
      .maybeSingle();

    if (staffError) throw staffError;

    if (!staff || !staff.is_active) {
      await queueflowClient.auth.signOut();
      throw new Error("No active staff profile found for this account.");
    }

    // Find assigned counters
    const { data: assignments, error: assignmentError } =
      await queueflowClient
        .from("staff_counter_assignments")
        .select("counter_id, shift_name, counters(counter_name, organization)")
        .eq("staff_id", user.id);

    if (assignmentError) throw assignmentError;

    if (!assignments || assignments.length === 0) {
      await queueflowClient.auth.signOut();
      throw new Error("No counter has been assigned to your account.");
    }

    // Save staff information for the next page
    sessionStorage.setItem(
      "queueflowStaff",
      JSON.stringify({
        id: staff.id,
        name: staff.full_name,
        email: staff.email,
        assignments
      })
    );

   message.textContent = "Login successful! Opening dashboard...";

window.location.href = "staff-dashboard.html";

  } catch (error) {
    console.error("Staff login error:", error);
    message.textContent = error.message || "Login failed. Please try again.";
  }
});
