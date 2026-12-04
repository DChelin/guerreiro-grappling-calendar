# Guerreiro Grappling Calendar

Responsive class timetable for Guerreiro Grappling, built with React, Vite, FullCalendar and Supabase.

## Current milestone
- Responsive weekly, monthly and agenda calendar views.
- Discipline filters and class detail modal.
- Admin login with recurring class create/edit/enable/disable controls.
- Individual occurrence cancellation and reinstatement without cancelling a whole series.
- South African timezone (`Africa/Johannesburg`).
- Preview timetable for development before Supabase is configured.
- Supabase schema for recurring weekly series, individual occurrence cancellations, category colours and admin access policies.
- GitHub Actions deployment workflow for GitHub Pages.

## Setup
1. Open the Supabase project and go to **SQL Editor**.
2. Run the complete `supabase/schema.sql` file from this repository.
3. In Supabase → **Authentication → Users**, create the administrator login.
4. Copy the new user's UUID and add it to `public.admin_users`. The SQL file includes the exact command; replace the example email with the login email.
5. In GitHub → repository **Settings → Secrets and variables → Actions**, add:
   - `VITE_SUPABASE_URL`: the Supabase project URL
   - `VITE_SUPABASE_ANON_KEY`: the Supabase publishable key
6. In GitHub → repository **Settings → Pages**, choose **GitHub Actions** as the deployment source.
7. Push to `main`. GitHub Actions will build and publish the app.

## Local development
```bash
npm install
npm run dev
```
Copy `.env.example` to `.env` and enter the Supabase URL and publishable key to connect locally. Without those values, the app displays the preview timetable.

## Security
Only the Supabase publishable/anon key belongs in frontend configuration. Never put a Supabase service-role or secret key in this repository or in Vite environment variables. Row-level security is enabled; only UUIDs listed in `admin_users` can manage calendar records.

## Seed schedule
The schema seeds the 19 confirmed weekly classes beginning 1 January 2024. Re-running the seed is safe and does not duplicate the class series. Occurrence cancellations are stored in `class_exceptions`; they do not cancel the whole recurring series.
