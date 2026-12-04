import { apiErrorSchema, type ApiError as CuerpoApiError, type LoginResponse } from '@oasis/shared';

const BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

/** Error de API validado con `apiErrorSchema` de `@oasis/shared`. */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly requestId?: string;
  readonly path?: string;

  constructor(cuerpo: Partial<CuerpoApiError> & { message?: string }, status: number) {
    super(cuerpo.message ?? 'No fue posible completar la operación');
    this.name = 'ApiError';
    this.statusCode = cuerpo.statusCode ?? status;
    this.code = cuerpo.code ?? 'ERROR_DESCONOCIDO';
    this.details = cuerpo.details;
    this.requestId = cuerpo.requestId;
    this.path = cuerpo.path;
  }

  /** Alias para no romper los lectores que usaban la propiedad anterior. */
  get status(): number {
    return this.statusCode;
  }
}

export type Sesion = {
  accessToken: string | null;
  establecerSesion: (respuesta: LoginResponse) => void;
  cerrarSesionLocal: (motivo?: 'expirada') => void;
};

let obtenerStore: (() => Sesion) | null = null;
let limpiarCache: (() => void) | null = null;

/**
 * Inyección tardía del store (evita ciclos con zustand); `alCerrarSesion` vacía
 * la caché cuando la sesión expira.
 */
export function configurarApiClient(
  store: () => Sesion,
  opciones: { alCerrarSesion?: () => void } = {},
): void {
  obtenerStore = store;
  limpiarCache = opciones.alCerrarSesion ?? null;
}

let refrescoEnCurso: Promise<string | null> | null = null;

let ultimaPeticion = Date.now();

/** Milisegundos desde la última petición al API; el latido de inactividad la usa para no duplicarla. */
export function msDesdeUltimaPeticion(): number {
  return Date.now() - ultimaPeticion;
}

/**
 * Serializa el refresco entre pestañas: dos rotaciones simultáneas con la misma cookie se tomarían
 * como reutilización del token y cerrarían la sesión (ADR-016).
 */
function enExclusiva<T>(tarea: () => Promise<T>): Promise<T> {
  return typeof navigator !== 'undefined' && 'locks' in navigator
    ? navigator.locks.request('oasis-refresco', tarea)
    : tarea();
}

/**
 * Rota el refresh token (single-flight: el token es de un solo uso y el API
 * detecta su reutilización). Devuelve el access token nuevo o null.
 */
export function refrescarToken(): Promise<string | null> {
  if (!refrescoEnCurso) {
    refrescoEnCurso = enExclusiva(() =>
      fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      }),
    )
      .then(async (respuesta) => {
        if (!respuesta.ok) {
          // Sin leer el cuerpo, el navegador deja la respuesta abierta.
          await respuesta.body?.cancel();
          return null;
        }
        const datos = (await respuesta.json()) as LoginResponse;
        obtenerStore?.().establecerSesion(datos);
        return datos.accessToken;
      })
      .catch(() => null)
      .finally(() => {
        refrescoEnCurso = null;
      });
  }
  return refrescoEnCurso;
}

/**
 * Un 401 en rutas de auth significa "sin sesión", no "token caducado": no se
 * reintenta el refresco.
 */
function esRutaDeAuth(ruta: string): boolean {
  return /^\/auth\/(login|refresh|logout)/.test(ruta);
}

interface OpcionesPeticion extends RequestInit {
  /** true si el llamador no quiere reintento automático tras refrescar. */
  sinReintento?: boolean;
}

export async function apiFetch<T>(ruta: string, opciones: OpcionesPeticion = {}): Promise<T> {
  const store = obtenerStore?.();
  const { sinReintento = false, headers, ...resto } = opciones;
  ultimaPeticion = Date.now();

  const respuesta = await fetch(`${BASE}${ruta}`, {
    ...resto,
    credentials: 'include',
    headers: {
      ...(resto.body && !(resto.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(store?.accessToken ? { Authorization: `Bearer ${store.accessToken}` } : {}),
      ...headers,
    },
  });

  if (respuesta.status === 401 && !sinReintento && !esRutaDeAuth(ruta)) {
    const tokenAnterior = store?.accessToken ?? null;
    const tokenNuevo = await refrescarToken();
    if (tokenNuevo) {
      return apiFetch<T>(ruta, { ...opciones, sinReintento: true });
    }
    // `store` es la foto previa a la petición: se relee para saber si el token cambió mientras tanto.
    const tokenActual = obtenerStore?.().accessToken ?? null;
    if (tokenActual && tokenActual !== tokenAnterior) {
      return apiFetch<T>(ruta, { ...opciones, sinReintento: true });
    }
    obtenerStore?.().cerrarSesionLocal('expirada');
    limpiarCache?.();
  }

  if (respuesta.status === 204) {
    return undefined as T;
  }

  const cuerpo = (await respuesta.json().catch(() => null)) as CuerpoApiError | null;

  if (!respuesta.ok) {
    const validado = apiErrorSchema.safeParse(cuerpo);
    throw new ApiError(validado.success ? validado.data : (cuerpo ?? {}), respuesta.status);
  }

  return cuerpo as T;
}

/** Descarga binaria (plantillas y exportaciones): el cuerpo no es JSON. */
export async function apiBlob(ruta: string): Promise<{ contenido: Blob; nombre: string | null }> {
  ultimaPeticion = Date.now();
  const pedir = () => {
    const token = obtenerStore?.().accessToken ?? null;
    return fetch(`${BASE}${ruta}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  };

  let respuesta = await pedir();
  if (respuesta.status === 401) {
    if (await refrescarToken()) {
      respuesta = await pedir();
    } else {
      obtenerStore?.().cerrarSesionLocal('expirada');
      limpiarCache?.();
    }
  }

  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json().catch(() => null)) as CuerpoApiError | null;
    const validado = apiErrorSchema.safeParse(cuerpo);
    throw new ApiError(validado.success ? validado.data : (cuerpo ?? {}), respuesta.status);
  }

  const disposicion = respuesta.headers.get('Content-Disposition') ?? '';
  return {
    contenido: await respuesta.blob(),
    nombre: /filename="?([^";]+)"?/i.exec(disposicion)?.[1] ?? null,
  };
}

export const api = {
  get: <T>(ruta: string) => apiFetch<T>(ruta),
  post: <T>(ruta: string, cuerpo?: unknown) =>
    apiFetch<T>(ruta, {
      method: 'POST',
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    }),
  patch: <T>(ruta: string, cuerpo?: unknown) =>
    apiFetch<T>(ruta, {
      method: 'PATCH',
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    }),
  put: <T>(ruta: string, cuerpo: unknown) =>
    apiFetch<T>(ruta, { method: 'PUT', body: JSON.stringify(cuerpo) }),
  delete: <T>(ruta: string) => apiFetch<T>(ruta, { method: 'DELETE' }),
};
