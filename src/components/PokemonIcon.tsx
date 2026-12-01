import { Pokemon } from "@/types/pokemon";
import Image from "next/image";

interface PokemonIconProps {
  pokemon: Pokemon;
}

export const PokemonIcon = ({ pokemon }: PokemonIconProps) => {
  const spriteSrc = pokemon.sprites.front_default;

  return (
    <div className="flex flex-col items-center justify-center text-center p-2 rounded-lg hover:bg-gray-200 transition-colors">
      {spriteSrc ? (
        <Image
          src={spriteSrc}
          alt={pokemon.name}
          width={96}
          height={96}
          className="w-20 h-20"
        />
      ) : (
        <div className="w-20 h-20 rounded-full bg-gray-200 flex items-center justify-center text-xs text-gray-500">
          ?
        </div>
      )}
      <p className="text-xs capitalize font-semibold mt-1">
        {pokemon.name.replace("-", " ")}
      </p>
    </div>
  );
};