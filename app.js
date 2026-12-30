(() => {
  "use strict";

  // Player profile / leaderboard storage
  const NAME_KEY = "reefpulse_player_name";
  const BEST_KEY = "reefpulse_best_score";

  const playerNameInput = document.getElementById("playerNameInput");
  const saveNameBtn = document.getElementById("saveNameBtn");
  const leaderboardBody = document.getElementById("leaderboardBody");

  const sampleLeaders = [
    { name: "MarinaByte", stage: "Manta Guardian", reefHealth: 100, score: 1680 },
    { name: "CoralCraft", stage: "Manta Guardian", reefHealth: 96, score: 1320 },
    { name: "TideRunner", stage: "Royal Tang", reefHealth: 82, score: 890 },
    { name: "KelpKnight", stage: "Butterflyfish", reefHealth: 64, score: 490 }
  ];

  let playerName = localStorage.getItem(NAME_KEY) || "You (Local Player)";
  if (localStorage.getItem(NAME_KEY)) {
    playerNameInput.value = playerName;
  }

  let localEntry = {
    name: playerName,
    stage: "Clownfish",
    reefHealth: 28,
    score: Number(localStorage.getItem(BEST_KEY) || 0),
    isYou: true
  };

  function renderLeaderboard() {
    const entries = [...sampleLeaders, localEntry].sort((a, b) => b.score - a.score);
    leaderboardBody.innerHTML = entries
      .map((entry, idx) => {
        const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
        return `
          <tr class="${entry.isYou ? "is-you" : ""}">
            <td>${medal}</td>
            <td>${escapeHtml(entry.name)}${entry.isYou ? " (You)" : ""}</td>
            <td>${escapeHtml(entry.stage)}</td>
            <td>${entry.reefHealth}%</td>
            <td><strong>${entry.score.toLocaleString()}</strong></td>
          </tr>
        `;
      })
      .join("");
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  window.onReefPulseScoreUpdate = ({ score, stage, reefHealth }) => {
    const improved = score > localEntry.score;
    const sameBestBetterDetails =
      score === localEntry.score &&
      score > 0 &&
      (stage !== localEntry.stage || reefHealth > localEntry.reefHealth);

    if (improved || sameBestBetterDetails) {
      localEntry.score = score;
      localEntry.stage = stage;
      localEntry.reefHealth = reefHealth;
      renderLeaderboard();
    }
  };

  saveNameBtn.addEventListener("click", () => {
    const trimmed = playerNameInput.value.trim();
    if (!trimmed) return;
    playerName = trimmed.slice(0, 18);
    localStorage.setItem(NAME_KEY, playerName);
    localEntry.name = playerName;
    renderLeaderboard();
    const original = saveNameBtn.textContent;
    saveNameBtn.textContent = "Saved!";
    setTimeout(() => {
      saveNameBtn.textContent = original;
    }, 1200);
  });

  // Pitch tabs
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      tabContents.forEach((c) => {
        c.classList.toggle("active", c.id === `tab-${target}`);
      });
    });
  });

  // Copy pitch script
  const copyPitchBtn = document.getElementById("copyPitchBtn");
  const pitchScriptText = document.getElementById("pitchScriptText");

  copyPitchBtn.addEventListener("click", async () => {
    const text = pitchScriptText.textContent.trim();
    try {
      await navigator.clipboard.writeText(text);
      copyPitchBtn.textContent = "Copied to Clipboard!";
    } catch {
      copyPitchBtn.textContent = "Select & Copy Manually";
    }
    setTimeout(() => {
      copyPitchBtn.textContent = "Copy Pitch Script";
    }, 1800);
  });

  renderLeaderboard();
})();
