import {useEffect, useState} from "react";
import {Outlet, useNavigate} from "react-router-dom";
import {GameDataContext, type RoundState} from "../data/GameDataContext.ts";
import {addListener} from "../socket/WebSocketConnection.ts";
import type {
    GameOverMessage,
    Participant,
    UpdateGameScoreStateMessage,
    UpdateRoomStateMessage,
} from "../socket/Protocol.ts";
import {useNotification} from "../data/NotificationContext.ts";

/**
 * Layout route wrapping every post-auth screen. Holds all game/room data that must survive
 * navigation and registers the global socket listeners once — so messages are applied regardless
 * of which screen is mounted. Critically, next_round arrives right after started_game (before
 * Game.tsx mounts), so these must be global to avoid missing the first round.
 */
export function GameDataProvider(): React.JSX.Element {
    const navigate = useNavigate();
    const {push} = useNotification();

    const [roomState, setRoomState] = useState<UpdateRoomStateMessage | null>(null);
    const [participants, setParticipants] = useState<Participant[]>([]);
    const [ownUUID, setOwnUUID] = useState<string | null>(null);
    const [round, setRound] = useState<RoundState | null>(null);
    const [scoreState, setScoreState] = useState<UpdateGameScoreStateMessage | null>(null);
    const [gameOver, setGameOver] = useState<GameOverMessage | null>(null);

    useEffect(() => {
        // addListener returns an unsubscribe fn; collect them for a single cleanup.
        const unsubscribers = [
            addListener("update_room_state", (msg) => setRoomState(msg)),
            addListener("confirm_leave_room", () => {
                push("Left Room.", "success");
            }),

            // ---- Game flow ----
            addListener("started_game", (msg) => {
                setParticipants(msg.participants);
                setOwnUUID(msg.ownUUID);
                setRound(null);
                setScoreState(null);
                setGameOver(null);
                navigate("/game");
            }),
            addListener("next_round", (msg) => {
                setRound((prev) => ({
                    media: msg.mediaItem,
                    roundTimeInSeconds: msg.roundTimeInSeconds,
                    roundNumber: (prev?.roundNumber ?? 0) + 1,
                }));
            }),
            addListener("game_score_state", (msg) => {
                setOwnUUID(msg.ownUUID);
                setScoreState(msg);
            }),
            addListener("game_over", (msg) => {
                setOwnUUID(msg.ownUUID);
                setGameOver(msg);
            }),
        ];
        return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
    }, [navigate, push]);

    return (
        <GameDataContext.Provider value={{
            roomState,
            participants,
            ownUUID: ownUUID ?? roomState?.ownUUID ?? null,
            round,
            scoreState,
            gameOver,
        }}>
            <Outlet/>
        </GameDataContext.Provider>
    );
}
