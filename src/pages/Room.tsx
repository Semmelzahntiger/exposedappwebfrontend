import {useEffect, useState} from "react";
import {useNavigate} from "react-router-dom";
import {Checkbox, Dialog} from "radix-ui";
import GradientBorder from "react-gradient-borders";
import "../App.css";
import {useNotification} from "../data/NotificationContext.ts";
import {useGameData} from "../data/GameDataContext.ts";
import {getConnection} from "../socket/WebSocketConnection.ts";
import type {ChangeRoomSettings, RoomPlayerRole, RoomSettingsState} from "../socket/Protocol.ts";

const iconStyle = {fontFamily: "'Material Symbols Rounded Variable', sans-serif", fontVariantLigatures: "normal"} as const;

// Border colors — own is prioritized over host.
const OWN_COLOR = "#22c55e";   // green
const HOST_COLOR = "#ef4444";  // red
const DEFAULT_COLOR = "#b9a7ff"; // purple

function borderColorFor(player: RoomPlayerRole, ownUUID: string): string {
    if (player.playerUUID === ownUUID) return OWN_COLOR;
    if (player.isHost) return HOST_COLOR;
    return DEFAULT_COLOR;
}

function roleLabel(player: RoomPlayerRole, ownUUID: string): string {
    const own = player.playerUUID === ownUUID;
    if (own && player.isHost) return "You · Host";
    if (own) return "You";
    if (player.isHost) return "Host";
    return "";
}

const RESOURCES = ["Liked", "Saved", "Reposted", "Searched", "Commented"] as const;

const DEFAULT_SETTINGS: RoomSettingsState = {
    roomSize: 8,
    rounds: 10,
    roundTimeInSeconds: 30,
    enabledPlatforms: ["tiktok", "instagram"],
    enabledResources: ["liked", "saved", "reposted", "searched", "commented"],
    beforeDate: new Date().toISOString().slice(0, 10), // yyyy-MM-dd
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function CheckboxRow({label, checked, disabled, onChange}: {
    label: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <label className="checkbox-label">
            <Checkbox.Root className="checkbox-root" checked={checked} disabled={disabled}
                           onCheckedChange={(value) => onChange(value === true)}>
                <Checkbox.Indicator className="checkbox-indicator">
                    <span style={iconStyle}>check</span>
                </Checkbox.Indicator>
            </Checkbox.Root>
            {label}
        </label>
    );
}

// Numeric stepper. onStep receives the mouse event so callers can read shift/ctrl modifiers.
function Stepper({label, value, min, max, disabled, onStep, suffix = ""}: {
    label: string;
    value: number;
    min: number;
    max: number;
    disabled: boolean;
    onStep: (dir: 1 | -1, e: React.MouseEvent) => void;
    suffix?: string;
}) {
    return (
        <div className="flex flex-col gap-1">
            <span className="text-sm text-[var(--text-muted)]">{label}</span>
            <div className="flex items-center gap-2">
                <button className="btn px-3" disabled={disabled || value <= min} onClick={(e) => onStep(-1, e)}>−</button>
                <span className="min-w-[4ch] text-center">{value}{suffix}</span>
                <button className="btn px-3" disabled={disabled || value >= max} onClick={(e) => onStep(1, e)}>+</button>
            </div>
        </div>
    );
}

export function Room(): React.JSX.Element {
    const navigate = useNavigate();
    const {push} = useNotification();
    const {roomState} = useGameData();

    // Local, editable copy of the room settings.
    const [settings, setSettings] = useState<RoomSettingsState>(DEFAULT_SETTINGS);

    // Keep local settings mirrored to the server's room state (one-way; never sends).
    // Only the host edits, and the server echoes changes back via update_room_state.
    useEffect(() => {
        if (roomState) setSettings(roomState.settings);
    }, [roomState]);

    // Which user's detail modal is open.
    const [selected, setSelected] = useState<RoomPlayerRole | null>(null);

    if (!roomState) {
        return (
            <div className="relative left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-fit">
                <GradientBorder colors={["#8b6dff", "#b9a7ff"]}
                                animate={false} strokeWidth={3} borderRadius={25} segments={500}
                                startPosition={"bottom"} lineCapStart={"round"} lineCapEnd={"round"}>
                    <div className="app-box flex items-center justify-center w-[30vw] h-[25vh]">
                        <span className="text-[var(--text-muted)]">Waiting for room…</span>
                    </div>
                </GradientBorder>
            </div>
        );
    }

    const room = roomState;
    const isHost = room.hostIsReceiver;
    const ownUUID = room.ownUUID;

    // Build a ChangeRoomSettings from the given settings and push it to the server.
    const commit = (next: RoomSettingsState) => {
        const message: ChangeRoomSettings = {type: "change_room_settings", ...next};
        getConnection()?.sendMessage(message);
    };

    // Apply a partial change locally and send it (host only — controls are disabled otherwise).
    const update = (partial: Partial<RoomSettingsState>) => {
        const next = {...settings, ...partial};
        setSettings(next);
        commit(next);
    };

    const stepRoomSize = (dir: 1 | -1) => update({roomSize: clamp(settings.roomSize + dir, 2, 10)});
    const stepRounds = (dir: 1 | -1) => update({rounds: clamp(settings.rounds + dir, 5, 30)});
    const stepRoundTime = (dir: 1 | -1, e: React.MouseEvent) => {
        // shift = ±10, ctrl = ±100, shift+ctrl = jump to the bound.
        if (e.shiftKey && e.ctrlKey) {
            update({roundTimeInSeconds: dir === 1 ? 600 : 20});
            return;
        }
        const delta = e.ctrlKey ? 60 : e.shiftKey ? 10 : 1;
        update({roundTimeInSeconds: clamp(settings.roundTimeInSeconds + dir * delta, 20, 600)});
    };
    const togglePlatform = (platform: string, on: boolean) => update({
        enabledPlatforms: on
            ? [...new Set([...settings.enabledPlatforms, platform])]
            : settings.enabledPlatforms.filter((p) => p !== platform),
    });
    const toggleResource = (resource: string, on: boolean) => update({
        enabledResources: on
            ? [...new Set([...settings.enabledResources, resource])]
            : settings.enabledResources.filter((r) => r !== resource),
    });

    return (
        <div className="relative left-1/2 top-1/2 -translate-x-1/3 -translate-y-1/2 flex flex-row gap-4 items-stretch">
            {/* ---- Main box: players ---- */}
            <GradientBorder colors={["#8b6dff", "#b9a7ff"]}
                            animate={false} strokeWidth={3} borderRadius={25} segments={500}
                            startPosition={"bottom"} lineCapStart={"round"} lineCapEnd={"round"}>
                <div className="app-box flex flex-col gap-4 p-6 w-[55vw] h-[75vh]">
                    <div className="flex items-center justify-between">
                        <div className="flex flex-col">
                            <label className="text-2xl">Room</label>
                            <span className="text-sm text-[var(--text-muted)]">Code: {room.roomCode}</span>
                        </div>
                        <button className="btn" onClick={() => {
                            getConnection()?.sendMessage({
                                type:"leave_room"
                            })
                            navigate("/menu")
                        }}>Leave Room</button>
                    </div>

                    <span className="text-sm text-[var(--text-muted)]">Players ({room.players.length})</span>
                    <div className="flex flex-col gap-2 overflow-y-auto flex-1 pr-1">
                        {[...room.players].sort((a, b) => Number(b.isHost) - Number(a.isHost)).map((player) => (
                            <button
                                key={player.playerUUID}
                                className="user-entry"
                                style={{borderColor: borderColorFor(player, ownUUID)}}
                                onClick={() => setSelected(player)}
                            >
                                <span className="break-all">{player.username}</span>
                                {roleLabel(player, ownUUID) && (
                                    <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">
                                        {roleLabel(player, ownUUID)}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>

                    <div className="flex justify-end mt-auto">
                        <button
                            className="btn"
                            disabled={!isHost}
                            title={isHost ? "" : "Only the host can start the game"}
                            onClick={() => {
                                getConnection()?.sendMessage({
                                    type:"start_game"
                                })
                            }}
                        >
                            Start Game
                        </button>
                    </div>
                </div>
            </GradientBorder>

            {/* ---- Sidebox: room settings ---- */}
            <GradientBorder colors={["#8b6dff", "#b9a7ff"]}
                            animate={false} strokeWidth={3} borderRadius={25} segments={500}
                            startPosition={"bottom"} lineCapStart={"round"} lineCapEnd={"round"}>
                <div className="app-box flex flex-col gap-4 p-6 w-[22vw] h-[75vh] overflow-y-auto">
                    <label className="text-2xl">Settings</label>
                    {!isHost && (
                        <span className="text-xs text-[var(--text-muted)]">Only the host can change settings.</span>
                    )}

                    <Stepper label="Room size" value={settings.roomSize} min={2} max={10}
                             disabled={!isHost} onStep={stepRoomSize}/>
                    <Stepper label="Rounds" value={settings.rounds} min={5} max={30}
                             disabled={!isHost} onStep={stepRounds}/>
                    <div className="flex flex-col gap-1">
                        <Stepper label="Round time (s)" value={settings.roundTimeInSeconds} min={20} max={600}
                                 disabled={!isHost} onStep={stepRoundTime}/>
                        {isHost && (
                            <span className="text-xs text-[var(--text-muted)]">shift ±10 · ctrl ±100 · shift+ctrl = min/max</span>
                        )}
                    </div>

                    <div className="flex flex-col gap-1">
                        <span className="text-sm text-[var(--text-muted)]">Show contents after</span>
                        <input type="date" disabled={!isHost} value={settings.beforeDate}
                               onChange={(e) => update({beforeDate: e.target.value})}
                               className="widget px-2 py-1 bg-[var(--surface-2)] text-[var(--text)] outline-none disabled:opacity-50"/>
                    </div>

                    <div className="flex flex-col gap-2">
                        <span className="text-sm text-[var(--text-muted)]">Platforms</span>
                        <CheckboxRow label="TikTok" disabled={!isHost}
                                     checked={settings.enabledPlatforms.includes("tiktok")}
                                     onChange={(v) => togglePlatform("tiktok", v)}/>
                        <CheckboxRow label="Instagram" disabled={!isHost}
                                     checked={settings.enabledPlatforms.includes("instagram")}
                                     onChange={(v) => togglePlatform("instagram", v)}/>
                    </div>

                    <div className="flex flex-col gap-2">
                        <span className="text-sm text-[var(--text-muted)]">Resources</span>
                        {RESOURCES.map((resource) => {
                            const key = resource.toLowerCase();
                            return (
                                <CheckboxRow key={key} label={resource} disabled={!isHost}
                                             checked={settings.enabledResources.includes(key)}
                                             onChange={(v) => toggleResource(key, v)}/>
                            );
                        })}
                    </div>
                </div>
            </GradientBorder>

            {/* ---- User detail modal ---- */}
            <Dialog.Root open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
                <Dialog.Portal>
                    <Dialog.Overlay className="dialog-overlay"/>
                    <Dialog.Content className="dialog-content">
                        <Dialog.Title className="text-xl break-all">{selected?.username}</Dialog.Title>
                        <div className="flex flex-col gap-1">
                            <span className="text-sm text-[var(--text-muted)]">UUID</span>
                            <span className="break-all text-[var(--text)]">{selected?.playerUUID}</span>
                        </div>
                        <div className="flex justify-end gap-2">
                            {/* Host-only actions on another player. Not wired to the backend yet. */}
                            {isHost && selected && selected.playerUUID !== ownUUID && (
                                <>
                                    <button
                                        className="btn"
                                        onClick={() => {
                                            push(`Promoted ${selected.username} to host (not wired yet)`, "info");
                                            setSelected(null);
                                        }}
                                    >
                                        Promote to host
                                    </button>
                                    <button
                                        className="btn"
                                        style={{
                                            backgroundImage: "linear-gradient(var(--surface-3), var(--surface-3)), linear-gradient(135deg, #ef4444, #f87171)",
                                        }}
                                        onClick={() => {
                                            push(`Kicked ${selected.username} (not wired yet)`, "warning");
                                            setSelected(null);
                                        }}
                                    >
                                        Kick
                                    </button>
                                </>
                            )}
                            <Dialog.Close asChild>
                                <button className="btn">Close</button>
                            </Dialog.Close>
                        </div>
                    </Dialog.Content>
                </Dialog.Portal>
            </Dialog.Root>
        </div>
    );
}
