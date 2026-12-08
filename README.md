# Pipelix CRM public website

This one-page site describes Pipelix CRM and lets potential clients request a demo. The product previews use fictional sample data. The CRM sign-in link opens the existing Pipelix application.

## Develop locally

Use Node.js 24. Run `npm ci`, `npm run build`, and `npm test`. Run `npm run dev` to preview the site and a temporary local database. The development server listens on all network interfaces and prints LAN URLs, so another device on the same network can open the displayed `http://192.168.x.x:5173` address. If Windows Firewall prompts for access, allow Node.js on private networks.

## Demo requests

The hosted form writes to the `demo_inquiries` table in the private Sites D1 database. Site owners and authorized editors can review entries using the Sites database view. The public website provides no endpoint for reading submissions.

Hosting uses the built Worker in `dist/server/index.js` and the schema in `drizzle/`. The Inter font license is in `src/assets/Inter-OFL.txt`.
