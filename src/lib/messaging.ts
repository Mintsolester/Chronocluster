export type BgRequest = { type: "openConstellation" } | { type: "clearAll" }

export type BgResponse = { ok: true } | { ok: false; error: string }

export function sendBg(request: BgRequest): Promise<BgResponse> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(request, (response?: BgResponse) => {
      const err = chrome.runtime.lastError
      if (err) {
        resolve({ ok: false, error: err.message ?? "runtime error" })
        return
      }
      resolve(response ?? { ok: false, error: "no response" })
    })
  })
}
