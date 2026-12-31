import { useState, useRef, useEffect } from "react";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const CLAUDE_API_KEY = import.meta.env.VITE_CLAUDE_API_KEY;

// ── Supabase helpers ──────────────────────────────────────────────────────────
class SessionExpiredError extends Error { constructor() { super("session_expired"); } }

const sb = async (path, opts = {}) => {
  const { headers: extraHeaders = {}, body, ...restOpts } = opts;
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json",
    "Accept": "application/json",
    Prefer: "return=representation",
    ...extraHeaders,
  };
  const fetchOpts = { headers, ...restOpts };
  if (body) fetchOpts.body = body;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, fetchOpts);
  if (!res.ok) {
    const text = await res.text();
    if (text.includes("JWT expired") || text.includes("PGRST303")) throw new SessionExpiredError();
    throw new Error(text);
  }
  return res.status === 204 ? null : res.json();
};

const sbAuth = async (endpoint, body) => {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${endpoint}`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.msg || "Auth error");
  return data;
};

// ── Claude API helper ─────────────────────────────────────────────────────────
const askClaude = async (messages, system = "") => {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": CLAUDE_API_KEY,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({ model: "claude-opus-4-5", max_tokens: 2000, system, messages }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || "Claude error");
  return data.content[0].text;
};

// ── Styles ────────────────────────────────────────────────────────────────────
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,300;0,400;0,500;1,300;1,400&family=Geist:wght@300;400;500;600&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:       #0D0A08;
    --surface:  #1A1410;
    --card:     #241E19;
    --gold:     #C8973B;
    --gold-lt:  #E8B85A;
    --gold-dim: rgba(200,151,59,0.15);
    --ruby:     #8B2635;
    --ruby-dim: rgba(139,38,53,0.25);
    --fg:       #F0E8DC;
    --muted:    #8A7B6E;
    --border:   #2E2620;
    --green:    #4A8B6A;
    --green-dim:rgba(74,139,106,0.18);
    --shadow:   0 4px 24px rgba(0,0,0,0.4);
    --shadow-lg:0 8px 48px rgba(0,0,0,0.6);
    --r:        14px;
    --r-sm:     10px;
  }

  body { background: var(--bg); font-family: 'Geist', system-ui, sans-serif; color: var(--fg); }

  .app { min-height: 100vh; display: flex; flex-direction: column; max-width: 430px; margin: 0 auto; background: var(--bg); position: relative; overflow: hidden; }

  /* ── Auth ── */
  .auth-screen { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 2rem; background: var(--bg); }
  .auth-logo { font-family: 'Cormorant', serif; font-size: 3.2rem; font-weight: 300; font-style: italic; color: var(--gold); letter-spacing: 0.04em; margin-bottom: 0.2rem; }
  .auth-logo span { color: var(--fg); font-style: normal; font-weight: 300; }
  .auth-tagline { font-size: 0.72rem; color: var(--muted); letter-spacing: 0.18em; text-transform: uppercase; margin-bottom: 2.75rem; font-weight: 500; }
  .auth-card { background: var(--surface); border: 1px solid var(--border); border-radius: 20px; padding: 2rem; width: 100%; max-width: 360px; box-shadow: var(--shadow-lg); }
  .auth-title { font-family: 'Cormorant', serif; font-size: 1.5rem; font-weight: 400; color: var(--fg); margin-bottom: 1.5rem; text-align: center; }
  .field { margin-bottom: 1rem; }
  .field label { display: block; font-size: 0.7rem; font-weight: 500; color: var(--muted); letter-spacing: 0.1em; text-transform: uppercase; margin-bottom: 6px; }
  .field input { width: 100%; padding: 0.75rem 1rem; border: 1px solid var(--border); border-radius: var(--r-sm); font-family: 'Geist', sans-serif; font-size: 0.95rem; color: var(--fg); background: var(--card); outline: none; transition: border-color 0.2s; }
  .field input:focus { border-color: var(--gold); }
  .btn-primary { width: 100%; padding: 0.875rem; background: var(--gold); color: var(--bg); border: none; border-radius: var(--r-sm); font-family: 'Geist', sans-serif; font-size: 0.95rem; font-weight: 600; cursor: pointer; transition: background 0.2s, transform 0.1s; margin-top: 0.5rem; letter-spacing: 0.02em; }
  .btn-primary:hover { background: var(--gold-lt); }
  .btn-primary:active { transform: scale(0.98); }
  .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
  .auth-switch { text-align: center; margin-top: 1.25rem; font-size: 0.85rem; color: var(--muted); }
  .auth-switch button { background: none; border: none; color: var(--gold); font-weight: 500; cursor: pointer; font-size: 0.85rem; }
  .error-msg { background: rgba(180,30,30,0.15); border: 1px solid rgba(180,30,30,0.4); border-radius: var(--r-sm); padding: 0.75rem 1rem; font-size: 0.85rem; color: #E07070; margin-bottom: 1rem; }

  /* ── Header ── */
  .header { padding: 0.9rem 1.25rem 0.7rem; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border); background: var(--bg); position: sticky; top: 0; z-index: 10; }
  .header-logo { font-family: 'Cormorant', serif; font-size: 1.65rem; font-weight: 400; font-style: italic; color: var(--gold); letter-spacing: 0.03em; }
  .header-logo span { color: var(--fg); font-style: normal; font-weight: 300; }
  .header-actions { display: flex; gap: 8px; }
  .icon-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--border); background: var(--card); display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 1rem; transition: background 0.2s; }
  .icon-btn:hover { background: var(--gold-dim); }

  /* ── Nav ── */
  .bottom-nav { display: flex; border-top: 1px solid var(--border); background: var(--surface); position: sticky; bottom: 0; z-index: 10; }
  .nav-item { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 0.65rem 0 0.6rem; cursor: pointer; gap: 4px; transition: color 0.2s; color: var(--muted); font-size: 0.62rem; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; border: none; background: none; }
  .nav-item.active { color: var(--gold); }
  .nav-icon { width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; }
  .nav-icon svg { transition: stroke 0.2s; }
  .nav-item.active .nav-icon svg { stroke: var(--gold) !important; }

  /* ── Scan screen ── */
  .screen { flex: 1; overflow-y: auto; padding: 1.25rem; }
  .scan-hero { background: linear-gradient(135deg, var(--ruby) 0%, #120609 100%); border-radius: 20px; padding: 1.75rem 1.5rem; text-align: center; margin-bottom: 1.25rem; color: var(--fg); position: relative; overflow: hidden; }
  .scan-hero::before { content: ''; position: absolute; top: -30px; right: -30px; width: 120px; height: 120px; border-radius: 50%; background: rgba(200,151,59,0.1); pointer-events: none; }
  .scan-hero h2 { font-family: 'Cormorant', serif; font-size: 1.75rem; font-weight: 300; margin-bottom: 0.5rem; }
  .scan-hero p { font-size: 0.82rem; color: rgba(240,232,220,0.7); line-height: 1.55; }
  .camera-btn-primary { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 0.75rem; width: 100%; padding: 1.1rem 1.5rem; border: none; border-radius: var(--r); background: var(--gold); cursor: pointer; transition: all 0.2s; color: var(--bg); margin-bottom: 0.75rem; font-family: 'Geist', sans-serif; }
  .camera-btn-primary:hover { background: var(--gold-lt); transform: translateY(-1px); box-shadow: var(--shadow); }
  .camera-btn-primary:active { transform: scale(0.98); }
  .camera-btn-primary .cam-icon { font-size: 1.1rem; display: flex; align-items: center; }
  .camera-btn-primary span { font-size: 0.95rem; font-weight: 600; letter-spacing: 0.03em; }
  .camera-btn-secondary { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 0.6rem; width: 100%; padding: 0.9rem 1.5rem; border: 1px solid var(--border); border-radius: var(--r); background: var(--card); cursor: pointer; transition: all 0.2s; color: var(--muted); margin-bottom: 1rem; font-family: 'Geist', sans-serif; }
  .camera-btn-secondary:hover { border-color: var(--gold); color: var(--fg); background: var(--gold-dim); }
  .camera-btn-secondary span { font-size: 0.85rem; font-weight: 500; }
  .camera-btn { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem; width: 100%; padding: 2rem; border: 1px dashed var(--border); border-radius: var(--r); background: var(--card); cursor: pointer; transition: all 0.2s; color: var(--muted); margin-bottom: 1rem; }
  .camera-btn:hover { border-color: var(--gold); color: var(--fg); background: var(--gold-dim); }
  .camera-btn .cam-icon { font-size: 2.5rem; }
  .camera-btn span { font-size: 0.9rem; font-weight: 500; }
  .camera-btn small { font-size: 0.75rem; color: var(--muted); }
  .preview-img { width: 100%; border-radius: 16px; margin-bottom: 1rem; max-height: 280px; object-fit: cover; border: 1px solid var(--border); }
  .btn-scan { width: 100%; padding: 1rem; background: var(--gold); color: var(--bg); border: none; border-radius: var(--r-sm); font-family: 'Geist', sans-serif; font-size: 1rem; font-weight: 600; cursor: pointer; transition: background 0.2s; display: flex; align-items: center; justify-content: center; gap: 8px; letter-spacing: 0.02em; }
  .btn-scan:hover { background: var(--gold-lt); }
  .btn-scan:disabled { opacity: 0.5; cursor: not-allowed; }

  /* ── Loading ── */
  .loading-wrap { text-align: center; padding: 2rem 1rem; }
  .spinner { width: 40px; height: 40px; border: 2px solid var(--border); border-top-color: var(--gold); border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 1rem; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .loading-wrap p { font-size: 0.9rem; color: var(--muted); line-height: 1.6; }

  /* ── Results ── */
  .results-header { margin-bottom: 1.25rem; }
  .results-header h2 { font-family: 'Cormorant', serif; font-size: 1.5rem; font-weight: 400; color: var(--fg); margin-bottom: 0.25rem; }
  .results-header p { font-size: 0.8rem; color: var(--muted); }
  .rec-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.5rem; }
  .rec-col { }
  .rec-col-title { display: flex; align-items: center; gap: 6px; font-size: 0.68rem; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); margin-bottom: 0.75rem; }
  .wine-card { background: var(--card); border: 1px solid var(--border); border-radius: var(--r-sm); padding: 0.875rem; margin-bottom: 0.75rem; cursor: pointer; transition: all 0.2s; position: relative; }
  .wine-card:hover { border-color: var(--gold); box-shadow: var(--shadow); transform: translateY(-1px); }
  .wine-card.top { border-left: 3px solid var(--gold); }
  .wine-card.value { border-left: 3px solid var(--green); }
  .wine-rank { font-size: 0.62rem; font-weight: 600; color: var(--muted); letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 4px; }
  .wine-name { font-family: 'Cormorant', serif; font-size: 1rem; font-weight: 500; color: var(--fg); line-height: 1.2; margin-bottom: 2px; }
  .wine-vintage { font-size: 0.72rem; color: var(--muted); margin-bottom: 6px; }
  .wine-meta { display: flex; flex-direction: column; gap: 3px; }
  .wine-score { display: flex; align-items: center; gap: 4px; font-size: 0.8rem; }
  .score-badge { background: var(--gold-dim); color: var(--gold); font-size: 0.68rem; font-weight: 600; padding: 2px 7px; border-radius: 5px; border: 1px solid rgba(200,151,59,0.3); }
  .score-badge.good { background: var(--green-dim); color: var(--green); border-color: rgba(74,139,106,0.3); }
  .wine-price { font-size: 0.78rem; color: var(--muted); }
  .value-score { font-size: 0.68rem; color: var(--green); font-weight: 600; background: var(--green-dim); padding: 2px 7px; border-radius: 5px; display: inline-block; margin-top: 4px; border: 1px solid rgba(74,139,106,0.25); }
  .why-badge { font-size: 0.68rem; color: var(--gold); font-style: italic; margin-top: 4px; line-height: 1.3; opacity: 0.85; }

  /* ── Log modal ── */
  .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.7); display: flex; align-items: flex-end; z-index: 100; }
  .modal { background: var(--surface); border: 1px solid var(--border); border-radius: 24px 24px 0 0; padding: 1.5rem; width: 100%; max-height: 80vh; overflow-y: auto; }
  .modal-handle { width: 40px; height: 3px; background: var(--border); border-radius: 2px; margin: 0 auto 1.25rem; }
  .modal-title { font-family: 'Cormorant', serif; font-size: 1.4rem; font-weight: 400; margin-bottom: 0.25rem; color: var(--fg); }
  .modal-sub { font-size: 0.8rem; color: var(--muted); margin-bottom: 1.5rem; }
  .star-row { display: flex; gap: 8px; margin-bottom: 1.25rem; }
  .star { cursor: pointer; transition: transform 0.1s, opacity 0.1s; opacity: 0.25; }
  .star.active { opacity: 1; transform: scale(1.1); }
  .star:hover { opacity: 0.7; }
  .notes-field { width: 100%; padding: 0.75rem 1rem; border: 1px solid var(--border); border-radius: var(--r-sm); font-family: 'Geist', sans-serif; font-size: 0.9rem; resize: none; outline: none; background: var(--card); color: var(--fg); margin-bottom: 1rem; }
  .notes-field:focus { border-color: var(--gold); }
  .btn-log { width: 100%; padding: 1rem; background: var(--gold); color: var(--bg); border: none; border-radius: var(--r-sm); font-family: 'Geist', sans-serif; font-size: 0.95rem; font-weight: 600; cursor: pointer; letter-spacing: 0.02em; }
  .btn-log:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-cancel { width: 100%; padding: 0.75rem; background: none; border: 1px solid var(--border); border-radius: var(--r-sm); font-family: 'Geist', sans-serif; font-size: 0.9rem; color: var(--muted); cursor: pointer; margin-top: 0.5rem; }
  .btn-cancel:hover { border-color: var(--muted); color: var(--fg); }

  /* ── Wine Log ── */
  .log-empty { text-align: center; padding: 3rem 1rem; color: var(--muted); }
  .log-empty .empty-icon { margin-bottom: 1rem; opacity: 0.5; }
  .log-empty p { font-size: 0.9rem; line-height: 1.6; }
  .log-item { background: var(--card); border: 1px solid var(--border); border-radius: var(--r); padding: 1rem; margin-bottom: 0.75rem; }
  .log-item:hover { border-color: var(--gold); }
  .log-item-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 6px; }
  .log-wine-name { font-family: 'Cormorant', serif; font-size: 1.1rem; font-weight: 500; color: var(--fg); }
  .log-stars { color: var(--gold); font-size: 0.9rem; }
  .log-meta { font-size: 0.72rem; color: var(--muted); margin-bottom: 6px; }
  .log-notes { font-size: 0.82rem; color: var(--muted); font-style: italic; line-height: 1.4; }

  /* ── Settings ── */
  .settings-section { margin-bottom: 1.75rem; }
  .settings-title { font-family: 'Cormorant', serif; font-size: 1.1rem; font-weight: 500; color: var(--fg); margin-bottom: 0.75rem; padding-bottom: 0.5rem; border-bottom: 1px solid var(--border); }
  .pref-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 0.5rem; }
  .chip { padding: 6px 14px; border-radius: 999px; border: 1px solid var(--border); font-size: 0.78rem; cursor: pointer; transition: all 0.15s; color: var(--muted); background: var(--card); font-family: 'Geist', sans-serif; }
  .chip:hover { border-color: var(--gold); color: var(--fg); }
  .chip.selected { background: var(--gold-dim); color: var(--gold); border-color: rgba(200,151,59,0.5); }
  .slider-wrap { margin-bottom: 1rem; }
  .slider-label { display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--muted); margin-bottom: 6px; }
  .slider-label strong { color: var(--gold); }
  input[type=range] { width: 100%; accent-color: var(--gold); }
  .btn-save { width: 100%; padding: 0.875rem; background: var(--gold); color: var(--bg); border: none; border-radius: var(--r-sm); font-size: 0.95rem; font-weight: 600; cursor: pointer; font-family: 'Geist', sans-serif; letter-spacing: 0.02em; }
  .btn-save:hover { background: var(--gold-lt); }
  .success-msg { background: var(--green-dim); border: 1px solid rgba(74,139,106,0.4); border-radius: var(--r-sm); padding: 0.75rem 1rem; font-size: 0.85rem; color: var(--green); margin-bottom: 1rem; text-align: center; }

  /* ── History ── */
  .history-item { background: var(--card); border: 1px solid var(--border); border-radius: var(--r); padding: 1rem; margin-bottom: 0.75rem; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 1rem; }
  .history-item:hover { border-color: var(--gold); box-shadow: var(--shadow); transform: translateY(-1px); }
  .history-icon { width: 36px; height: 36px; border-radius: 10px; background: var(--ruby-dim); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .history-info { flex: 1; min-width: 0; }
  .history-location { font-family: 'Cormorant', serif; font-size: 1.05rem; font-weight: 500; color: var(--fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .history-meta { font-size: 0.72rem; color: var(--muted); margin-top: 2px; }
  .history-delete { width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; color: var(--muted); background: none; border: none; cursor: pointer; border-radius: var(--r-sm); flex-shrink: 0; transition: color 0.2s; }
  .history-delete:hover { color: var(--gold); }
  .history-detail-header { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 1.25rem; }
  .history-detail-location { font-family: 'Cormorant', serif; font-size: 1.3rem; font-weight: 500; color: var(--fg); line-height: 1.2; }
  .history-detail-date { font-size: 0.72rem; color: var(--muted); margin-top: 3px; }

  /* ── Welcome Banner ── */
  .welcome-banner { background: linear-gradient(135deg, var(--ruby) 0%, #160B10 100%); border-radius: var(--r); padding: 1rem 1.25rem; margin-bottom: 1.25rem; display: flex; align-items: flex-start; gap: 0.75rem; position: relative; border: 1px solid rgba(139,38,53,0.4); overflow: hidden; }
  .welcome-banner::before { content: ''; position: absolute; top: -20px; right: -20px; width: 80px; height: 80px; border-radius: 50%; background: rgba(200,151,59,0.1); pointer-events: none; }
  .welcome-banner-icon { flex-shrink: 0; margin-top: 2px; opacity: 0.9; }
  .welcome-banner-content { flex: 1; }
  .welcome-banner-title { font-family: 'Cormorant', serif; font-size: 1.1rem; font-weight: 500; color: var(--fg); margin-bottom: 4px; }
  .welcome-banner-text { font-size: 0.78rem; color: rgba(240,232,220,0.75); line-height: 1.5; margin-bottom: 0.75rem; }
  .welcome-banner-btn { background: var(--gold); color: var(--bg); border: none; border-radius: var(--r-sm); padding: 7px 16px; font-size: 0.78rem; font-weight: 600; cursor: pointer; font-family: 'Geist', sans-serif; transition: background 0.2s; }
  .welcome-banner-btn:hover { background: var(--gold-lt); }
  .welcome-banner-close { position: absolute; top: 10px; right: 12px; background: none; border: none; color: rgba(240,232,220,0.5); font-size: 0.9rem; cursor: pointer; padding: 2px 6px; line-height: 1; }
  .welcome-banner-close:hover { color: var(--fg); }
  .scan-nudge { display: flex; align-items: center; gap: 6px; font-size: 0.75rem; color: var(--muted); background: var(--card); border: 1px solid var(--border); border-radius: var(--r-sm); padding: 8px 12px; margin-top: 0.75rem; cursor: pointer; transition: all 0.2s; }
  .scan-nudge:hover { border-color: var(--gold); color: var(--gold); background: var(--gold-dim); }

  /* ── Misc ── */
  .section-heading { font-family: 'Cormorant', serif; font-size: 1.3rem; font-weight: 400; color: var(--fg); margin-bottom: 0.25rem; }
  .section-sub { font-size: 0.78rem; color: var(--muted); margin-bottom: 1.25rem; }
  .back-btn { display: flex; align-items: center; gap: 6px; font-size: 0.85rem; color: var(--gold); background: none; border: none; cursor: pointer; margin-bottom: 1.25rem; padding: 0; font-family: 'Geist', sans-serif; }
  .back-btn:hover { color: var(--gold-lt); }
`;

// ── Default prefs ─────────────────────────────────────────────────────────────
const DEFAULT_PREFS = {
  types: ["Red", "White"],
  varietals: ["Cabernet Sauvignon", "Pinot Noir"],
  regions: ["California", "France"],
  maxPrice: 50,
  minRating: 88,
  scanHistoryLimit: 5,
};

// ── Main App ──────────────────────────────────────────────────────────────────
export default function WineApp() {
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPass, setAuthPass] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState("scan");
  const [image, setImage] = useState(null);
  const [imageB64, setImageB64] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanStep, setScanStep] = useState("");
  const [results, setResults] = useState(null);
  const [logModal, setLogModal] = useState(null);
  const [logRating, setLogRating] = useState(0);
  const [logNotes, setLogNotes] = useState("");
  const [logSaving, setLogSaving] = useState(false);
  const [wineLog, setWineLog] = useState([]);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [scanHistory, setScanHistory] = useState([]);
  const [historyDetail, setHistoryDetail] = useState(null);
  const [hasSetPrefs, setHasSetPrefs] = useState(false);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  const fileRef = useRef();
  const fileLibRef = useRef();

  // Load prefs & log from Supabase when logged in
  useEffect(() => {
    if (!session) return;
    loadPrefs();
    loadLog();
    loadScanHistory();
  }, [session]);

  // Auto-refresh session token every 45 minutes to prevent expiry
  useEffect(() => {
    if (!session) return;
    const refresh = async () => {
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST",
          headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.access_token) setSession(data);
        }
      } catch {}
    };
    // Refresh every 45 minutes
    const interval = setInterval(refresh, 45 * 60 * 1000);
    return () => clearInterval(interval);
  }, [session]);

  const handleSessionExpired = () => {
    setSession(null);
    alert("Your session has expired. Please sign in again — your data is safe!");
  };

  const loadPrefs = async () => {
    try {
      const rows = await sb(`user_prefs?user_id=eq.${session.user.id}&select=*`, {
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      });
      if (rows?.length) {
        setPrefs(rows[0].prefs);
        setHasSetPrefs(rows[0].prefs?.has_set_prefs === true);
        setShowWelcomeBanner(rows[0].prefs?.has_set_prefs !== true);
      } else {
        // Brand new user — show welcome banner
        setHasSetPrefs(false);
        setShowWelcomeBanner(true);
      }
    } catch {}
  };

  const loadLog = async () => {
    try {
      const rows = await sb(`wine_log?user_id=eq.${session.user.id}&order=created_at.desc&select=*`, {
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      });
      setWineLog(rows || []);
    } catch {}
  };

  const loadScanHistory = async () => {
    try {
      const rows = await sb(`scan_history?user_id=eq.${session.user.id}&order=created_at.desc&select=*`, {
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      });
      setScanHistory(rows || []);
    } catch {}
  };

  const getLocation = () => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) { resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const { latitude, longitude } = pos.coords;
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
            const data = await res.json();
            const addr = data.address || {};
            const place = addr.restaurant || addr.cafe || addr.bar || addr.amenity || addr.building || addr.road || "";
            const city = addr.city || addr.town || addr.village || addr.suburb || "";
            const state = addr.state || "";
            resolve({ place, city, state, lat: latitude, lon: longitude });
          } catch { resolve(null); }
        },
        () => resolve(null),
        { timeout: 5000 }
      );
    });
  };

  const saveScanHistory = async (scanResults, locationLabel) => {
    if (!session) return;
    try {
      const limit = prefs.scanHistoryLimit || 5;
      await sb("scan_history", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({
          user_id: session.user.id,
          location_label: locationLabel,
          wine_count: scanResults.wines?.length || 0,
          results_json: scanResults,
        }),
      });
      // Trim to limit — remove oldest scans beyond the limit
      const rows = await sb(`scan_history?user_id=eq.${session.user.id}&order=created_at.desc&select=id`, {
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      });
      if (rows && rows.length > limit) {
        const toDelete = rows.slice(limit).map(r => r.id);
        for (const id of toDelete) {
          await sb(`scan_history?id=eq.${id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
          });
        }
      }
      await loadScanHistory();
    } catch (e) {
      console.error("Failed to save scan history:", e.message);
      // Don't alert user — history save failure is non-critical
    }
  };

  const deleteScanHistory = async (id) => {
    try {
      await sb(`scan_history?id=eq.${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      });
      loadScanHistory();
    } catch {}
  };

  // ── Auth ──
  const handleAuth = async () => {
    setAuthLoading(true);
    setAuthError("");
    try {
      const data = await sbAuth(authMode === "login" ? "token?grant_type=password" : "signup", {
        email: authEmail,
        password: authPass,
      });
      if (data.access_token) setSession(data);
      else if (authMode === "signup") setAuthError("Check your email to confirm your account.");
    } catch (e) {
      setAuthError(e.message);
    }
    setAuthLoading(false);
  };

  // ── Camera ──
  const compressImage = (file) => {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX = 1600;
        let { width, height } = img;
        if (width > height && width > MAX) { height = (height * MAX) / width; width = MAX; }
        else if (height > MAX) { width = (width * MAX) / height; height = MAX; }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", 0.82).split(",")[1]);
      };
      img.src = url;
    });
  };

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImage(URL.createObjectURL(file));
    setResults(null);
    const b64 = await compressImage(file);
    setImageB64(b64);
  };

  // ── Scan ──
  const handleScan = async () => {
    if (!imageB64) return;
    setScanning(true);
    setResults(null);
    try {
      setScanStep("Reading the wine list...");
      const system = `You are a wine expert assistant. Analyze the restaurant wine list photo and return a JSON object.

CRITICAL RULES:
- Return ONLY raw JSON. No markdown. No code fences. No explanation. Start with { and end with }.
- The wines array uses 0-based indexing. First wine = index 0, second wine = index 1, etc.
- top_picks and value_picks must contain valid indices into the wines array.
- Every wine object must include ALL fields shown below, use null for missing values.

FOR EACH WINE:
1. Extract name, vintage, type, varietal, region, price_glass, price_bottle from the menu image.
2. Look up realistic critic ratings (85-98 pts) from Wine Spectator, Vivino, or James Suckling.
3. Estimate the retail price (what this wine costs at Total Wine, Wine.com, or a grocery store).
4. Calculate restaurant_price_per_glass = price_glass OR (price_bottle / 5).
5. Calculate markup_ratio = restaurant_price_per_glass / (retail_price / 5). If no retail price available, set markup_ratio to null.
6. Calculate value_score using this formula:
   - If markup_ratio is available: value_score = (rating / restaurant_price_per_glass) * 0.7 + ((1 / markup_ratio) * 10) * 0.3
   - If markup_ratio is null: value_score = rating / restaurant_price_per_glass

User preferences: ${JSON.stringify(prefs)}
Minimum rating for value picks: ${prefs.minRating}

Return this exact structure (use ONLY wines actually found in the photo, never invent or use example wines):
{
  "wines": [
    {
      "name": "WINE NAME FROM MENU",
      "vintage": "YEAR FROM MENU or null",
      "type": "Red or White or Rose or Sparkling",
      "varietal": "GRAPE VARIETAL",
      "region": "WINE REGION",
      "price_glass": 14,
      "price_bottle": 55,
      "retail_price": 28,
      "markup_ratio": 1.96,
      "rating": 91,
      "rating_source": "Wine Spectator",
      "value_score": 6.5
    }
  ],
  "top_picks": [0, 1, 2],
  "value_picks": [0, 2, 1],
  "top_reasons": ["Brief reason why this wine matches user preferences", "reason2", "reason3"],
  "value_reasons": ["Brief reason why this wine is good value", "reason2", "reason3"]
}

CRITICAL: The wines array must contain ONLY wines visible in the photo. Do NOT use example wines, placeholder wines, or wines from your training data that are not on this menu.

IMPORTANT: top_picks and value_picks are arrays of INTEGER indices (0, 1, 2...) referencing positions in the wines array. The first wine in the list is index 0. Double-check that every index in top_picks and value_picks exists in the wines array before returning.`;

      setScanStep("Finding ratings & calculating value scores...");
      const reply = await askClaude([
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imageB64 } },
            { type: "text", text: "Please analyze this wine list and return recommendations as JSON." },
          ],
        },
      ], system);

      setScanStep("Building your recommendations...");
      let parsed;
      try {
        // Try multiple strategies to extract JSON from the response
        let jsonStr = reply;
        // Remove markdown code fences
        jsonStr = jsonStr.replace(/```json\s*/gi, "").replace(/```\s*/g, "");
        // Try to find JSON object boundaries
        const firstBrace = jsonStr.indexOf("{");
        const lastBrace = jsonStr.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace !== -1) {
          jsonStr = jsonStr.substring(firstBrace, lastBrace + 1);
        }
        jsonStr = jsonStr.trim();
        parsed = JSON.parse(jsonStr);
      } catch {
        // Last resort: ask Claude again with stricter instructions
        setScanStep("Retrying analysis...");
        const retry = await askClaude([
          { role: "user", content: "Return ONLY a raw JSON object with no markdown, no explanation, no code fences. Just the JSON starting with { and ending with }. Analyze the wine list image I sent before and return the wine recommendations JSON." }
        ], "You are a JSON API. Return only raw valid JSON, nothing else. No markdown. No explanation. Just JSON.");
        try {
          let retryStr = retry;
          const fb = retryStr.indexOf("{");
          const lb = retryStr.lastIndexOf("}");
          if (fb !== -1 && lb !== -1) retryStr = retryStr.substring(fb, lb + 1);
          parsed = JSON.parse(retryStr.trim());
        } catch {
          throw new Error("Could not parse wine data. Please try again with a clearer photo.");
        }
      }
      // Scale value scores to 1-10 relative to best wine on list
      if (parsed.wines?.length) {
        const maxVal = Math.max(...parsed.wines.map(w => w.value_score || 0));
        if (maxVal > 0) {
          parsed.wines = parsed.wines.map(w => ({
            ...w,
            value_score_raw: w.value_score,
            value_score_scaled: w.value_score ? Math.round((w.value_score / maxVal) * 100) / 10 : null,
          }));
        }
      }
      setResults(parsed);
      // Save to history with location
      setScanStep("Saving to history...");
      const loc = await getLocation();
      let locationLabel = "";
      if (loc) {
        if (loc.place) locationLabel = `${loc.place}, ${loc.city}, ${loc.state}`;
        else if (loc.city) locationLabel = `${loc.city}, ${loc.state}`;
        else locationLabel = "Unknown location";
      } else {
        // Try to extract restaurant name from wine list via AI
        try {
          const nameReply = await askClaude([
            { role: "user", content: [
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imageB64 } },
              { type: "text", text: "Look at this wine list. If you can see a restaurant name or establishment name anywhere on it, return ONLY that name. If you cannot determine the name, return exactly: Unknown Location" }
            ]}
          ], "You are a name extractor. Return only the restaurant name or 'Unknown Location'. Nothing else.");
          locationLabel = nameReply.trim().replace(/^["']|["']$/g, "");
          if (locationLabel.toLowerCase().includes("unknown") || locationLabel.length > 60) locationLabel = "Unknown Location";
        } catch { locationLabel = "Unknown Location"; }
      }
      await saveScanHistory(parsed, locationLabel);
    } catch (e) {
      alert("Scan failed: " + e.message);
    }
    setScanning(false);
    setScanStep("");
  };

  // ── Log wine ──
  const openLog = (wine) => {
    setLogModal(wine);
    setLogRating(0);
    setLogNotes("");
  };

  const saveLog = async () => {
    if (!logModal || !session) return;
    setLogSaving(true);
    try {
      await sb("wine_log", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({
          user_id: session.user.id,
          wine_name: logModal.name,
          vintage: logModal.vintage,
          rating_pts: logModal.rating,
          my_rating: logRating,
          notes: logNotes,
          price_glass: logModal.price_glass,
          price_bottle: logModal.price_bottle,
          value_score: logModal.value_score,
        }),
      });
      setLogModal(null);
      loadLog();
      setTab("log");
    } catch (e) {
      if (e.message === "session_expired") { handleSessionExpired(); return; }
      alert("Could not save: " + e.message);
    }
    setLogSaving(false);
  };

  // ── Save prefs ──
  const savePrefs = async () => {
    if (!session) return;
    try {
      const prefsToSave = { ...prefs, has_set_prefs: true };
      const existing = await sb(`user_prefs?user_id=eq.${session.user.id}&select=id`, {
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
      });
      if (existing?.length) {
        await sb(`user_prefs?user_id=eq.${session.user.id}`, {
          method: "PATCH",
          headers: { 
            Authorization: `Bearer ${session.access_token}`, 
            apikey: SUPABASE_ANON_KEY,
            Prefer: "return=minimal",
          },
          body: JSON.stringify({ prefs: prefsToSave }),
        });
      } else {
        await sb("user_prefs", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_ANON_KEY },
          body: JSON.stringify({ user_id: session.user.id, prefs: prefsToSave }),
        });
      }
      setHasSetPrefs(true);
      setShowWelcomeBanner(false);
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2500);
    } catch (e) {
      if (e.message === "session_expired") { handleSessionExpired(); return; }
      alert("Could not save preferences: " + e.message);
    }
  };

  const toggleChip = (key, val) => {
    setPrefs(p => ({
      ...p,
      [key]: p[key].includes(val) ? p[key].filter(x => x !== val) : [...p[key], val],
    }));
  };

  // ── Auth screen ──
  if (!session) {
    return (
      <>
        <style>{css}</style>
        <div className="auth-screen">
          <div className="auth-logo"><em>V</em>inara</div>
          <div className="auth-tagline">Your personal wine sommelier</div>
          <div className="auth-card">
            <h2 className="auth-title">{authMode === "login" ? "Welcome back" : "Create account"}</h2>
            {authError && <div className="error-msg">{authError}</div>}
            <div className="field">
              <label>Email</label>
              <input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div className="field">
              <label>Password</label>
              <input type="password" value={authPass} onChange={e => setAuthPass(e.target.value)} placeholder="••••••••" onKeyDown={e => e.key === "Enter" && handleAuth()} />
            </div>
            <button className="btn-primary" onClick={handleAuth} disabled={authLoading}>
              {authLoading ? "Please wait..." : authMode === "login" ? "Sign in" : "Create account"}
            </button>
            <div className="auth-switch">
              {authMode === "login" ? "New here? " : "Already have an account? "}
              <button onClick={() => { setAuthMode(authMode === "login" ? "signup" : "login"); setAuthError(""); }}>
                {authMode === "login" ? "Create account" : "Sign in"}
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ── Main app ──
  const getWine = (idx) => results?.wines?.[idx];

  return (
    <>
      <style>{css}</style>
      <div className="app">
        <div className="header">
          <div className="header-logo"><em>V</em>inara</div>
          <div className="header-actions">
            <button onClick={() => setSession(null)} style={{background:"none",border:"none",fontSize:"0.75rem",fontWeight:"500",color:"var(--muted)",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",padding:"6px 10px",borderRadius:"var(--r-sm)",transition:"color 0.2s"}} onMouseOver={e=>e.target.style.color="var(--gold)"} onMouseOut={e=>e.target.style.color="var(--muted)"}>Sign out</button>
          </div>
        </div>

        {/* ── Scan Tab ── */}
        {tab === "scan" && (
          <div className="screen">
            {!results && !scanning && (
              <>
                <div className="scan-hero">
                  <h2>Scan a wine list</h2>
                  <p>Take a photo of any restaurant wine list and get personalized recommendations in seconds.</p>
                </div>

                {/* Welcome banner for new users */}
                {showWelcomeBanner && (
                  <div className="welcome-banner">
                    <div className="welcome-banner-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 22h8M12 22V11M6 2h12l-2 9a4 4 0 0 1-8 0L6 2Z"/></svg></div>
                    <div className="welcome-banner-content">
                      <div className="welcome-banner-title">Welcome to Vinara!</div>
                      <div className="welcome-banner-text">For the best recommendations, take a moment to set your wine preferences — types, varietals, regions, and price range.</div>
                      <button className="welcome-banner-btn" onClick={() => { setTab("settings"); setShowWelcomeBanner(false); }}>Set up preferences →</button>
                    </div>
                    <button className="welcome-banner-close" onClick={() => setShowWelcomeBanner(false)}>✕</button>
                  </div>
                )}
                {/* Hidden inputs — one forces camera, one allows all sources */}
                <input ref={fileRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={handleFile} />
                <input ref={fileLibRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleFile} />

                {image
                  ? <img src={image} className="preview-img" alt="Wine list preview" />
                  : (
                    <>
                      <button className="camera-btn-primary" onClick={() => fileRef.current.click()}>
                        <span className="cam-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></span>
                        <span>Take a photo</span>
                      </button>
                      <button className="camera-btn-secondary" onClick={() => fileLibRef.current.click()}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                        <span>Photo Library, File or Google Drive</span>
                      </button>
                    </>
                  )}
                {image && (
                  <>
                    <button className="camera-btn-primary" style={{ padding: "0.9rem" }} onClick={() => { setImage(null); setImageB64(null); }}>
                      <span>↺ Retake photo</span>
                    </button>
                    <button className="btn-scan" onClick={handleScan}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 22h8M12 22V11M6 2h12l-2 9a4 4 0 0 1-8 0L6 2Z"/></svg>
                      Analyze wine list
                    </button>
                    {!hasSetPrefs && (
                      <div className="scan-nudge" onClick={() => setTab("settings")}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14"/></svg>
                        Tip: Add your preferences in Settings for personalized results
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {scanning && (
              <div className="loading-wrap">
                <div className="spinner" />
                <p>{scanStep || "Analyzing your wine list..."}<br /><br />
                  <small>AI is reading the menu, looking up ratings, and calculating value scores based on your preferences.</small>
                </p>
              </div>
            )}

            {results && !scanning && (
              <>
                <button className="back-btn" onClick={() => { setResults(null); setImage(null); setImageB64(null); }}>
                  ← Scan another list
                </button>
                <div className="results-header">
                  <h2 className="section-heading">Your recommendations</h2>
                  <p className="section-sub">{results.wines?.length} wines found · Based on your preferences</p>
                </div>
                {/* Safety fallback: if picks are empty or invalid, auto-populate from wines array */}
                {(() => {
                  const wines = results.wines || [];
                  if (wines.length > 0) {
                    if (!results.top_picks?.length || results.top_picks.every(i => !wines[i])) {
                      results.top_picks = wines.map((_, i) => i).slice(0, 3);
                      results.top_reasons = wines.slice(0,3).map(w => `${w.rating ? w.rating + 'pt ' : ''}${w.varietal || ''} matching your preferences`.trim());
                    }
                    if (!results.value_picks?.length || results.value_picks.every(i => !wines[i])) {
                      const sorted = [...wines].map((w,i) => ({...w, _i:i})).filter(w => w.rating >= (prefs.minRating||85) && (w.value_score||0) > 0).sort((a,b) => (b.value_score||0)-(a.value_score||0));
                      results.value_picks = sorted.slice(0,3).map(w => w._i);
                      results.value_reasons = sorted.slice(0,3).map(w => `${w.rating ? w.rating + 'pts' : 'Rated'} at $${w.price_glass || Math.round((w.price_bottle||0)/5)}/gl is excellent value`);
                    }
                  }
                  return null;
                })()}

                <div className="rec-columns">
                  <div className="rec-col">
                    <div className="rec-col-title"><span><svg width="12" height="12" viewBox="0 0 24 24" fill="var(--gold)" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span> Top picks</div>
                    {results.top_picks?.slice(0, 3).map((idx, i) => {
                      const w = getWine(idx);
                      if (!w) return null;
                      return (
                        <div key={i} className="wine-card top" onClick={() => openLog(w)}>
                          <div className="wine-rank">#{i + 1} pick</div>
                          <div className="wine-name">{w.name}</div>
                          <div className="wine-vintage">{w.vintage} · {w.varietal}</div>
                          <div className="wine-meta">
                            <div className="wine-score">
                              {w.rating && <span className="score-badge">{w.rating}</span>}
                              {w.rating_source && <span style={{ fontSize: "0.7rem", color: "var(--muted)" }}>{w.rating_source}</span>}
                            </div>
                            <div className="wine-price">
                              {w.price_glass ? `$${w.price_glass}/gl` : ""}
                              {w.price_glass && w.price_bottle ? " · " : ""}
                              {w.price_bottle ? `$${w.price_bottle}/btl` : ""}
                            </div>
                            {results.top_reasons?.[i] && <div className="why-badge">"{results.top_reasons[i]}"</div>}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rec-col">
                    <div className="rec-col-title"><span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span> Best value</div>
                    {results.value_picks?.slice(0, 3).map((idx, i) => {
                      const w = getWine(idx);
                      if (!w) return null;
                      return (
                        <div key={i} className="wine-card value" onClick={() => openLog(w)}>
                          <div className="wine-rank">#{i + 1} value</div>
                          <div className="wine-name">{w.name}</div>
                          <div className="wine-vintage">{w.vintage} · {w.varietal}</div>
                          <div className="wine-meta">
                            <div className="wine-score">
                              <span className="score-badge good">{w.rating}</span>
                              <span style={{ fontSize: "0.7rem", color: "var(--muted)" }}>{w.rating_source}</span>
                            </div>
                            <div className="wine-price">
                              {w.price_glass ? `$${w.price_glass}/gl` : ""}
                              {w.price_glass && w.price_bottle ? " · " : ""}
                              {w.price_bottle ? `$${w.price_bottle}/btl` : ""}
                            </div>
                            <div className="value-score">
                              Value: {w.value_score_scaled != null ? `${w.value_score_scaled.toFixed(1)} / 10` : w.value_score?.toFixed(1)}
                            </div>
                            {w.retail_price && (
                              <div style={{fontSize:"0.7rem",color:"var(--muted)",marginTop:"3px"}}>
                                ~${w.retail_price} retail · {w.markup_ratio ? `${w.markup_ratio.toFixed(1)}x markup` : ""}
                              </div>
                            )}
                            {results.value_reasons?.[i] && <div className="why-badge">"{results.value_reasons[i]}"</div>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p style={{ fontSize: "0.75rem", color: "var(--muted)", textAlign: "center" }}>Tap any wine to log it to your wine journal</p>
              </>
            )}
          </div>
        )}

        {/* ── Log Tab ── */}
        {tab === "log" && (
          <div className="screen">
            <h2 className="section-heading">My wine journal</h2>
            <p className="section-sub">{wineLog.length} wine{wineLog.length !== 1 ? "s" : ""} logged</p>
            {wineLog.length === 0
              ? (
                <div className="log-empty">
                  <div className="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"><path d="M8 22h8M12 22V11M6 2h12l-2 9a4 4 0 0 1-8 0L6 2Z"/></svg></div>
                  <p>Your wine journal is empty.<br />Scan a wine list and tap a recommendation to log your first wine.</p>
                </div>
              )
              : wineLog.map((w, i) => (
                <div key={i} className="log-item">
                  <div className="log-item-header">
                    <div className="log-wine-name">{w.wine_name} {w.vintage}</div>
                    <div className="log-stars">{Array.from({length: w.my_rating || 0}).map((_, i) => <svg key={i} width="13" height="13" viewBox="0 0 24 24" fill="var(--gold)" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>)}</div>
                  </div>
                  <div className="log-meta">
                    {w.rating_pts}pts · {w.price_glass ? `$${w.price_glass}/gl` : ""}{w.price_bottle ? ` · $${w.price_bottle}/btl` : ""} · {new Date(w.created_at).toLocaleDateString()}
                  </div>
                  {w.notes && <div className="log-notes">"{w.notes}"</div>}
                </div>
              ))}
          </div>
        )}

        {/* ── History Tab ── */}
        {tab === "history" && !historyDetail && (
          <div className="screen">
            <h2 className="section-heading">Scan history</h2>
            <p className="section-sub">{scanHistory.length} saved scan{scanHistory.length !== 1 ? "s" : ""} · Tap to view recommendations</p>
            {scanHistory.length === 0
              ? (
                <div className="log-empty">
                  <div className="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg></div>
                  <p>No scans saved yet.<br />Scan a wine list and your recommendations will be saved here automatically.</p>
                </div>
              )
              : scanHistory.map((s, i) => (
                <div key={i} className="history-item" onClick={() => setHistoryDetail(s)}>
                  <div className="history-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></div>
                  <div className="history-info">
                    <div className="history-location">{s.location_label || "Unknown Location"}</div>
                    <div className="history-meta">{new Date(s.created_at).toLocaleDateString("en-US", { weekday:"short", month:"short", day:"numeric", year:"numeric" })} · {s.wine_count} wines scanned</div>
                  </div>
                  <button className="history-delete" onClick={e => { e.stopPropagation(); if (window.confirm("Delete this scan?")) deleteScanHistory(s.id); }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg></button>
                </div>
              ))}
          </div>
        )}

        {/* ── History Detail ── */}
        {tab === "history" && historyDetail && (() => {
          const r = historyDetail.results_json;
          // Re-apply scaling for history results that may have been saved without it
          if (r?.wines?.length) {
            const maxVal = Math.max(...r.wines.map(w => w.value_score_raw || w.value_score || 0));
            if (maxVal > 0) {
              r.wines = r.wines.map(w => ({
                ...w,
                value_score_scaled: w.value_score_scaled ?? (w.value_score ? Math.round((w.value_score / maxVal) * 100) / 10 : null),
              }));
            }
          }
          const getWineH = (idx) => r?.wines?.[idx];
          return (
            <div className="screen">
              <button className="back-btn" onClick={() => setHistoryDetail(null)}>← Back to history</button>
              <div className="history-detail-header">
                <div>
                  <div className="history-detail-location">{historyDetail.location_label || "Unknown Location"}</div>
                  <div className="history-detail-date">{new Date(historyDetail.created_at).toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric", year:"numeric" })} · {historyDetail.wine_count} wines scanned</div>
                </div>
              </div>
              <div className="rec-columns">
                <div className="rec-col">
                  <div className="rec-col-title"><span><svg width="12" height="12" viewBox="0 0 24 24" fill="var(--gold)" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span> Top picks</div>
                  {r?.top_picks?.slice(0,3).map((idx, i) => {
                    const w = getWineH(idx);
                    if (!w) return null;
                    return (
                      <div key={i} className="wine-card top" onClick={() => openLog(w)}>
                        <div className="wine-rank">#{i+1} pick</div>
                        <div className="wine-name">{w.name}</div>
                        <div className="wine-vintage">{w.vintage} · {w.varietal}</div>
                        <div className="wine-meta">
                          <div className="wine-score"><span className="score-badge">{w.rating}</span><span style={{fontSize:"0.7rem",color:"var(--muted)"}}>{w.rating_source}</span></div>
                          <div className="wine-price">{w.price_glass ? `$${w.price_glass}/gl` : ""}{w.price_glass && w.price_bottle ? " · " : ""}{w.price_bottle ? `$${w.price_bottle}/btl` : ""}</div>
                          {r.top_reasons?.[i] && <div className="why-badge">"{r.top_reasons[i]}"</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="rec-col">
                  <div className="rec-col-title"><span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span> Best value</div>
                  {r?.value_picks?.slice(0,3).map((idx, i) => {
                    const w = getWineH(idx);
                    if (!w) return null;
                    return (
                      <div key={i} className="wine-card value" onClick={() => openLog(w)}>
                        <div className="wine-rank">#{i+1} value</div>
                        <div className="wine-name">{w.name}</div>
                        <div className="wine-vintage">{w.vintage} · {w.varietal}</div>
                        <div className="wine-meta">
                          <div className="wine-score"><span className="score-badge good">{w.rating}</span><span style={{fontSize:"0.7rem",color:"var(--muted)"}}>{w.rating_source}</span></div>
                          <div className="wine-price">{w.price_glass ? `$${w.price_glass}/gl` : ""}{w.price_glass && w.price_bottle ? " · " : ""}{w.price_bottle ? `$${w.price_bottle}/btl` : ""}</div>
                          <div className="value-score">
                            Value: {w.value_score_scaled != null ? `${w.value_score_scaled.toFixed(1)} / 10` : w.value_score?.toFixed(1)}
                          </div>
                          {w.retail_price && (
                            <div style={{fontSize:"0.7rem",color:"var(--muted)",marginTop:"3px"}}>
                              ~${w.retail_price} retail · {w.markup_ratio ? `${w.markup_ratio.toFixed(1)}x markup` : ""}
                            </div>
                          )}
                          {r.value_reasons?.[i] && <div className="why-badge">"{r.value_reasons[i]}"</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <p style={{fontSize:"0.75rem",color:"var(--muted)",textAlign:"center"}}>Tap any wine to log it to your journal</p>
            </div>
          );
        })()}

        {/* ── Settings Tab ── */}
        {tab === "settings" && (
          <div className="screen">
            <h2 className="section-heading">Preferences</h2>
            <p className="section-sub">Tell Vinara what you love so it can recommend better wines.</p>

            {prefsSaved && <div className="success-msg">✓ Preferences saved!</div>}

            <div className="settings-section">
              <div className="settings-title">Wine type</div>
              <div className="pref-chips">
                {["Red", "White", "Rosé", "Sparkling"].map(t => (
                  <button key={t} className={`chip ${prefs.types.includes(t) ? "selected" : ""}`} onClick={() => toggleChip("types", t)}>{t}</button>
                ))}
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-title">Favorite varietals</div>
              <div className="pref-chips">
                {["Cabernet Sauvignon", "Pinot Noir", "Chardonnay", "Sauvignon Blanc", "Merlot", "Syrah", "Pinot Grigio", "Malbec", "Zinfandel", "Riesling"].map(v => (
                  <button key={v} className={`chip ${prefs.varietals.includes(v) ? "selected" : ""}`} onClick={() => toggleChip("varietals", v)}>{v}</button>
                ))}
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-title">Regions</div>
              <div className="pref-chips">
                {["California", "France", "Italy", "Spain", "Oregon", "Washington", "Argentina", "Australia", "New Zealand", "Germany"].map(r => (
                  <button key={r} className={`chip ${prefs.regions.includes(r) ? "selected" : ""}`} onClick={() => toggleChip("regions", r)}>{r}</button>
                ))}
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-title">Price & rating limits</div>
              <div className="slider-wrap">
                <div className="slider-label"><span>Max price per glass</span><strong>${prefs.maxPrice}</strong></div>
                <input type="range" min={10} max={150} step={5} value={prefs.maxPrice} onChange={e => setPrefs(p => ({ ...p, maxPrice: +e.target.value }))} />
              </div>
              <div className="slider-wrap">
                <div className="slider-label"><span>Min rating for value picks</span><strong>{prefs.minRating} pts</strong></div>
                <input type="range" min={80} max={95} step={1} value={prefs.minRating} onChange={e => setPrefs(p => ({ ...p, minRating: +e.target.value }))} />
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-title">Scan history</div>
              <div className="slider-wrap">
                <div className="slider-label"><span>Scans to keep</span><strong>{prefs.scanHistoryLimit || 5}</strong></div>
                <input type="range" min={1} max={50} step={1} value={prefs.scanHistoryLimit || 5} onChange={e => setPrefs(p => ({ ...p, scanHistoryLimit: +e.target.value }))} />
              </div>
              <p style={{fontSize:"0.75rem",color:"var(--muted)"}}>Older scans are automatically removed when the limit is reached. Default is 5, max is 50.</p>
            </div>

            <button className="btn-save" onClick={savePrefs}>Save preferences</button>
          </div>
        )}

        {/* ── Version ── */}
        <div style={{textAlign:"center",padding:"4px 0",background:"var(--surface)",borderTop:"1px solid var(--border)",fontSize:"0.65rem",color:"var(--muted)",letterSpacing:"0.08em"}}>
          v2.0.0
        </div>

        {/* ── Bottom Nav ── */}
        <nav className="bottom-nav">
          {[
            { id: "scan", label: "Scan", svg: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg> },
            { id: "log", label: "Journal", svg: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg> },
            { id: "history", label: "History", svg: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> },
            { id: "settings", label: "Settings", svg: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg> },
          ].map(n => (
            <button key={n.id} className={`nav-item ${tab === n.id ? "active" : ""}`} onClick={() => { setTab(n.id); setHistoryDetail(null); }}>
              <span className="nav-icon">{n.svg}</span>
              {n.label}
            </button>
          ))}
        </nav>

        {/* ── Log Modal ── */}
        {logModal && (
          <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setLogModal(null)}>
            <div className="modal">
              <div className="modal-handle" />
              <div className="modal-title">{logModal.name} {logModal.vintage}</div>
              <div className="modal-sub">{logModal.rating}pts · {logModal.rating_source} · {logModal.varietal}</div>
              <div className="slider-label" style={{ marginBottom: "8px" }}><span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>Your rating</span></div>
              <div className="star-row">
                {[1, 2, 3, 4, 5].map(s => (
                  <span key={s} className={`star ${logRating >= s ? "active" : ""}`} onClick={() => setLogRating(s)}><svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>
                ))}
              </div>
              <textarea className="notes-field" rows={3} placeholder="Tasting notes (optional)..." value={logNotes} onChange={e => setLogNotes(e.target.value)} />
              <button className="btn-log" onClick={saveLog} disabled={logSaving}>{logSaving ? "Saving..." : "Add to journal"}</button>
              <button className="btn-cancel" onClick={() => setLogModal(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

