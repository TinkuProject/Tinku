// File: src/context/UserContext.jsx

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/router';
import { apiFetch } from '@/services/apiClient';
import {
  clearSession as clearSharedSession,
  initializeSessionRefresh,
  onSessionChange,
  saveSessionTokens,
  resetMemorySession,
  withSessionLock,
} from '@/services/sessionManager';

const UserContext = createContext(null);

function isBrowser() {
  return typeof window !== 'undefined';
}

function buildUser(user, profile) {
  if (!user && !profile) {
    return null;
  }

  return {
    id: user?.id || profile?.id || null,
    email: user?.email || profile?.email || null,
    role:
      profile?.role ||
      user?.role ||
      user?.app_metadata?.role ||
      user?.user_metadata?.role ||
      null,
    profile: profile || user?.profile || null,
  };
}

function buildUserFromCurrentUserResponse(data) {
  if (!data) {
    return null;
  }

  const profile = data?.profile || null;

  return {
    id: data?.id || profile?.id || null,
    email: data?.email || profile?.email || null,
    role:
      profile?.role ||
      data?.role ||
      data?.app_metadata?.role ||
      null,
    profile,
  };
}

function clearSession() {
  clearSharedSession('user-action');
}

function saveTokens(accessToken, refreshToken) {
  saveSessionTokens(accessToken, refreshToken);
}

function getStoredSession() {
  if (!isBrowser()) {
    return {
      user: null,
      token: null,
      refreshToken: null,
    };
  }

  let savedUser = null;

  try {
    const rawUser = localStorage.getItem('user');

    savedUser = rawUser
      ? JSON.parse(rawUser)
      : null;
  } catch {
    localStorage.removeItem('user');
  }

  return {
    user: savedUser,
    token: localStorage.getItem('token'),
    refreshToken:
      localStorage.getItem('refresh_token'),
  };
}

/**
 * =========================
 * PROVIDER
 * =========================
 */
export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const router = useRouter();

  useEffect(() => onSessionChange((event) => {
    if (event.type !== 'signed-out') return;
    setUser(null);
    if (event.reason !== 'user-action') {
      sessionStorage.setItem('session_notice', 'Tu sesión finalizó. Inicia sesión nuevamente para continuar.');
      router.replace({ pathname: '/login', query: { redirect: router.asPath } });
    }
  }), [router]);

  /**
   * =========================
   * LOGOUT
   * =========================
   */
  const logout = useCallback(
    async ({ redirect = true } = {}) => {
      setUser(null);
      clearSession();
      try {
        await withSessionLock(() => fetch('/api/backend/auth/logout', { method: 'POST', headers: { 'X-Tinku-Web': '1' } }));
      } catch { /* Server cookies are cleared by logout when reachable. */ }
      finally { clearSession(); }

      if (redirect) {
        router.replace('/login');
      }
    },
    [router]
  );

  /**
   * =========================
   * REHIDRATACIÓN + VALIDACIÓN
   * =========================
   */
  useEffect(() => {
    let active = true;

    const initSession = async () => {
      initializeSessionRefresh();
      const stored = getStoredSession();

      if (stored.user && active) {
        setUser(stored.user);
      }

      if (!stored.token && !stored.refreshToken) {
        if (active) {
          setUser(null);
          setLoading(false);
        }

        return;
      }

      try {
        const response = await apiFetch('/auth/me', {
          method: 'GET',
        });

        if (!active) {
          return;
        }

        if (!response.ok) {
          /*
           * Un 401 después del intento de refresh
           * significa que la sesión ya expiró.
           */
          if (response.status === 401) {
            setUser(null);
            clearSession();
          }

          /*
           * No lanzamos Error para evitar overlays
           * y Uncaught (in promise).
           */
          return;
        }

        const data = await response.json();

        const fullUser =
          buildUserFromCurrentUserResponse(data);

        if (!fullUser?.id) {
          setUser(null);
          clearSession();
          return;
        }

        setUser(fullUser);

        localStorage.setItem(
          'user',
          JSON.stringify(fullUser)
        );
      } catch (error) {
        if (!active) {
          return;
        }

        console.warn(
          '[UserContext] No se pudo validar la sesión:',
          error?.message || 'Error desconocido'
        );

        /*
         * Un error de red no necesariamente significa
         * que el token sea inválido. Conservamos la
         * sesión local para no desconectar al usuario
         * por una caída temporal del servidor.
         */
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    initSession();

    return () => {
      active = false;
    };
  }, []);

  /**
   * =========================
   * SYNC ENTRE PESTAÑAS
   * =========================
   */
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === 'token' || event.key === 'user') resetMemorySession();
      if (
        event.key === 'token' &&
        !event.newValue
      ) {
        setUser(null);
        sessionStorage.setItem('session_notice', 'La sesión se cerró en otra pestaña.');
        router.replace('/login');
        return;
      }

      if (event.key === 'user') {
        if (!event.newValue) {
          setUser(null);
          return;
        }

        try {
          setUser(JSON.parse(event.newValue));
        } catch {
          setUser(null);
        }
      }
    };

    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener(
        'storage',
        onStorage
      );
    };
  }, [router]);

  /**
   * =========================
   * LOGIN
   * =========================
   */
  const login = useCallback(
    async ({
      token,
      refreshToken,
      user: authUser,
      profile,
    }) => {
      if (!token) {
        return {
          success: false,
          message: 'Token no proporcionado',
        };
      }

      const fullUser = buildUser(
        authUser,
        profile
      );

      if (!fullUser?.id) {
        return {
          success: false,
          message:
            'No se pudo construir la información del usuario',
        };
      }

      saveTokens(token, refreshToken);

      localStorage.setItem(
        'user',
        JSON.stringify(fullUser)
      );

      setUser(fullUser);

      return {
        success: true,
        user: fullUser,
      };
    },
    []
  );

  /**
   * =========================
   * REQUIRE AUTH
   * =========================
   */
  const requireAuth = useCallback(() => {
    if (!loading && !user) {
      router.replace('/login');
      return false;
    }

    return Boolean(user);
  }, [user, loading, router]);

  /**
   * =========================
   * UPDATE USER
   * =========================
   */
  const updateUser = useCallback(async (updates) => {
    try {
      if (updates && typeof updates === 'object') {
        const updateResponse = await apiFetch('/users/me', {
          method: 'PUT',
          body: JSON.stringify(updates),
        });

        if (!updateResponse.ok) {
          const errorData = await updateResponse.json().catch(() => ({}));
          return {
            success: false,
            message:
              errorData?.message ||
              errorData?.error ||
              'No se pudo actualizar el perfil',
            status: updateResponse.status,
            details: errorData,
          };
        }
      }

      const response = await apiFetch(
        '/auth/me',
        {
          method: 'GET',
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          setUser(null);
          clearSession();

          return {
            success: false,
            message: 'La sesión expiró',
            status: 401,
            sessionExpired: true,
          };
        }

        const errorData = await response
          .json()
          .catch(() => ({}));

        return {
          success: false,
          message:
            errorData?.message ||
            'Error al obtener el usuario actualizado',
          status: response.status,
          details: errorData,
        };
      }

      const data = await response.json();

      const updatedUser =
        buildUserFromCurrentUserResponse(data);

      if (!updatedUser?.id) {
        return {
          success: false,
          message:
            'La respuesta del servidor no contiene un usuario válido',
        };
      }

      setUser(updatedUser);

      localStorage.setItem(
        'user',
        JSON.stringify(updatedUser)
      );

      return {
        success: true,
        user: updatedUser,
      };
    } catch (error) {
      console.warn(
        '[UserContext] updateUser:',
        error?.message || 'Error desconocido'
      );

      return {
        success: false,
        message:
          'No se pudo conectar con el servidor',
        status: 0,
      };
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      requireAuth,
      updateUser,
      apiFetch,
      isAuthenticated: Boolean(user),
      role: user?.role || null,
    }),
    [
      user,
      loading,
      login,
      logout,
      requireAuth,
      updateUser,
    ]
  );

  return (
    <UserContext.Provider value={value}>
      {children}
    </UserContext.Provider>
  );
};

export function useUser() {
  const context = useContext(UserContext);

  if (!context) {
    throw new Error(
      'useUser debe utilizarse dentro de UserProvider'
    );
  }

  return context;
}
