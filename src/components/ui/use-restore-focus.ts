'use client'

import { useCallback, useRef } from 'react'

type AutoFocusHandler = ((event: Event) => void) | undefined

/**
 * Return focus to whatever opened a Radix dialog/sheet when it closes (#771).
 *
 * Radix only knows how to restore focus to a `<DialogTrigger>`: on close it
 * cancels FocusScope's own restoration and focuses `triggerRef` instead. A
 * dialog opened from state (`<Dialog open={…}>` driven by a plain button's
 * onClick, as the governance vote confirmation is) has no trigger, so focus
 * fell to <body> and keyboard users had to re-navigate from the top.
 *
 * `onOpenAutoFocus` fires before focus moves into the content, so the element
 * focused at that moment is the one that opened it. On close we focus that
 * element ourselves when it's still in the document; otherwise Radix's default
 * (the trigger, if any) runs. A caller's own handler always runs first, and
 * calling `preventDefault()` in it opts out of both.
 */
export function useRestoreFocus(
  onOpenAutoFocus: AutoFocusHandler,
  onCloseAutoFocus: AutoFocusHandler
) {
  const returnFocusTo = useRef<HTMLElement | null>(null)

  const handleOpenAutoFocus = useCallback(
    (event: Event) => {
      const active = document.activeElement
      returnFocusTo.current =
        active instanceof HTMLElement && active !== document.body ? active : null
      onOpenAutoFocus?.(event)
    },
    [onOpenAutoFocus]
  )

  const handleCloseAutoFocus = useCallback(
    (event: Event) => {
      onCloseAutoFocus?.(event)
      const target = returnFocusTo.current
      returnFocusTo.current = null
      if (event.defaultPrevented || !target || !target.isConnected) return
      event.preventDefault()
      target.focus()
    },
    [onCloseAutoFocus]
  )

  return { onOpenAutoFocus: handleOpenAutoFocus, onCloseAutoFocus: handleCloseAutoFocus }
}
