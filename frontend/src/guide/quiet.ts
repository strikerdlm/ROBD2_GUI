// Narration never controls the recorder, instrument, replay clock or task window.
export const quietEvent = 'robd2-pause-guide'

export function quietGuide() {
  window.dispatchEvent(new Event(quietEvent))
}

export const dismissEvent = 'robd2-dismiss-guide'

export function dismissGuide() {
  window.dispatchEvent(new Event(dismissEvent))
}
