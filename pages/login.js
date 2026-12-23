import { useState } from "react";
import Head from "next/head";
import { isClientSite, isSignedIn } from "@/lib/auth";

export async function getServerSideProps({ req }) {
  if (isClientSite(req)) return { redirect: { destination: "/client", permanent: false } };
  if (isSignedIn(req)) return { redirect: { destination: "/", permanent: false } };
  return { props: {} };
}

export default function Login() {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!passcode || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (res.ok) {
        window.location.replace("/");
        return;
      }
      const data = await res.json();
      setError(data.error);
    } catch {
      setError("Something went wrong. Please try again.");
    }
    setLoading(false);
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", fontFamily: "'Inter', sans-serif", background: "#eaf6f1", boxSizing: "border-box" }}>
      <Head>
        <title>MMD Bot</title>
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content="#52a5ac" />
        <link rel="manifest" href="/manifest-main.json" />
      </Head>
      <form onSubmit={handleSubmit} style={{ width: "100%", maxWidth: "360px", background: "white", borderRadius: "18px", padding: "32px 28px", boxShadow: "0 4px 24px rgba(82,165,172,0.15)", boxSizing: "border-box" }}>
        <div style={{ textAlign: "center", marginBottom: "24px" }}>
          <div style={{ fontSize: "34px" }}>🦋</div>
          <h1 style={{ fontSize: "20px", fontWeight: "700", color: "#1a1a1a", margin: "8px 0 0" }}>MMD Bot</h1>
        </div>
        <label htmlFor="passcode" style={{ display: "block", fontSize: "13px", fontWeight: "600", color: "#2f747a", marginBottom: "6px" }}>Passcode</label>
        <input id="passcode" type="password" autoComplete="current-password" autoFocus value={passcode} onChange={(e) => setPasscode(e.target.value)}
          style={{ width: "100%", padding: "12px 14px", fontSize: "16px", color: "#1a1a1a", background: "white", border: "1.5px solid #52a5ac", borderRadius: "10px", boxSizing: "border-box" }} />
        <div role="alert" style={{ minHeight: "20px", margin: "8px 0", fontSize: "13px", color: "#b3164f" }}>{error}</div>
        <button type="submit" disabled={loading || !passcode}
          style={{ width: "100%", padding: "12px", border: "none", borderRadius: "10px", background: "#c41d60", opacity: loading || !passcode ? 0.5 : 1, color: "white", fontSize: "15px", fontWeight: "600", cursor: loading || !passcode ? "not-allowed" : "pointer" }}>
          {loading ? "Opening..." : "Open"}
        </button>
      </form>
    </div>
  );
}
