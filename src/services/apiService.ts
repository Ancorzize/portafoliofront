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

export const fetchData = async <T>(endpoint: string): Promise<T[]> => {
  try {
    const response = await fetch(`${BASE_URL}/${endpoint}`);
    if (!response.ok) throw new Error(`Error en ${endpoint}`);
    return await response.json();
  } catch (error) {
    console.error(error);
    return [];
  }
};

export const getFotos = async (): Promise<Foto[]> => {
  try {
    const response = await fetch(`${BASE_URL}/Fotos`);
    if (!response.ok) throw new Error('Error al obtener fotos');
    return await response.json();
  } catch (error) {
    console.error(error);
    return [];
  }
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