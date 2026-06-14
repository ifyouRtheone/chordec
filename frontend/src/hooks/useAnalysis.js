import { useState, useCallback } from "react";
import { analyzeFile } from "../api";

export function useAnalysis() {
  const [status, setStatus] = useState("idle"); // idle | uploading | analyzing | done | error
  const [result, setResult] = useState(null);
  const [taskId, setTaskId] = useState(null);
  const [fileType, setFileType] = useState(null);
  const [error, setError] = useState(null);

  const analyze = useCallback(async (file) => {
    const ext = file.name.split(".").pop().toLowerCase();
    setFileType(["mid", "midi"].includes(ext) ? "midi" : "audio");
    setStatus("uploading");
    setError(null);

    try {
      const data = await analyzeFile(file);
      setTaskId(data.task_id);
      setResult(data.result);
      setStatus("done");
    } catch (e) {
      setError(e.message);
      setStatus("error");
    }
  }, []);

  const reset = useCallback(() => {
    setStatus("idle");
    setResult(null);
    setTaskId(null);
    setFileType(null);
    setError(null);
  }, []);

  return { status, result, taskId, fileType, error, analyze, reset };
}
