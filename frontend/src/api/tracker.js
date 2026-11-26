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