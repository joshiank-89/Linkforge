# Linkforge

Linkforge is a JavaScript project with a React frontend and an Express.js backend running on Node.js.

## Local development

You’ll need Node.js, npm, and a local copy of the application source. The steps below assume the project uses npm.

1. Open a terminal in the directory containing the project’s `package.json`. If the frontend and backend each have their own npm package, follow these steps in each package directory.
2. Install the dependencies.

   ```sh
   npm install
   ```

3. Check `package.json` for the available scripts, or list them in the terminal.

   ```sh
   npm run
   ```

4. Run the script that starts the application. For example, use `npm run dev` if the package defines a `dev` script, or `npm start` if it defines a `start` script. Use separate terminals if the frontend and backend have separate startup scripts.
5. Open the React frontend at the local address reported by its development server.
