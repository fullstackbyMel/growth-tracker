import client from "./client";

// Each function returns the response's data directly,
// so components never deal with Axios details.

// ---------- Dashboard / daily view ----------
export const getToday = (date) =>
  client.get("/today/", { params: { date } }).then((res) => res.data);

// ---------- Projects ----------
export const getProjects = () =>
  client.get("/projects/").then((res) => res.data);

export const getProject = (id) =>
  client.get(`/projects/${id}/`).then((res) => res.data);

export const createProject = (data) =>
  client.post("/projects/", data).then((res) => res.data);

// PATCH sends only the fields that changed (PUT would require all of them).
export const updateProject = (id, data) =>
  client.patch(`/projects/${id}/`, data).then((res) => res.data);

// Django answers 204 No Content, so there is nothing to return.
export const deleteProject = (id) => client.delete(`/projects/${id}/`);

// ---------- Tasks ----------
// params can be { project, status, date, date_from, date_to }
export const getTasks = (params) =>
  client.get("/tasks/", { params }).then((res) => res.data);

export const createTask = (data) =>
  client.post("/tasks/", data).then((res) => res.data);

export const updateTask = (id, data) =>
  client.patch(`/tasks/${id}/`, data).then((res) => res.data);

export const deleteTask = (id) => client.delete(`/tasks/${id}/`);

// `order` is the list of ALL the project's task ids in the new order.
export const reorderTasks = (projectId, order) =>
  client
    .post(`/projects/${projectId}/reorder_tasks/`, { order })
    .then((res) => res.data);

// ---------- Completion ----------
// `date` is the user's LOCAL date at the moment of the click ("YYYY-MM-DD").
export const completeTask = (id, date, notes = "") =>
  client.post(`/tasks/${id}/complete/`, { date, notes }).then((res) => res.data);

// Undo keeps the history: Django stamps `undone_at` instead of deleting.
export const undoTask = (id) =>
  client.post(`/tasks/${id}/undo/`, {}).then((res) => res.data);

// ---------- Achievements ----------
// `date` is the user's LOCAL date, used for the streak calculation.
export const getAchievements = (date) =>
  client.get("/achievements/", { params: { date } }).then((res) => res.data);


// ---------- History ----------
// `date` is the user's LOCAL date, which anchors "the last 30 days" etc.
export const getHistory = (date) =>
  client.get("/history/", { params: { date } }).then((res) => res.data);

// ---------- AI task plans ----------
export const getAiStatus = () => client.get("/ai/status/").then((res) => res.data);

// Returns a DRAFT. Nothing is saved until saveTasksBulk is called.
export const generatePlan = (projectId, payload) =>
  client
    .post(`/projects/${projectId}/generate_plan/`, payload, { timeout: 45000 })
    .then((res) => res.data);

export const saveTasksBulk = (projectId, tasks) =>
  client.post(`/projects/${projectId}/bulk_tasks/`, { tasks }).then((res) => res.data);

// ---------- Outputs and AI review ----------
export const getSubmissions = (taskId) =>
  client.get(`/tasks/${taskId}/submissions/`).then((res) => res.data);

// Saves the output, then asks Django to review it (this can take a while).
export const submitOutput = (taskId, outputText) =>
  client
    .post(`/tasks/${taskId}/submissions/`, { output_text: outputText }, { timeout: 90000 })
    .then((res) => res.data);

export const reviewSubmission = (submissionId) =>
  client.post(`/submissions/${submissionId}/review/`, {}, { timeout: 90000 }).then((res) => res.data);

// ---------- Excel import ----------
// Reads and validates the file. Nothing is saved until saveTasksBulk is called.
export const previewImport = (projectId, file) => {
  const form = new FormData(); // the browser sets the multipart header itself
  form.append("file", file);
  return client
    .post(`/projects/${projectId}/import_preview/`, form, { timeout: 60000 })
    .then((res) => res.data);
};

// A plain link is enough for a download: the browser sends your login cookie.
export const importTemplateUrl = () => `${client.defaults.baseURL}/import/template/`;

// ---------- Calendar ----------
// start and end are "YYYY-MM-DD"; at most 42 days at a time.
export const getCalendar = (start, end) =>
  client.get("/calendar/", { params: { start, end } }).then((res) => res.data);

// ---------- Restart ("back to Day 1") ----------
// Describes what a restart would do. Changes nothing.
export const previewRestart = (projectId, date) =>
  client.get(`/projects/${projectId}/restart_preview/`, { params: { date } }).then((res) => res.data);

export const restartProject = (projectId, date) =>
  client.post(`/projects/${projectId}/restart/`, { date }).then((res) => res.data);