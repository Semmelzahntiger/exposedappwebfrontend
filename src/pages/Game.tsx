import {useEffect, useRef, useState} from "react";
import {useNavigate} from "react-router-dom";
import {Dialog} from "radix-ui";
import GradientBorder from "react-gradient-borders";
import "../App.css";
import {useNotification} from "../data/NotificationContext.ts";
import {useGameData} from "../data/GameDataContext.ts";
import {addListener, getConnection} from "../socket/WebSocketConnection.ts";
import {RoundMedia} from "../components/media/RoundMedia.tsx";
import {AnimatedScore} from "../components/AnimatedScore.tsx";

const iconStyle = {fontFamily: "'Material Symbols Rounded Variable', sans-serif", fontVariantLigatures: "normal"} as const;

const OWN_COLOR = "#22c55e";     // green
const DEFAULT_COLOR = "#b9a7ff"; // purple

function formatTime(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
}

const gradientProps = {
    colors: ["#8b6dff", "#b9a7ff"] as [string, string],
    animate: false,
    strokeWidth: 3,
    borderRadius: 25,
    segments: 500,
    startPosition: "bottom" as const,
    lineCapStart: "round" as const,
    lineCapEnd: "round" as const,
};

export function Game(): React.JSX.Element {
    const navigate = useNavigate();
    const {push} = useNotification();
    const {roomState, participants, ownUUID, round, scoreState, gameOver} = useGameData();

    const totalRounds = roomState?.settings.rounds ?? 0;
    const roundNumber = round?.roundNumber ?? 0;

    // ---- Round timer (restarts each round) ----
    const [timeLeft, setTimeLeft] = useState<number>(0);
    useEffect(() => {
        if (!round) return;
        setTimeLeft(round.roundTimeInSeconds);
        const id = setInterval(() => setTimeLeft((t) => (t > 0 ? t - 1 : 0)), 1000);
        return () => clearInterval(id);
    }, [round?.roundNumber, round?.roundTimeInSeconds]);

    // ---- Guessing ----
    const [guessedUUID, setGuessedUUID] = useState<string | null>(null);
    useEffect(() => {
        setGuessedUUID(null)
    }, [round?.roundNumber]); // reset each round
    const locked = guessedUUID !== null || timeLeft === 0;

    const submitGuess = (uuid: string) => {
        if (locked) return;
        getConnection()?.sendMessage({type: "submit_guess", guessedUUID: uuid});
        setGuessedUUID(uuid);
    };

    // Submission confirmations arrive only while Game is mounted, so they live here.
    useEffect(() => {
        const subs = [
            addListener("denied_submission", (msg) => {
                setGuessedUUID(null);
                push(`Guess rejected: ${msg.error}`, "error");
            }),
            addListener("confirm_submission", () => { /* guess accepted; stays locked */ }),
        ];
        return () => subs.forEach((unsub) => unsub());
    }, [push]);

    // ---- Round-end modal: opens when scores arrive, closes when the next round begins ----
    const [showRoundEnd, setShowRoundEnd] = useState<boolean>(false);
    const prevRoundRef = useRef<number | undefined>(round?.roundNumber);
    useEffect(() => {
        if (scoreState) setShowRoundEnd(true);
    }, [scoreState]);
    useEffect(() => {
        // Only close on an actual round change (not the initial mount).
        if (round?.roundNumber !== prevRoundRef.current) {
            prevRoundRef.current = round?.roundNumber;
            setShowRoundEnd(false);
        }
    }, [round?.roundNumber]);

    const media = round?.media ?? null;
    const isHost = roomState?.hostIsReceiver ?? false;

    // ---- Scoreboard rows ----
    const rows = scoreState
        ? scoreState.players.map((p) => ({uuid: p.playerUUID, username: p.username, score: p.score, earned: p.earnedThisRound}))
        : participants.map((p) => ({uuid: p.uuid, username: p.username, score: 0, earned: 0}));
    const ranked = [...rows].sort((a, b) => b.score - a.score);

    const gameOverRanked = gameOver ? [...gameOver.scores].sort((a, b) => b.score - a.score) : [];

    return (
        <div className="flex flex-row gap-4 items-center justify-center w-screen h-screen">
            {/* ---- Left box: guess targets (2 columns) ---- */}
            <GradientBorder {...gradientProps}>
                <div className="app-box flex flex-col gap-3 p-5 w-[24vw] h-[90vh]">
                    <label className="text-xl">Players</label>
                    <div className="grid grid-cols-2 gap-2 overflow-y-auto flex-1 pr-1 content-start">
                        {participants.map((player) => (
                            <button
                                key={player.uuid}
                                className="btn"
                                disabled={locked && guessedUUID !== player.uuid}
                                style={guessedUUID === player.uuid ? {outline: `2px solid ${OWN_COLOR}`} : undefined}
                                onClick={() => submitGuess(player.uuid)}
                            >
                                <span className="break-all">{player.username}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </GradientBorder>

            {/* ---- Middle box: round media + timer ---- */}
            <GradientBorder {...gradientProps}>
                <div className="app-box flex flex-col gap-3 p-5 w-[34vw] h-[90vh]">
                    <div className="grid grid-cols-3 items-center">
                        <label className="text-xl">Round {roundNumber}/{totalRounds}</label>
                        <span className="text-xl text-center flex items-center justify-center gap-1">
                            <span style={iconStyle}>timer</span>
                            {formatTime(timeLeft)}
                        </span>
                        <button className="btn justify-self-end" onClick={() => navigate("/menu")}>Leave Game</button>
                    </div>

                    <div className="flex-1 min-h-0">
                        {media ? (
                            <RoundMedia key={`r-${roundNumber}`} item={media}/>
                        ) : (
                            <div className="widget h-full flex items-center justify-center text-[var(--text-muted)]">
                                Waiting for round…
                            </div>
                        )}
                    </div>

                    {/* Host can skip the current round. */}
                    {isHost && (
                        <div className="flex justify-center">
                            <button className="btn" onClick={() => getConnection()?.sendMessage({type: "skip_round"})}>
                                Skip round
                            </button>
                        </div>
                    )}
                </div>
            </GradientBorder>

            {/* ---- Right box: scoreboard ---- */}
            <GradientBorder {...gradientProps}>
                <div className="app-box flex flex-col gap-3 p-5 w-[24vw] h-[90vh]">
                    <label className="text-xl">Scoreboard</label>
                    <div className="flex flex-col gap-2 overflow-y-auto flex-1 pr-1">
                        {ranked.map((player, index) => (
                            <div
                                key={player.uuid}
                                className="user-entry"
                                style={{borderColor: player.uuid === ownUUID ? OWN_COLOR : DEFAULT_COLOR}}
                            >
                                <span className="break-all">
                                    <span className="text-[var(--text-muted)] mr-2">{index + 1}.</span>
                                    {player.username}
                                </span>
                                <AnimatedScore score={player.score} earned={player.earned}/>
                            </div>
                        ))}
                    </div>
                </div>
            </GradientBorder>

            {/* ---- Round-end modal: score ranking update between rounds ---- */}
            <Dialog.Root open={showRoundEnd && gameOver === null}>
                <Dialog.Portal>
                    <Dialog.Overlay className="dialog-overlay"/>
                    <Dialog.Content className="dialog-content" style={{minWidth: 360, maxHeight: "85vh", overflowY: "auto"}}>
                        <Dialog.Title className="text-2xl text-center">Round over</Dialog.Title>
                        <div className="flex flex-col gap-2">
                            {ranked.map((player, index) => (
                                <div
                                    key={player.uuid}
                                    className="user-entry"
                                    style={{borderColor: player.uuid === ownUUID ? OWN_COLOR : DEFAULT_COLOR}}
                                >
                                    <span className="break-all">
                                        <span className="text-[var(--text-muted)] mr-2">{index + 1}.</span>
                                        {player.username}
                                    </span>
                                    <AnimatedScore score={player.score} earned={player.earned}/>
                                </div>
                            ))}
                        </div>
                        <span className="text-sm text-[var(--text-muted)] text-center">Waiting for next round…</span>
                    </Dialog.Content>
                </Dialog.Portal>
            </Dialog.Root>

            {/* ---- Game-over ranking modal (everyone) ---- */}
            <Dialog.Root open={gameOver !== null}>
                <Dialog.Portal>
                    <Dialog.Overlay className="dialog-overlay"/>
                    <Dialog.Content className="dialog-content" style={{minWidth: 360, maxHeight: "85vh", overflowY: "auto"}}>
                        <Dialog.Title className="text-2xl text-center">
                            {gameOver?.isWinner ? "You won! 🎉" : "Game over"}
                        </Dialog.Title>
                        <div className="flex flex-col gap-2">
                            {gameOverRanked.map((entry, index) => (
                                <div
                                    key={entry.user}
                                    className="user-entry"
                                    style={{borderColor: entry.user === ownUUID ? OWN_COLOR : DEFAULT_COLOR}}
                                >
                                    <span className="break-all">
                                        <span className="text-[var(--text-muted)] mr-2">{index + 1}.</span>
                                        {entry.username}
                                    </span>
                                    <span className="whitespace-nowrap">{entry.score}</span>
                                </div>
                            ))}
                        </div>
                        <div className="flex justify-end gap-2">
                            <button className="btn" onClick={() => {
                                getConnection()?.sendMessage({
                                    type:"leave_room"
                                })
                                navigate("/menu")
                            }}>
                                Leave game
                            </button>
                            <button className="btn" onClick={() => { navigate("/room") }}>
                                Return to lobby
                            </button>
                        </div>
                    </Dialog.Content>
                </Dialog.Portal>
            </Dialog.Root>
        </div>
    );
}
