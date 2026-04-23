import { useEffect, useRef, useState } from "react";
import type { UserProfile } from "@workspace/api-client-react";
import { AlertCircle } from "lucide-react";

interface Props {
  onSuccess: (profile: UserProfile) => void;
}

/**
 * Telegram Login Widget integration.
 * Requires VITE_TELEGRAM_BOT_USERNAME to be set, and the bot's domain to be
 * configured in @BotFather (Bot Settings → Domain).
 */
export function TelegramLoginButton({ onSuccess }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string>("");
  const botUsername = import.meta.env.VITE_TELEGRAM_BOT_USERNAME as string | undefined;

  useEffect(() => {
    if (!botUsername || !ref.current) return;

    // Telegram calls window.onTelegramAuth with the signed payload
    (window as any).onTelegramAuth = async (tgUser: any) => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const startParam = urlParams.get("startapp") || urlParams.get("start");
        const res = await fetch(`${import.meta.env.BASE_URL}api/auth/telegram-login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...tgUser, referralCode: startParam || undefined }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Login failed");
        }
        const profile: UserProfile = await res.json();
        onSuccess(profile);
      } catch (err: any) {
        setError(err?.message || "Telegram login failed. Please try again.");
      }
    };

    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", botUsername);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "10");
    script.setAttribute("data-request-access", "write");
    script.setAttribute("data-userpic", "true");
    script.setAttribute("data-onauth", "onTelegramAuth(user)");
    ref.current.innerHTML = "";
    ref.current.appendChild(script);

    return () => {
      delete (window as any).onTelegramAuth;
    };
  }, [botUsername, onSuccess]);

  if (!botUsername) {
    return (
      <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-4 text-sm max-w-xs flex items-start gap-2">
        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-bold mb-1">Telegram login not configured</p>
          <p className="text-xs opacity-90">
            Set <code className="bg-background/30 px-1 rounded">VITE_TELEGRAM_BOT_USERNAME</code> and
            configure your bot's domain in @BotFather.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={ref} />
      {error && (
        <div className="text-destructive text-xs flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5" /> {error}
        </div>
      )}
    </div>
  );
}
