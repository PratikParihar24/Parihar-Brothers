/**
 * API client module with token authentication interceptor.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

export interface UserProfile {
  id: number;
  username: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export interface LoginResponse {
  token: string;
  user: UserProfile;
}

export const getAuthToken = (): string | null => {
  return localStorage.getItem('pb_token');
};

export const setAuthSession = (token: string, user: UserProfile): void => {
  localStorage.setItem('pb_token', token);
  localStorage.setItem('pb_user', JSON.stringify(user));
};

export const clearAuthSession = (): void => {
  localStorage.removeItem('pb_token');
  localStorage.removeItem('pb_user');
};

export const getStoredUser = (): UserProfile | null => {
  const data = localStorage.getItem('pb_user');
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
};

export const isAdminUser = (): boolean => {
  const user = getStoredUser();
  if (!user) return false;
  const role = (user.role || '').toLowerCase();
  const uname = (user.username || '').toLowerCase();
  const fname = (user.full_name || '').toLowerCase();
  return (
    role === 'owner' ||
    role === 'admin' ||
    uname.includes('akash') ||
    uname.includes('piyush') ||
    fname.includes('akash') ||
    fname.includes('piyush')
  );
};

export const apiClient = async <T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> => {
  const token = getAuthToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Token ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(new Error('Request timed out')), 45000);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let errorData: any = null;
    try {
      errorData = await response.json();
    } catch {
      // not JSON
    }
    const message = errorData?.detail || `API request failed with status ${response.status}`;
    const error: any = new Error(message);
    error.status = response.status;
    error.data = errorData;
    throw error;
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
};

export const authApi = {
  login: async (pin: string): Promise<LoginResponse> => {
    return apiClient<LoginResponse>('/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
  },
  getMe: async (): Promise<UserProfile> => {
    return apiClient<UserProfile>('/auth/me/');
  },
  updateProfile: async (payload: { full_name?: string; new_pin?: string }): Promise<UserProfile> => {
    const user = await apiClient<UserProfile>('/auth/me/', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    localStorage.setItem('pb_user', JSON.stringify(user));
    return user;
  },
  logout: async (): Promise<void> => {
    try {
      await apiClient('/auth/logout/', { method: 'POST' });
    } finally {
      clearAuthSession();
    }
  },
};
