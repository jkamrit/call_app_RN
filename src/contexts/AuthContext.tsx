import React, { createContext, useState, useContext } from 'react';
import { API_BASE_URL } from '../config';

interface User {
    id: number;
    username: string;
    first_name?: string;
}

interface AuthContextType {
    user: User | null;
    tokens: { access: string; refresh: string } | null;
    login: (username: string, password: string) => Promise<boolean>;
    register: (username: string, email: string, password: string) => Promise<boolean>;
    logout: () => void;
    isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [tokens, setTokens] = useState<{ access: string; refresh: string } | null>(null);
    // isLoading is mostly false now since we don't load from async storage
    const [isLoading, setIsLoading] = useState(false);

    const login = async (username: string, password: string) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/login/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password }),
            });

            console.log("response for login", response);

            if (response.ok) {
                const data = await response.json();
                console.log("data for login", data);
                const token = data.access;
                setTokens(data);

                // Decode JWT token to get the user ID
                let userId = null;
                try {
                    const payloadBase64 = token.split('.')[1];
                    // Base64 decoding for React Native (robust)
                    const base64 = payloadBase64.replace(/-/g, '+').replace(/_/g, '/');
                    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
                    let str = '';
                    let i = 0;
                    const len = base64.length;
                    while (i < len) {
                        const char1 = chars.indexOf(base64[i++]);
                        const char2 = chars.indexOf(base64[i++]);
                        const char3 = i < len ? chars.indexOf(base64[i++]) : 64;
                        const char4 = i < len ? chars.indexOf(base64[i++]) : 64;

                        const byte1 = (char1 << 2) | (char2 >> 4);
                        const byte2 = ((char2 & 15) << 4) | (char3 >> 2);
                        const byte3 = ((char3 & 3) << 6) | char4;

                        str += String.fromCharCode(byte1);
                        if (char3 !== 64) str += String.fromCharCode(byte2);
                        if (char4 !== 64) str += String.fromCharCode(byte3);
                    }

                    const payload = JSON.parse(str);
                    userId = payload.user_id || payload.id || payload.sub;
                    console.log('[Auth] Decoded User ID:', userId);
                } catch (e) {
                    console.error("Failed to decode token", e);
                }

                if (userId) {
                    setUser({ id: userId, username: username } as User);
                } else {
                    console.error('[Auth] Could not determine user ID from token.');
                }

                return true;
            }
            return false;
        } catch (e) {
            console.error(e);
            return false;
        }
    };

    const register = async (username: string, email: string, password: string) => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/register/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password, password2: password }),
            });
            return response.ok;
        } catch (e) {
            console.error(e);
            return false;
        }
    };

    const logout = () => {
        setTokens(null);
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, tokens, login, register, logout, isLoading }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
