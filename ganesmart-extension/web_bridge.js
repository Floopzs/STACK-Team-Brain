// Relays chrome.storage.local state & actions between Ganesmart Extension and the web dashboard
(() => {
  const SOURCE_EXT = "GANESMART_EXTENSION";
  const SOURCE_WEB = "GANESMART_WEB";

  function sendRuntimeMessage(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(res || { ok: false });
          }
        });
      } catch (err) {
        resolve({ ok: false, error: String(err) });
      }
    });
  }

  async function pushStateToPage() {
    const state = await sendRuntimeMessage({ type: "GET_DASHBOARD_STATE" });
    if (state?.ok) {
      window.postMessage(
        {
          source: SOURCE_EXT,
          type: "STATE_UPDATE",
          payload: {
            items: state.items || [],
            courses: state.courses || [],
            settings: state.settings || {}
          }
        },
        window.location.origin
      );
    }
  }

  // Listen for commands from the dashboard webpage
  window.addEventListener("message", async (event) => {
    if (event.source !== window || !event.data || event.data.source !== SOURCE_WEB) return;

    const { requestId, action, payload } = event.data;
    let response = { ok: false };

    if (action === "PING" || action === "REQUEST_STATE") {
      await pushStateToPage();
      response = { ok: true, connected: true };
    } else if (action === "TOGGLE_COMPLETE") {
      response = await sendRuntimeMessage({ type: "TOGGLE_COMPLETE", id: payload.id });
    } else if (action === "SAVE_SETTINGS") {
      response = await sendRuntimeMessage({ type: "SAVE_SETTINGS", settings: payload.settings });
    } else if (action === "INGEST_BATCH") {
      response = await sendRuntimeMessage({ type: "INGEST_BATCH", payload });
    } else if (action === "DELETE_ITEM") {
      response = await sendRuntimeMessage({ type: "DELETE_ITEM", id: payload.id });
    } else if (action === "DELETE_ALL_DATA") {
      response = await sendRuntimeMessage({ type: "DELETE_ALL_DATA" });
    } else if (action === "OPEN_SOURCE") {
      const item = payload?.item;
      if (item?.sourcePlatform === "Teams") {
        response = await sendRuntimeMessage({ type: "OPEN_TEAMS_ASSIGNMENT", item });
      } else if (item?.sourcePlatform === "Outlook") {
        response = await sendRuntimeMessage({ type: "OPEN_OUTLOOK_MAIL", item });
      } else if (item?.sourceUrl) {
        window.open(item.sourceUrl, "_blank", "noopener,noreferrer");
        response = { ok: true };
      }
    }

    if (requestId) {
      window.postMessage(
        {
          source: SOURCE_EXT,
          type: "ACK",
          requestId,
          response
        },
        window.location.origin
      );
    }
  });

  // Live updates whenever popup.js or content.js updates chrome.storage.local
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local") {
      pushStateToPage();
    }
  });

  // Initial announce when DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", pushStateToPage);
  } else {
    pushStateToPage();
  }
})();