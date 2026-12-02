import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000",
  timeout: 120000,
});

export async function analyzeImage(file) {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post("/api/analyze", form);
  return data;
}

export async function getModelInfo() {
  const { data } = await api.get("/api/model-info");
  return data;
}

export async function getHealth() {
  const { data } = await api.get("/api/health");
  return data;
}
