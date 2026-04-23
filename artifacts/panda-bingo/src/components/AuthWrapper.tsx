import { createContext, useContext, useEffect, useState } from "react";
import { useRegisterUser } from "@workspace/api-client-react";
import type { UserProfile } from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";
import { TelegramLoginButton } from "./TelegramLoginButton";

interface AuthContextType {
  user: UserProfile | null;
  setUser: (user: UserProfile) => void;
}

const AuthContext = createContext<AuthContextType>({ user: null, setUser: () => {} });

export function useAuth() {
  return useContext(AuthContext);
}

const STORAGE_KEY = "ethiorika_telegram_id";

export function AuthWrapper({ children }: { children: React.ReactNode }) {
  const [isInitializing, setIsInitializing] = useState(true);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const registerMutation = useRegisterUser();

  useEffect(() => {
    const initAuth = async () => {
      try {
        // Path 1: Inside Telegram Mini App — auto-register from initDataUnsafe.user
        // @ts-ignore
        const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
        const urlParams = new URLSearchParams(window.location.search);
        const startParam = urlParams.get("startapp") || urlParams.get("start");

        if (tgUser) {
          const registerData = {
            telegramId: tgUser.id.toString(),
            firstName: tgUser.first_name,
            lastName: tgUser.last_name,
            username: tgUser.username,
            photoUrl: tgUser.photo_url,
            referralCode: startParam || undefined,
          };
          localStorage.setItem(STORAGE_KEY, registerData.telegramId);
          // Migrate from old key if present
          localStorage.removeItem("panda_bingo_telegram_id");
          const registeredUser = await registerMutation.mutateAsync({ data: registerData });
          setUser(registeredUser);
          setIsInitializing(false);
          return;
        }

        // Path 2: Browser — check for previously logged-in user
        const savedId = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("panda_bingo_telegram_id");
        if (savedId) {
          localStorage.setItem(STORAGE_KEY, savedId);
          // We have a stored id; resolve via /me through the api header
          const res = await fetch(`${import.meta.env.BASE_URL}api/auth/me`, {
            headers: { "x-telegram-id": savedId },
          });
          if (res.ok) {
            const profile = await res.json();
            setUser(profile);
            setIsInitializing(false);
            return;
          }
        }

        // Path 3: Need login via Telegram Login Widget
        setNeedsLogin(true);
        setIsInitializing(false);
      } catch (err) {
        console.error("Auth initialization failed:", err);
        setNeedsLogin(true);
        setIsInitializing(false);
      }
    };
    initAuth();
  }, []);

  if (isInitializing) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground">
        <div className="relative w-24 h-24 mb-8">
          <div className="absolute inset-0 bg-primary/20 rounded-full animate-ping"></div>
          <img
            src={`${import.meta.env.BASE_URL}images/panda-neon-logo.png`}
            alt="EthioRika Bingo"
            className="w-full h-full object-cover rounded-full border-2 border-primary relative z-10"
          />
        </div>
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="mt-4 text-muted-foreground font-display tracking-widest uppercase text-sm">LOADING ETHIORIKA BINGO</p>
      </div>
    );
  }

  if (needsLogin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground p-6">
        <div className="relative w-24 h-24 mb-6">
          <div className="absolute inset-0 bg-primary/10 rounded-full animate-pulse"></div>
          <img
            src={`${import.meta.env.BASE_URL}images/panda-neon-logo.png`}
            alt="EthioRika Bingo"
            className="w-full h-full object-cover rounded-full border-2 border-primary relative z-10"
          />
        </div>
        <h1 className="font-display font-black text-3xl mb-2 text-center">
          ETHIORIKA<span className="text-primary"> BINGO</span>
        </h1>
        <p className="text-muted-foreground text-sm text-center mb-8 max-w-xs">
          Sign in with your Telegram account to start playing for ETB.
        </p>
        <TelegramLoginButton
          onSuccess={(profile) => {
            localStorage.setItem(STORAGE_KEY, profile.telegramId);
            setUser(profile);
            setNeedsLogin(false);
          }}
        />
        <p className="text-[11px] text-muted-foreground mt-6 text-center max-w-xs">
          Your Telegram name and profile picture will be used in the game lobby.
        </p>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}
