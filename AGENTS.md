# Repository Guidelines

## Project Structure & Module Organization

Linkforge pairs a React frontend with an Express.js backend on Node.js. The repository currently contains project documentation, with setup notes in [readme.md](readme.md). As application packages are added, keep React components and browser assets with the frontend and Express routes and server logic with the backend. Keep tests with the package they exercise.

## Build, Test, and Development Commands

Once npm packages are available, run commands from the directory containing the relevant `package.json`.

- `npm install` installs dependencies. `npm run` lists the package’s scripts.
- `npm run dev` or `npm start` starts the development server when the corresponding script is defined.
- `npm run build` builds the package and `npm test` runs its tests when those scripts are defined.

## Coding Style & Naming Conventions

Prefer two-space indentation for new JavaScript and JSX. Use PascalCase for React components, such as `LinkCard`, and camelCase for functions and variables, such as `formatLink`. Follow the package’s formatter and linter settings when configured.

## Testing Guidelines

Follow the package’s test runner conventions once configured. Use descriptive names such as `LinkCard.test.jsx` or `links.test.js`. Cover changed behavior and relevant failure cases. Run the affected package’s tests and report any manual checks in the pull request.

## Commits & Pull Requests

The initial commit, `Create readme.md`, uses a short, imperative subject. Use the same style for new commits, such as `Add link validation`. Target `main` and explain what changed, why it changed, and how you verified it. Link related issues and include screenshots for visible UI changes.
