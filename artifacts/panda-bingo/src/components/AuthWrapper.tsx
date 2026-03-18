import { createContext, useContext, useEffect, useState } from "react";
import { useRegisterUser } from "@workspace/api-client-react";
import type { UserProfile } from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";

interface AuthContextType {
  user: UserProfile | null;
  setUser: (user: UserProfile) => void;
}

const AuthContext = createContext<AuthContextType>({ user: null, setUser: () => {} });

export function useAuth() {
  return useContext(AuthContext);
}

const MOCK_INIT_DATA = {
  telegramId: "demo_user_123",
  firstName: "Demo",
  lastName: "Player",
  username: "demo_player",
};

export function AuthWrapper({ children }: { children: React.ReactNode }) {
  const [isInitializing, setIsInitializing] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const registerMutation = useRegisterUser();

  useEffect(() => {
    const initAuth = async () => {
      try {
        // @ts-ignore
        const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;

        // Check for referral code in URL params
        const urlParams = new URLSearchParams(window.location.search);
        const startParam = urlParams.get("startapp") || urlParams.get("start");

        const registerData = tgUser ? {
          telegramId: tgUser.id.toString(),
          firstName: tgUser.first_name,
          lastName: tgUser.last_name,
          username: tgUser.username,
          referralCode: startParam || undefined,
        } : {
          ...MOCK_INIT_DATA,
          referralCode: startParam || undefined,
        };

        localStorage.setItem("panda_bingo_telegram_id", registerData.telegramId);

        const registeredUser = await registerMutation.mutateAsync({ data: registerData });
        setUser(registeredUser);
      } catch (err) {
        console.error("Auth initialization failed:", err);
        // Try to load from localStorage as fallback
        const savedId = localStorage.getItem("panda_bingo_telegram_id");
        if (!savedId) {
          localStorage.setItem("panda_bingo_telegram_id", MOCK_INIT_DATA.telegramId);
        }
      } finally {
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
            alt="Panda Bingo"
            className="w-full h-full object-cover rounded-full border-2 border-primary relative z-10"
          />
        </div>
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="mt-4 text-muted-foreground font-display tracking-widest uppercase text-sm">LOADING PANDA BINGO</p>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}
