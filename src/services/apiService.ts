// src/services/apiService.ts
const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

import type {
  ChatHistoryMessage,
  Foto,
  PortfolioChatResponse,
} from '../types/Portfolio';

export class PortfolioChatApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'PortfolioChatApiError';
    this.status = status;
  }
}

export const sendPortfolioChatMessage = async (
  message: string,
  history: ChatHistoryMessage[]
): Promise<PortfolioChatResponse> => {
  const trimmedHistory = history.slice(-4);

  const response = await fetch(`${BASE_URL}/portfolio-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      history: trimmedHistory,
    }),
  });

  if (response.status === 429) {
    throw new PortfolioChatApiError(
      'Has enviado muchas consultas seguidas, intenta en un minuto.',
      429
    );
  }

  if (!response.ok) {
    let errorMessage =
      'No pude responder en este momento. Por favor, intenta de nuevo en unos segundos.';
    try {
      const errorData = (await response.json()) as { message?: string };
      if (errorData?.message) {
        errorMessage = errorData.message;
      }
    } catch {
      // Ignorar si el cuerpo no es JSON
    }
    throw new PortfolioChatApiError(errorMessage, response.status);
  }

  return (await response.json()) as PortfolioChatResponse;
};

const CLIENT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutos
const memoryCache = new Map<string, { expiresAt: number; data: unknown }>();

const getCachedValue = <T>(cacheKey: string): T | null => {
  const now = Date.now();
  const inMemory = memoryCache.get(cacheKey);
  if (inMemory && inMemory.expiresAt > now) {
    return inMemory.data as T;
  }

  try {
    const raw = window.sessionStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAt: number; data: T };
    if (parsed.expiresAt > now) {
      memoryCache.set(cacheKey, parsed);
      return parsed.data;
    }
    window.sessionStorage.removeItem(cacheKey);
  } catch {
    // Ignorar errores de almacenamiento del navegador
  }

  return null;
};

const setCachedValue = <T>(cacheKey: string, data: T): void => {
  const entry = { expiresAt: Date.now() + CLIENT_CACHE_TTL_MS, data };
  memoryCache.set(cacheKey, entry);

  try {
    window.sessionStorage.setItem(cacheKey, JSON.stringify(entry));
  } catch {
    // Si un recurso grande (ej. foto base64) supera la cuota de sessionStorage,
    // permanece cacheado en memoryCache durante la sesión actual.
  }
};

export const trackPortfolioVisit = async (
  evento: 'home' | 'portfolio',
  ruta?: string
): Promise<void> => {
  const sessionKey = `portfolio_tracked_${evento}`;
  try {
    if (window.sessionStorage.getItem(sessionKey)) {
      return;
    }
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // Continuar si sessionStorage no está disponible
  }

  try {
    await fetch(`${BASE_URL}/analytics/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evento,
        ruta: ruta ?? window.location.pathname,
        referrer: document.referrer || undefined,
      }),
      keepalive: true,
    });
  } catch {
    // El tracking nunca debe afectar la experiencia del usuario
  }
};

export const fetchData = async <T>(endpoint: string): Promise<T[]> => {
  const cacheKey = `portfolio_cache_${endpoint}`;
  const cached = getCachedValue<T[]>(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(`${BASE_URL}/${endpoint}`);
    if (!response.ok) throw new Error(`Error en ${endpoint}`);
    const data = (await response.json()) as T[];
    setCachedValue(cacheKey, data);
    return data;
  } catch (error) {
    console.error(error);
    return [];
  }
};

export const getFotos = async (): Promise<Foto[]> => {
  return fetchData<Foto>('Fotos');
};

export const downloadCV = async (): Promise<void> => {
  try {
    const response = await fetch(`${BASE_URL}/HojaVida/pdf`, {
      method: 'GET',
    });

    if (!response.ok) throw new Error('No se pudo generar el PDF');

    const blob = await response.blob();
    
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    
    link.setAttribute('download', 'HojaVida_Luis_Cordoba.pdf'); 
    
    document.body.appendChild(link);
    link.click();

    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error al descargar el CV:', error);
    alert('Hubo un error al generar el PDF. Por favor, intenta más tarde.');
  }
};