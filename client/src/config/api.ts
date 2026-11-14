import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const API = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

API.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token || localStorage.getItem('wp_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

API.interceptors.response.use(
  (response) => response,
  (error) => {
    const isDemo =
      useAuthStore.getState().user?._id?.startsWith('demo-') ||
      useAuthStore.getState().token?.startsWith('demo_') ||
      localStorage.getItem('wp_token')?.startsWith('demo_');

    if (error.response && error.response.status === 401 && !isDemo) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  }
);

export default API;
