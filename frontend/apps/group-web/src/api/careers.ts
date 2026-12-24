/**
 * Careers API client — every call the website makes to the Careers backend.
 *
 * Public:  getOpenJobs(), submitApplication()
 * HR only: hrLogin(), adminListJobs(), adminCreateJob(), adminSetJobOpen(),
 *          adminListApplications(), adminDownloadResume(), adminSetStatus()
 * Main admin only: teamList(), teamAdd(), teamUpdate(), adminStorageCleanup()
 * Storage meter:   adminStorage()
 *
 * The API address comes from VITE_API_URL (same as the Subscribe form):
 *   local:   .env.local       -> VITE_API_URL=http://localhost:8000
 *   Netlify: .env.production  -> the Render URL
 */

// ---------------------------------------------------------------------------
// Shared lists — MUST match backend/app/careers/models.py
// ---------------------------------------------------------------------------
export const BUSINESSES = [
  'BI Paints',
  'BI Modular/Interiors',
  'BI Electronics',
  'BI Agriculture',
  'BI Homeopathic',
  'BI Engineering',
] as const;
export const JOB_TYPES = ['Full-time', 'Part-time', 'Internship', 'Contract'] as const;
export const APPLICATION_STATUSES = ['New', 'Shortlisted', 'Rejected', 'Hired'] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

// ---------------------------------------------------------------------------
// Shapes of the data (match backend/app/careers/schemas.py)
// ---------------------------------------------------------------------------
export interface Job {
  id: number;
  title: string;
  business: string;
  location: string;
  job_type: string;
  experience: string;
  description: string; // "About the Role"
  // Optional details (multi-line fields = one bullet per line)
  responsibilities?: string | null;
  requirements?: string | null;
  good_to_have?: string | null;
  benefits?: string | null; // "What We Offer"
  skills?: string | null; // comma-separated, e.g. "Sales, Excel"
  salary?: string | null;
  is_open: boolean;
  created_at: string; // ISO date text, e.g. "2026-12-11T10:30:00Z"
  created_by?: string | null; // only on the admin page
}

export interface NewJob {
  title: string;
  business: string;
  location: string;
  job_type: string;
  experience: string;
  description: string;
  responsibilities: string;
  requirements: string;
  good_to_have: string;
  benefits: string;
  skills: string;
  salary: string;
}

export interface ApplicationInput {
  full_name: string;
  mobile: string;
  email: string;
  job_id: number;
  remarks: string;
  resume: File;
}

export interface Application {
  id: number;
  job_id: number;
  job_title: string;
  business: string;
  full_name: string;
  mobile: string;
  email: string;
  remarks: string | null;
  resume_filename: string;
  resume_size: number;
  status: ApplicationStatus;
  status_updated_by: string | null;
  status_updated_at: string | null;
  resume_removed_at?: string | null; // set = the resume file was removed by storage cleanup
  created_at: string;
}

/** Numbers for the storage meter on the HR dashboard. */
export interface StorageInfo {
  used_bytes: number; // the whole database
  limit_bytes: number; // the plan size (512 MB on Neon free)
  resumes_bytes: number; // resume files still stored
  resumes_stored: number;
  applications: number;
}

export interface CleanupResult {
  dry_run: boolean;
  resumes: number; // how many resume files are (or would be) removed
  bytes_freed: number;
}

/** Who is logged in on the admin page (saved in sessionStorage). */
export interface AdminSession {
  token: string;
  email: string;
  name: string;
  role: 'owner' | 'hr'; // owner = main admin (can manage the team)
}

/** A team member (extra HR admin). */
export interface TeamMember {
  id: number;
  full_name: string;
  email: string;
  is_active: boolean;
  is_owner: boolean; // true = also a main admin (team + storage cleanup)
  created_at: string;
  created_by: string | null;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
/**
 * One error type for every failed call.
 *   message     -> text to show above the form
 *   fieldErrors -> { mobile: "Enter a valid ..." } to show under each input
 *   status      -> HTTP status (401 = HR must log in again, 0 = no connection)
 */
export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

// Remove a trailing "/" so we never build "https://api.x.com//api/...".
const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

// Render free "sleeps" after 15 min idle; waking up can take ~1 minute.
const TIMEOUT_MS = 90_000;

const NETWORK_ERROR =
  'Could not reach the server. Please check your internet connection and try again.';

/**
 * Turn any error answer from the backend into an ApiError.
 * The backend sends 3 shapes:
 *   422 -> { message, errors: [{ field, message }] }
 *   400/409 -> { detail: { field, message } }
 *   401/404/503 -> { detail: "text" }
 */
async function toApiError(response: Response): Promise<ApiError> {
  // .catch: if the body is not JSON, use an empty object instead of crashing.
  const data = await response.json().catch(() => ({}));
  const fieldErrors: Record<string, string> = {};

  if (Array.isArray(data.errors)) {
    for (const err of data.errors) fieldErrors[err.field] = err.message;
  }
  if (data.detail && typeof data.detail === 'object') {
    if (data.detail.field) fieldErrors[data.detail.field] = data.detail.message;
    return new ApiError(data.detail.message ?? 'Something went wrong.', response.status, fieldErrors);
  }
  if (response.status === 429) {
    return new ApiError('Too many attempts. Please wait a few minutes and try again.', 429);
  }
  const message =
    (typeof data.detail === 'string' && data.detail) ||
    data.message ||
    'Something went wrong. Please try again.';
  return new ApiError(message, response.status, fieldErrors);
}

/**
 * The ONE place that calls fetch(). Adds the timeout, the HR token (if given)
 * and error handling. Returns the raw Response when ok.
 */
async function request(path: string, options: RequestInit = {}, token?: string): Promise<Response> {
  if (!API_URL) {
    console.error('[careers] VITE_API_URL is not set — see frontend/apps/group-web/.env.example');
    throw new ApiError(NETWORK_ERROR, 0);
  }

  const headers = new Headers(options.headers);
  // HR routes: send the login token as "Authorization: Bearer <token>".
  if (token) headers.set('Authorization', `Bearer ${token}`);

  // AbortController lets us cancel the request after TIMEOUT_MS.
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers, signal: controller.signal });
  } catch {
    // No internet, server down, CORS blocked, or timeout.
    throw new ApiError(NETWORK_ERROR, 0);
  } finally {
    window.clearTimeout(timer);
  }

  if (!response.ok) throw await toApiError(response);
  return response;
}

/** Shortcut for JSON requests: sends JSON (if body given) and reads JSON back. */
async function requestJson<T>(path: string, method = 'GET', body?: unknown, token?: string): Promise<T> {
  const options: RequestInit = { method };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
    options.headers = { 'Content-Type': 'application/json' };
  }
  const response = await request(path, options, token);
  return (await response.json()) as T;
}

// ===========================================================================
// PUBLIC
// ===========================================================================

/** Open jobs for the Careers page, newest first. */
export function getOpenJobs(): Promise<Job[]> {
  return requestJson<Job[]>('/api/careers/jobs');
}

/** Send one application with the resume file. Returns the thank-you message. */
export async function submitApplication(input: ApplicationInput): Promise<string> {
  // FormData = the "multipart" format browsers use to upload files.
  // We do NOT set Content-Type ourselves: the browser adds it automatically
  // together with the special "boundary" text that separates the fields.
  const form = new FormData();
  form.append('full_name', input.full_name);
  form.append('mobile', input.mobile);
  form.append('email', input.email);
  form.append('job_id', String(input.job_id));
  form.append('remarks', input.remarks);
  form.append('resume', input.resume);

  const response = await request('/api/careers/applications', { method: 'POST', body: form });
  const data = await response.json();
  return data.message as string;
}

// ===========================================================================
// HR ONLY (every function needs the token from hrLogin)
// ===========================================================================

/** Log in (main admin or team member). Returns the token + who logged in. */
export async function hrLogin(username: string, password: string): Promise<AdminSession> {
  const data = await requestJson<{ access_token: string; email: string; name: string; role: 'owner' | 'hr' }>(
    '/api/careers/admin/login',
    'POST',
    { username, password },
  );
  return { token: data.access_token, email: data.email, name: data.name, role: data.role };
}

export function adminListJobs(token: string): Promise<Job[]> {
  return requestJson<Job[]>('/api/careers/admin/jobs', 'GET', undefined, token);
}

export function adminCreateJob(token: string, job: NewJob): Promise<Job> {
  return requestJson<Job>('/api/careers/admin/jobs', 'POST', job, token);
}

/** Edit a job: only the fields you pass are changed. */
export function adminUpdateJob(token: string, jobId: number, changes: Partial<NewJob>): Promise<Job> {
  return requestJson<Job>(`/api/careers/admin/jobs/${jobId}`, 'PATCH', changes, token);
}

/** isOpen=false closes the job, true reopens it. */
export function adminSetJobOpen(token: string, jobId: number, isOpen: boolean): Promise<Job> {
  return requestJson<Job>(`/api/careers/admin/jobs/${jobId}`, 'PATCH', { is_open: isOpen }, token);
}

/** All applications, or only one job's when jobId is given. */
export function adminListApplications(token: string, jobId?: number): Promise<Application[]> {
  const query = jobId ? `?job_id=${jobId}` : '';
  return requestJson<Application[]>(`/api/careers/admin/applications${query}`, 'GET', undefined, token);
}

export function adminSetStatus(token: string, applicationId: number, status: ApplicationStatus): Promise<Application> {
  return requestJson<Application>(`/api/careers/admin/applications/${applicationId}`, 'PATCH', { status }, token);
}

/** Permanently delete one application (and its resume). The server answers 204 with no body. */
export async function adminDeleteApplication(token: string, applicationId: number): Promise<void> {
  await request(`/api/careers/admin/applications/${applicationId}`, { method: 'DELETE' }, token);
}

/**
 * Fetch a resume file (for the preview popup or for download).
 * A normal <a href> link cannot send the token header, so we fetch it ourselves.
 */
export async function adminFetchResume(token: string, applicationId: number): Promise<Blob> {
  const response = await request(`/api/careers/admin/applications/${applicationId}/resume`, {}, token);
  return response.blob(); // the file bytes (with its type, e.g. application/pdf)
}

/** Save a file that is already in memory (e.g. the previewed resume). */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob); // a temporary local address for the bytes
  const link = document.createElement('a');
  link.href = url;
  link.download = filename; // the name to save as
  link.click();
  // Free the memory a moment later (freeing it at once can cancel the download).
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Download a resume straight away (without previewing). */
export async function adminDownloadResume(token: string, application: Application): Promise<void> {
  saveBlob(await adminFetchResume(token, application.id), application.resume_filename);
}

// ===========================================================================
// MAIN ADMIN ONLY — the Team tab
// ===========================================================================
export function teamList(token: string): Promise<TeamMember[]> {
  return requestJson<TeamMember[]>('/api/careers/admin/team', 'GET', undefined, token);
}

export function teamAdd(
  token: string,
  member: { full_name: string; email: string; password: string; is_owner: boolean },
): Promise<TeamMember> {
  return requestJson<TeamMember>('/api/careers/admin/team', 'POST', member, token);
}

/** Deactivate/reactivate (is_active), set a new password, and/or give or remove main-admin rights (is_owner). */
export function teamUpdate(
  token: string,
  memberId: number,
  changes: { is_active?: boolean; password?: string; is_owner?: boolean },
): Promise<TeamMember> {
  return requestJson<TeamMember>(`/api/careers/admin/team/${memberId}`, 'PATCH', changes, token);
}

// ===========================================================================
// STORAGE — meter (all HR) + cleanup (main admin only)
// ===========================================================================
export function adminStorage(token: string): Promise<StorageInfo> {
  return requestJson<StorageInfo>('/api/careers/admin/storage', 'GET', undefined, token);
}

/**
 * Remove the resume FILES of Rejected applications older than `olderThanDays`.
 * dryRun=true only counts (the preview); dryRun=false really removes them.
 */
export function adminStorageCleanup(token: string, olderThanDays: number, dryRun: boolean): Promise<CleanupResult> {
  return requestJson<CleanupResult>(
    '/api/careers/admin/storage/cleanup',
    'POST',
    { older_than_days: olderThanDays, dry_run: dryRun },
    token,
  );
}

