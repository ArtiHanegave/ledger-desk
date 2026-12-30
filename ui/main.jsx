import { Analytics } from "./analytics";
import { Logo, SignIn, labels } from "./access";
import { Statement, Results, History } from "./history";
import {
  ChartNoAxesCombined,
  History as HistoryIcon,
  LogOut,
  Menu,
} from "lucide-react";
let token, currentUser;
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Check,
  Search,
  X,
  ChevronRight,
  RotateCcw,
  ArrowLeftRight,
  Scale,
  Wallet,
  RefreshCw,
} from "lucide-react";
import "./style.css";

const money = (n) =>
  n == null
    ? "—"
    : (n / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const stamp = (t) =>
  new Date(t).toLocaleString("en-IN", {
    day: "numeric",
    year: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const key = () => crypto.randomUUID();
const sample = `reference,amount
TX-8101,1280.00
TX-8102,365.00
TX-8103,845.00
TX-8104,220.00
TX-8105,1599.00
TX-8106,490.00
TX-8108,315.00
EXT-9901,99.00`;

async function api(path, body, id) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-TOKEN": token,
            ...(id ? { "Idempotency-Key": id } : {}),
          },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (res.status === 401) {
    location.reload();
    throw Error("Please sign in again.");
  }
  if (res.status === 403) {
    const info = await (await fetch("/api/session")).json();
    if (!info.user || info.user !== currentUser) location.reload();
    throw Error("This action is unavailable. Refresh and check your access.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(data.message || "Request rejected. Check your input.");
  return data;
}

function Modal({ close, title, children }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="bar">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

function App({ user, logout, preview }) {
  const [runs, setRuns] = useState([]);
  const [db, setDb] = useState({ wallets: [], transfers: [] }),
    [page, go] = useState(3);
  const [q, search] = useState(""),
    [filter, setFilter] = useState("All"),
    [modal, show] = useState(null);
  const [report, setReport] = useState(null);
  const [error, fail] = useState(""),
    [note, notify] = useState(""),
    [busy, wait] = useState(false);
  const { wallets, transfers } = db;
  const name = (id) => wallets.find((w) => w.id === id)?.label;
  const reversed = (t) => transfers.find((a) => a.reversal === t.ref);
  const status = (t) =>
    t.reversal ? "Refund" : reversed(t) ? "Refunded" : "Posted";
  const visible = transfers.filter(
    (t) =>
      (filter === "All" || filter === status(t)) &&
      [t.ref, name(t.sender), name(t.recipient)]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  );
  const statement = [
    "reference,amount",
    ...transfers.map((t) => t.ref + "," + (t.paise / 100).toFixed(2)),
  ].join("\n");
  async function load() {
    setDb(await api("ledger"));
    setRuns(await api("history"));
  }
  async function run(fn) {
    if (busy) return;
    fail("");
    notify("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run(load);
  }, []);
  function open(value) {
    fail("");
    notify("");
    show(value);
  }
  function navigate(i) {
    go(i);
    open(null);
    search("");
    setFilter("All");
  }
  async function send(data, id, retry = false) {
    const t = await api("transfers", data, id);
    await load();
    navigate(0);
    notify(
      retry
        ? "Same receipt returned. No second transfer."
        : (t.reversal ? "Refund posted" : "Payment posted") + " · " + t.ref,
    );
  }
  function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const [r, p = ""] = f.amount.split(".");
    const paise = Number(r) * 100 + Number(p.padEnd(2, "0"));
    run(() =>
      send(
        {
          sender: +f.sender,
          recipient: +f.recipient,
          paise,
          simulateFailure: !!f.fault,
        },
        modal.id,
      ),
    );
  }
  const t = modal?.item;
  const alert = error && <p role="alert">{error}</p>;
  const pages = [
    "Transactions",
    "Accounts",
    "Reconciliation",
    "Analytics",
    "History",
  ];
  const canPay = user !== "auditor",
    admin = user === "admin";
  const [menu, setMenu] = useState(false);
  const pageLinks = [
    [3, ChartNoAxesCombined],
    [0, ArrowLeftRight],
    [1, Wallet],
    [2, Scale],
    [4, HistoryIcon],
  ];
  const select = (i) => {
    navigate(i);
    setReport(null);
    setMenu(false);
  };
  const transferRows = (items) => (
    <div className="table">
      <div className="row labels">
        <span>From / to</span>
        <span>Reference</span>
        <span>Time · IST</span>
        <span>Status</span>
        <span>Amount</span>
      </div>
      {items.map((t) => (
        <button
          className="row"
          key={t.ref}
          onClick={() => open({ item: t, id: key() })}
        >
          <span className="person">
            <i className={t.reversal ? "mint" : ""}>
              {t.reversal ? <ArrowDownLeft /> : <ArrowUpRight />}
            </i>
            <span>
              {name(t.sender)}
              <small>{name(t.recipient)}</small>
            </span>
          </span>
          <code>{t.ref}</code>
          <small>{stamp(t.created)}</small>
          <span className={"pill " + status(t)}>{status(t)}</span>
          <b>{money(t.paise)}</b>
          <ChevronRight />
        </button>
      ))}
      {!items.length && <p className="empty">No matching transfers.</p>}
    </div>
  );
  return (
    <>
      {menu && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "expanded" : ""}>
        <Logo />
        <small>WORKSPACE</small>
        {pageLinks.map(([i, Icon]) =>
          i === 2 && !canPay ? null : (
            <React.Fragment key={i}>
              {(i === 2 || (i === 4 && !canPay)) && <small>SETTLEMENT</small>}
              <button
                onClick={() => select(i)}
                className={page === i ? "active" : ""}
              >
                <Icon />
                {pages[i]}
              </button>
            </React.Fragment>
          ),
        )}
        <div className="user">
          <i>{user.slice(0, 2).toUpperCase()}</i>
          <div>
            {labels[user]}
            <small>
              {canPay
                ? admin
                  ? "Full access"
                  : "Payments & reports"
                : "Read only"}
            </small>
          </div>
          {!preview && (
            <button title="Sign out" aria-label="Sign out" onClick={logout}>
              <LogOut />
            </button>
          )}
        </div>
      </aside>
      <div className="desk">
        <header>
          <button
            className="menu"
            aria-label="Menu"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <span>Workspace</span>
          <ChevronRight />
          {pages[page]}
          <span className="chip">
            <em />
            {preview ? "Read-only demo" : "Sandbox"}
          </span>
          <button
            aria-label="Refresh"
            title="Refresh"
            onClick={() => run(load)}
          >
            <RefreshCw />
          </button>
          {!preview && (
            <button className="mobileout" aria-label="Log out" onClick={logout}>
              <LogOut />
            </button>
          )}
        </header>
        <main>
          <div className="bar title">
            <h1>{report ? "Comparison report" : pages[page]}</h1>
            {page !== 2 &&
              canPay &&
              (page === 4 ? (
                <button className="black" onClick={() => select(2)}>
                  <Plus />
                  New comparison
                </button>
              ) : (
                <button
                  className="black"
                  disabled={!wallets.length}
                  onClick={() => open({ id: key() })}
                >
                  <Plus />
                  New transfer
                </button>
              ))}
          </div>
          {note && (
            <p className="success" role="status">
              <Check />
              {note}
            </p>
          )}
          {!modal && alert}
          {page === 3 && (
            <Analytics
              {...{ transfers, wallets, money }}
              rows={transferRows}
              all={() => select(0)}
            />
          )}
          {page === 0 && (
            <>
              <div className="bar tools">
                <div className="switch">
                  {["All", "Posted", "Refund", "Refunded"].map((s) => (
                    <button
                      className={filter === s ? "selected" : ""}
                      key={s}
                      onClick={() => setFilter(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <label className="search">
                  <Search />
                  <input
                    value={q}
                    onChange={(e) => search(e.target.value)}
                    placeholder="Name or reference"
                  />
                </label>
              </div>
              {transferRows(visible)}
            </>
          )}
          {page === 1 && (
            <>
              <div className="accountTotal">
                <div>
                  <span>Combined balance</span>
                  <strong>
                    {money(wallets.reduce((n, w) => n + w.balance, 0))}
                  </strong>
                </div>
                <b>{wallets.length} wallets · INR</b>
              </div>
              <div className="cards">
                {wallets.map((w) => (
                  <article key={w.id}>
                    <div className="bar">
                      <h2>{w.label}</h2>
                      <i>
                        <Wallet />
                      </i>
                    </div>
                    <strong>{money(w.balance)}</strong>
                    <p>Opening balance {money(2500000)}</p>
                    <button
                      onClick={() => {
                        select(0);
                        search(w.label);
                      }}
                    >
                      View transactions <ArrowRight />
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
          {page === 2 && canPay && (
            <Statement
              {...{ sample, statement, busy }}
              compare={(payload) =>
                run(async () => {
                  const saved = await api("reconcile", payload);
                  select(4);
                  setReport(saved);
                  setRuns(await api("history"));
                })
              }
            />
          )}
          {page === 4 &&
            (report ? (
              <Results
                {...{ report, stamp, money }}
                back={() => setReport(null)}
              />
            ) : (
              <History
                {...{ runs, stamp }}
                select={(id) =>
                  run(async () => setReport(await api("history/" + id)))
                }
              />
            ))}
          <footer>
            INR · All times in India Standard Time · Simulated funds
          </footer>
        </main>
      </div>
      {modal && (
        <Modal
          title={t ? "Transfer receipt" : "New transfer"}
          close={() => open(null)}
        >
          {!t ? (
            <form onSubmit={submit}>
              {["sender", "recipient"].map((n, i) => (
                <label key={n}>
                  {i ? "To" : "From"}
                  <select name={n} defaultValue={i ? 3 : 1}>
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label} · {money(w.balance)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <label>
                Amount in INR
                <input
                  name="amount"
                  autoFocus
                  required
                  inputMode="decimal"
                  pattern="[0-9]{1,6}([.][0-9]{1,2})?"
                  placeholder="0.00"
                />
              </label>
              <label>
                <input type="checkbox" name="fault" /> Simulate failure after
                debit
              </label>
              {alert}
              <button className="black" disabled={busy}>
                Send simulated payment <ArrowRight />
              </button>
            </form>
          ) : (
            <>
              <strong>{money(t.paise)}</strong>
              <p>
                {name(t.sender)} → {name(t.recipient)}
              </p>
              <p>
                {t.ref} · {stamp(t.created)} IST · {status(t)}
              </p>
              {t.reversal && <p>Refund for {t.reversal}</p>}
              {reversed(t) && <p>Reversed by {reversed(t).ref}</p>}
              <div className="entries">
                <small>Ledger entries</small>
                {db.postings
                  .filter((x) => x.ref === t.ref)
                  .map((x) => (
                    <div key={x.wallet} className="bar">
                      <span>{name(x.wallet)}</span>
                      <b>
                        {x.delta > 0 ? "+" : ""}
                        {money(x.delta)}
                      </b>
                    </div>
                  ))}
              </div>
              {canPay && (!t.reversal || admin) && (
                <>
                  {" "}
                  <p>
                    Retrying sends the original request key. The ledger returns
                    the same receipt.
                  </p>
                  {alert}
                  <div className="bar">
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(() =>
                          send(
                            {
                              sender: t.sender,
                              recipient: t.recipient,
                              paise: t.paise,
                              reversal: t.reversal,
                            },
                            t.key,
                            true,
                          ),
                        )
                      }
                    >
                      <RotateCcw /> Retry request
                    </button>
                    {admin && !t.reversal && !reversed(t) && (
                      <button
                        disabled={busy}
                        className="black"
                        onClick={() =>
                          run(() =>
                            send(
                              {
                                sender: t.recipient,
                                recipient: t.sender,
                                paise: t.paise,
                                reversal: t.ref,
                              },
                              modal.id,
                            ),
                          )
                        }
                      >
                        Refund in full
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}
function Session() {
  const [session, set] = useState(null),
    [error, fail] = useState("");
  async function refresh() {
    const data = await (await fetch("/api/session")).json();
    currentUser = data.user;
    token = data.csrf;
    set(data);
  }
  useEffect(() => {
    refresh().catch(() =>
      fail("Start the Ledger Desk server, then reload this page."),
    );
  }, []);
  if (!session) return <p>{error || "Connecting to Ledger Desk…"}</p>;
  if (!session.user) return <SignIn refresh={refresh} csrf={session.csrf} />;
  async function logout() {
    try {
      await fetch("/api/logout", {
        method: "POST",
        headers: { "X-CSRF-TOKEN": token },
      });
    } finally {
      window.location.reload();
    }
  }
  return (
    <App
      preview={session.mode === "portfolio"}
      user={session.user}
      logout={logout}
    />
  );
}
createRoot(document.getElementById("root")).render(<Session />);
