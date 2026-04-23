import { useState } from "react";
import { TopBar } from "@/components/TopBar";
import { useGetReferralInfo } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { Copy, Users, Gift, Share2, Check } from "lucide-react";

export function Referral() {
  const { data: info, isLoading } = useGetReferralInfo();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (info?.referralLink) {
      navigator.clipboard.writeText(info.referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = () => {
    if (info?.referralLink && navigator.share) {
      navigator.share({
        title: 'EthioRika Bingo',
        text: 'Join me on EthioRika Bingo and get a 20 ETB sign-up bonus!',
        url: info.referralLink
      }).catch(console.error);
    } else {
      handleCopy();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background pb-12">
      <TopBar />
      
      <main className="flex-1 p-4 max-w-md mx-auto w-full">
        <div className="bg-card border border-border rounded-3xl p-6 text-center mb-8 relative overflow-hidden mt-4">
          <div className="w-16 h-16 bg-blue-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <Gift className="w-8 h-8 text-blue-400" />
          </div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">Invite & Earn</h2>
          <p className="text-muted-foreground text-sm mb-6">
            Share your link with friends. When they join, you earn <strong className="text-secondary">2 ETB</strong> instantly!
          </p>

          <div className="bg-background rounded-xl p-2 flex items-center gap-2 border border-border mb-4">
            <input 
              type="text" 
              readOnly 
              value={info?.referralLink || 'Loading...'} 
              className="flex-1 bg-transparent border-none text-xs text-muted-foreground px-2 focus:outline-none"
            />
            <button 
              onClick={handleCopy}
              className="p-2 bg-card hover:bg-muted rounded-lg transition-colors border border-border text-white"
            >
              {copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <button 
            onClick={handleShare}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <Share2 className="w-5 h-5" /> Share Link
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-card border border-border rounded-2xl p-5 flex flex-col items-center justify-center text-center">
            <Users className="w-6 h-6 text-muted-foreground mb-2" />
            <p className="text-3xl font-display font-bold text-white">{info?.totalReferrals || 0}</p>
            <p className="text-xs text-muted-foreground mt-1">Friends Invited</p>
          </div>
          <div className="bg-card border border-border rounded-2xl p-5 flex flex-col items-center justify-center text-center">
            <Gift className="w-6 h-6 text-secondary mb-2" />
            <p className="text-3xl font-display font-bold text-secondary">
              {formatCurrency(info?.totalEarned)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Bonus Earned</p>
          </div>
        </div>
      </main>
    </div>
  );
}
