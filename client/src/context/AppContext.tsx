/* eslint-disable react-refresh/only-export-components */
import type { AxiosInstance } from "axios";
import axios from "axios";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export interface User {
    _id: string;
    name: string;
    email: string;
    plan: string;
    analysisCount?: number;
    lastAnalysisDate?: string | null;
    slackAlertsEnabled?: boolean;
    alertThreshold?: number;
}

interface AppContextType {
    user: User | null;
    token: string | null;
    loading: boolean;
    api: AxiosInstance;
    login: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
    register: (name: string, email: string, password: string) => Promise<{ success: boolean; message?: string }>;
    logout: () => Promise<void>;
    refreshUser: () => Promise<void>;
    setUser: (user: User | null) => void;
}

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

// The token stays in memory only. The server also sets an httpOnly cookie.
let authToken: string | null = null;

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    // Create the axios instance once. Interceptors read the in-memory token at call time.
    const [api] = useState<AxiosInstance>(() => {
        const instance = axios.create({ baseURL: BACKEND_URL, withCredentials: true });

        instance.interceptors.request.use((config) => {
            if (authToken) {
                config.headers.Authorization = `Bearer ${authToken}`;
            }
            return config;
        });

        instance.interceptors.response.use(
            (response) => response,
            (error) => {
                const status = error.response?.status;
                const url: string = error.config?.url || "";
                const isAuthCall = url.includes("/api/auth/login") || url.includes("/api/auth/register");
                // Token expired or removed: send the user back to login.
                if (status === 401 && !isAuthCall) {
                    authToken = null;
                    setToken(null);
                    setUser(null);
                }
                return Promise.reject(error);
            }
        );

        return instance;
    });

    const loadUser = async () => {
        try {
            const { data } = await api.get("/api/auth/user");
            if (data.success) setUser(data.user);
            else setUser(null);
        } catch {
            authToken = null;
            setToken(null);
            setUser(null);
        }
        setLoading(false);
    };

    useEffect(() => {
        (async () => await loadUser())();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const login = async (email: string, password: string) => {
        try {
            const res = await axios.post(`${BACKEND_URL}/api/auth/login`, { email, password }, { withCredentials: true });
            if (res.data.success) {
                authToken = res.data.token;
                setToken(res.data.token);
                setUser(res.data.user);
                return { success: true };
            }
            return { success: false, message: res.data.message };
        } catch (error) {
            const err = error as { response?: { data?: { message?: string } } };
            return { success: false, message: err.response?.data?.message || "Login Failed" };
        }
    };

    const register = async (name: string, email: string, password: string) => {
        try {
            const res = await axios.post(
                `${BACKEND_URL}/api/auth/register`,
                { name, email, password },
                { withCredentials: true }
            );
            if (res.data.success) {
                authToken = res.data.token;
                setToken(res.data.token);
                setUser(res.data.user);
                return { success: true };
            }
            return { success: false, message: res.data.message };
        } catch (error) {
            const err = error as { response?: { data?: { message?: string } } };
            return { success: false, message: err.response?.data?.message || "Registration Failed" };
        }
    };

    const logout = async () => {
        try {
            await api.post("/api/auth/logout");
        } catch {
            // ignore network errors on logout
        }
        authToken = null;
        setToken(null);
        setUser(null);
    };

    const value: AppContextType = { user, token, loading, api, login, register, logout, refreshUser: loadUser, setUser };

    return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
    const context = useContext(AppContext);
    if (!context) throw new Error("useApp must be used within AppProvider");
    return context;
}
