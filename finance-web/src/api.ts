import { fetchAuthSession } from "aws-amplify/auth";

const API_URL = "https://yb8mnfsbek.execute-api.us-east-1.amazonaws.com/Prod";

export async function apiFetch(
  path: string,
  options: RequestInit = {},
  token?: string
) {
  const url = `${API_URL}${path}`;

  // 🔐 Ensure we always have a valid token
  if (!token) {
    try {
      const session = await fetchAuthSession();
      token = session.tokens?.idToken?.toString() ?? null;
      if (!token) {
        console.warn("⚠️ No token found from fetchAuthSession()");
      }
    } catch (err) {
      console.warn("⚠️ Could not fetch session:", err);
    }
  }

  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  } else {
    console.error("❌ No Authorization token for", path);
  }

  const res = await fetch(url, { ...options, headers });

  let data: any;
  try {
    data = await res.json();
  } catch {
    data = {};
  }

if (!res.ok) {
  console.error("API Error:", res.status, data);

  // 🔁 Handle expired or invalid token
  if (res.status === 401) {
    console.warn("🔁 Token expired — forcing refresh or logout");
    localStorage.removeItem("idToken");
    // Optional: redirect or notify the user
    // window.location.href = "/login"; 
    throw new Error("Session expired, please log in again.");
  }

  throw new Error(`API error: ${res.status}`);
}

return data;


}
