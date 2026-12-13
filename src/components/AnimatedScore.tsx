import {useEffect, useRef, useState} from "react";

const COUNT_MS = 1200;
const BADGE_MS = 1600;

/**
 * Shows a score that counts up from (score - earned) to score whenever the value changes,
 * with a green "+earned" badge that fades out. Driven purely by prop changes — the parent
 * re-renders it once per game_score_state, so the tween runs once per round.
 */
export function AnimatedScore({score, earned}: { score: number; earned: number }): React.JSX.Element {
    const [display, setDisplay] = useState<number>(score);
    const [showBadge, setShowBadge] = useState<boolean>(false);
    const rafRef = useRef<number | null>(null);

    useEffect(() => {
        const from = score - earned;
        // Nothing earned → just show the value, no animation.
        if (earned === 0) {
            setDisplay(score);
            return;
        }

        setShowBadge(true);
        const start = performance.now();
        const tick = (now: number) => {
            const t = Math.min(1, (now - start) / COUNT_MS);
            const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
            setDisplay(Math.round(from + (score - from) * eased));
            if (t < 1) rafRef.current = requestAnimationFrame(tick);
        };
        setDisplay(from);
        rafRef.current = requestAnimationFrame(tick);
        const badgeTimer = setTimeout(() => setShowBadge(false), BADGE_MS);

        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            clearTimeout(badgeTimer);
        };
    }, [score, earned]);

    return (
        <span className="score-value">
            {display}
            {showBadge && earned !== 0 && (
                <span className="score-badge">{earned > 0 ? `+${earned}` : earned}</span>
            )}
        </span>
    );
}
