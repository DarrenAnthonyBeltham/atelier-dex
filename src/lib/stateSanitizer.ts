import { CardInstance, GameState, PlayerState } from '@/types/tcg';

function maskInstance(item: CardInstance): CardInstance {
  return {
    instanceId: item.instanceId,
    currentHp: 0,
    maxHp: 0,
    energy: 0,
    status: null,
    card: {
      id: 'hidden-card',
      name: 'Hidden Card',
      cardKind: 'POKEMON',
      images: { small: '', large: '' },
    },
  };
}

function sanitizePlayer(player: PlayerState, revealHand: boolean): PlayerState {
  return {
    ...player,
    hand: revealHand ? player.hand : player.hand.map(maskInstance),
    deck: player.deck.map(maskInstance),
    prizeCards: player.prizeCards.map(maskInstance),
  };
}

export function sanitizeGameState(
  state: GameState,
  viewerClientId?: string | null
): GameState {
  const viewerSeat = viewerClientId
    ? state.players.find((p) => p.occupiedBy === viewerClientId)?.id || null
    : null;

  return {
    ...state,
    players: [
      sanitizePlayer(state.players[0], viewerSeat === 'player1'),
      sanitizePlayer(state.players[1], viewerSeat === 'player2'),
    ],
  };
}