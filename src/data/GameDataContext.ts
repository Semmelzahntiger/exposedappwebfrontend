import {type Context, createContext, useContext} from "react";
import type {
    GameOverMessage,
    MediaItem,
    Participant,
    UpdateGameScoreStateMessage,
    UpdateRoomStateMessage,
} from "../socket/Protocol.ts";

export type RoundState = {
    media: MediaItem;
    roundTimeInSeconds: number;
    roundNumber: number; // 1-based; counted client-side (next_round carries no index)
};

export type GameDataValue = {
    // Latest room state. Kept globally so it stays current even when Room.tsx isn't mounted.
    roomState: UpdateRoomStateMessage | null;
    // Players in the current game (from started_game).
    participants: Participant[];
    // The receiving client's own UUID (started_game / game_score_state / roomState).
    ownUUID: string | null;
    // Current round's media + timer + number. null between games / before the first round.
    round: RoundState | null;
    // Latest scores; persists across rounds so the board isn't blank mid-round. Cleared on a new game.
    scoreState: UpdateGameScoreStateMessage | null;
    // Set when the game ends; drives the ranking modal.
    gameOver: GameOverMessage | null;
};

export const GameDataContext: Context<GameDataValue | null> = createContext<GameDataValue | null>(null);

export function useGameData() {
    const ctx = useContext(GameDataContext);
    if (!ctx) throw new Error("useGameData must be used within the GameDataProvider");
    return ctx;
}
