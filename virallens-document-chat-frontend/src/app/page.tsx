
"use client";

import { useEffect, useState } from "react";
import {
  checkBackendHealth,
  HealthResponse,
} from "@/services/health.service";

export default function Home() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const data = await checkBackendHealth();
        setHealth(data);
      } catch {
        setError("Unable to connect to backend");
      }
    };

    fetchHealth();
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center">
      <div className="rounded-xl border p-8 space-y-3">
        <h1 className="text-2xl font-bold">DocuLens</h1>

        {health && (
          <>
            <p>Backend: {health.server}</p>
            <p>Database: {health.database}</p>
            <p>Message: {health.message}</p>
          </>
        )}

        {error && <p className="text-red-500">{error}</p>}

        {!health && !error && <p>Checking connection...</p>}
      </div>
    </main>
  );
}
