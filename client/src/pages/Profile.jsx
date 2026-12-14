import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";

const createIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
};

const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

function Profile() {
  const [profile, setProfile] = useState(null);
  const [packs, setPacks] = useState([]);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [buyingPackId, setBuyingPackId] = useState(null);
  const [savingName, setSavingName] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const navigate = useNavigate();
  const { showToast } = useToast();

  const refreshProfile = async () => {
    try {
      const [profileData, packData] = await Promise.all([
        api.getProfile(),
        api.getCreditPacks(),
      ]);
      setProfile(profileData);
      setNameInput(profileData.user?.name || "");
      setPacks(packData.packs || []);
      setGatewayConfigured(Boolean(packData.gatewayConfigured));
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.getProfile(), api.getCreditPacks()])
      .then(([profileData, packData]) => {
        if (!active) return;
        setProfile(profileData);
        setNameInput(profileData.user?.name || "");
        setPacks(packData.packs || []);
        setGatewayConfigured(Boolean(packData.gatewayConfigured));
      })
      .catch((err) => {
        if (active) showToast(err.message, "error");
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!nameInput.trim()) return showToast("Name cannot be empty.", "error");
    setSavingName(true);
    try {
      const data = await api.updateProfile({ name: nameInput.trim() });
      setProfile((prev) => ({
        ...prev,
        user: { ...prev.user, name: data.user.name },
      }));
      showToast("Challenger name updated.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      return showToast("New passcode must be at least 8 characters.", "error");
    }
    setSavingPass(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      showToast("Passcode updated.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingPass(false);
    }
  };

  const handleBuyPack = async (pack) => {
    setBuyingPackId(pack.id);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        throw new Error("Could not load Razorpay checkout script.");
      }

      // Fresh per-intent UUID for Idempotency-Key header
      const idempotencyKey = createIdempotencyKey();
      const order = await api.createPaymentOrder(pack.id, idempotencyKey);

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "BossFight AI Arena",
        description: `${order.packName} (+${order.credits} Credits)`,
        order_id: order.orderId,
        prefill: {
          name: profile?.user?.name || "",
          email: profile?.user?.email || "",
        },
        theme: { color: "#f59e0b" },
        handler: async (response) => {
          try {
            const verifyRes = await api.verifyPayment(response);
            showToast(verifyRes.message, "success");
            await refreshProfile();
          } catch (err) {
            showToast(err.message, "error");
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (resp) => {
        showToast(
          resp?.error?.description || "Payment failed. No credits charged.",
          "error"
        );
      });
      rzp.open();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBuyingPackId(null);
    }
  };

  const user = profile?.user;
  const stats = profile?.stats;
  const transactions = profile?.transactions || [];

  const playerRank =
    (stats?.averageScore || 0) >= 80
      ? "S-RANK ARCHITECT"
      : (stats?.averageScore || 0) >= 60
      ? "A-RANK VETERAN"
      : (stats?.averageScore || 0) >= 40
      ? "B-RANK CHALLENGER"
      : "APPRENTICE";

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand" onClick={() => navigate("/dashboard")}>
          <span className="brand-emblem">⚔️</span>
          <div className="brand-text">
            <span className="brand-name">BOSSFIGHT</span>
            <span className="brand-tag">Character Sheet</span>
          </div>
        </div>
        <nav className="nav-actions">
          {user && <span className="credit-badge">⚡ {user.credits} Credits</span>}
          <button className="nav-btn" onClick={() => navigate("/guide")}>
            Field Guide
          </button>
          <button className="nav-btn" onClick={() => navigate("/history")}>
            Battle Log
          </button>
          <button className="nav-btn" onClick={() => navigate("/dashboard")}>
            ← Arena
          </button>
        </nav>
      </header>

      {!profile ? (
        <div className="panel" style={{ textAlign: "center", padding: "48px" }}>
          <span className="panel-subtitle">LOADING CHARACTER SHEET...</span>
        </div>
      ) : (
        <>
          {/* TOP STATS & ACCOUNT OVERVIEW */}
          <div className="split-grid" style={{ marginBottom: "24px" }}>
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">01 / Player Combat Stats</h2>
                <span className="arena-badge">{playerRank}</span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                  gap: "12px",
                  marginBottom: "20px",
                }}
              >
                <div className="admin-card" style={{ marginBottom: 0 }}>
                  <div className="field-label" style={{ marginBottom: "4px" }}>
                    Encounters
                  </div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: "22px", fontWeight: "700" }}>
                    {stats.totalEncounters}
                  </div>
                </div>
                <div className="admin-card" style={{ marginBottom: 0 }}>
                  <div className="field-label" style={{ marginBottom: "4px" }}>
                    Avg Score
                  </div>
                  <div
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "22px",
                      fontWeight: "700",
                      color: "var(--gold-bright)",
                    }}
                  >
                    {stats.averageScore}/100
                  </div>
                </div>
                <div className="admin-card" style={{ marginBottom: 0 }}>
                  <div className="field-label" style={{ marginBottom: "4px" }}>
                    Best Score
                  </div>
                  <div
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "22px",
                      fontWeight: "700",
                      color: "var(--success)",
                    }}
                  >
                    {stats.bestScore}/100
                  </div>
                </div>
              </div>

              {stats.categoryBreakdown?.length > 0 ? (
                <div style={{ display: "grid", gap: "10px" }}>
                  <div className="field-label" style={{ marginBottom: "2px" }}>
                    Skill Domain Mastery
                  </div>
                  {stats.categoryBreakdown.map((item) => (
                    <div key={item.category} className="admin-card" style={{ marginBottom: 0, padding: "10px 14px" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontFamily: "var(--font-mono)",
                          fontSize: "12px",
                        }}
                      >
                        <span>
                          {item.category} ({item.samples})
                        </span>
                        <strong style={{ color: "var(--gold-bright)" }}>
                          {item.average}/100
                        </strong>
                      </div>
                      <div
                        style={{
                          width: "100%",
                          height: "5px",
                          background: "var(--bg-main)",
                          borderRadius: "3px",
                          overflow: "hidden",
                          marginTop: "6px",
                        }}
                      >
                        <div
                          style={{
                            width: `${item.average}%`,
                            height: "100%",
                            background:
                              item.average >= 60
                                ? "var(--success)"
                                : item.average >= 40
                                ? "var(--warning)"
                                : "var(--danger)",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>
                  Complete at least one evaluated fight to populate your skill mastery bars.
                </p>
              )}
            </div>

            {/* BUY CREDITS (IDEMPOTENT RAZORPAY CHECKOUT) */}
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">02 / Recharge Credits</h2>
                <span className="panel-subtitle">IDEMPOTENT CHECKOUT</span>
              </div>

              {!gatewayConfigured && (
                <div
                  className="admin-card"
                  style={{
                    fontSize: "12px",
                    color: "var(--gold-bright)",
                    borderColor: "rgba(245, 158, 11, 0.35)",
                    marginBottom: "14px",
                  }}
                >
                  ℹ️ Razorpay test keys (<code>RAZORPAY_KEY_ID</code> /{" "}
                  <code>RAZORPAY_KEY_SECRET</code>) are not set in{" "}
                  <code>server/.env</code> yet. Configure test keys to test live checkout.
                </div>
              )}

              <div style={{ display: "grid", gap: "12px" }}>
                {packs.map((pack) => (
                  <div
                    key={pack.id}
                    className="admin-card"
                    style={{
                      marginBottom: 0,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: "600", fontSize: "14px" }}>
                        {pack.name}{" "}
                        <span
                          style={{
                            fontFamily: "var(--font-mono)",
                            color: "var(--gold-bright)",
                            marginLeft: "6px",
                          }}
                        >
                          +{pack.credits} ⚡
                        </span>
                      </div>
                      <div
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: "11px",
                          color: "var(--text-muted)",
                          marginTop: "3px",
                        }}
                      >
                        {pack.badge}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="pill-btn active"
                      disabled={!gatewayConfigured || buyingPackId === pack.id}
                      onClick={() => handleBuyPack(pack)}
                    >
                      {buyingPackId === pack.id ? "Opening..." : `Buy ${pack.displayPrice}`}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ACCOUNT SETTINGS + CREDIT LEDGER */}
          <div className="split-grid">
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">03 / Credit Ledger</h2>
                <span className="panel-subtitle">RECENT 25 EVENTS</span>
              </div>

              {transactions.length === 0 ? (
                <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                  No credit transactions recorded yet.
                </p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Event</th>
                        <th>Delta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx) => (
                        <tr key={tx._id}>
                          <td style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--text-muted)" }}>
                            {new Date(tx.createdAt).toLocaleDateString()}
                          </td>
                          <td>{tx.description}</td>
                          <td
                            style={{
                              fontFamily: "var(--font-mono)",
                              fontWeight: "700",
                              color: tx.amount >= 0 ? "var(--success)" : "var(--danger)",
                            }}
                          >
                            {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} ⚡
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">04 / Account Security</h2>
                <span className="arena-badge" style={{ color: user.isVerified ? "var(--success)" : "var(--warning)" }}>
                  {user.isVerified ? "✓ Verified" : "Unverified"}
                </span>
              </div>

              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "12px",
                  color: "var(--text-muted)",
                  marginBottom: "18px",
                }}
              >
                {user.email} • Joined {new Date(user.createdAt).toLocaleDateString()}
              </div>

              <form onSubmit={handleSaveName} style={{ marginBottom: "24px" }}>
                <div className="field-group" style={{ marginBottom: "12px" }}>
                  <label className="field-label">Challenger Name</label>
                  <input
                    className="input"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn-secondary" disabled={savingName}>
                  {savingName ? "Saving..." : "Update Name"}
                </button>
              </form>

              <form onSubmit={handleChangePassword}>
                <div className="field-group" style={{ marginBottom: "12px" }}>
                  <label className="field-label">Current Passcode</label>
                  <input
                    className="input"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>
                <div className="field-group" style={{ marginBottom: "14px" }}>
                  <label className="field-label">New Passcode (8+ chars)</label>
                  <input
                    className="input"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn-secondary" disabled={savingPass}>
                  {savingPass ? "Updating..." : "Change Passcode"}
                </button>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default Profile;
