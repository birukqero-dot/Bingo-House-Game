import { useState } from "react";
import { TopBar } from "@/components/TopBar";
import { useGetBalance, useRequestDeposit, useRequestWithdraw } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { Wallet as WalletIcon, ArrowDownToLine, ArrowUpFromLine, CheckCircle2 } from "lucide-react";

export function Wallet() {
  const { data: balance, refetch } = useGetBalance();
  const depositMutation = useRequestDeposit();
  const withdrawMutation = useRequestWithdraw();

  const [activeTab, setActiveTab] = useState<"deposit" | "withdraw">("deposit");

  // Form states
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"telebirr" | "cbe">("telebirr");
  const [refNumber, setRefNumber] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg("");
    try {
      await depositMutation.mutateAsync({
        data: {
          amount: Number(amount),
          method,
          referenceNumber: refNumber
        }
      });
      setSuccessMsg("Deposit request submitted! Admin will approve shortly.");
      setAmount("");
      setRefNumber("");
      refetch();
    } catch (err) {
      console.error(err);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg("");
    try {
      await withdrawMutation.mutateAsync({
        data: {
          amount: Number(amount),
          method,
          phoneNumber,
          accountNumber: method === 'cbe' ? accountNumber : undefined
        }
      });
      setSuccessMsg("Withdrawal request submitted! Admin will process shortly.");
      setAmount("");
      refetch();
    } catch (err: any) {
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background pb-20">
      <TopBar />
      
      <main className="flex-1 p-4 max-w-md mx-auto w-full">
        {/* Balance Card */}
        <div className="bg-gradient-to-br from-card to-background border border-border rounded-3xl p-6 mb-8 relative overflow-hidden">
          <div className="absolute -right-10 -top-10 w-40 h-40 bg-primary/10 rounded-full blur-3xl"></div>
          
          <div className="flex items-center gap-3 mb-2 text-muted-foreground">
            <WalletIcon className="w-5 h-5 text-primary" />
            <span className="font-medium">Total Balance</span>
          </div>
          <h2 className="text-4xl font-display font-black text-white mb-4">
            {formatCurrency(balance?.totalBalance)}
          </h2>
          
          <div className="flex gap-4 border-t border-border/50 pt-4">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Main Balance</p>
              <p className="font-bold">{formatCurrency(balance?.balance)}</p>
            </div>
            <div className="w-px bg-border/50"></div>
            <div>
              <p className="text-xs text-secondary mb-1">Bonus Balance</p>
              <p className="font-bold text-secondary">{formatCurrency(balance?.bonusBalance)}</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex p-1 bg-card rounded-xl mb-6 border border-border">
          <button 
            onClick={() => { setActiveTab("deposit"); setSuccessMsg(""); }}
            className={`flex-1 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${activeTab === 'deposit' ? 'bg-primary text-primary-foreground shadow-md' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <ArrowDownToLine className="w-4 h-4" /> Deposit
          </button>
          <button 
            onClick={() => { setActiveTab("withdraw"); setSuccessMsg(""); }}
            className={`flex-1 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${activeTab === 'withdraw' ? 'bg-accent text-accent-foreground shadow-md' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <ArrowUpFromLine className="w-4 h-4" /> Withdraw
          </button>
        </div>

        {successMsg && (
          <div className="bg-success/10 border border-success/30 text-success p-4 rounded-xl mb-6 flex items-center gap-3 text-sm">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <p>{successMsg}</p>
          </div>
        )}

        {/* Deposit Form */}
        {activeTab === "deposit" && (
          <form onSubmit={handleDeposit} className="space-y-4">
            <div className="bg-card p-4 rounded-xl border border-border mb-6">
              <h3 className="font-bold text-sm mb-3 text-muted-foreground">Send payment to:</h3>
              <div className="space-y-3">
                <div className={`p-3 rounded-lg border cursor-pointer transition-colors ${method === 'telebirr' ? 'border-primary bg-primary/5' : 'border-border'}`} onClick={() => setMethod('telebirr')}>
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-white">Telebirr</span>
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${method === 'telebirr' ? 'border-primary' : 'border-muted-foreground'}`}>
                      {method === 'telebirr' && <div className="w-2 h-2 bg-primary rounded-full" />}
                    </div>
                  </div>
                  <p className="font-mono text-primary font-bold text-lg tracking-wider">0921227131</p>
                </div>
                <div className={`p-3 rounded-lg border cursor-pointer transition-colors ${method === 'cbe' ? 'border-primary bg-primary/5' : 'border-border'}`} onClick={() => setMethod('cbe')}>
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-white">CBE Bank</span>
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${method === 'cbe' ? 'border-primary' : 'border-muted-foreground'}`}>
                      {method === 'cbe' && <div className="w-2 h-2 bg-primary rounded-full" />}
                    </div>
                  </div>
                  <p className="font-mono text-primary font-bold text-lg tracking-wider">1000215885724</p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Amount (ETB)</label>
              <input 
                type="number" 
                required min="10" 
                value={amount} onChange={e => setAmount(e.target.value)}
                className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Transaction Ref / TxID</label>
              <input 
                type="text" 
                required 
                value={refNumber} onChange={e => setRefNumber(e.target.value)}
                className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                placeholder="Enter transaction reference"
              />
            </div>
            <button 
              type="submit" 
              disabled={depositMutation.isPending}
              className="w-full bg-primary text-primary-foreground font-bold py-4 rounded-xl mt-4 hover:bg-primary/90 disabled:opacity-50"
            >
              {depositMutation.isPending ? "Submitting..." : "Submit Deposit"}
            </button>
          </form>
        )}

        {/* Withdraw Form */}
        {activeTab === "withdraw" && (
          <form onSubmit={handleWithdraw} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Withdraw Method</label>
              <select 
                value={method} onChange={(e) => setMethod(e.target.value as any)}
                className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all appearance-none"
              >
                <option value="telebirr">Telebirr</option>
                <option value="cbe">CBE Bank</option>
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-1">Amount (ETB)</label>
              <input 
                type="number" 
                required min="50" 
                value={amount} onChange={e => setAmount(e.target.value)}
                className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                placeholder="0.00"
              />
              <p className="text-[10px] text-muted-foreground mt-1 text-right">Min. 50 ETB</p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Phone Number</label>
              <input 
                type="tel" 
                required 
                value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)}
                className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                placeholder="09..."
              />
            </div>

            {method === 'cbe' && (
              <div>
                <label className="block text-sm font-medium mb-1">Account Number</label>
                <input 
                  type="text" 
                  required 
                  value={accountNumber} onChange={e => setAccountNumber(e.target.value)}
                  className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                  placeholder="1000..."
                />
              </div>
            )}

            <button 
              type="submit" 
              disabled={withdrawMutation.isPending}
              className="w-full bg-accent text-accent-foreground font-bold py-4 rounded-xl mt-4 hover:bg-accent/90 disabled:opacity-50"
            >
              {withdrawMutation.isPending ? "Submitting..." : "Request Withdrawal"}
            </button>
            <p className="text-xs text-center text-muted-foreground mt-4">Note: Bonus balance requires at least 100 ETB total deposits to withdraw.</p>
          </form>
        )}
      </main>
    </div>
  );
}
