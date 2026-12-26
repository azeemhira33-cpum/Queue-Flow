# QueueFlow + Supabase setup

## 1. Create the Supabase project
1. Open https://supabase.com/dashboard and create a project.
2. Open **SQL Editor**, create a new query, paste all of `supabase-schema.sql`, and run it.
3. Open the project's **Connect** panel or **API Keys** settings. Copy the Project URL and the **publishable** key (often starts with `sb_publishable_`).
4. Open `supabase-config.js` and replace `YOUR_SUPABASE_PROJECT_URL` and `YOUR_SUPABASE_PUBLISHABLE_KEY` with those values.
5. Save the file. Do not put a database password, secret key, or service-role key in browser JavaScript.

## 2. Run the website
Open the `Hackathon` folder in VS Code. Use the Live Server extension and open `appointment.html` for the admin dashboard. Open `booking.html` for the customer appointment form. Avoid opening the files as `file://` if possible; use Live Server.

## 3. Verify it works
- In `appointment.html`, change a counter status, add a service, or edit department hours. Check `queueflow_dashboard` in Supabase Table Editor. The selected organization's row should be saved.
- In `booking.html`, submit a test booking with a future date. Check `appointments` in Supabase Table Editor.
- Refresh the dashboard and check that settings remain saved.

## Important security note
This is a hackathon/demo integration. The dashboard has no authentication yet, so the SQL policies allow public visitors to read and change the dashboard's demo state. Appointment rows can be inserted publicly but cannot be read by anonymous visitors. Do not use this configuration with real customer information or a public production deployment until you add Supabase Auth for staff, restrict dashboard policies to authorized users, add server-side validation/rate limiting and spam protection, and provide an authenticated staff view for appointments.

The existing `appointment.html` is the admin dashboard. A separate `booking.html` page was added for customers so the current dashboard layout stays intact.
