import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Globe, Clock, Loader2, AlertCircle } from "lucide-react";

// Helper: format date nicely from ISO string
const fmtTime = (iso) => {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
};

// Debounce hook
function useDebounced(value, delay = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}

export default function CountryClockApp() {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query.trim());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [countries, setCountries] = useState([]); // search results
  const [selected, setSelected] = useState(null); // a country object
  const [times, setTimes] = useState({}); // tz -> data

  // Fetch countries by name from REST Countries
  useEffect(() => {
    setError("");
    setCountries([]);
    if (!debouncedQuery) return;
    let abort = false;
    const run = async () => {
      try {
        setLoading(true);
        const url = `https://restcountries.com/v3.1/name/${encodeURIComponent(
          debouncedQuery
        )}?fields=name,cca2,cca3,timezones,capital,flags`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status}`);
        const data = await res.json();
        if (abort) return;
        setCountries(Array.isArray(data) ? data : []);
        // Auto-select the first result if nothing selected yet
        if (!selected && data?.length) setSelected(data[0]);
      } catch (e) {
        if (!abort) setError("Country not found. Try a different spelling.");
      } finally {
        if (!abort) setLoading(false);
      }
    };
    run();
    return () => {
      abort = true;
    };
  }, [debouncedQuery]);

  // Pull current time for each timezone of the selected country
  useEffect(() => {
    if (!selected?.timezones?.length) {
      setTimes({});
      return;
    }
    let cancelled = false;

    // function to fetch one tz
    const fetchTZ = async (tz) => {
      try {
        const resp = await fetch(`https://worldtimeapi.org/api/timezone/${tz}`);
        if (!resp.ok) throw new Error("Bad tz");
        const json = await resp.json();
        return { tz, datetime: json.datetime, abbreviation: json.abbreviation, utc_offset: json.utc_offset }; 
      } catch {
        return { tz, error: true };
      }
    };

    // initial load
    const loadAll = async () => {
      const results = await Promise.all(
        selected.timezones.map((tz) => fetchTZ(tz))
      );
      if (!cancelled) {
        const map = {};
        results.forEach((r) => (map[r.tz] = r));
        setTimes(map);
      }
    };

    loadAll();

    // live ticking via re-fetch every 15s to keep drift minimal
    const interval = setInterval(loadAll, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [selected]);

  const placeholder = "Type a country name… (e.g., India, Japan, USA)";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 flex flex-col items-center">
      <header className="w-full max-w-3xl">
        <div className="flex items-center gap-3 mb-4">
          <Globe className="w-7 h-7" />
          <h1 className="text-2xl sm:text-3xl font-bold">Country → Current Time</h1>
        </div>
        <p className="text-slate-400 mb-4">
          Enter a country. We'll grab its timezones and show the current time for each.
        </p>
        <div className="relative">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3 pl-11 outline-none focus:ring-2 ring-indigo-500"
          />
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        </div>
        {loading && (
          <div className="mt-3 flex items-center gap-2 text-slate-400"><Loader2 className="w-4 h-4 animate-spin"/> Searching…</div>
        )}
        {error && (
          <div className="mt-3 flex items-center gap-2 text-red-400"><AlertCircle className="w-4 h-4"/> {error}</div>
        )}
      </header>

      {/* Results + selection */}
      <main className="w-full max-w-5xl mt-6 grid gap-6">
        {countries?.length > 0 && (
          <section className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
            <div className="flex flex-wrap gap-2">
              {countries.slice(0, 8).map((c) => (
                <button
                  key={c.cca3}
                  onClick={() => setSelected(c)}
                  className={`px-4 py-2 rounded-2xl border transition ${
                    selected?.cca3 === c.cca3
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-slate-900 border-slate-700 hover:border-slate-500"
                  }`}
                >
                  {c.flags?.svg ? (
                    <span className="inline-block mr-2" aria-hidden>
                      <img src={c.flags.svg} alt="flag" className="w-5 h-3 inline-block rounded-sm"/>
                    </span>
                  ) : null}
                  {c.name?.common}
                </button>
              ))}
            </div>
          </section>
        )}

        {selected && (
          <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {selected.timezones?.map((tz) => {
              const t = times[tz];
              return (
                <div key={tz} className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 hover:border-indigo-500 transition">
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="w-4 h-4"/>
                    <h3 className="font-semibold text-slate-100 truncate" title={tz}>{tz}</h3>
                  </div>
                  {!t ? (
                    <p className="text-slate-400">Loading…</p>
                  ) : t.error ? (
                    <p className="text-red-400">Failed to load time.</p>
                  ) : (
                    <div>
                      <div className="text-xl font-mono">{fmtTime(t.datetime)}</div>
                      <div className="text-slate-400 mt-1">UTC offset: {t.utc_offset} · {t.abbreviation}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {!selected && !loading && !error && (
          <div className="text-slate-400">Start typing a country name ↑</div>
        )}
      </main>

      <footer className="mt-12 text-center text-xs text-slate-500">
        Powered by REST Countries & WorldTimeAPI. No backend needed.
      </footer>
    </div>
  );
}
