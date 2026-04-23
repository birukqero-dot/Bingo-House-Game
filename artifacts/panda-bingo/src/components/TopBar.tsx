import { useGetMe, useGetBalance } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { Wallet, Menu, UserCircle } from "lucide-react";
import { Link } from "wouter";

export function TopBar() {
  const { data: user } = useGetMe();
  const { data: balanceData } = useGetBalance();

  return (
    <div className="sticky top-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border p-4 flex items-center justify-between">
      <Link href="/" className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-secondary/20 p-0.5 border border-secondary flex items-center justify-center overflow-hidden">
          {user?.photoUrl ? (
            <img
              src={user.photoUrl}
              alt={user.firstName || "Profile"}
              className="w-full h-full object-cover rounded-full"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <img
              src={`${import.meta.env.BASE_URL}images/panda-neon-logo.png`}
              alt="Logo"
              className="w-full h-full object-cover rounded-full"
            />
          )}
        </div>
        <div>
          <h1 className="font-display font-bold text-lg leading-none text-white tracking-wide">ETHIORIKA<span className="text-primary">BINGO</span></h1>
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <UserCircle className="w-3 h-3" /> {user?.firstName}
          </p>
        </div>
      </Link>

      <Link href="/wallet" className="flex items-center gap-2 bg-card border border-border px-3 py-1.5 rounded-xl hover:border-primary/50 transition-colors">
        <div className="flex flex-col items-end">
          <span className="text-xs text-muted-foreground leading-none font-medium mb-1">Balance</span>
          <span className="text-sm font-bold text-primary leading-none">
            {formatCurrency(balanceData?.totalBalance)}
          </span>
        </div>
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
          <Wallet className="w-4 h-4" />
        </div>
      </Link>
    </div>
  );
}
