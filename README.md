# Campus Offer Vault

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/003f2105-f5f6-47c4-9e2d-5a86cb22fee2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## MongoDB server configuration

The browser talks only to TanStack server functions. MongoDB credentials must stay in server environment variables and must not use the `VITE_` prefix.

For local development, put these values in the ignored `.env.local` file:

```dotenv
MONGODB_URI=<Atlas connection URI>
MONGODB_DB_NAME=college_placement
APP_URL=http://localhost:5173
```

For production, configure `MONGODB_URI` and `MONGODB_DB_NAME` as server-side secrets/variables in the deployment environment. Student registration does not require email confirmation; password recovery needs `APP_URL`, `RESEND_API_KEY`, and `AUTH_EMAIL_FROM`. The Worker needs Node.js compatibility enabled to use MongoDB's native driver.

The app creates its MongoDB collections and indexes on first use. Existing Supabase records are not copied automatically; export and import them before switching production traffic. Existing Supabase password sessions are not reusable with the MongoDB session system, so imported users will need to confirm/reset their passwords.

To prepare a placement administrator in the new database, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the local shell and run `npm run bootstrap:admin`. This creates the administrator if needed or resets that account's password and role. Do not put the administrator password in source control.
