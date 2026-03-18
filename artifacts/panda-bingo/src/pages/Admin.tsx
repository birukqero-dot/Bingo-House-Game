import { useState } from "react";
import { TopBar } from "@/components/TopBar";
import { 
  useAdminGetUsers, 
  useAdminGetTransactions, 
  useAdminApproveTransaction, 
  useAdminAdjustBalance,
  useAdminStartGame
} from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";
import { CheckCircle2, XCircle, Play, Wallet, ShieldAlert } from "lucide-react";

export function Admin() {
  const [tab, setTab] = useState<'tx' | 'users'>('tx');
  
  const { data: users, refetch: refetchUsers } = useAdminGetUsers({ query: { enabled: tab === 'users' } });
  const { data: transactions, refetch: refetchTx } = useAdminGetTransactions({ query: { enabled: tab === 'tx' } });
  
  const approveMutation = useAdminApproveTransaction();
  const adjustMutation = useAdminAdjustBalance();
  const startMutation = useAdminStartGame();

  const handleApprove = async (id: number, action: 'approve' | 'reject') => {
    try {
      await approveMutation.mutateAsync({
        data: { transactionId: id, action }
      });
      refetchTx();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background pb-12">
      <TopBar />
      
      <main className="flex-1 p-4 max-w-4xl mx-auto w-full">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-display font-bold text-destructive flex items-center gap-2">
            <ShieldAlert className="w-6 h-6" /> Admin Panel
          </h2>
          <button 
            onClick={() => startMutation.mutate({})}
            disabled={startMutation.isPending}
            className="bg-primary text-primary-foreground px-4 py-2 rounded-lg font-bold flex items-center gap-2 text-sm hover:bg-primary/90"
          >
            <Play className="w-4 h-4" /> Force Start Game
          </button>
        </div>

        <div className="flex gap-2 mb-6 bg-card p-1 rounded-lg border border-border w-fit">
          <button 
            onClick={() => setTab('tx')} 
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === 'tx' ? 'bg-background text-white shadow' : 'text-muted-foreground'}`}
          >
            Pending Tx
          </button>
          <button 
            onClick={() => setTab('users')} 
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === 'users' ? 'bg-background text-white shadow' : 'text-muted-foreground'}`}
          >
            Users
          </button>
        </div>

        {tab === 'tx' && (
          <div className="space-y-4">
            {transactions?.length === 0 ? (
              <p className="text-muted-foreground">No pending transactions.</p>
            ) : (
              transactions?.map(tx => (
                <div key={tx.id} className="bg-card border border-border p-4 rounded-xl flex flex-col sm:flex-row justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase ${tx.type === 'deposit' ? 'bg-primary/20 text-primary' : 'bg-accent/20 text-accent'}`}>
                        {tx.type}
                      </span>
                      <span className="text-sm text-muted-foreground">User ID: {tx.userId}</span>
                    </div>
                    <p className="text-xl font-mono font-bold">{formatCurrency(tx.amount)}</p>
                    <p className="text-xs text-muted-foreground mt-1">Method: {tx.method} | Ref/Phone: {tx.referenceNumber || tx.phoneNumber}</p>
                    <p className="text-xs text-muted-foreground">{format(new Date(tx.createdAt), "Pp")}</p>
                  </div>
                  <div className="flex gap-2 items-center">
                    <button 
                      onClick={() => handleApprove(tx.id, 'approve')}
                      disabled={approveMutation.isPending}
                      className="flex-1 sm:flex-none bg-success text-success-foreground px-4 py-2 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-success/90"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Approve
                    </button>
                    <button 
                      onClick={() => handleApprove(tx.id, 'reject')}
                      disabled={approveMutation.isPending}
                      className="flex-1 sm:flex-none bg-destructive text-destructive-foreground px-4 py-2 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-destructive/90"
                    >
                      <XCircle className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'users' && (
          <div className="overflow-x-auto bg-card border border-border rounded-xl">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-background border-b border-border text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">ID</th>
                  <th className="p-3 font-medium">Name</th>
                  <th className="p-3 font-medium">Balance</th>
                  <th className="p-3 font-medium">Bonus</th>
                  <th className="p-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users?.map(u => (
                  <tr key={u.id} className="hover:bg-background/50 transition-colors">
                    <td className="p-3">{u.id}</td>
                    <td className="p-3">
                      <p className="font-bold">{u.firstName}</p>
                      <p className="text-xs text-muted-foreground">@{u.username}</p>
                    </td>
                    <td className="p-3 font-mono">{formatCurrency(u.balance)}</td>
                    <td className="p-3 font-mono">{formatCurrency(u.bonusBalance)}</td>
                    <td className="p-3">
                      <button 
                        onClick={() => {
                          const amt = prompt(`Adjust balance for ${u.firstName} (use negative to deduct):`);
                          if (amt && !isNaN(Number(amt))) {
                            adjustMutation.mutate({ data: { userId: u.id, amount: Number(amt), note: "Admin manual adjust" } }, {
                              onSuccess: () => refetchUsers()
                            });
                          }
                        }}
                        className="text-xs bg-secondary/20 text-secondary hover:bg-secondary/30 px-3 py-1.5 rounded flex items-center gap-1 font-bold"
                      >
                        <Wallet className="w-3 h-3" /> Adjust
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
