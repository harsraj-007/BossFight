const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const getToken = () => localStorage.getItem("token");

const getHeaders = (isMultipart = false) => {
  const headers = { Authorization: `Bearer ${getToken()}` };
  if (!isMultipart) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
};

const handleResponse = async (res) => {
  let data = {};
  try {
    data = await res.json();
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    if (res.status === 401 && getToken()) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    throw new Error(data.error || `HTTP Error ${res.status}`);
  }
  return data;
};

export const api = {
  // Auth
  login: (creds) =>
    fetch(`${BASE_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(creds),
    }).then(handleResponse),

  signup: (data) =>
    fetch(`${BASE_URL}/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(handleResponse),

  // User & Credits
  getCredits: () =>
    fetch(`${BASE_URL}/credits`, { headers: getHeaders() }).then(handleResponse),

  requestCredits: () =>
    fetch(`${BASE_URL}/request-credits`, {
      method: "POST",
      headers: getHeaders(),
    }).then(handleResponse),

  // Question Bank Stats
  getBankStats: () =>
    fetch(`${BASE_URL}/bank-stats`, { headers: getHeaders() }).then(handleResponse),

  // Arena Interactions
  getHistory: () =>
    fetch(`${BASE_URL}/history`, { headers: getHeaders() }).then(handleResponse),

  getInterview: (id) =>
    fetch(`${BASE_URL}/interview/${id}`, { headers: getHeaders() }).then(
      handleResponse
    ),

  generateQuestions: (formData) =>
    fetch(`${BASE_URL}/generate-questions`, {
      method: "POST",
      headers: getHeaders(true),
      body: formData,
    }).then(handleResponse),

  evaluateInterview: (payload) =>
    fetch(`${BASE_URL}/evaluate-interview`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    }).then(handleResponse),

  retakeInterview: (id) =>
    fetch(`${BASE_URL}/retake-interview`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ originalInterviewId: id }),
    }).then(handleResponse),

  // Admin Panel
  adminGetUsers: () =>
    fetch(`${BASE_URL}/admin/users`, { headers: getHeaders() }).then(
      handleResponse
    ),

  adminGetQueue: () =>
    fetch(`${BASE_URL}/admin/rag-queue`, { headers: getHeaders() }).then(
      handleResponse
    ),

  adminGrantCredits: (payload) =>
    fetch(`${BASE_URL}/admin/grant-credits`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    }).then(handleResponse),

  adminApproveQuestion: (id) =>
    fetch(`${BASE_URL}/admin/approve-question/${id}`, {
      method: "POST",
      headers: getHeaders(),
    }).then(handleResponse),

  adminRejectQuestion: (id) =>
    fetch(`${BASE_URL}/admin/reject-question/${id}`, {
      method: "DELETE",
      headers: getHeaders(),
    }).then(handleResponse),

  adminApproveAll: () =>
    fetch(`${BASE_URL}/admin/approve-all-pending`, {
      method: "POST",
      headers: getHeaders(),
    }).then(handleResponse),

  adminResolveGaps: (payload) =>
    fetch(`${BASE_URL}/admin/resolve-gaps`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    }).then(handleResponse),
};

export default BASE_URL;