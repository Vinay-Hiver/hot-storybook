// Toolbar icon: opens (or hides) the To Figma panel on the current tab. Nothing runs on a page until the icon is clicked.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !/^https?:/.test(tab.url || '')) return
  try {
    // All frames: Storybook shows the story in an iframe; the panel script picks the right frame itself.
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['dist/content.js'] })
  } catch (e) { console.warn('To Figma: could not open on this page', e) }
})

// Capture at 1440x900: the page is laid out at that size by device emulation while the screen is captured, then restored.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab || (msg.type !== 'emulate-on' && msg.type !== 'emulate-off')) return
  const target = { tabId: sender.tab.id }
  ;(async () => {
    try {
      if (msg.type === 'emulate-on') {
        try { await chrome.debugger.attach(target, '1.3') } catch (e) { if (!/already attached/i.test(String(e))) throw e }
        await chrome.debugger.sendCommand(target, 'Emulation.setDeviceMetricsOverride', { width: msg.w, height: msg.h, deviceScaleFactor: 1, mobile: false })
      } else {
        await chrome.debugger.sendCommand(target, 'Emulation.clearDeviceMetricsOverride')
        await chrome.debugger.detach(target)
      }
      reply({ ok: true })
    } catch (e) { console.warn('To Figma: emulation', e); reply({ ok: false }) }
  })()
  return true
})
