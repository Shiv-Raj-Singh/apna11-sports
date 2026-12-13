import { apiBase } from "../lib/auth";

/**
 * PLAYER-011: uploaded photo when present, otherwise a role-based cricket
 * illustration (never real cricketer photos). Defaults are inline SVG
 * silhouettes keyed off PlayerProfile.category.
 */
const STROKES: Record<string, string> = {
  batsman: "M4 20c2-6 4-9 8-9s6 3 8 9M12 11V4m0 7l5-6", // bat raised
  bowler: "M4 20c2-6 4-9 8-9s6 3 8 9M16 4l-4 7M16 4l2-1", // arm over
  allrounder: "M4 20c2-6 4-9 8-9s6 3 8 9M8 5l4 6 4-6", // two arms
  keeper: "M4 20c2-5 4-8 8-8s6 3 8 8M7 12c0-4 2-6 5-6s5 2 5 6", // crouch + gloves
  generic: "M4 20c2-6 4-9 8-9s6 3 8 9M12 3a3 3 0 100 6 3 3 0 000-6z", // player + ball
};

export function Avatar({
  userId,
  hasAvatar,
  category,
  name,
  size = 40,
}: {
  userId: string;
  hasAvatar?: boolean | undefined;
  category?: string | null | undefined;
  name?: string | undefined;
  size?: number;
}) {
  if (hasAvatar) {
    return (
      <img
        src={`${apiBase}/avatars/${userId}`}
        alt={name ?? "avatar"}
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const d = STROKES[category ?? "generic"] ?? STROKES.generic;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role="img"
      aria-label={name ?? "avatar"}
      className="rounded-full bg-emerald-950"
    >
      <circle cx="12" cy="12" r="12" fill="#052e16" />
      <path d={d} fill="none" stroke="#34d399" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
