
import API_BASE_URL from "@/lib/api";

export interface HealthResponse {
  success: boolean;
  message: string;
  server: string;
  database: string;
  timestamp: string;
}

export const checkBackendHealth = async (): Promise<HealthResponse> => {
  const response = await API_BASE_URL.get<HealthResponse>("/health");

  return response.data;
};
