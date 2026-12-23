// Shared error page for afno.top / tools.afno.top - self-contained HTML.
const INFO = {
  404: { title: "Page not found", emoji: "🛸", jokes: ["This page went out for coffee. It said it'll be back. It lied.", "You took a wrong turn at Albuquerque.", "This link is a ghost - it goes through walls, not to pages."] },
  500: { title: "Server error", emoji: "🤖", jokes: ["The server tripped over a semicolon.", "A wild bug appeared. We're throwing Poké Balls at it."] }
};

export function errorPage({ status = 404, host = "afno.top", title = "", message = "" } = {}) {
  const info = INFO[status] || INFO[404];
  const joke = message || info.jokes[Math.floor(Math.random() * info.jokes.length)];
  const heading = title || info.title;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${status} - ${heading} - ${host}</title>
<meta name="robots" content="noindex">
<style>
  :root { --accent: #2dd4bf; --bg: #060f11; --text: #e6e9f0; --muted: rgba(230,233,240,.58); --border: rgba(230,233,240,.1); --heading: "Space Grotesk", system-ui, sans-serif; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: Inter, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text);
    min-height: 100vh; display: grid; place-items: center; text-align: center; padding: 1.5rem; line-height: 1.6;
    background-image: radial-gradient(700px 380px at 90% -10%, rgba(45,212,191,.14), transparent), radial-gradient(600px 300px at 5% 0%, rgba(129,140,248,.12), transparent);
  }
  .emoji { font-size: 4rem; animation: wobble 2.2s ease-in-out infinite; }
  @keyframes wobble { 0%,100% { transform: translateY(0) rotate(-6deg); } 50% { transform: translateY(-16px) rotate(6deg); } }
  h1 {
    font-family: var(--heading); font-size: clamp(5rem, 24vw, 9rem); line-height: 1; letter-spacing: -.05em;
    background: linear-gradient(120deg, var(--accent), var(--text), var(--accent)); background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
    animation: shine 4s linear infinite;
  }
  @keyframes shine { to { background-position: 200% center; } }
  h2 { font-family: var(--heading); font-size: 1.25rem; margin-top: .3rem; }
  .host { color: var(--accent); font-weight: 600; font-size: .85rem; margin-top: .2rem; }
  p.joke { color: var(--muted); max-width: 46ch; margin: .6rem auto 1.3rem; }
  .actions { display: flex; gap: .7rem; justify-content: center; flex-wrap: wrap; }
  a.btn {
    display: inline-block; padding: .65rem 1.3rem; border-radius: 999px; text-decoration: none;
    font-weight: 700; font-size: .9rem; color: #032420; background: linear-gradient(135deg, var(--accent), #34d399);
  }
  a.btn.ghost { background: transparent; color: var(--text); border: 1px solid var(--border); }
  a.btn:hover { filter: brightness(1.1); }
</style>
</head>
<body>
  <div>
    <div class="emoji">${info.emoji}</div>
    <h1>${status}</h1>
    <h2>${heading}</h2>
    <div class="host">${host}</div>
    <p class="joke">${joke}</p>
    <div class="actions">
      <a class="btn" href="https://afno.top">afno.top</a>
      <a class="btn ghost" href="https://tools.afno.top">Tools</a>
      <a class="btn ghost" href="https://afnano.com">Portfolio</a>
    </div>
  </div>
</body>
</html>`;
}
