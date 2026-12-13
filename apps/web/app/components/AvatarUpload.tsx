"use client";

import { useRef, useState } from "react";
import { auth } from "../lib/auth";
import { t } from "../lib/strings";

/**
 * PLAYER-011.1: client-side compress to webp <=150KB, then POST base64.
 * Canvas redraw shrinks anything the phone camera produces.
 */
async function toWebpBase64(file: File): Promise<{ data: string; mime: string }> {
  const bitmap = await createImageBitmap(file);
  const side = 256;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/webp", 0.82);
  const base64 = dataUrl.split(",")[1] ?? "";
  if ((base64.length * 3) / 4 > 150 * 1024) throw new Error("too large");
  return { data: base64, mime: "image/webp" };
}

export function AvatarUpload({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const { data, mime } = await toWebpBase64(file);
      await auth.uploadAvatar(data, mime);
      onDone();
    } catch {
      setErr(t("profile.avatarTooBig"));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = () =>
    void auth.deleteAvatar().then(onDone).catch(() => setErr(t("auth.somethingWrong")));

  return (
    <div className="flex items-center gap-2">
      <input ref={input} type="file" accept="image/*" onChange={pick} className="hidden" />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-50"
      >
        {busy ? "…" : t("profile.uploadPhoto")}
      </button>
      <button
        type="button"
        onClick={remove}
        className="text-xs text-slate-500 hover:text-red-300"
      >
        {t("profile.removePhoto")}
      </button>
      {err && <span className="text-xs text-red-400">{err}</span>}
    </div>
  );
}
