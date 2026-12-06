const GIS_URL = 'https://accounts.google.com/gsi/client?hl=ko'
let sdkRequest

export function loadGoogleIdentity() {
  const ready = window.google?.accounts?.id
  if (ready) return Promise.resolve(ready)

  sdkRequest ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.async = true
    script.src = GIS_URL

    function fail() {
      window.clearTimeout(timer)
      script.remove()
      reject(new Error('Google 로그인 버튼을 불러오지 못했어요. 다시 시도해 주세요.'))
    }

    const timer = window.setTimeout(fail, 12000)
    script.addEventListener('load', () => {
      const identity = window.google?.accounts?.id
      if (!identity) return fail()
      window.clearTimeout(timer)
      resolve(identity)
    }, { once: true })
    script.addEventListener('error', fail, { once: true })
    document.head.append(script)
  }).catch((error) => {
    sdkRequest = undefined
    throw error
  })
  return sdkRequest
}
