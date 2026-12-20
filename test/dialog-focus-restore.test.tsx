// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

// #771: closing a dialog/sheet must return focus to whatever opened it —
// including the common case of a dialog driven by state from a plain button
// (no <DialogTrigger>), where Radix on its own drops focus on <body>.

function StateDrivenDialog({ onCloseAutoFocus }: { onCloseAutoFocus?: (e: Event) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button">Before</button>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
          <DialogTitle>Confirm</DialogTitle>
          <DialogDescription>State-driven dialog</DialogDescription>
          <DialogClose asChild>
            <button type="button">Cancel</button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </>
  )
}

function StateDrivenSheet() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open sheet
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetTitle>Panel</SheetTitle>
          <SheetDescription>State-driven sheet</SheetDescription>
          <SheetClose asChild>
            <button type="button">Done</button>
          </SheetClose>
        </SheetContent>
      </Sheet>
    </>
  )
}

describe('Dialog focus restoration (#771)', () => {
  it('returns focus to the opening button when closed with Escape', async () => {
    const user = userEvent.setup()
    render(<StateDrivenDialog />)
    const opener = screen.getByRole('button', { name: 'Open dialog' })

    await user.click(opener)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(opener).not.toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('returns focus to the opening button when closed with a close button', async () => {
    const user = userEvent.setup()
    render(<StateDrivenDialog />)
    const opener = screen.getByRole('button', { name: 'Open dialog' })

    await user.click(opener)
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('returns focus to the opener when it was reached by keyboard', async () => {
    const user = userEvent.setup()
    render(<StateDrivenDialog />)
    await user.tab() // Before
    await user.tab() // Open dialog
    const opener = screen.getByRole('button', { name: 'Open dialog' })
    expect(opener).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('still returns focus to a DialogTrigger', async () => {
    const user = userEvent.setup()
    render(
      <Dialog>
        <DialogTrigger asChild>
          <button type="button">Cancel loan</button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Cancel loan proposal?</DialogTitle>
          <DialogDescription>Trigger-driven dialog</DialogDescription>
        </DialogContent>
      </Dialog>
    )
    const trigger = screen.getByRole('button', { name: 'Cancel loan' })
    await user.click(trigger)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it("respects a caller's onCloseAutoFocus that prevents the default", async () => {
    const user = userEvent.setup()
    const onCloseAutoFocus = vi.fn((e: Event) => e.preventDefault())
    render(<StateDrivenDialog onCloseAutoFocus={onCloseAutoFocus} />)
    const opener = screen.getByRole('button', { name: 'Open dialog' })

    await user.click(opener)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(onCloseAutoFocus).toHaveBeenCalled())
    expect(opener).not.toHaveFocus()
  })
})

describe('Sheet focus restoration (#771)', () => {
  it('returns focus to the opening button when closed with Escape', async () => {
    const user = userEvent.setup()
    render(<StateDrivenSheet />)
    const opener = screen.getByRole('button', { name: 'Open sheet' })

    await user.click(opener)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('returns focus to the opening button when closed with a close button', async () => {
    const user = userEvent.setup()
    render(<StateDrivenSheet />)
    const opener = screen.getByRole('button', { name: 'Open sheet' })

    await user.click(opener)
    await user.click(await screen.findByRole('button', { name: 'Done' }))
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('still returns focus to a SheetTrigger', async () => {
    const user = userEvent.setup()
    render(
      <Sheet>
        <SheetTrigger asChild>
          <button type="button">Open navigation</button>
        </SheetTrigger>
        <SheetContent>
          <SheetTitle>Navigation menu</SheetTitle>
          <SheetDescription>Trigger-driven sheet</SheetDescription>
        </SheetContent>
      </Sheet>
    )
    const trigger = screen.getByRole('button', { name: 'Open navigation' })
    await user.click(trigger)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
  })
})
