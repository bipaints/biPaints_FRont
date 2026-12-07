/// <reference types="vite/client" />

// Tells TypeScript which VITE_* environment variables exist, so
// import.meta.env.VITE_API_URL is typed and autocompleted.
interface ImportMetaEnv {
  /** Base URL of the FastAPI backend, e.g. http://localhost:8000 or https://api.bipaints.com */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
