import type { ComponentProps } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogTitle = DialogPrimitive.Title
const DialogClose = DialogPrimitive.Close

function DialogContent({ children, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay data-slot="dialog-overlay" className="fixed inset-0 z-10 bg-black/70" />
    <DialogPrimitive.Content data-slot="dialog-content" {...props}>
      {children}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
}

export { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger }
