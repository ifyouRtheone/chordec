const BASE = "";  // Vite proxy handles /api → backend in dev

export async function analyzeFile(file) {
  const form = new FormData();
  form.append("file", file);

  const res = await fetch(`${BASE}/api/analyze`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Analysis failed");
  }
  return res.json();
}

export function audioUrl(taskId) {
  return `${BASE}/api/audio/${taskId}`;
}

export function midiUrl(taskId) {
  return `${BASE}/api/midi/${taskId}`;
}
