
import API_BASE_URL from "@/lib/api";

export interface HealthResponse {
  success: boolean;
  message: string;
  server: string;
  database: string;
  timestamp: string;
}

export const checkBackendHealth = async (): Promise<HealthResponse> => {
  const response = await fetch(`${API_BASE_URL}/health`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Health check failed (${response.status})`);
  }

  return response.json();
};
