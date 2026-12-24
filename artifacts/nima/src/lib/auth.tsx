import {
  createContext,
  useContext,
  useLayoutEffect,
  type ReactNode,
} from 'react';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  useQueryClient,
  type Query,
} from '@tanstack/react-query';
import {
  getGetLandingQueryKey,
  getGetSessionQueryKey,
  setCsrfToken,
  useGetSession,
  useLogin,
  useLogout,
  type LoginInput,
  type SessionInfo,
  type SessionUser,
} from '@workspace/api-client-react';
import { errorStatus } from '@/lib/errors';
import { syncServerTime } from '@/lib/server-time';

const SESSION_KEY = getGetSessionQueryKey();

export const isPrivateQuery = (query: Query) =>
  query.queryKey[0] !== SESSION_KEY[0] &&
  query.queryKey[0] !== getGetLandingQueryKey()[0];

/** A 401 means the server session is gone: drop the user, then get a new token. */
function handleUnauthorized() {
  const session = queryClient.getQueryData<SessionInfo>(SESSION_KEY);
  if (!session?.user) return;
  queryClient.setQueryData<SessionInfo>(SESSION_KEY, {
    user: null,
    csrfToken: '',
  });
  void queryClient.refetchQueries({ queryKey: SESSION_KEY });
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onSuccess: syncServerTime,
    onError: (error) => {
      if (errorStatus(error) === 401) handleUnauthorized();
    },
  }),
  mutationCache: new MutationCache({
    onSuccess: syncServerTime,
    onError: (error, _variables, _context, mutation) => {
      const key = mutation.options.mutationKey?.[0];
      if (errorStatus(error) === 401 && key !== 'login' && key !== 'logout') {
        handleUnauthorized();
      }
    },
  }),
  defaultOptions: {
    queries: {
      retry: (count, error) => {
        const status = errorStatus(error);
        return count < 2 && (status === null || status >= 500);
      },
    },
  },
});

interface AuthValue {
  user: SessionUser | null;
  isLoading: boolean;
  error: unknown;
  /** A fresh CSRF token is in place, so a login can be submitted. */
  isReady: boolean;
  refetch: () => void;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  isLoggingOut: boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const session = useGetSession({
    query: {
      queryKey: SESSION_KEY,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  });
  const loginMutation = useLogin();
  const logoutMutation = useLogout();
  const token = session.data?.csrfToken;

  useLayoutEffect(() => {
    if (token) setCsrfToken(token);
  }, [token]);

  const login = async (input: LoginInput) => {
    try {
      const next = await loginMutation.mutateAsync({ data: input });
      setCsrfToken(next.csrfToken);
      await client.cancelQueries({ queryKey: SESSION_KEY });
      client.removeQueries({ predicate: isPrivateQuery });
      client.setQueryData(SESSION_KEY, next);
    } catch (error) {
      // The token may have expired while the form was open.
      if (errorStatus(error) === 403) void session.refetch();
      throw error;
    }
  };

  const logout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch (error) {
      if (errorStatus(error) !== 401) throw error;
    }
    setCsrfToken(null);
    await client.cancelQueries();
    client.setQueryData<SessionInfo>(SESSION_KEY, {
      user: null,
      csrfToken: '',
    });
    await session.refetch();
    client.removeQueries({ predicate: isPrivateQuery });
  };

  return (
    <AuthContext.Provider
      value={{
        user: session.data?.user ?? null,
        isLoading: session.isPending,
        error: session.error,
        isReady: Boolean(token) && !session.isFetching,
        refetch: () => void session.refetch(),
        login,
        logout,
        isLoggingOut: logoutMutation.isPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
