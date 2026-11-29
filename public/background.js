chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => {
    console.error('[Veil] Failed to set sidePanel behavior:', error);
  });
