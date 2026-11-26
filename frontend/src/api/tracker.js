import client from "./client";

export const getToday = (date) =>
  client.get("/today/", { params: { date } }).then((res) => res.data);

export const getProjects = () =>
  client.get("/projects/").then((res) => res.data);