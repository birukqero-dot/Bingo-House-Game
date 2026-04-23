import { useState } from "react";
import { useLocation } from "wouter";
import { TopBar } from "@/components/TopBar";
import {
  useAdminGetUsers,
  useAdminGetTransactions,
  useAdminApproveTransaction,
  useAdminAdjustBalance,
  useAdminStartGame,
  useAdminBroadcast,
  useAdminGetGameSettings,
  useAdminUpdateGameSettings,
  useAdminBlockUser,
  useAdminDrawNumber,
} from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";
import {
  CheckCircle2, XCircle, Play, Wallet, ShieldAlert,
  Users, ArrowUpDown, Settings, Megaphone, ArrowLeft,
  Ban, RefreshCcw, AlertCircle, Trophy, ChevronDown, ChevronUp,
  Hand, Bot, Hash, Key,
} from "lucide-react";
import { useEffect } from "react";

type Tab = "transactions" | "users" | "settings" | "broadcast";

export function Admin() {
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<Tab>("transactions");
  const [expandedTx, setExpandedTx] = useState<number | null>(null);
  const [broadcastMsg, setBroadcastMsg] = useState("");
  const [broadcastResult, setBroadcastResult] = useState<string>("");
  const [adjustUserId, setAdjustUserId] = useState<number | null>(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [txFilter, setTxFilter] = useState<"all" | "pending">("pending");

  const { data: users, refetch: refetchUsers, isLoading: usersLoading } = useAdminGetUsers({
    query: { enabled: tab === "users" },
  });
  const { data: transactions, refetch: refetchTx, isLoading: txLoading } = useAdminGetTransactions({
    query: { enabled: tab === "transactions", refetchInterval: 10000 },
  });
  const { data: gameSettings } = useAdminGetGameSettings({ query: { enabled: tab === "settings" } });

  const approveMutation = useAdminApproveTransaction();
  const adjustMutation = useAdminAdjustBalance();
  const startMutation = useAdminStartGame();
  const broadcastMutation = useAdminBroadcast();
  const updateSettingsMutation = useAdminUpdateGameSettings();
  const blockMutation = useAdminBlockUser();
  const drawMutation = useAdminDrawNumber();

  const [settingsForm, setSettingsForm] = useState({
    minBet: 10, houseEdgePercent: 20, drawIntervalSeconds: 7,
    waitingRoomSeconds: 40, jackpotPool: 4000,
    drawingMode: "auto" as "auto" | "manual",
    adminTelegramId: "",
  });
  const [lastDrawn, setLastDrawn] = useState<number | null>(null);
  const [drawError, setDrawError] = useState<string>("");

  // Hydrate the form from server settings once they arrive
  useEffect(() => {
    if (gameSettings) {
      setSettingsForm({
        minBet: gameSettings.minBet,
        houseEdgePercent: gameSettings.houseEdgePercent,
        drawIntervalSeconds: gameSettings.drawIntervalSeconds,
        waitingRoomSeconds: gameSettings.waitingRoomSeconds,
        jackpotPool: gameSettings.jackpotPool,
        drawingMode: gameSettings.drawingMode as "auto" | "manual",
        adminTelegramId: gameSettings.adminTelegramId || "",
      });
    }
  }, [gameSettings]);

  const handleDrawNumber = async () => {
    setDrawError("");
    try {
      const r = await drawMutation.mutateAsync();
      setLastDrawn(r.drawn ?? null);
      if (!r.continued) setDrawError("Game ended (winner declared or pool exhausted).");
    } catch (err: any) {
      setDrawError(err?.data?.error || "Failed to draw number.");
    }
  };

  const handleApprove = async (id: number, action: "approve" | "reject") => {
    await approveMutation.mutateAsync({ data: { transactionId: id, action } });
    refetchTx();
  };

  const handleAdjust = async () => {
    if (!adjustUserId || !adjustAmount) return;
    await adjustMutation.mutateAsync({
      data: { userId: adjustUserId, amount: parseFloat(adjustAmount), note: adjustNote || "Admin adjustment" },
    });
    setAdjustUserId(null);
    setAdjustAmount("");
    setAdjustNote("");
    refetchUsers();
  };

  const handleBroadcast = async () => {
    if (!broadcastMsg.trim()) return;
    const result = await broadcastMutation.mutateAsync({ data: { message: broadcastMsg } });
    setBroadcastResult(`Sent to ${result.sent} users.`);
    setBroadcastMsg("");
  };

  const handleSaveSettings = async () => {
    await updateSettingsMutation.mutateAsync({ data: settingsForm });
  };

  const handleBlockToggle = async (userId: number, blocked: boolean) => {
    await blockMutation.mutateAsync({ data: { userId, blocked } });
    refetchUsers();
  };

  const pendingTxs = transactions?.filter(tx => tx.status === "pending") ?? [];
  const displayedTxs = txFilter === "pending" ? pendingTxs : (transactions ?? []);

  const tabs = [
    { key: "transactions" as Tab, label: "Transactions", icon: ArrowUpDown, badge: pendingTxs.length },
    { key: "users" as Tab, label: "Users", icon: Users },
    { key: "settings" as Tab, label: "Settings", icon: Settings },
    { key: "broadcast" as Tab, label: "Broadcast", icon: Megaphone },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TopBar />

      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border">
        {/* Admin Header */}
        <div className="px-4 py-3 flex items-center justify-between max-w-4xl mx-auto">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setLocation("/")}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-card transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-destructive" />
              <h1 className="font-display font-bold text-lg">Admin Panel</h1>
            </div>
          </div>
          <button
            onClick={() => startMutation.mutate({})}
            disabled={startMutation.isPending}
            className="flex items-center gap-1.5 bg-primary text-primary-foreground px-3 py-1.5 rounded-lg font-bold text-sm hover:bg-primary/90 disabled:opacity-50 transition-all"
          >
            <Play className="w-3.5 h-3.5" />
            {startMutation.isPending ? "Starting..." : "Force Start"}
          </button>
        </div>

        {/* Stats Bar */}
        <div className="px-4 pb-3 max-w-4xl mx-auto">
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-card border border-border rounded-xl p-3 text-center">
              <p className="text-[10px] text-muted-foreground uppercase">Total Users</p>
              <p className="font-display font-bold text-lg text-white">{users?.length ?? "—"}</p>
            </div>
            <div className="bg-card border border-border rounded-xl p-3 text-center">
              <p className="text-[10px] text-muted-foreground uppercase">Pending</p>
              <p className={`font-display font-bold text-lg ${pendingTxs.length > 0 ? "text-destructive" : "text-white"}`}>
                {pendingTxs.length}
              </p>
            </div>
            <div className="bg-card border border-border rounded-xl p-3 text-center">
              <p className="text-[10px] text-muted-foreground uppercase">Jackpot</p>
              <p className="font-display font-bold text-lg text-primary">{gameSettings?.jackpotPool ?? "—"}</p>
            </div>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 px-4 pb-0 max-w-4xl mx-auto overflow-x-auto">
          {tabs.map(({ key, label, icon: Icon, badge }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-sm font-semibold whitespace-nowrap transition-all relative border-b-2
                ${tab === key
                  ? "border-primary text-primary bg-card"
                  : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
              {badge !== undefined && badge > 0 && (
                <span className="bg-destructive text-destructive-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1 p-4 max-w-4xl mx-auto w-full pb-20">

        {/* ── TRANSACTIONS TAB ── */}
        {tab === "transactions" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex gap-2">
                {(["pending", "all"] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setTxFilter(f)}
                    className={`px-3 py-1 rounded-full text-xs font-bold capitalize transition-all ${
                      txFilter === f ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"
                    }`}
                  >
                    {f === "pending" ? `Pending (${pendingTxs.length})` : `All (${transactions?.length ?? 0})`}
                  </button>
                ))}
              </div>
              <button onClick={() => refetchTx()} className="text-muted-foreground hover:text-foreground">
                <RefreshCcw className="w-4 h-4" />
              </button>
            </div>

            {txLoading ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : displayedTxs.length === 0 ? (
              <div className="text-center text-muted-foreground py-12">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-primary/40" />
                <p>No {txFilter} transactions</p>
              </div>
            ) : (
              <div className="space-y-3">
                {displayedTxs.map(tx => (
                  <div
                    key={tx.id}
                    className={`bg-card border rounded-xl overflow-hidden transition-all ${
                      tx.status === "pending" ? "border-primary/30" : "border-border"
                    }`}
                  >
                    <div
                      className="p-4 flex items-center justify-between cursor-pointer"
                      onClick={() => setExpandedTx(expandedTx === tx.id ? null : tx.id)}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold
                          ${tx.type === "deposit" ? "bg-primary/15 text-primary" :
                            tx.type === "withdrawal" ? "bg-accent/15 text-accent" :
                            "bg-secondary/15 text-secondary"}`}
                        >
                          {tx.type === "deposit" ? "↓" : tx.type === "withdrawal" ? "↑" : "★"}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm capitalize">{tx.type}</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase
                              ${tx.status === "pending" ? "bg-yellow-500/20 text-yellow-400" :
                                tx.status === "approved" ? "bg-primary/20 text-primary" :
                                "bg-destructive/20 text-destructive"}`}
                            >
                              {tx.status}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">User #{tx.userId} · {tx.method || "—"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-display font-bold text-lg">{formatCurrency(tx.amount)}</span>
                        {expandedTx === tx.id ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                      </div>
                    </div>

                    {expandedTx === tx.id && (
                      <div className="border-t border-border p-4 bg-background/40 space-y-3">
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase">Reference</p>
                            <p className="font-mono font-medium">{tx.referenceNumber || "—"}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase">Phone</p>
                            <p className="font-mono font-medium">{tx.phoneNumber || "—"}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase">Date</p>
                            <p className="font-medium">{format(new Date(tx.createdAt), "MMM d, HH:mm")}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase">Note</p>
                            <p className="font-medium">{tx.note || "—"}</p>
                          </div>
                        </div>
                        {tx.status === "pending" && (
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => handleApprove(tx.id, "approve")}
                              disabled={approveMutation.isPending}
                              className="flex-1 bg-primary/90 hover:bg-primary text-primary-foreground py-2.5 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-all"
                            >
                              <CheckCircle2 className="w-4 h-4" /> Approve
                            </button>
                            <button
                              onClick={() => handleApprove(tx.id, "reject")}
                              disabled={approveMutation.isPending}
                              className="flex-1 bg-destructive/90 hover:bg-destructive text-destructive-foreground py-2.5 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-all"
                            >
                              <XCircle className="w-4 h-4" /> Reject
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── USERS TAB ── */}
        {tab === "users" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-muted-foreground">{users?.length ?? 0} registered users</p>
              <button onClick={() => refetchUsers()} className="text-muted-foreground hover:text-foreground">
                <RefreshCcw className="w-4 h-4" />
              </button>
            </div>

            {usersLoading ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <div className="space-y-3">
                {users?.map(u => (
                  <div key={u.id} className={`bg-card border rounded-xl p-4 ${u.isBlocked ? "border-destructive/40 opacity-70" : "border-border"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-bold truncate">{u.firstName} {u.lastName ?? ""}</p>
                          {u.isAdmin && (
                            <span className="text-[10px] bg-destructive/20 text-destructive font-bold px-1.5 py-0.5 rounded uppercase">Admin</span>
                          )}
                          {u.isBlocked && (
                            <span className="text-[10px] bg-destructive/20 text-destructive font-bold px-1.5 py-0.5 rounded uppercase">Blocked</span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">@{u.username || "no-username"} · ID: {u.telegramId}</p>
                        <div className="flex gap-4 mt-2">
                          <div>
                            <p className="text-[10px] text-muted-foreground">Balance</p>
                            <p className="font-bold text-sm text-primary">{formatCurrency(u.balance)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground">Bonus</p>
                            <p className="font-bold text-sm text-secondary">{formatCurrency(u.bonusBalance)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground">Deposited</p>
                            <p className="font-bold text-sm">{formatCurrency(u.totalDeposited)}</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2">
                        <button
                          onClick={() => setAdjustUserId(adjustUserId === u.id ? null : u.id)}
                          className="bg-secondary/10 hover:bg-secondary/20 text-secondary px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                        >
                          <Wallet className="w-3 h-3" /> Adjust
                        </button>
                        <button
                          onClick={() => handleBlockToggle(u.id, !u.isBlocked)}
                          disabled={blockMutation.isPending}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors
                            ${u.isBlocked
                              ? "bg-primary/10 hover:bg-primary/20 text-primary"
                              : "bg-destructive/10 hover:bg-destructive/20 text-destructive"
                            }`}
                        >
                          <Ban className="w-3 h-3" />
                          {u.isBlocked ? "Unblock" : "Block"}
                        </button>
                      </div>
                    </div>

                    {adjustUserId === u.id && (
                      <div className="mt-3 pt-3 border-t border-border space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="number"
                            placeholder="Amount (+/-)"
                            value={adjustAmount}
                            onChange={e => setAdjustAmount(e.target.value)}
                            className="flex-1 bg-input border border-border rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
                          />
                          <input
                            type="text"
                            placeholder="Note"
                            value={adjustNote}
                            onChange={e => setAdjustNote(e.target.value)}
                            className="flex-1 bg-input border border-border rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
                          />
                        </div>
                        <button
                          onClick={handleAdjust}
                          disabled={adjustMutation.isPending || !adjustAmount}
                          className="w-full bg-secondary text-secondary-foreground py-2 rounded-lg text-sm font-bold hover:bg-secondary/90 disabled:opacity-50 transition-all"
                        >
                          {adjustMutation.isPending ? "Adjusting..." : "Apply Adjustment"}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── SETTINGS TAB ── */}
        {tab === "settings" && (
          <div className="space-y-6">
            <div className="bg-card border border-border rounded-2xl p-5">
              <h3 className="font-display font-bold text-lg mb-5 flex items-center gap-2">
                <Settings className="w-5 h-5 text-primary" /> Game Configuration
              </h3>

              <div className="space-y-4">
                {/* Drawing mode toggle */}
                <div>
                  <label className="block text-sm font-medium mb-2 text-muted-foreground">Number Drawing Mode</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["auto", "manual"] as const).map(mode => {
                      const active = settingsForm.drawingMode === mode;
                      const Icon = mode === "auto" ? Bot : Hand;
                      return (
                        <button
                          key={mode}
                          onClick={() => setSettingsForm(p => ({ ...p, drawingMode: mode }))}
                          className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-bold text-sm transition-all
                            ${active
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border bg-card text-muted-foreground hover:border-primary/40"}`}
                        >
                          <Icon className="w-4 h-4" />
                          {mode === "auto" ? "Auto Draw" : "Manual Draw"}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    {settingsForm.drawingMode === "auto"
                      ? "System draws a new number every interval automatically."
                      : "You must press 'Draw Next Number' below to advance the game."}
                  </p>
                </div>

                {/* Admin Telegram Token / ID */}
                <div>
                  <label className="block text-sm font-medium mb-1.5 text-muted-foreground flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5" /> Admin Telegram ID
                  </label>
                  <input
                    type="text"
                    value={settingsForm.adminTelegramId}
                    onChange={e => setSettingsForm(p => ({ ...p, adminTelegramId: e.target.value }))}
                    placeholder="e.g. 7014351193"
                    className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Only this Telegram user can access the admin panel. Change carefully — wrong value will lock you out.
                  </p>
                </div>

                {[
                  { key: "minBet", label: "Minimum Bet (ETB)", type: "number", step: "1" },
                  { key: "houseEdgePercent", label: "House Edge (%)", type: "number", step: "1" },
                  { key: "drawIntervalSeconds", label: "Draw Interval (seconds, auto mode)", type: "number", step: "1" },
                  { key: "waitingRoomSeconds", label: "Waiting Room Timer (seconds)", type: "number", step: "1" },
                  { key: "jackpotPool", label: "Jackpot Pool (ETB)", type: "number", step: "100" },
                ].map(field => (
                  <div key={field.key}>
                    <label className="block text-sm font-medium mb-1.5 text-muted-foreground">{field.label}</label>
                    <input
                      type={field.type}
                      step={field.step}
                      value={settingsForm[field.key as keyof typeof settingsForm] as number}
                      onChange={e => setSettingsForm(prev => ({ ...prev, [field.key]: parseFloat(e.target.value) || 0 }))}
                      className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                    />
                  </div>
                ))}
              </div>

              <button
                onClick={handleSaveSettings}
                disabled={updateSettingsMutation.isPending}
                className="w-full mt-6 bg-primary text-primary-foreground py-3.5 rounded-xl font-bold hover:bg-primary/90 disabled:opacity-50 transition-all"
              >
                {updateSettingsMutation.isPending ? "Saving..." : "Save Settings"}
              </button>

              {updateSettingsMutation.isSuccess && (
                <p className="text-center text-primary text-sm mt-3 font-medium">✓ Settings saved!</p>
              )}
            </div>

            {/* Manual Draw Panel — useful in manual mode */}
            <div className="bg-card border border-secondary/30 rounded-2xl p-5">
              <h3 className="font-bold text-secondary flex items-center gap-2 mb-2">
                <Hand className="w-4 h-4" /> Manual Number Draw
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                {gameSettings?.drawingMode === "manual"
                  ? "Tap to draw the next number for the active game."
                  : "Currently in Auto mode. You can still force a draw here."}
              </p>

              {lastDrawn !== null && (
                <div className="mb-4 flex items-center justify-center gap-3 bg-primary/10 border border-primary/30 rounded-xl py-4">
                  <Hash className="w-5 h-5 text-primary" />
                  <span className="font-display text-3xl font-black text-primary">{lastDrawn}</span>
                  <span className="text-xs text-muted-foreground uppercase">Last drawn</span>
                </div>
              )}

              <button
                onClick={handleDrawNumber}
                disabled={drawMutation.isPending}
                className="w-full bg-secondary text-secondary-foreground py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-secondary/90 disabled:opacity-50 transition-all"
              >
                <Hand className="w-4 h-4" />
                {drawMutation.isPending ? "Drawing..." : "Draw Next Number"}
              </button>

              {drawError && (
                <p className="text-destructive text-xs text-center mt-2">{drawError}</p>
              )}
            </div>

            {/* Danger Zone */}
            <div className="bg-destructive/5 border border-destructive/20 rounded-2xl p-5">
              <h3 className="font-bold text-destructive flex items-center gap-2 mb-3">
                <AlertCircle className="w-4 h-4" /> Force Actions
              </h3>
              <p className="text-sm text-muted-foreground mb-4">Manually override game state. Use with caution.</p>
              <button
                onClick={() => startMutation.mutate({})}
                disabled={startMutation.isPending}
                className="w-full bg-destructive/10 hover:bg-destructive/20 text-destructive border border-destructive/20 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all"
              >
                <Play className="w-4 h-4" />
                {startMutation.isPending ? "Starting..." : "Force Start Current Game"}
              </button>
              {startMutation.isError && (
                <p className="text-destructive text-xs text-center mt-2">No waiting game found.</p>
              )}
            </div>
          </div>
        )}

        {/* ── BROADCAST TAB ── */}
        {tab === "broadcast" && (
          <div className="space-y-6">
            <div className="bg-card border border-border rounded-2xl p-5">
              <h3 className="font-display font-bold text-lg mb-2 flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-secondary" /> Broadcast Message
              </h3>
              <p className="text-muted-foreground text-sm mb-5">Send a message to all registered users.</p>

              <textarea
                rows={5}
                value={broadcastMsg}
                onChange={e => setBroadcastMsg(e.target.value)}
                placeholder="Type your message here..."
                className="w-full bg-input border border-border rounded-xl px-4 py-3 text-white focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary transition-all resize-none text-sm"
              />

              <div className="flex items-center justify-between mt-2 mb-4">
                <span className="text-xs text-muted-foreground">{broadcastMsg.length} characters</span>
                <span className="text-xs text-muted-foreground">Will reach {users?.length ?? 0} users</span>
              </div>

              <button
                onClick={handleBroadcast}
                disabled={broadcastMutation.isPending || !broadcastMsg.trim()}
                className="w-full bg-secondary text-secondary-foreground py-3.5 rounded-xl font-bold hover:bg-secondary/90 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
              >
                <Megaphone className="w-4 h-4" />
                {broadcastMutation.isPending ? "Sending..." : "Send to All Users"}
              </button>

              {broadcastResult && (
                <div className="mt-4 p-3 bg-primary/10 border border-primary/30 rounded-xl text-primary text-sm text-center font-medium">
                  ✓ {broadcastResult}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
