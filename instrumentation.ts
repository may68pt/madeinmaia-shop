/* Runs once when the server starts. Starts the Every Day reminder timer (lib/everyday-reminders.ts). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startReminders } = await import("./lib/everyday-reminders");
    startReminders();
  }
}
