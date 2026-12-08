import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getAuthToken, setAuthToken } from '../../SharedModule/Data/api';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback((user) => {
    if (user) {
      const normalized = { ...user, uid: user.id || user.uid };
      setCurrentUser(normalized);
      setUserData(normalized);
      setUserRole(normalized.role || 'employee');
    } else {
      setCurrentUser(null);
      setUserData(null);
      setUserRole(null);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      applyUser(null);
      setLoading(false);
      return;
    }
    try {
      const { user } = await api.get('/auth/me');
      applyUser(user);
    } catch (err) {
      console.warn('Session invalid or expired:', err.message);
      setAuthToken(null);
      applyUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyUser]);

  useEffect(() => {
    refreshMe();
    // Periodically refresh user profile to detect delegation updates or expiry
    const timer = setInterval(() => {
      if (getAuthToken()) {
        api.get('/auth/me')
          .then(({ user }) => applyUser(user))
          .catch(() => {});
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshMe, applyUser]);

  const register = async (name, employeeId, role, password) => {
    try {
      const { token, user } = await api.post('/auth/register', {
        name,
        employeeId,
        role,
        password,
      });
      setAuthToken(token);
      applyUser(user);
      return user;
    } catch (error) {
      console.error('Registration error:', error);
      setLoading(false);
      throw error;
    }
  };

  const login = async (employeeId, password) => {
    const { token, user } = await api.post('/auth/login', {
      employeeId,
      password,
    });
    setAuthToken(token);
    applyUser(user);
    return user;
  };

  const logout = async () => {
    setAuthToken(null);
    applyUser(null);
  };

  const value = {
    currentUser,
    userRole,
    userData,
    loading,
    login,
    register,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
