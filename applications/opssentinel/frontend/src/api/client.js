import axios from 'axios';

// Base URL: use VITE_API_URL env var if defined (for production), otherwise empty string so requests hit Vite dev proxy (endpoints already include /api/v1)
const baseURL = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL,
  timeout: 15000,
});

// Optional: log errors for debugging
api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('API error:', error);
    return Promise.reject(error);
  }
);

export default api;
