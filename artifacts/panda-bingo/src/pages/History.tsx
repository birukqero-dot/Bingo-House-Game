import { TopBar } from "@/components/TopBar";
import { useGetTransactions } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";
import { ArrowDownToLine, ArrowUpFromLine, Gamepad2, Gift, AlertCircle } from "lucide-react";

export function History() {
  const { data: transactions, isLoading } = useGetTransactions();

  const getIcon = (type: string) => {
    switch(type) {
      case 'deposit': return <ArrowDownToLine className="w-5 h-5 text-primary" />;
      case 'withdrawal': return <ArrowUpFromLine className="w-5 h-5 text-accent" />;
      case 'game_win': return <Gamepad2 className="w-5 h-5 text-yellow-500" />;
      case 'game_stake': return <Gamepad2 className="w-5 h-5 text-muted-foreground" />;
      case 'bonus': return <Gift className="w-5 h-5 text-secondary" />;
      default: return <AlertCircle className="w-5 h-5" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'approved': return 'bg-success/20 text-success border-success/30';
      case 'pending': return 'bg-yellow-500/20 text-yellow-500 border-yellow-500/30';
      case 'rejected': return 'bg-destructive/20 text-destructive border-destructive/30';
      default: return 'bg-border text-muted-foreground';
    }
  };

  const getAmountColor = (type: string) => {
    if (['deposit', 'game_win', 'bonus'].includes(type)) return 'text-success';
    return 'text-white';
  };

  const getAmountPrefix = (type: string) => {
    if (['deposit', 'game_win', 'bonus'].includes(type)) return '+';
    if (['withdrawal', 'game_stake'].includes(type)) return '-';
    return '';
  };

  return (
    <div className="min-h-screen flex flex-col bg-background pb-12">
      <TopBar />
      
      <main className="flex-1 p-4 max-w-md mx-auto w-full">
        <h2 className="text-2xl font-display font-bold text-foreground mb-6">Transaction History</h2>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full"></div>
          </div>
        ) : !transactions || transactions.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground bg-card border border-border rounded-xl">
            <p>No transactions found.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {transactions.map(tx => (
              <div key={tx.id} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-background flex items-center justify-center flex-shrink-0">
                  {getIcon(tx.type)}
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start mb-1">
                    <p className="font-bold capitalize text-sm truncate pr-2">
                      {tx.type.replace('_', ' ')}
                    </p>
                    <p className={`font-bold font-mono text-sm whitespace-nowrap ${getAmountColor(tx.type)}`}>
                      {getAmountPrefix(tx.type)}{formatCurrency(tx.amount)}
                    </p>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <p className="text-[10px] text-muted-foreground">
                      {format(new Date(tx.createdAt), "MMM d, yyyy • HH:mm")}
                    </p>
                    {['deposit', 'withdrawal'].includes(tx.type) && (
                      <span className={`text-[9px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full border ${getStatusColor(tx.status)}`}>
                        {tx.status}
                      </span>
                    )}
                  </div>
                  
                  {tx.note && <p className="text-xs text-muted-foreground mt-2 bg-background p-2 rounded">{tx.note}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
