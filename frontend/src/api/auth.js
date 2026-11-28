import client from "./client";

export const getMe = () => client.get("/auth/me/").then((res) => res.data);

export const login = (username, password) =>
  client.post("/auth/login/", { username, password }).then((res) => res.data);

export const logout = () => client.post("/auth/logout/");