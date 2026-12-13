const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "API request failed");
  }
  return data;
}

export function getHealth() {
  return request("/health");
}

export function getCuisineRequests(campus) {
  const query = campus ? `?campus=${encodeURIComponent(campus)}` : "";
  return request(`/cuisines${query}`);
}

export function createCuisineRequest(payload) {
  return request("/cuisines", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function voteForCuisineRequest(requestId, studentId) {
  return request(`/cuisines/${requestId}/vote`, {
    method: "POST",
    body: JSON.stringify({ studentId })
  });
}

export function getDemandAnalytics(campus) {
  const query = campus ? `?campus=${encodeURIComponent(campus)}` : "";
  return request(`/cuisines/analytics/summary${query}`);
}
