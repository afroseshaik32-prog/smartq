# SmartQ

SmartQ is a digital queue and appointment management system. The frontend uses React and Vite. The backend uses Node.js, Express, MongoDB, and Socket.IO.

## Requirements

- Node.js 20.19 or newer
- npm
- MongoDB running locally or a MongoDB connection URI

## Setup

1. Open a terminal in `smartq/server` and install backend packages:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env`. Set `MONGO_URI`, a private `JWT_SECRET`, and the Super Admin phone and password. Keep `.env` private and do not commit it.

3. Gmail notifications: enable 2-Step Verification for the Gmail account, create a Google App Password, and set `GMAIL_USER` and `GMAIL_APP_PASSWORD` in `server/.env` (not your regular Gmail password). Spaces in the 16-character App Password are accepted. Restart the server after changing `.env`. Email needs a customer email address; customers can save one in their dashboard. Booking continues if email delivery fails.

4. Seed or update the Super Admin account:

   ```sh
   npm run seed:admin
   ```

5. Start the backend in `smartq/server`:

   ```sh
   npm run dev
   ```

6. In a second terminal, install and start the frontend:

   ```sh
   cd smartq/client
   npm install
   npm run dev
   ```

7. Open the Vite URL printed in the terminal, usually `http://localhost:5173`.

## First use

1. Sign in with the Super Admin phone and password from `.env`.
2. Approve an organization that registered from the home page, or create one from the Super Admin workspace.
3. Sign in as its Org Admin. Add branches, departments, services, and staff. Choose **Live Queue** or configure **Time-Slot Appointment** days, hours, and slot length for each service.
4. Register a customer with a phone number. Email is optional; existing customers can add one under **Email notifications**.
5. Open the Staff account in another browser session to call tokens, manage appointments, scan check-in QRs, and see live queue updates.

## Features

- Public directory of approved organizations
- Customer booking through Organization → Branch → Department → Service
- Live queue tokens and configurable time-slot appointments
- Appointment booking, cancellation, rescheduling, and double-booking protection
- Socket.IO queue updates
- Venue and customer booking QR codes, staff webcam scanning, QR image upload, and manual check-in codes
- Staff service lifecycle controls: call, start, complete, skip/no-show, and recall
- Org Admin branch, department, service, staff, and date-range report management
- Simulated SMS messages are printed by `server/sms.js`; SMS is not sent to a phone
- Optional Gmail confirmations, reminders, and turn notifications through Nodemailer

To verify email delivery, sign in as a customer, save an email address in **Email notifications**, and click **Send test email**. Check the inbox and spam folder. A failed test displays a setup message; check the server terminal for the SMTP error. Gmail credentials are required for actual delivery.

## Testing and checks

Build the frontend:

```sh
cd smartq/client
npm run build
```

Check backend JavaScript syntax:

```sh
cd smartq/server
node --check index.js
```

Use separate customer, staff, Org Admin, and Super Admin accounts to check the role-specific workflows. Socket.IO updates require the browser and server to remain connected.

## Phone and QR camera testing

On the computer, run Vite so other devices can reach it:

```sh
npm run dev -- --host 0.0.0.0
```

Open the computer's LAN address from the phone, such as `http://192.168.1.20:5173`, with both devices on the same network. Use that same LAN-address version of SmartQ when generating venue QRs. Camera APIs generally require HTTPS outside `localhost`, so use an HTTPS local certificate or a secure tunnel for camera scanning from a phone. Localhost on a phone means the phone itself, not the computer.
