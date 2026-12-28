# 🩺 MediCare Plus

Clinic website with online doctor appointments, live time-slot availability and an admin dashboard.

**Live demo:** https://syedmuxamilshah2021-byte.github.io/medicare-plus/

## Tech stack

- **Backend:** Node.js, Express (REST API)
- **Database:** JSON file store (`data/db.json`, created automatically from `data/seed.json`)
- **Frontend:** HTML5, CSS3 (responsive, no framework), vanilla JavaScript (Fetch API)

## Features

- Doctor directory from the API with specialty filter and search
- Appointment booking: pick doctor, date and a free time slot
- Slots are generated on the server from each doctor's working days; booked slots are hidden
- Double booking is blocked on the server, past dates and past times are rejected
- Patients can check or cancel their appointment with ID + phone
- Admin dashboard (key protected): today's appointments, filters, mark completed / no-show
- Contact form, responsive design, floating WhatsApp button

## Pages

- `/` - Home
- `/doctors` - Our Doctors
- `/appointment` - Book Appointment
- `/status` - Appointment Status
- `/services` - Services
- `/contact` - Contact
- `/admin` - Admin Panel

## API endpoints

| Method | Route | Description |
|---|---|---|
| GET | `/api/specialties` | List specialties |
| GET | `/api/doctors?specialty=&q=` | List doctors |
| GET | `/api/doctors/:id` | Doctor details |
| GET | `/api/doctors/:id/slots?date=` | Free time slots for a date |
| POST | `/api/appointments` | Book an appointment |
| GET | `/api/appointments/:id?phone=` | Check an appointment |
| POST | `/api/appointments/:id/cancel` | Cancel an appointment |
| GET | `/api/admin/appointments?date=` | All appointments (admin) |
| PATCH | `/api/admin/appointments/:id` | Update status (admin) |
| POST | `/api/contact` | Send a message |

## Run locally

```bash
npm install
npm start
```

Then open http://localhost:3000

## Admin panel

Open `/admin` and enter the admin key. Default key: `admin123`. Change it on your host with the `ADMIN_KEY` environment variable.

## GitHub Pages demo

GitHub Pages only serves static files, so `docs/` holds a static build where the same API code runs in the browser and data is saved in `localStorage`. After changing the app, rebuild it with `npm run build:pages` and commit `docs/`.

Pages settings: Deploy from a branch, branch `main`, folder `/docs`.

## Deploy (free) on Render

1. Push this folder to a GitHub repo.
2. On render.com: New > Web Service > pick the repo.
3. Build command: `npm install` | Start command: `npm start`.
4. (Optional) add env var `ADMIN_KEY`.

Note: on free hosts the JSON data resets when the server restarts. That is fine for a portfolio demo.

## Contact

WhatsApp: [0331-0331124](https://wa.me/923310331124)
