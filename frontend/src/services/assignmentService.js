import { apiFetch } from "./api";

const item = (base, id, action = "") => `${base}/${encodeURIComponent(id)}${action && `/${action}`}`;
const post = (path, body) => apiFetch(path, { method: "POST", ...(body ? { body } : {}) });

// Student
export const fetchAssignments = () => apiFetch("/api/assignments");
export const fetchAssignment = (id) => apiFetch(item("/api/assignments", id));
export const startAssignment = (id, restart = false) => post(item("/api/assignments", id, "attempts"), restart ? { restart } : undefined);
export const fetchMyClasses = () => apiFetch("/api/classes");
export const joinClass = (code) => post("/api/classes/join", { code });
export const leaveClass = (id) => apiFetch(item("/api/classes", id), { method: "DELETE" });

// Teacher
const rooms = "/api/teacher/classrooms";
export const fetchClassrooms = () => apiFetch(rooms);
export const createClassroom = (name) => post(rooms, { name });
export const updateClassroom = (id, change) => apiFetch(item(rooms, id), { method: "PATCH", body: change });
export const removeMember = (id, userId) => apiFetch(item(rooms, id, `members/${encodeURIComponent(userId)}`), { method: "DELETE" });

const work = "/api/teacher/assignments";
export const fetchTeacherAssignments = () => apiFetch(work);
export const fetchTeacherAssignment = (id) => apiFetch(item(work, id));
export const createAssignment = (assignment) => post(work, assignment);
export const updateAssignment = (id, version, assignment) => apiFetch(item(work, id), { method: "PUT", body: { version, assignment } });
export const deleteAssignment = (id) => apiFetch(item(work, id), { method: "DELETE" });
export const changeAssignment = (id, action, version) => post(item(work, id, action), { version });
export const duplicateAssignment = (id) => post(item(work, id, "duplicate"));
export const fetchResults = (id) => apiFetch(item(work, id, "results"));

/** Field messages from the server, keyed like the form. */
export const fieldErrors = (error) => error?.data?.fields ?? {};
