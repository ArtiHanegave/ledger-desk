import React, { useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Upload,
  ChevronRight,
  ArrowLeft,
  Scale,
} from "lucide-react";
export function History({ runs, select, stamp }) {
  const [q, search] = useState("");
  const filtered = runs.filter((r) =>
    (r.title + " " + r.author).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="bar sub">
        <h2>Saved comparisons · {runs.length}</h2>
        <input
          placeholder="Search by name or user"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="table">
        <div className="hist labels">
          <span>Statement</span>
          <span>Run by</span>
          <span>Compared · IST</span>
          <span>Matched</span>
          <span>Result</span>
        </div>
        {filtered.map((r) => (
          <button className="hist" key={r.id} onClick={() => select(r.id)}>
            <b>
              <i>
                <FileSpreadsheet />
              </i>
              {r.title}
            </b>
            <span>{r.author}</span>
            <span>{stamp(r.created)}</span>
            <span>
              {r.count - r.differences} / {r.count}
            </span>
            <span className={r.differences ? "pill" : "pill Posted"}>
              {r.differences ? r.differences + " flagged" : "All matched"}
            </span>
            <ChevronRight />
          </button>
        ))}
        {!filtered.length && (
          <p className="empty">
            {runs.length
              ? "No matching statements."
              : "Saved comparisons will appear here."}
          </p>
        )}
      </div>
    </>
  );
}
export function Statement({ sample, statement, compare, busy }) {
  const [title, rename] = useState("Provider statement"),
    [csv, change] = useState(sample),
    [error, fail] = useState("");
  async function read(file) {
    if (!file) return;
    if (file.size > 500000) return fail("Select a file under 500 KB.");
    try {
      change(await file.text());
      rename(file.name.slice(0, 80));
      fail("");
    } catch {
      fail("Unable to read file.");
    }
  }
  return (
    <div className="split">
      <article>
        <h2>Provider statement</h2>
        <p>Compare a CSV against every transfer in this ledger.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            compare({ title, csv });
          }}
        >
          <label>
            Statement name
            <input
              required
              maxLength={80}
              value={title}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <label className="upload">
            <Upload />
            Choose a CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => read(e.target.files[0])}
            />
          </label>
          <label>
            Or paste rows
            <textarea
              value={csv}
              onChange={(e) => {
                change(e.target.value);
                fail("");
              }}
              required
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="bar">
            <button
              type="button"
              onClick={() => {
                change(sample);
                rename("Sample statement");
                fail("");
              }}
            >
              Load sample
            </button>
            <button className="black" disabled={busy}>
              <Scale />
              Compare & save
            </button>
          </div>
        </form>
      </article>
      <article>
        <i>
          <FileSpreadsheet />
        </i>
        <h2>Statement format</h2>
        <p>
          One row per payment or refund. Enter positive amounts in rupees,
          without currency symbols or thousands separators.
        </p>
        <pre>{"reference,amount\nTX-8101,1280.00\nTX-8102,365.00"}</pre>
        <p>
          Each comparison saves a snapshot. New transfers won’t change past
          results.
        </p>
        <a
          className="outline"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(statement)}
          download="ledger.csv"
        >
          <Download /> Export current ledger
        </a>
      </article>
    </div>
  );
}
export function Results({ report, stamp, money, back }) {
  const [only, toggle] = useState(report.run.differences > 0);
  const { run: r, rows } = report;
  const csv = [
    "reference,ledger,statement,result",
    ...rows.map((x) =>
      [
        x.ref,
        ...[x.ledgerPaise, x.providerPaise].map((n) =>
          n == null ? "" : (n / 100).toFixed(2),
        ),
        x.result,
      ].join(","),
    ),
  ].join("\n");
  return (
    <>
      <button className="back" onClick={back}>
        <ArrowLeft />
        All comparisons
      </button>
      <article>
        <div className="bar">
          <div>
            <h2>{r.title}</h2>
            <p>
              Saved by {r.author} · {stamp(r.created)} IST
            </p>
          </div>
          <a
            className="outline"
            download="comparison.csv"
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
          >
            <Download />
            Download report
          </a>
        </div>
        <div className="summary">
          {[
            ["Compared", r.count],
            ["Matched", r.count - r.differences],
            ["Differences", r.differences],
          ].map(([s, n]) => (
            <div key={s}>
              <small>{s}</small>
              <strong>{n}</strong>
            </div>
          ))}
        </div>
      </article>
      <div className="bar sub">
        <h2>Comparison details</h2>
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={() => toggle(!only)}
          />{" "}
          Differences only
        </label>
      </div>
      <div className="table">
        <div className="compare labels">
          <span>Reference</span>
          <span>Ledger</span>
          <span>Statement</span>
          <span>Result</span>
        </div>
        {rows
          .filter((x) => !only || x.result !== "Matched")
          .map((x) => (
            <div key={x.ref} className="compare">
              <code>{x.ref}</code>
              <span>{money(x.ledgerPaise)}</span>
              <span>{money(x.providerPaise)}</span>
              <span className={x.result === "Matched" ? "pill Posted" : "pill"}>
                {x.result}
              </span>
            </div>
          ))}
        {only && !r.differences && <p className="empty">No differences.</p>}
      </div>
    </>
  );
}
