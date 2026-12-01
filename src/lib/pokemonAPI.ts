import { Pokemon, PokemonListResponse } from '@/types/pokemon';

const POKEAPI_BASE_URL = 'https://pokeapi.co/api/v2';

const pokemonCache = new Map<string, Pokemon>();

function formatIdentifier(identifier: string | number): string {
  return String(identifier)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')       
    .replace(/[^a-z0-9-]/g, ''); 
}

export const getPokemon = async (identifier: string | number): Promise<Pokemon | null> => {
  const cleanId = formatIdentifier(identifier);
  if (!cleanId) return null;

  const cached = pokemonCache.get(cleanId);
  if (cached) return cached;

  try {
    const response = await fetch(`${POKEAPI_BASE_URL}/pokemon/${cleanId}`, {
      next: { revalidate: 86400 },
    });

    if (!response.ok) return null;

    const data: Pokemon = await response.json();
    pokemonCache.set(cleanId, data);
    return data;
  } catch (error) {
    console.error(`Error fetching Pokémon (${identifier}):`, error);
    return null;
  }
};

export const getPokemonList = async (
  limit: number = 20,
  offset: number = 0
): Promise<PokemonListResponse> => {
  try {
    const response = await fetch(
      `${POKEAPI_BASE_URL}/pokemon?limit=${limit}&offset=${offset}`,
      { next: { revalidate: 86400 } }
    );

    if (!response.ok) {
      throw new Error(`PokéAPI list error: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching Pokémon list:', error);
    return { count: 0, next: null, previous: null, results: [] };
  }
};