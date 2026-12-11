
import api from "@/lib/api";

export interface HealthResponse {
  success: boolean;
  message: string;
  server: string;
  database: string;
  timestamp: string;
}

export const checkBackendHealth = async (): Promise<HealthResponse> => {
  const response = await api.get<HealthResponse>("/health");

  return response.data;
};
