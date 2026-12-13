import type { DatosPersonales } from '../types/DatosPersonales';
import { fetchData } from './apiService';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const getDatosPersonales = async (): Promise<DatosPersonales[]> => {
  return fetchData<DatosPersonales>('DatosPersonales');
};

export const getDatosPersonalesById = async (id: number): Promise<DatosPersonales | null> => {
  try {
    const response = await fetch(`${API_BASE_URL}/DatosPersonales/${id}`);
    if (!response.ok) return null;
    return await response.json();
  } catch (error) {
    console.error(error);
    return null;
  }
};