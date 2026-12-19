import http from "node:http";
import { readFileSync } from "node:fs";
import { clean, summarize, insights } from "./data.js";
const raw = JSON.parse(
  readFileSync(new URL("./service-usage.json", import.meta.url)),
);
const { rows, issues } = clean(raw);
const dates = raw.map((r) => r.date).sort();
const min = dates[0],
  max = dates.at(-1);
const services = [...new Set(rows.map((r) => r.service))].sort();
const assets = {
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
};
http
  .createServer((req, res) => {
    const send = (status, data, type = "application/json") => {
      res.writeHead(status, {
        "Content-Type": type + "; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(type === "application/json" ? JSON.stringify(data) : data);
    };
    try {
      const u = new URL(req.url, "http://localhost");
      if (req.method !== "GET") return send(405, { error: "GET only" });
      if (u.pathname === "/api/usage") {
        const from = u.searchParams.get("from") || min,
          to = u.searchParams.get("to") || max,
          service = u.searchParams.get("service") || "",
          q = (u.searchParams.get("q") || "").toLowerCase();
        if (
          ![from, to].every(
            (d) =>
              /^\d{4}-\d{2}-\d{2}$/.test(d) &&
              Number.isFinite(Date.parse(d)) &&
              new Date(d).toISOString().slice(0, 10) === d,
          ) ||
          from > to
        )
          return send(400, { error: "Invalid date range" });
        const filtered = rows.filter(
          (r) =>
            r.date >= from &&
            r.date <= to &&
            (!service || r.service === service) &&
            `${r.service} ${r.region}`.includes(q),
        );
        return send(200, {
          min,
          max,
          services,
          rows: filtered,
          summary: summarize(filtered),
          alerts: insights(filtered, to),
          issues,
          rawCount: raw.length,
          cleanCount: rows.length,
        });
      }
      if (Object.hasOwn(assets, u.pathname)) {
        const [file, type] = assets[u.pathname];
        return send(
          200,
          readFileSync(new URL("./public/" + file, import.meta.url)),
          type,
        );
      }
      send(404, { error: "Not found" });
    } catch (e) {
      console.error(e);
      send(500, { error: "Unable to load data" });
    }
  })
  .listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
    console.log("OpsPulse ready on port " + (process.env.PORT || 3000)),
  );
