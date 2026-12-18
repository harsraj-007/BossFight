const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const getToken = () => localStorage.getItem("token");

const PUBLIC_PATHS = ["/login", "/signup", "/guide", "/verify-email", "/reset-password"];

const handleResponse = async (res) => {
  let data = {};
  try {
    data = await res.json();
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    if (
      res.status === 401 &&
      getToken() &&
      !PUBLIC_PATHS.includes(window.location.pathname)
    ) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    const err = new Error(data.error || `HTTP Error ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
};

const request = (
  path,
  { method = "GET", body, auth = true, isMultipart = false, headers: extraHeaders = {} } = {}
) => {
  const headers = { ...extraHeaders };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (!isMultipart && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  return fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: isMultipart ? body : body !== undefined ? JSON.stringify(body) : undefined,
  }).then(handleResponse);
};

export const api = {
  // Auth
  login: (creds) => request("/login", { method: "POST", body: creds, auth: false }),
  signup: (data) => request("/signup", { method: "POST", body: data, auth: false }),
  verifyEmail: (token) => request("/verify-email", { method: "POST", body: { token }, auth: false }),
  resendVerification: (email) =>
    request("/resend-verification", { method: "POST", body: { email }, auth: false }),
  forgotPassword: (email) =>
    request("/forgot-password", { method: "POST", body: { email }, auth: false }),
  resetPassword: (payload) =>
    request("/reset-password", { method: "POST", body: payload, auth: false }),

  // Profile & Credits
  getProfile: () => request("/profile"),
  updateProfile: (payload) => request("/profile", { method: "PATCH", body: payload }),
  changePassword: (payload) =>
    request("/profile/change-password", { method: "POST", body: payload }),
  getCredits: () => request("/credits"),
  requestCredits: () => request("/request-credits", { method: "POST" }),

  // Payments (Idempotent Checkout)
  getCreditPacks: () => request("/payments/packs"),
  createPaymentOrder: (packId, idempotencyKey) =>
    request("/payments/create-order", {
      method: "POST",
      body: { packId },
      headers: { "Idempotency-Key": idempotencyKey },
    }),
  verifyPayment: (payload) =>
    request("/payments/verify", { method: "POST", body: payload }),

  // Arena & History
  getBankStats: () => request("/bank-stats"),
  getHistory: () => request("/history"),
  getInterview: (id) => request(`/interview/${id}`),
  generateQuestions: (formData) =>
    request("/generate-questions", {
      method: "POST",
      body: formData,
      isMultipart: true,
    }),
  evaluateInterview: (payload) =>
    request("/evaluate-interview", { method: "POST", body: payload }),
  retakeInterview: (originalInterviewId) =>
    request("/retake-interview", {
      method: "POST",
      body: { originalInterviewId },
    }),

  // Study Codex
  getStudyQuestions: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/study/questions${query ? `?${query}` : ""}`);
  },
  toggleStudyBookmark: (questionId) =>
    request(`/study/bookmark/${questionId}`, { method: "POST" }),

  // Admin
  adminGetUsers: () => request("/admin/users"),
  adminGetQueue: () => request("/admin/rag-queue"),
  adminGrantCredits: (payload) =>
    request("/admin/grant-credits", { method: "POST", body: payload }),
  adminApproveQuestion: (id) =>
    request(`/admin/approve-question/${id}`, { method: "POST" }),
  adminRejectQuestion: (id) =>
    request(`/admin/reject-question/${id}`, { method: "DELETE" }),
  adminApproveAll: () =>
    request("/admin/approve-all-pending", { method: "POST" }),
  adminResolveGaps: (payload) =>
    request("/admin/resolve-gaps", { method: "POST", body: payload }),
};

export default BASE_URL;
