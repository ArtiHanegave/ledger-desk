import React, { useState } from "react";
import { Layers, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
export function Logo() {
  return (
    <div className="logo">
      <Layers />
      Ledger Desk
    </div>
  );
}
export const labels = {
  admin: "Administrator",
  operator: "Operator",
  auditor: "Auditor",
};
export function SignIn({ refresh, csrf }) {
  const [error, set] = useState(""),
    [shown, toggle] = useState(false),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    const data = new URLSearchParams(new FormData(e.target));
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "X-CSRF-TOKEN": csrf },
        body: data,
      });
      if (!res.ok)
        set(
          res.status === 401
            ? "Incorrect username or password."
            : "Session expired. Try again.",
        );
      await refresh();
    } catch {
      set("Cannot reach the local server.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="login">
      <section>
        <Logo />
        <div className="headline">
          <small>PAYMENT OPERATIONS</small>
          <h1>
            Every entry
            <br />
            accounted for.
          </h1>
          <p>
            Trace transfers, review refunds and match your ledger against
            provider statements.
          </p>
        </div>
        <svg className="waves" viewBox="0 0 700 430" aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) => (
            <path
              key={i}
              d={
                "M-20 " +
                (180 + i * 5) +
                " C260 " +
                (630 - i * 9) +
                " 380 " +
                (-220 + i * 12) +
                " 760 " +
                (120 + i * 5)
              }
              fill="none"
              stroke={i < 26 ? "#9a91ff" : "#6fe0cc"}
              strokeWidth="1.6"
            />
          ))}
        </svg>
      </section>
      <div className="signin">
        <form onSubmit={submit}>
          <span className="chip">
            <LockKeyhole /> Local sandbox
          </span>
          <h1>Sign in</h1>
          <p>Use your Ledger Desk credentials.</p>
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              placeholder="Enter username"
              required
            />
          </label>
          <label>
            Password
            <div className="password">
              <input
                name="password"
                autoComplete="current-password"
                type={shown ? "text" : "password"}
                placeholder="Enter password"
                required
              />
              <button
                type="button"
                aria-label="Toggle password visibility"
                onClick={() => toggle(!shown)}
              >
                {shown ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="black">
            Sign in <ArrowRight />
          </button>
          <small>
            First launch? Find your local credentials in{" "}
            <code>data/local-access.properties</code> or use the passwords
            configured for this installation.
          </small>
        </form>
      </div>
    </div>
  );
}
