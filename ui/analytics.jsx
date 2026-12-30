import React, { useState } from "react";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ChartNoAxesCombined,
  CalendarDays,
} from "lucide-react";
const dayKey = (time) => new Date(time + 19800000).toISOString().slice(0, 10);
const sum = (list) => list.reduce((x, y) => x + y.paise, 0);
export function Analytics({ transfers, wallets, money, rows, all }) {
  const [days, period] = useState(7),
    [hover, focus] = useState(null);
  const today = Date.now();
  const dates = Array.from({ length: days }, (_, i) =>
    dayKey(today - (days - 1 - i) * 86400000),
  );
  const current = transfers.filter((x) => dates.includes(dayKey(x.created)));
  const gross = current.filter((x) => !x.reversal),
    refunds = current.filter((x) => x.reversal);
  const series = dates.map((d) => {
    const list = current.filter((t) => dayKey(t.created) === d);
    return {
      date: d,
      paid: sum(list.filter((x) => !x.reversal)),
      back: sum(list.filter((x) => x.reversal)),
    };
  });
  const top = Math.max(100, ...series.map((d) => d.paid + d.back));
  const step = 10 ** Math.floor(Math.log10(top / 4));
  const max = Math.ceil(top / (step * 4)) * step * 4;
  const accounts = wallets
    .map((w) => ({
      ...w,
      received: sum(gross.filter((x) => x.recipient === w.id)),
    }))
    .filter((w) => w.received)
    .sort((a, b) => b.received - a.received);
  const nice = (d) =>
    new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    });
  return (
    <>
      <div className="bar range">
        <div>
          <CalendarDays /> {nice(dates[0])} – {nice(dates.at(-1))},{" "}
          {dates.at(-1).slice(0, 4)} · IST
        </div>
        <div className="switch">
          {[7, 14, 30].map((n) => (
            <button
              key={n}
              className={days === n ? "selected" : ""}
              onClick={() => {
                focus(null);
                period(n);
              }}
            >
              {n} days
            </button>
          ))}
        </div>
      </div>
      <div className="metrics">
        {[
          [
            ChartNoAxesCombined,
            "Net volume",
            sum(gross) - sum(refunds),
            current.length + " transactions",
          ],
          [ArrowUpRight, "Payments", sum(gross), gross.length + " posted"],
          [
            ArrowDownLeft,
            "Refunds",
            sum(refunds),
            refunds.length + " reversed",
          ],
        ].map(([Icon, title, value, hint]) => (
          <article key={title}>
            <div className="bar">
              <span>{title}</span>
              <i>
                <Icon />
              </i>
            </div>
            <strong>{money(value)}</strong>
            <small>{hint}</small>
          </article>
        ))}
      </div>
      <div className="charts">
        <article>
          <div className="bar">
            <h2>Daily volume</h2>
            <small className="legend">
              <b />
              Payments <b />
              Refunds
            </small>
          </div>
          <div className="plot">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="gridline"
                style={{ bottom: i * 25 + "%" }}
              >
                <small>₹{((max * i) / 400).toLocaleString("en-IN")}</small>
              </div>
            ))}
            {series.map(({ date, paid, back }, i) => (
              <button
                type="button"
                key={date}
                className="column"
                onMouseEnter={() => focus(i)}
                onMouseLeave={() => focus(null)}
                onFocus={() => focus(i)}
                onBlur={() => focus(null)}
                onClick={() => focus(i)}
                aria-label={
                  nice(date) +
                  " payments " +
                  money(paid) +
                  " refunds " +
                  money(back)
                }
              >
                <span
                  className="stack"
                  style={{
                    height: Math.max(((paid + back) / max) * 100, 0.8) + "%",
                  }}
                >
                  <span
                    style={{ height: (back / (paid + back || 1)) * 100 + "%" }}
                  />
                </span>
                {(days === 7 || i % (days === 14 ? 3 : 6) === 0) && (
                  <small>{nice(date)}</small>
                )}
                {hover === i && (
                  <span
                    className="tip"
                    style={{
                      left: i === 0 ? "0" : undefined,
                      right: i > days - 3 ? "0" : undefined,
                    }}
                  >
                    {nice(date)}
                    <br />
                    Paid {money(paid)}
                    <br />
                    Refunds {money(back)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </article>
        <article>
          <h2>Payment recipients</h2>
          <small>Share of gross payments</small>
          {accounts.length === 0 && <p>No payments in this period.</p>}
          {accounts.map((w, i) => {
            let share = (w.received / sum(gross)) * 100;
            return (
              <div key={w.id} className="share">
                <div className="bar">
                  <b>{w.label}</b>
                  {share.toFixed(1)}%
                </div>
                <div className="track">
                  <div
                    style={{
                      width: share + "%",
                      background: ["#5048cf", "#169e88", "#b58deb", "#cf7b3b"][
                        i
                      ],
                    }}
                  />
                </div>
                <small>{money(w.received)}</small>
              </div>
            );
          })}
        </article>
      </div>
      <div className="bar sub">
        <h2>Recent transactions</h2>
        <button onClick={all}>
          View all <ArrowUpRight />
        </button>
      </div>
      {rows(current.slice(0, 4))}
    </>
  );
}
